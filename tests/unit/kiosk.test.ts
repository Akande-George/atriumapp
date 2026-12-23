import { beforeEach, describe, expect, it } from "vitest";
import type { Actor, Id, Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
let kiosk: Actor;
let serviceId: Id;
/** From the demo table in SETUP.md. */
const login = { phone: "0800 000 0001", pin: "1200" };
const second = { phone: "0800 000 0002", pin: "1237" };
const conflict = { code: "conflict" };
const wrong = { code: "invalid", message: "That phone number and PIN do not match. Try again, or ask someone at the desk." };

beforeEach(async () => {
  t = await createTestData();
  kiosk = t.actor("kiosk");
  serviceId = await t.data.services.create(t.actor("campus_admin"), { name: "Midweek service", date: TODAY, startTime: "17:00" });
});

const familyChildren = (who = login) => t.data.kiosk.findChildren(kiosk, serviceId, who);
const signInAll = async (who = login) => {
  const children = await familyChildren(who);
  return { children, ...(await t.data.kiosk.signIn(kiosk, serviceId, who, children.map((child) => child.id))) };
};
const checkIns = async () => (await t.rows()).check_ins.filter((item) => item.serviceId === serviceId);
const waiting = () => t.data.pickups.listSignedIn(t.actor("campus_admin"), serviceId);
const inMinutes = (minutes: number) => t.clock.set(new Date(Date.parse("2027-03-10T10:00:00.000Z") + minutes * 60_000));

describe("what the kiosk can see", () => {
  it("is only a first name, class and sign-in state, for one family", async () => {
    const children = await familyChildren();
    expect(children).toHaveLength(2);
    for (const child of children) expect(Object.keys(child).sort()).toEqual(["className", "firstName", "id", "state"]);
    const [service] = await t.data.kiosk.openServices(kiosk);
    expect(Object.keys(service).sort()).toEqual(["canSignIn", "id", "name", "startTime"]);
    const { code } = await signInAll();
    expect(Object.keys(await t.data.kiosk.requestPickup(kiosk, code!))).toEqual(["firstNames"]);
  });

  it("is refused everywhere else in the app", async () => {
    const { data } = t;
    const [child] = await familyChildren();
    const attempts = [
      data.children.list(kiosk),
      data.children.get(kiosk, child.id),
      data.children.viewCareNotes(kiosk, child.id),
      data.families.search(kiosk, "alex"),
      data.services.list(kiosk),
      data.attendance.register(kiosk, serviceId),
      data.attendance.history(kiosk, child.id),
      data.pickups.listSignedIn(kiosk, serviceId),
      data.signIns.openServices(kiosk),
      data.staff.list(kiosk),
    ];
    for (const attempt of attempts) await expect(attempt).rejects.toMatchObject(forbidden);
  });

  it("is closed to every other role, and to another campus's service", async () => {
    for (const role of ["church_admin", "campus_admin", "hod", "worker"] as Role[]) {
      await expect(t.data.kiosk.findChildren(t.actor(role), serviceId, login)).rejects.toMatchObject(forbidden);
    }
    await expect(t.data.kiosk.findChildren(t.actor("kiosk", "Lagos"), serviceId, login)).rejects.toMatchObject(notFound);
  });
});

describe("the family PIN", () => {
  it("gives the same error for a wrong phone and a wrong PIN, right up to the lock", async () => {
    const known: string[] = [];
    const unknown: string[] = [];
    for (let index = 0; index < 6; index++) {
      known.push(await familyChildren({ ...login, pin: "9999" }).catch((error: Error) => error.message) as string);
      unknown.push(await familyChildren({ phone: "0800 555 9999", pin: "9999" }).catch((error: Error) => error.message) as string);
    }
    expect(known).toEqual(unknown);
    expect(known[3]).toBe(wrong.message);
    expect(known[4]).toMatch(/Wait 10 minutes/);
  });

  it("locks that family only, even for the right PIN, for 10 minutes", async () => {
    for (let index = 0; index < 5; index++) await familyChildren({ ...login, pin: "9999" }).catch(() => undefined);
    await expect(familyChildren()).rejects.toMatchObject({ code: "locked" });
    await expect(familyChildren(second)).resolves.toBeTruthy();
    inMinutes(9);
    await expect(familyChildren()).rejects.toMatchObject({ code: "locked" });
    inMinutes(11);
    await expect(familyChildren()).resolves.toHaveLength(2);
  });

  it("counts wrong PINs for the family, whichever of its numbers is used", async () => {
    const admin = t.actor("campus_admin");
    const [family] = await t.data.families.search(admin, login.phone);
    const [person] = (await t.data.families.get(admin, family.id)).pickups;
    const guess = (phone: string, pin = "9999") => familyChildren({ phone, pin }).catch((error: Error) => error.message);
    for (const [start, phone] of [[0, login.phone], [11, person.phone], [22, login.phone]] as const) {
      inMinutes(start);
      for (let index = 0; index < 5; index++) await guess(phone);
    }
    inMinutes(60);
    for (const phone of [login.phone, person.phone]) expect(await guess(phone, login.pin)).toMatch(/Too many tries today/);
    await t.data.families.setPin(admin, family.id, "4821");
    await expect(familyChildren({ phone: person.phone, pin: "4821" })).resolves.toHaveLength(2);
  });

  it("stops all guessing for the day after 15 wrong PINs, for known and unknown numbers alike, until staff set a new one", async () => {
    const guess = (phone: string, pin = "9999") => familyChildren({ phone, pin }).catch((error: Error) => error.message);
    for (const start of [0, 11, 22]) {
      inMinutes(start);
      for (let index = 0; index < 5; index++) expect(await guess(login.phone)).toBe(await guess("0800 555 9999"));
    }
    inMinutes(60);
    expect(await guess(login.phone, login.pin)).toMatch(/Too many tries today/);
    expect(await guess("0800 555 9999")).toMatch(/Too many tries today/);
    const { guardians } = await t.rows();
    const { familyId } = guardians.find((item) => item.phone === "+2348000000001" && item.campusId === kiosk.campusId)!;
    await t.data.families.setPin(t.actor("campus_admin"), familyId, "4821");
    await expect(familyChildren({ ...login, pin: "4821" })).resolves.toHaveLength(2);
  });

  it("starts counting again after a right PIN", async () => {
    for (let index = 0; index < 4; index++) await familyChildren({ ...login, pin: "9999" }).catch(() => undefined);
    await familyChildren();
    await expect(familyChildren({ ...login, pin: "9999" })).rejects.toMatchObject(wrong);
  });

  it("is checked again when signing in", async () => {
    const [child] = await familyChildren();
    await expect(t.data.kiosk.signIn(kiosk, serviceId, { ...login, pin: "9999" }, [child.id])).rejects.toMatchObject(wrong);
    expect(await checkIns()).toEqual([]);
  });

  it("is never stored or logged as typed", async () => {
    await familyChildren().catch(() => undefined);
    const { families, audit_logs, rate_limits } = await t.rows();
    expect(families.every((family) => !family.pinHash || family.pinHash.length > 40)).toBe(true);
    expect(JSON.stringify([audit_logs, rate_limits])).not.toMatch(/1200|0800|\+234/);
  });
});

describe("limits for each device", () => {
  it("stops too many phone lookups, without stopping another kiosk", async () => {
    const [child] = await familyChildren();
    for (let index = 0; index < 59; index++) await familyChildren();
    await expect(t.data.kiosk.signIn(kiosk, serviceId, login, [child.id])).rejects.toMatchObject({ code: "rate_limited" });
    await expect(familyChildren()).rejects.toMatchObject({ code: "rate_limited" });
    await expect(t.data.kiosk.findChildren({ ...kiosk, deviceId: "another" }, serviceId, login)).resolves.toBeTruthy();
    inMinutes(6);
    await expect(familyChildren()).resolves.toBeTruthy();
  });

  it("stops guessing pickup codes, even once the guess is right", async () => {
    const { code } = await signInAll();
    const guess = code === "0000" ? "0001" : "0000";
    for (let index = 0; index < 10; index++) await t.data.kiosk.requestPickup(kiosk, guess).catch(() => undefined);
    await expect(t.data.kiosk.requestPickup(kiosk, code!)).rejects.toMatchObject({ code: "rate_limited" });
  });
});

it("counts wrong codes for the whole campus, so a new kiosk session does not help", async () => {
  const code = (await signInAll()).code!;
  const guess = code === "0000" ? "0001" : "0000";
  for (let index = 0; index < 40; index++) {
    await t.data.kiosk.requestPickup({ ...kiosk, deviceId: `session-${index}` }, guess).catch(() => undefined);
  }
  await expect(t.data.kiosk.requestPickup({ ...kiosk, deviceId: "fresh" }, code)).rejects.toMatchObject({ code: "rate_limited" });
});

describe("signing in", () => {
  it("marks children present once, with one code, even on a double tap", async () => {
    const children = await familyChildren();
    const ids = children.map((child) => child.id);
    const results = await Promise.all([1, 2, 3].map(() => t.data.kiosk.signIn(kiosk, serviceId, login, ids)));
    expect(new Set(results.map((result) => result.code)).size).toBe(1);
    expect(results[0].code).toMatch(/^\d{4}$/);
    expect(await checkIns()).toHaveLength(2);
    const { child_attendance } = await t.rows();
    expect(child_attendance.filter((item) => item.serviceId === serviceId)).toMatchObject([
      { status: "present", source: "kiosk" },
      { status: "present", source: "kiosk" },
    ]);
  });

  it("will not sign in a child from another family", async () => {
    const [stranger] = await familyChildren(second);
    await expect(t.data.kiosk.signIn(kiosk, serviceId, login, [stranger.id])).rejects.toMatchObject(notFound);
  });

  it("does not show a code again later", async () => {
    const { children } = await signInAll();
    inMinutes(5);
    await expect(t.data.kiosk.signIn(kiosk, serviceId, login, [children[0].id])).rejects.toMatchObject(conflict);
  });

  it("adds a brother or sister who arrives later to the same code", async () => {
    const [first, later] = await familyChildren();
    const { code } = await t.data.kiosk.signIn(kiosk, serviceId, login, [first.id]);
    inMinutes(5);
    // The code was shown once already, so it is not shown again.
    expect(await t.data.kiosk.signIn(kiosk, serviceId, login, [later.id])).toEqual({ code: null, pickupCodeId: expect.any(String) });
    expect((await t.data.kiosk.requestPickup(kiosk, code!)).firstNames).toHaveLength(2);
  });

  it("covers a child the teacher already marked by hand", async () => {
    const [byHand, atKiosk] = await familyChildren();
    await t.data.attendance.mark(t.actor("campus_admin"), serviceId, byHand.id, "present");
    await t.data.kiosk.signIn(kiosk, serviceId, login, [atKiosk.id]);
    expect((await waiting()).every((child) => child.needsCode)).toBe(true);
  });

  it("gives every family a different code", async () => {
    const codes = [(await signInAll()).code, (await signInAll(second)).code];
    expect(new Set(codes).size).toBe(2);
  });

  it("is not possible for a closed service or another day", async () => {
    const admin = t.actor("campus_admin");
    const tomorrow = await t.data.services.create(admin, { name: "Sunday service", date: "2027-03-11", startTime: "09:00" });
    await expect(t.data.kiosk.findChildren(kiosk, tomorrow, login)).rejects.toMatchObject(conflict);
    await t.data.services.close(admin, serviceId);
    await expect(familyChildren()).rejects.toMatchObject(conflict);
    expect(await t.data.kiosk.openServices(kiosk)).toEqual([]);
  });

  it("works for someone who may collect the children, with the family PIN, until they are taken off the list", async () => {
    const admin = t.actor("campus_admin");
    const [family] = await t.data.families.search(admin, login.phone);
    const [person] = (await t.data.families.get(admin, family.id)).pickups;
    const theirs = { phone: person.phone, pin: login.pin };
    const byParent = await t.data.kiosk.findChildren(kiosk, serviceId, login);
    expect(await t.data.kiosk.findChildren(kiosk, serviceId, theirs)).toEqual(byParent);
    await expect(t.data.kiosk.findChildren(kiosk, serviceId, { ...theirs, pin: "9753" })).rejects.toMatchObject({ code: "invalid" });
    await t.data.families.removePickup(admin, person.id);
    await expect(t.data.kiosk.findChildren(kiosk, serviceId, theirs)).rejects.toMatchObject({ code: "invalid" });
  });

  it("can be done by a worker, for their own campus only", async () => {
    const worker = t.actor("worker");
    const [family] = await t.data.families.search(worker, login.phone);
    const { hasPin, children } = await t.data.signIns.options(worker, serviceId, family.id);
    expect(hasPin).toBe(true);
    const { code } = await t.data.signIns.signIn(worker, serviceId, family.id, [children[0].id]);
    expect(code).toMatch(/^\d{4}$/);
    const lagosWorker = t.actor("worker", "Lagos");
    await expect(t.data.signIns.signIn(lagosWorker, serviceId, family.id, [children[1].id])).rejects.toMatchObject(notFound);
    await expect(t.data.signIns.options(t.actor("kiosk"), serviceId, family.id)).rejects.toMatchObject(forbidden);
  });
});

describe("collecting", () => {
  it("needs the code, then a worker, and ends the code when everyone has gone", async () => {
    const admin = t.actor("campus_admin");
    const { code } = await signInAll();
    const [before] = await waiting();
    await expect(t.data.pickups.release(admin, before.checkInId, before.collectors[0].id)).rejects.toMatchObject(conflict);

    const { firstNames } = await t.data.kiosk.requestPickup(kiosk, code!);
    expect(firstNames).toHaveLength(2);
    expect((await checkIns()).every((item) => item.signedOutAt === null)).toBe(true);

    const [first, last] = await waiting();
    await t.data.pickups.release(admin, first.checkInId, first.collectors[0].id);
    expect((await t.data.kiosk.requestPickup(kiosk, code!)).firstNames).toHaveLength(1);
    await t.data.pickups.release(admin, last.checkInId, last.collectors[0].id);
    await expect(t.data.kiosk.requestPickup(kiosk, code!)).rejects.toMatchObject({ code: "invalid" });
    expect((await checkIns()).every((item) => item.releaseMethod === "code" && item.releasedByStaffId === admin.staffId)).toBe(true);
  });

  it("does not accept a code from another campus", async () => {
    const { code } = await signInAll();
    await expect(t.data.kiosk.requestPickup(t.actor("kiosk", "Lagos"), code!)).rejects.toMatchObject({ code: "invalid" });
  });

  it("does not let a collected child be signed in again", async () => {
    const { children, code } = await signInAll();
    await t.data.kiosk.requestPickup(kiosk, code!);
    for (const child of await waiting()) await t.data.pickups.release(t.actor("campus_admin"), child.checkInId, child.collectors[0].id);
    await expect(t.data.kiosk.signIn(kiosk, serviceId, login, [children[0].id])).rejects.toMatchObject(conflict);
  });
});

describe("ways around the code or the warning", () => {
  it("a worker cannot drop the code by undoing and marking again", async () => {
    const worker = t.actor("worker");
    const { children, families, guardians } = await t.rows();
    const child = children.find((item) => item.campusId === worker.campusId)!;
    const family = families.findIndex((item) => item.id === child.familyId);
    const phone = guardians.find((item) => item.familyId === child.familyId)!.phone;
    await t.data.families.setPin(t.actor("campus_admin"), families[family].id, "4821");
    await t.data.attendance.mark(worker, serviceId, child.id, "present");
    const login = { phone, pin: "4821" };
    const { code } = await t.data.kiosk.signIn(kiosk, serviceId, login, [child.id]);

    await expect(t.data.attendance.mark(worker, serviceId, child.id, null)).rejects.toMatchObject(conflict);
    await t.data.attendance.mark(t.actor("campus_admin"), serviceId, child.id, null);
    await expect(t.data.kiosk.requestPickup(kiosk, code!)).rejects.toMatchObject(conflict);
    await t.data.attendance.mark(worker, serviceId, child.id, "present");
    const [item] = await t.data.pickups.listSignedIn(worker, serviceId);
    expect(item.needsCode).toBe(true);
    await expect(t.data.pickups.release(worker, item.checkInId, item.collectors[0].id)).rejects.toMatchObject(conflict);
  });

  it("the server refuses a release until this worker has opened the current warning", async () => {
    const admin = t.actor("campus_admin");
    const { child_care_notes } = await t.rows();
    const note = child_care_notes.find((item) => item.campusId === admin.campusId && item.doNotReleaseTo)!;
    await t.data.attendance.mark(admin, serviceId, note.childId, "present");
    const [item] = await waiting();
    const release = () => t.data.pickups.release(admin, item.checkInId, item.collectors[0].id);
    const manual = { collectorId: item.collectors[0].id, otherName: "", reason: "Test" };
    await expect(release()).rejects.toMatchObject(conflict);
    await expect(t.data.pickups.releaseManually(admin, item.checkInId, manual)).rejects.toMatchObject(conflict);
    await t.data.pickups.viewWarning(t.actor("church_admin", "Ilorin"), item.checkInId);
    await expect(release()).rejects.toMatchObject(conflict);
    await t.data.pickups.viewWarning(admin, item.checkInId);
    inMinutes(1);
    await t.store.write(null, (tx) => void tx.update("child_care_notes", note.id, { doNotReleaseTo: "Changed test note" }));
    await expect(release()).rejects.toMatchObject(conflict);
    await t.data.pickups.viewWarning(admin, item.checkInId);
    await expect(release()).resolves.toBeUndefined();
  });
});

describe("a lost code", () => {
  const input = { collectorId: null, otherName: "Robin Samplechild", reason: "Lost code, checked photo ID" };

  it("is handled only by the HOD or an admin, with a reason in the audit log", async () => {
    await signInAll();
    const [child] = await waiting();
    for (const role of ["worker", "kiosk"] as Role[]) {
      await expect(t.data.pickups.releaseManually(t.actor(role), child.checkInId, input)).rejects.toMatchObject(forbidden);
    }
    const admin = t.actor("campus_admin");
    await t.data.pickups.releaseManually(admin, child.checkInId, input);
    expect((await checkIns()).find((item) => item.id === child.checkInId)).toMatchObject({
      releaseMethod: "manual",
      releaseReason: input.reason,
      collectedByName: input.otherName,
      releasedByStaffId: admin.staffId,
    });
    const log = (await t.rows()).audit_logs.at(-1)!;
    expect(log).toMatchObject({ action: "release.manual", entityId: child.checkInId });
    expect(log.detail).toContain(input.reason);
    expect(log.detail).not.toContain(input.otherName);
  });

  it("cannot be used by an admin of another campus", async () => {
    await signInAll();
    const [child] = await waiting();
    await expect(t.data.pickups.releaseManually(t.actor("campus_admin", "Lagos"), child.checkInId, input)).rejects.toMatchObject(notFound);
  });
});
