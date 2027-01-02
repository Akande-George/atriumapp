import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor, Id } from "@/types";
import { TEST_PASSWORD } from "../support/postgres";
import { createTestData, forbidden, TODAY, type TestData } from "./helpers";

const { jar } = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (item: string | { name: string }) => jar.delete(typeof item === "string" ? item : item.name),
  }),
}));

let t: TestData;
let kiosk: Actor;
let serviceId: Id;
const login = { phone: "0800 000 0001", pin: "1200" };
const inMinutes = (minutes: number) => t.clock.set(new Date(Date.parse("2027-03-10T10:00:00.000Z") + minutes * 60_000));

beforeEach(async () => {
  jar.clear();
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) vi.stubEnv(name, "not-used-in-this-test");
  vi.stubEnv("SESSION_SECRET", "unit-test-only-secret-unit-test-only");
  t = await createTestData();
  kiosk = t.actor("kiosk");
  serviceId = await t.data.services.create(t.actor("campus_admin"), { name: "Midweek service", date: TODAY, startTime: "17:00" });
});

const scan = async () => t.data.visits.start(await t.data.visits.createToken(kiosk));
async function signInOnPhone() {
  await scan();
  const phone = (await t.data.visits.getVisitor())!;
  const children = await t.data.kiosk.findChildren(phone, serviceId, login);
  const { code, pickupCodeId } = await t.data.kiosk.signIn(phone, serviceId, login, children.map((child) => child.id));
  const pass = { pickupCodeId, code: code! };
  await t.data.visits.savePass(phone, pass);
  return { phone, pass };
}

describe("scanning the kiosk's code", () => {
  it("makes the phone act as that kiosk, in its campus, for 20 minutes", async () => {
    expect(await t.data.visits.getVisitor()).toBeNull();
    expect(await scan()).toBe(true);
    expect(await t.data.visits.getVisitor()).toMatchObject({ role: "kiosk", campusId: kiosk.campusId, deviceId: expect.stringMatching(/^phone:/) });
    inMinutes(19);
    expect(await t.data.visits.getVisitor()).not.toBeNull();
    inMinutes(21);
    expect(await t.data.visits.getVisitor()).toBeNull();
  });

  it("refuses a code that is old, changed or made up", async () => {
    const token = await t.data.visits.createToken(kiosk);
    const other = await t.data.visits.createToken(t.actor("kiosk", "Lagos"));
    // The Lagos kiosk's id with the Ilorin kiosk's signature.
    const mixed = Buffer.concat([Buffer.from(other, "base64url").subarray(0, 20), Buffer.from(token, "base64url").subarray(20)]).toString("base64url");
    for (const bad of ["", "abc", mixed, `${token}AAAA`]) expect(await t.data.visits.start(bad)).toBe(false);
    inMinutes(3);
    expect(await t.data.visits.start(token)).toBe(false);
    expect(jar.size).toBe(0);
  });

  it("holds no personal details in the address, and only a kiosk can make one", async () => {
    expect(await t.data.visits.createToken(kiosk)).toMatch(/^[\w-]{48}$/);
    await expect(t.data.visits.createToken(t.actor("campus_admin"))).rejects.toMatchObject(forbidden);
  });

  it("never works as a staff session, and one kind of cookie never works as another", async () => {
    await signInOnPhone();
    const visit = jar.get("atrium_visit")!;
    const pass = jar.get("atrium_pass")!;
    for (const value of [visit, pass]) {
      jar.clear();
      jar.set("atrium_session", value);
      expect(await t.data.auth.getActor()).toBeNull();
    }
    jar.clear();
    jar.set("atrium_visit", pass);
    jar.set("atrium_pass", visit);
    expect(await t.data.visits.getVisitor()).toBeNull();
    expect(await t.data.visits.getPasses()).toEqual([]);
    jar.clear();
    await t.data.auth.signIn("kiosk.ilorin@example.com", TEST_PASSWORD);
    expect(await t.data.auth.getActor()).not.toBeNull();
    jar.set("atrium_visit", jar.get("atrium_session")!);
    expect(await t.data.visits.getVisitor()).toBeNull();
  });

  it("stops when the kiosk's account is turned off", async () => {
    await scan();
    await t.data.staff.setStatus(t.actor("campus_admin"), kiosk.staffId, "inactive");
    expect(await t.data.visits.getVisitor()).toBeNull();
  });

  it("limits wrong tries for all phones together, without stopping the kiosk", async () => {
    for (let index = 0; index < 60; index++) {
      if (index % 20 === 0) await scan();
      const phone = (await t.data.visits.getVisitor())!;
      const typed = `0800 777 ${String(index).padStart(4, "0")}`;
      await expect(t.data.kiosk.findChildren(phone, serviceId, { phone: typed, pin: "1234" })).rejects.toMatchObject({ code: "invalid" });
    }
    await scan();
    const phone = (await t.data.visits.getVisitor())!;
    await expect(t.data.kiosk.findChildren(phone, serviceId, login)).rejects.toMatchObject({ code: "rate_limited" });
    await expect(t.data.kiosk.findChildren(kiosk, serviceId, login)).resolves.toHaveLength(2);
  });
});

