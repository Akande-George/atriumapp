import { beforeEach, describe, expect, it, vi } from "vitest";
import { writePasswordEmail } from "@/data/server/email";
import { clientKey } from "@/data/server/limits";
import type { Actor } from "@/types";
import { TEST_PASSWORD } from "../support/postgres";
import { createTestData, forbidden, notFound, type TestData } from "./helpers";

const { jar } = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  }),
}));

let t: TestData;
let admin: Actor;
const WORKER = "worker-1.ilorin@example.com";
const wrong = { code: "invalid", message: "That email or password is not right." };
const oldLink = { code: "invalid", message: "This link no longer works. Ask for a new one." };

beforeEach(async () => {
  jar.clear();
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) vi.stubEnv(name, "not-used-in-this-test");
  vi.stubEnv("SESSION_SECRET", "");
  t = await createTestData();
  admin = t.actor("campus_admin");
});
const idOf = async (email: string) => (await t.rows()).staff_profiles.find((item) => item.email === email)!.id;

describe("signing in", () => {
  it("works with the right email, in any letter case, and password", async () => {
    expect(await t.data.auth.signIn(` ${WORKER.toUpperCase()} `, TEST_PASSWORD)).toMatchObject({ role: "worker", campusId: admin.campusId });
    expect(await t.data.auth.getActor()).toMatchObject({ staffId: await idOf(WORKER) });
    await t.data.auth.signOut();
    expect(await t.data.auth.getActor()).toBeNull();
  });

  it("gives one answer for a wrong password, an unknown email, a closed account and a login nobody in the app has", async () => {
    await t.db.query("insert into auth.users (email, password) values ('stranger@example.com', $1)", [TEST_PASSWORD]);
    await expect(t.data.auth.signIn(WORKER, "not the password")).rejects.toMatchObject(wrong);
    await expect(t.data.auth.signIn("nobody@example.com", TEST_PASSWORD)).rejects.toMatchObject(wrong);
    await expect(t.data.auth.signIn("stranger@example.com", TEST_PASSWORD)).rejects.toMatchObject(wrong);
    await t.data.staff.setStatus(admin, await idOf(WORKER), "inactive");
    await expect(t.data.auth.signIn(WORKER, TEST_PASSWORD)).rejects.toMatchObject(wrong);
    expect(jar.size).toBe(0);
  });

  it("stops after 10 wrong tries for that address only, even with the right password, for 15 minutes", async () => {
    // At the same moment, so none slip past the count.
    const tries = await Promise.allSettled(Array.from({ length: 14 }, () => t.data.auth.signIn(WORKER, "guess")));
    const codes = tries.map((item) => (item.status === "rejected" ? item.reason.code : "in"));
    expect(codes.filter((code) => code === "invalid")).toHaveLength(10);
    expect(codes.filter((code) => code === "rate_limited")).toHaveLength(4);
    await expect(t.data.auth.signIn(WORKER, TEST_PASSWORD)).rejects.toMatchObject({ code: "rate_limited" });
    await expect(t.data.auth.signIn("worker-2.ilorin@example.com", TEST_PASSWORD)).resolves.toBeTruthy();
    t.clock.set(new Date("2027-03-10T10:16:00.000Z"));
    await expect(t.data.auth.signIn(WORKER, TEST_PASSWORD)).resolves.toBeTruthy();
    expect(JSON.stringify((await t.rows()).rate_limits)).not.toContain("worker");
  });

  it("ends when the account is turned off or gets a new role, and does not come back", async () => {
    await t.data.auth.signIn(WORKER, TEST_PASSWORD);
    const id = await idOf(WORKER);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    await t.data.staff.setStatus(admin, id, "inactive");
    expect(await t.data.auth.getActor()).toBeNull();
    t.clock.set(new Date("2027-03-10T10:02:00.000Z"));
    await t.data.staff.setStatus(admin, id, "active");
    expect(await t.data.auth.getActor()).toBeNull();
  });

  it("lets only a head admin choose a campus", async () => {
    const head = await t.data.auth.signIn("admin.church@example.com", TEST_PASSWORD);
    expect(head.campusId).toBeNull();
    await t.data.auth.selectCampus(head, admin.campusId);
    expect(await t.data.auth.getActor()).toMatchObject({ role: "church_admin", campusId: admin.campusId });
    await expect(t.data.auth.selectCampus(admin, t.campus("Lagos").id)).rejects.toMatchObject(forbidden);
  });
});

describe("a password link", () => {
  const invite = () => t.data.staff.invite(admin, { fullName: "New Person", email: "New.Person@example.com", role: "worker" });

  it("lets someone invited choose a password once, signs them in, and is logged without the link", async () => {
    const id = await invite();
    const { token: link } = await t.data.staff.passwordLink(admin, id);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    expect(await t.data.auth.setPassword(link, "four unrelated words")).toMatchObject({ staffId: id, role: "worker", campusId: admin.campusId });
    expect(await t.data.auth.getActor()).toMatchObject({ staffId: id });
    await expect(t.data.auth.setPassword(link, "someone else's words")).rejects.toMatchObject(oldLink);
    await expect(t.data.auth.signIn("new.person@example.com", "four unrelated words")).resolves.toMatchObject({ staffId: id });
    const logs = (await t.rows()).audit_logs.filter((item) => item.entityId === id);
    expect(logs.map((item) => item.detail)).toContain("Password link made");
    expect(JSON.stringify(logs)).not.toContain(link);
  });

  it("replaces a forgotten password, and the old one stops working", async () => {
    const { token: link } = await t.data.staff.passwordLink(admin, await idOf(WORKER));
    t.clock.set(new Date("2027-03-10T10:05:00.000Z"));
    await t.data.auth.setPassword(link, "a brand new password");
    await expect(t.data.auth.signIn(WORKER, TEST_PASSWORD)).rejects.toMatchObject(wrong);
    await expect(t.data.auth.signIn(WORKER, "a brand new password")).resolves.toBeTruthy();
  });

  it("stops working when the account changes, and never works as a session, nor a session as a link", async () => {
    const id = await idOf(WORKER);
    const { token: link } = await t.data.staff.passwordLink(admin, id);
    jar.set("atrium_session", link);
    expect(await t.data.auth.getActor()).toBeNull();
    await t.data.auth.signIn(WORKER, TEST_PASSWORD);
    await expect(t.data.auth.setPassword(jar.get("atrium_session")!, "four unrelated words")).rejects.toMatchObject(oldLink);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    await t.data.staff.setStatus(admin, id, "inactive");
    await expect(t.data.auth.setPassword(link, "four unrelated words")).rejects.toMatchObject(oldLink);
    await expect(t.data.staff.passwordLink(admin, id)).rejects.toMatchObject({ code: "conflict" });
    await expect(t.data.auth.setPassword("made up", "four unrelated words")).rejects.toMatchObject(oldLink);
  });

  it("cancels every earlier link and ends that person's sessions", async () => {
    const id = await idOf(WORKER);
    await t.data.auth.signIn(WORKER, TEST_PASSWORD);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    const { token: first } = await t.data.staff.passwordLink(admin, id);
    expect(await t.data.auth.getActor()).toBeNull();
    t.clock.set(new Date("2027-03-10T10:02:00.000Z"));
    const { token: second } = await t.data.staff.passwordLink(admin, id);
    await expect(t.data.auth.setPassword(first, "four unrelated words")).rejects.toMatchObject(oldLink);
    await expect(t.data.auth.setPassword(second, "four unrelated words")).resolves.toMatchObject({ staffId: id });
  });

  it("is only for accounts below your own, in your campus", async () => {
    await expect(t.data.staff.passwordLink(t.actor("hod"), admin.staffId)).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.passwordLink(admin, admin.staffId)).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.passwordLink(t.actor("worker"), await idOf(WORKER))).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.passwordLink(t.actor("campus_admin", "Lagos"), await idOf(WORKER))).rejects.toMatchObject(notFound);
  });

  it("can never set the password of another account's login", async () => {
    // The head admin's login was given a new address in Supabase, and someone is then invited with that address.
    await t.db.query("update auth.users set email = 'new.person@example.com' where email = 'admin.church@example.com'");
    const { token: link } = await t.data.staff.passwordLink(admin, await invite());
    await expect(t.data.auth.setPassword(link, "four unrelated words")).rejects.toMatchObject(oldLink);
    await expect(t.data.auth.signIn("new.person@example.com", TEST_PASSWORD)).resolves.toMatchObject({ role: "church_admin" });
  });

  it("says the same for an email used in another campus as for one used here", async () => {
    const message = "That email address cannot be invited. Check it and try again.";
    for (const email of [WORKER, "worker-1.lagos@example.com"]) {
      await expect(t.data.staff.invite(admin, { fullName: "Someone", email, role: "worker" })).rejects.toMatchObject({ code: "conflict", message });
    }
  });
});