describe("the registration link", () => {
  it("acts as the campus's kiosk without a scan, and is closed without one", async () => {
    expect(await t.data.visits.getLinkVisitor("ilorin", "203.0.113.7")).toMatchObject({
      role: "kiosk",
      campusId: kiosk.campusId,
      deviceId: "phone:link:203.0.113.7",
    });
    for (const slug of ["nowhere", "", "Ilorin"]) expect(await t.data.visits.getLinkVisitor(slug, null)).toBeNull();
    await t.store.write(null, (tx) => void tx.update("staff_profiles", kiosk.staffId, { status: "inactive" }));
    expect(await t.data.visits.getLinkVisitor("ilorin", null)).toBeNull();
  });
});

describe("guessing pickup codes on phones", () => {
  it("stops phones after 20 wrong codes, however often they scan, and never the kiosk", async () => {
    const { pass } = await signInOnPhone();
    const wrongCode = pass.code === "0000" ? "0001" : "0000";
    const guess = async (code: string) => t.data.kiosk.requestPickup((await t.data.visits.getVisitor())!, code);
    for (let index = 0; index < 20; index++) {
      if (index % 5 === 0) await scan();
      await expect(guess(wrongCode)).rejects.toMatchObject({ code: "invalid" });
    }
    await scan();
    await expect(guess(pass.code)).rejects.toMatchObject({ code: "rate_limited" });
    expect((await t.data.kiosk.requestPickup(kiosk, pass.code)).firstNames).toHaveLength(2);
  });
});

describe("the family a phone remembers", () => {
  it("shows only kiosk details, and says when pickup was asked for", async () => {
    const { phone: actor, pass: given } = await signInOnPhone();
    const [pass] = await t.data.visits.getPasses();
    expect(pass).toEqual(given);
    const family = (await t.data.kiosk.family(actor, pass))!;
    expect(family.pickupAsked).toBe(false);
    expect(family.children).toHaveLength(2);
    for (const child of family.children) expect(Object.keys(child).sort()).toEqual(["className", "firstName", "id", "state"]);
    await t.data.kiosk.requestPickup(actor, pass.code);
    expect((await t.data.kiosk.family(actor, pass))!.pickupAsked).toBe(true);
  });

  it("is not found with another code, from another campus or after the service closes", async () => {
    const { phone, pass } = await signInOnPhone();
    const wrongCode = pass.code === "0000" ? "0001" : "0000";
    expect(await t.data.kiosk.family(phone, { ...pass, code: wrongCode })).toBeNull();
    expect(await t.data.kiosk.family(t.actor("kiosk", "Lagos"), pass)).toBeNull();
    await expect(t.data.kiosk.family(t.actor("worker"), pass)).rejects.toMatchObject(forbidden);
    const admin = t.actor("campus_admin");
    for (const child of await t.data.pickups.listSignedIn(admin, serviceId)) {
      await t.data.pickups.releaseManually(admin, child.checkInId, { collectorId: null, otherName: "Test Person", reason: "Test" });
    }
    expect(await t.data.kiosk.family(phone, pass)).toBeNull();
  });

  it("can hold several codes, each once", async () => {
    const { phone, pass } = await signInOnPhone();
    const later = { pickupCodeId: "11111111-1111-4111-8111-111111111111", code: "0042" };
    for (const item of [later, later]) await t.data.visits.savePass(phone, item);
    expect(await t.data.visits.getPasses()).toEqual([pass, later]);
  });

  it("is forgotten when the parent asks", async () => {
    await signInOnPhone();
    await t.data.visits.forget();
    expect(jar.size).toBe(0);
  });
});