describe("emailing the link", () => {
  const invite = (role: "worker" | "kiosk" = "worker") => t.data.staff.invite(admin, { fullName: "New <b>Person</b>", email: "new@example.com", role });

  it("goes to that person only, with the link that works", async () => {
    const { token, email } = await t.data.staff.passwordLink(admin, await invite());
    expect(email).toBe("sent");
    expect(t.mail.sent).toEqual([{ to: "new@example.com", name: "New <b>Person</b>", from: admin.name, token }]);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    await expect(t.data.auth.setPassword(t.mail.sent[0].token, "four unrelated words")).resolves.toMatchObject({ role: "worker" });
  });

  it("still gives a link that works when the email fails, when email is not set up, and for a kiosk", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = await invite();
    t.mail.state = "failing";
    expect(await t.data.staff.passwordLink(admin, id)).toMatchObject({ email: "failed", token: expect.any(String) });
    expect(JSON.stringify(log.mock.calls)).not.toContain("example.com");
    log.mockRestore();
    t.mail.state = "off";
    expect(await t.data.staff.passwordLink(admin, id)).toMatchObject({ email: "off" });
    t.mail.state = "on";
    expect(await t.data.staff.passwordLink(admin, t.actor("kiosk").staffId)).toMatchObject({ email: "off" });
    expect(t.mail.sent).toEqual([]);
  });

  it("sends nothing when the person asking may not do it", async () => {
    await expect(t.data.staff.passwordLink(t.actor("hod"), admin.staffId)).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.passwordLink(t.actor("campus_admin", "Lagos"), await idOf(WORKER))).rejects.toMatchObject(notFound);
    expect(t.mail.sent).toEqual([]);
  });

  it("is written with our own address, and shows a typed name as plain words", () => {
    const { html, text } = writePasswordEmail({ name: "New <b>Person</b>", from: "Someone", token: "abc.def" }, "https://atrium.example.com");
    expect(text).toContain("https://atrium.example.com/welcome#abc.def");
    expect(html).toContain('href="https://atrium.example.com/welcome#abc.def"');
    expect(html).not.toContain("<b>");
  });
});

describe("a forgotten password", () => {
  let device = 0;
  /** Asks, from a new device unless one is given, and then runs what was left for after the answer. */
  async function ask(email: string, client: string | null = `192.0.2.${device++ % 250}`) {
    const tasks: (() => Promise<void>)[] = [];
    await t.data.auth.requestPasswordLink(email, client, (task) => void tasks.push(task));
    for (const task of tasks) await task();
  }

  it("is replaced with an emailed link, also for the head admin, once and within the hour", async () => {
    await ask(" Admin.Church@example.com ");
    expect(t.mail.sent).toMatchObject([{ to: "admin.church@example.com", from: null }]);
    const [{ token }] = t.mail.sent;
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    await expect(t.data.auth.setPassword(token, "four unrelated words")).resolves.toMatchObject({ role: "church_admin" });
    await expect(t.data.auth.setPassword(token, "another four words")).rejects.toMatchObject(oldLink);
    const { iat, exp } = { iat: Math.floor(Date.now() / 1000), exp: JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).exp };
    expect(exp - iat).toBeLessThanOrEqual(3600);
  });

  it("gives the same answer and sends nothing for an unknown address, a closed account or a kiosk", async () => {
    await t.data.staff.setStatus(admin, await idOf(WORKER), "inactive");
    for (const email of ["nobody@example.com", WORKER, "kiosk.ilorin@example.com"]) await expect(ask(email)).resolves.toBeUndefined();
    expect(t.mail.sent).toEqual([]);
  });

  it("never signs the person out, or says anything when the email fails", async () => {
    await t.data.auth.signIn(WORKER, TEST_PASSWORD);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    await ask(WORKER);
    expect(await t.data.auth.getActor()).not.toBeNull();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    t.mail.state = "failing";
    await expect(ask(WORKER)).resolves.toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain("example.com");
    log.mockRestore();
  });

  it("sends at most 3 links an hour to one address, and never says so", async () => {
    for (let index = 0; index < 5; index++) await expect(ask(WORKER)).resolves.toBeUndefined();
    for (let index = 0; index < 5; index++) await expect(ask("nobody@example.com")).resolves.toBeUndefined();
    expect(t.mail.sent).toHaveLength(3);
    t.clock.set(new Date("2027-03-10T11:01:00.000Z"));
    await ask(WORKER);
    expect(t.mail.sent).toHaveLength(4);
  });

  it("stops one device after 20, and made-up addresses never stop anyone else", async () => {
    for (let index = 0; index < 20; index++) await ask(`person-${index}@example.com`, "203.0.113.5");
    await expect(ask(WORKER, "203.0.113.5")).rejects.toMatchObject({ code: "rate_limited" });
    for (let index = 0; index < 60; index++) await ask(`other-${index}@example.com`, `198.51.100.${index}`);
    await ask(WORKER, "203.0.113.6");
    expect(t.mail.sent).toHaveLength(1);
    expect(JSON.stringify((await t.rows()).rate_limits)).not.toContain("203.0.113");
  });

  it("counts requests without a usable address together", async () => {
    for (let index = 0; index < 20; index++) await ask(`person-${index}@example.com`, index % 2 ? null : "made up");
    await expect(ask(WORKER, null)).rejects.toMatchObject({ code: "rate_limited" });
    await expect(ask(WORKER, "203.0.113.9")).resolves.toBeUndefined();
  });

  it("still serves real accounts in a flood, writes nothing for made-up ones, and shows no difference", async () => {
    await ask("first@example.com");
    await ask("second@example.com");
    const all = (await t.rows()).rate_limits.find((item) => item.count === 2)!;
    await t.store.write(null, (tx) => void tx.update("rate_limits", all.id, { count: 1000 }));
    const before = (await t.rows()).rate_limits.length;
    for (let index = 0; index < 5; index++) await expect(ask("made-up@example.com", "203.0.113.10")).resolves.toBeUndefined();
    expect((await t.rows()).rate_limits).toHaveLength(before);
    for (let index = 0; index < 5; index++) await expect(ask(WORKER, "203.0.113.10")).resolves.toBeUndefined();
    expect(t.mail.sent).toHaveLength(3);
    // Once the flood is over, addresses counted during it still get the same answer as any other.
    const flood = (await t.rows()).rate_limits.find((item) => item.count === 1000)!;
    await t.store.write(null, (tx) => tx.remove("rate_limits", flood.id));
    for (const email of [WORKER, "made-up@example.com"]) await expect(ask(email)).resolves.toBeUndefined();
    expect(t.mail.sent).toHaveLength(3);
  });

  it("treats every address of one connection as one device", () => {
    expect(clientKey("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2");
    expect(clientKey("2001:DB8:1:2:ffff:1:2:3")).toBe("2001:db8:1:2");
    expect(clientKey("2001:db8::1")).toBe("2001:db8:0:0");
    expect(clientKey("2001:db8:1:3::1")).not.toBe(clientKey("2001:db8:1:2::1"));
    expect(clientKey("::ffff:203.0.113.5")).toBe("203.0.113.5");
    expect(clientKey("203.0.113.5")).toBe("203.0.113.5");
    expect(clientKey("::1")).toBe("0:0:0:0");
    expect([clientKey(null), clientKey("x, y")]).toEqual(["unknown", "unknown"]);
  });

  it("sends at most 60 real emails an hour, without showing that the limit was reached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (let index = 0; index < 20; index++) {
      await t.data.staff.invite(admin, { fullName: "Someone", email: `new-${index}@example.com`, role: "worker" });
      for (let time = 0; time < 3; time++) await ask(`new-${index}@example.com`);
    }
    expect(t.mail.sent).toHaveLength(60);
    await expect(ask(WORKER)).resolves.toBeUndefined();
    expect(t.mail.sent).toHaveLength(60);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("is cancelled by a newer link from an admin", async () => {
    await ask(WORKER);
    t.clock.set(new Date("2027-03-10T10:01:00.000Z"));
    await t.data.staff.passwordLink(admin, await idOf(WORKER));
    await expect(t.data.auth.setPassword(t.mail.sent[0].token, "four unrelated words")).rejects.toMatchObject(oldLink);
  });
});
