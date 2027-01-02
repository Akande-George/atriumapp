import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyRegistration } from "@/data/contracts";
import { toFamilyRegistration } from "@/features/kiosk/schemas";
import type { Actor, Id, Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
let kiosk: Actor;
let serviceId: Id;
/** From the demo table in SETUP.md. */
const login = { phone: "0800 000 0001", pin: "1200" };
const second = { phone: "0800 000 0002", pin: "1237" };
/** Someone a parent sent, who is not on the list. */
const SENT = { name: "Lee Example", phone: "0800 555 0099" };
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

describe("a family's first PIN, set by a parent", () => {
  const mine = { phone: "0800 555 0011", pin: "4826" };
  const message = "That phone number and pickup code do not match. Check them, or ask someone at the desk.";
  const mismatch = { code: "invalid", message };
  let familyId: Id;
  const familyRow = async () => (await t.rows()).families.find((item) => item.id === familyId)!;
  /** Signed in at the desk, as a family without a PIN must be. */
  const deskCode = async (service = serviceId) => {
    const worker = t.actor("worker");
    const { children } = await t.data.signIns.options(worker, service, familyId);
    return (await t.data.signIns.signIn(worker, service, familyId, children.map((child) => child.id), SENT)).code;
  };
  const setPin = (code: string, more = {}, actor = kiosk) => t.data.kiosk.setFirstPin(actor, { ...mine, code, ...more });

  beforeEach(async () => {
    const details = {
      otherName: null,
      preferredName: null,
      lastName: "Mockperson",
      dateOfBirth: "2022-01-01",
      gender: null,
      homeAddress: null,
      school: null,
      dateJoined: TODAY,
    };
    const care = {
      allergies: null,
      medicalNotes: null,
      specialNeeds: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      doNotReleaseTo: null,
    };
    const parent = { parentName: "Robin Mockperson", relationship: "Aunt", phone: mine.phone };
    const common = { ...details, classId: null, classReason: null, care, family: parent, photoConsent: null, consentGivenBy: "Robin Mockperson" };
    await t.data.children.createMany(t.actor("campus_admin"), [
      { ...common, firstName: "Zuri" },
      { ...common, firstName: "Kito", dateOfBirth: "2020-01-01" },
    ]);
    [{ id: familyId }] = await t.data.families.search(t.actor("worker"), mine.phone);
    expect((await familyRow()).pinHash).toBeNull();
  });

  it("works with their number and today's code, and then signs them in", async () => {
    await setPin(await deskCode());
    await expect(familyChildren(mine)).resolves.toHaveLength(2);
    const log = (await t.rows()).audit_logs.at(-1)!;
    expect(log).toMatchObject({ action: "family.updated", entityId: familyId, actorRole: "kiosk", detail: "First family PIN set by a parent" });
    expect(JSON.stringify(log)).not.toContain(mine.pin);
  });

  it("never replaces a PIN", async () => {
    const code = await deskCode();
    await setPin(code);
    const { pinHash } = await familyRow();
    await expect(setPin(code, { pin: "7391" })).rejects.toMatchObject(conflict);
    expect((await familyRow()).pinHash).toBe(pinHash);
  });

  it("gives one answer for a wrong number, a wrong code, and someone who may only collect", async () => {
    const code = await deskCode();
    const collector = { fullName: "Sam Example", relationship: "Uncle", phone: "0800 555 0012" };
    await t.data.families.savePickup(t.actor("campus_admin"), familyId, null, collector);
    for (const phone of [second.phone, "0800 555 9999", "12", collector.phone]) await expect(setPin(code, { phone })).rejects.toMatchObject(mismatch);
    await expect(setPin(code === "0000" ? "0001" : "0000")).rejects.toMatchObject(mismatch);
    expect((await familyRow()).pinHash).toBeNull();
  });

  it("stops guessing, and shares the limit with collecting", async () => {
    const code = await deskCode();
    for (let index = 0; index < 10; index++) await setPin(code, { phone: second.phone }).catch(() => undefined);
    await expect(setPin(code)).rejects.toMatchObject({ code: "rate_limited" });
    await expect(t.data.kiosk.requestPickup(kiosk, code)).rejects.toMatchObject({ code: "rate_limited" });
    expect((await familyRow()).pinHash).toBeNull();
  });

  it("stops guessing for one number all day, on any device, whether or not anyone has that number", async () => {
    const code = await deskCode();
    const guess = code === "0000" ? "0001" : "0000";
    const tryOn = (device: string, phone: string, typed: string) =>
      setPin(typed, { phone }, { ...kiosk, deviceId: device }).then(() => "saved", (error: Error) => error.message);
    for (let index = 0; index < 10; index++) {
      inMinutes(index * 6);
      for (const phone of [mine.phone, "0800 555 9999"]) expect(await tryOn(`session-${index}`, phone, guess)).toBe(message);
    }
    inMinutes(90);
    for (const phone of [mine.phone, "+234 800 555 0011", "0800 555 9999"]) expect(await tryOn("fresh", phone, code)).toMatch(/Too many tries today/);
    expect((await familyRow()).pinHash).toBeNull();
    await t.data.families.setPin(t.actor("worker"), familyId, mine.pin);
    await expect(familyChildren(mine)).resolves.toHaveLength(2);
  });

  it("is turned off for the day after many wrong codes in the campus, even ones typed to collect, while collecting still works", async () => {
    const code = await deskCode();
    const guess = code === "0000" ? "0001" : "0000";
    for (let index = 0; index < 60; index++) {
      inMinutes(Math.floor(index / 10) * 6);
      const guesser = { ...kiosk, deviceId: `${index % 2 ? "phone:" : ""}session-${index}` };
      await expect(t.data.kiosk.requestPickup(guesser, guess)).rejects.toMatchObject({ code: "invalid" });
    }
    inMinutes(90);
    for (const deviceId of ["fresh", "phone:fresh"]) {
      await expect(setPin(code, {}, { ...kiosk, deviceId })).rejects.toMatchObject({ code: "locked" });
      expect((await t.data.kiosk.requestPickup({ ...kiosk, deviceId }, code)).firstNames).toHaveLength(2);
    }
    expect((await familyRow()).pinHash).toBeNull();
  });

  it("needs a code from today, while a child is still here", async () => {
    const admin = t.actor("campus_admin");
    const code = await deskCode();
    t.clock.set(new Date("2027-03-11T10:00:00.000Z"));
    await expect(setPin(code)).rejects.toMatchObject(mismatch);
    inMinutes(0);
    for (const { childId } of await checkIns()) await t.data.attendance.mark(admin, serviceId, childId, null);
    await expect(setPin(code)).rejects.toMatchObject(conflict);
    await t.data.services.close(admin, serviceId);
    await expect(setPin(code)).rejects.toMatchObject(mismatch);
    expect((await familyRow()).pinHash).toBeNull();
  });

  it("refuses easy PINs, other roles and another campus's kiosk", async () => {
    const code = await deskCode();
    await expect(setPin(code, { pin: "1234" })).rejects.toMatchObject({ code: "invalid" });
    await expect(setPin(code, { pin: "12" })).rejects.toMatchObject({ code: "invalid" });
    for (const role of ["church_admin", "campus_admin", "hod", "worker"] as Role[]) {
      await expect(setPin(code, {}, t.actor(role))).rejects.toMatchObject(forbidden);
    }
    await expect(setPin(code, {}, t.actor("kiosk", "Lagos"))).rejects.toMatchObject(mismatch);
    expect((await familyRow()).pinHash).toBeNull();
  });

  it("ends the day's lock left by tries made before there was a PIN", async () => {
    for (const start of [0, 11, 22]) {
      inMinutes(start);
      for (let index = 0; index < 5; index++) await familyChildren(mine).catch(() => undefined);
    }
    await expect(familyChildren(mine)).rejects.toMatchObject({ code: "locked" });
    await setPin(await deskCode());
    await expect(familyChildren(mine)).resolves.toHaveLength(2);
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
    const { code } = await t.data.signIns.signIn(worker, serviceId, family.id, [children[0].id], SENT);
    expect(code).toMatch(/^\d{4}$/);
    const lagosWorker = t.actor("worker", "Lagos");
    await expect(t.data.signIns.signIn(lagosWorker, serviceId, family.id, [children[1].id], SENT)).rejects.toMatchObject(notFound);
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

describe("a parent's phone, with a phone number and then a pickup code", () => {
  const phoneOf = (name: string) => ({ ...kiosk, deviceId: `phone:${name}` });
  const find = (phone: string, actor = kiosk) => t.data.kiosk.familyByPhone(actor, phone);
  const signInWith = (phone: string, childIds: Id[], actor = kiosk, service = serviceId, sent: { name: string; phone: string } | null = null) =>
    t.data.kiosk.signInByPhone(actor, service, phone, childIds, sent);
  const receive = (code: string, actor = kiosk) => t.data.kiosk.requestPickup(actor, code);
  const states = async (phone = login.phone) => (await find(phone)).children.map((child) => child.state);
  const sam = { name: "Sam Example", phone: "0800 555 0022" };

  it("shows first names and what can be done, from signing in to being collected", async () => {
    const { isKnown, children } = await find(login.phone);
    expect(isKnown).toBe(true);
    expect(children).toHaveLength(2);
    for (const child of children) {
      expect(Object.keys(child).sort()).toEqual(["className", "firstName", "id", "signInTo", "state"]);
      expect(child).toMatchObject({ state: "ready", signInTo: [serviceId] });
    }
    const { code } = await signInWith(login.phone, [children[0].id]);
    expect(code).toMatch(/^\d{4}$/);
    expect(await states()).toEqual(["signed_in", "ready"]);
    const worker = t.actor("worker");
    const [before] = await waiting();
    expect(before).toMatchObject({ needsCode: true, requestedAt: null, signedInBy: { fullName: before.collectors[0].fullName, phone: "+2348000000001" } });
    // Nothing leaves without the code, even with the right person at the door.
    await expect(t.data.pickups.release(worker, before.checkInId, null, true)).rejects.toMatchObject(conflict);
    await receive(code);
    expect(await states()).toEqual(["asked", "ready"]);
    expect((await checkIns())[0].signedOutAt).toBeNull();
    // The code alone is not enough either. The worker must check the person.
    await expect(t.data.pickups.release(worker, before.checkInId, null)).rejects.toMatchObject(conflict);
    await t.data.pickups.release(worker, before.checkInId, null, true);
    expect((await checkIns())[0]).toMatchObject({ releaseMethod: "code", collectedByName: before.collectors[0].fullName });
    expect(await states()).toEqual(["collected", "ready"]);
    await expect(signInWith(login.phone, [children[0].id])).rejects.toMatchObject(conflict);
    await expect(receive(code)).rejects.toMatchObject({ code: "invalid" });
  });

  it("releases only to the person who signed in, not to a parent or anyone else on the list", async () => {
    const { children } = await find(login.phone);
    const { code } = await signInWith(login.phone, [children[0].id], kiosk, serviceId, sam);
    await receive(code);
    const worker = t.actor("worker");
    const [item] = await waiting();
    expect(item.signedInBy).toMatchObject({ fullName: "Sam Example", relationship: "Not on the list", phone: "+2348005550022" });
    // They were not added to the family's list.
    expect(item.collectors.some((person) => person.fullName === "Sam Example")).toBe(false);
    for (const person of item.collectors) {
      await expect(t.data.pickups.release(worker, item.checkInId, person.id, true)).rejects.toMatchObject({ code: "invalid" });
    }
    // A leader can still release to a parent, with a reason.
    await t.data.pickups.releaseManually(t.actor("hod"), item.checkInId, { collectorId: item.collectors[0].id, otherName: "", reason: "Called the parent" });
    expect((await checkIns())[0]).toMatchObject({ releaseMethod: "manual", collectedByName: item.collectors[0].fullName });
  });

  it("gives two people from one family their own codes, each for the children they brought", async () => {
    const { children } = await find(login.phone);
    const one = await signInWith(login.phone, [children[0].id], phoneOf("one"));
    const two = await signInWith(login.phone, [children[1].id], phoneOf("two"), serviceId, sam);
    expect(two.code).not.toBe(one.code);
    expect((await receive(two.code)).firstNames).toEqual([children[1].firstName]);
    expect(await states()).toEqual(["signed_in", "asked"]);
  });

  it("shows a code again only to the same phone, and only for a short time", async () => {
    const { children } = await find(login.phone);
    const ids = [children[0].id];
    const { code } = await signInWith(login.phone, ids, phoneOf("one"));
    // The first reply was lost.
    expect((await signInWith(login.phone, ids, phoneOf("one"))).code).toBe(code);
    // Knowing the number is not enough to be shown the code.
    await expect(signInWith(login.phone, ids, phoneOf("two"))).rejects.toMatchObject(conflict);
    await expect(signInWith(login.phone, ids, phoneOf("one"), serviceId, sam)).rejects.toMatchObject(conflict);
    inMinutes(3);
    await expect(signInWith(login.phone, ids, phoneOf("one"))).rejects.toMatchObject(conflict);
  });

  it("gives a parent a code for a child the teacher marked, but not someone who is not on the list", async () => {
    const { children } = await find(login.phone);
    await t.data.attendance.mark(t.actor("worker"), serviceId, children[0].id, "present");
    expect(await states()).toEqual(["ready", "ready"]);
    await expect(signInWith(login.phone, [children[0].id], kiosk, serviceId, sam)).rejects.toMatchObject(conflict);
    await signInWith(login.phone, [children[0].id]);
    expect((await waiting())[0]).toMatchObject({ needsCode: true, signedInBy: { phone: "+2348000000001" } });
  });

  it("does not hand on the code of someone who is not on the list when a sign-in is undone", async () => {
    const { children } = await find(login.phone);
    await signInWith(login.phone, [children[0].id], kiosk, serviceId, sam);
    const admin = t.actor("campus_admin");
    await t.data.attendance.mark(admin, serviceId, children[0].id, null);
    await t.data.attendance.mark(admin, serviceId, children[0].id, "present");
    expect((await waiting())[0].signedInBy).toBeNull();
  });

  it("asks a person who was sent for their own number, and uses the list's name when they are on it", async () => {
    const { children } = await find(login.phone);
    const ids = [children[0].id];
    await expect(signInWith(login.phone, ids, kiosk, serviceId, { ...sam, phone: login.phone })).rejects.toMatchObject({ code: "invalid" });
    await expect(signInWith(login.phone, ids, kiosk, serviceId, { ...sam, phone: "12" })).rejects.toMatchObject({ code: "invalid" });
    const admin = t.actor("campus_admin");
    const [family] = await t.data.families.search(admin, login.phone);
    const [person] = (await t.data.families.get(admin, family.id)).pickups;
    await signInWith(login.phone, ids, kiosk, serviceId, { name: "Another Name", phone: person.phone });
    expect((await waiting())[0].signedInBy).toMatchObject({ fullName: person.fullName, relationship: person.relationship });
  });

  it("lets a worker enter the code for someone without a phone, for that service only", async () => {
    const { children } = await find(login.phone);
    const { code } = await signInWith(login.phone, [children[0].id]);
    const worker = t.actor("worker");
    const evening = await t.data.services.create(t.actor("campus_admin"), { name: "Evening service", date: TODAY, startTime: "19:00" });
    await expect(t.data.pickups.enterCode(worker, evening, code)).rejects.toMatchObject({ code: "invalid" });
    await expect(t.data.pickups.enterCode(kiosk, serviceId, code)).rejects.toMatchObject(forbidden);
    await expect(t.data.pickups.enterCode(t.actor("worker", "Lagos"), serviceId, code)).rejects.toMatchObject(notFound);
    await t.data.pickups.enterCode(worker, serviceId, code);
    expect((await waiting())[0].requestedAt).not.toBeNull();
    const wrongCode = code === "0000" ? "0001" : "0000";
    for (let index = 0; index < 9; index++) {
      await expect(t.data.pickups.enterCode(worker, serviceId, wrongCode)).rejects.toMatchObject({ code: "invalid" });
    }
    await expect(t.data.pickups.enterCode(worker, serviceId, code)).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("keeps the code of a person who brought two families, when one family is deleted", async () => {
    const admin = t.actor("campus_admin");
    const [first] = await t.data.families.search(admin, login.phone);
    const [other] = await t.data.families.search(admin, second.phone);
    const shared = { fullName: "Uncle Sample", relationship: "Uncle", phone: sam.phone };
    for (const { id } of [first, other]) await t.data.families.savePickup(admin, id, null, shared);
    const { children } = await find(sam.phone);
    const { code, pickupCodeId } = await signInWith(sam.phone, children.map((child) => child.id));
    await receive(code);
    for (const item of await waiting()) await t.data.pickups.release(admin, item.checkInId, null, true);
    const owner = (await t.rows()).pickup_codes.find((item) => item.id === pickupCodeId)!.familyId;
    for (const child of (await t.rows()).children.filter((item) => item.familyId === owner)) {
      await t.data.children.deletePermanently(admin, child.id, `${child.firstName} ${child.lastName}`);
    }
    expect((await t.rows()).pickup_codes.find((item) => item.id === pickupCodeId)!.familyId).not.toBe(owner);
  });

  it("offers another service later the same day, after the first pickup", async () => {
    const admin = t.actor("campus_admin");
    const evening = await t.data.services.create(admin, { name: "Evening service", date: TODAY, startTime: "19:00" });
    const { children } = await find(login.phone);
    expect(children[0].signInTo.sort()).toEqual([serviceId, evening].sort());
    const { code } = await signInWith(login.phone, [children[0].id]);
    expect((await find(login.phone)).children[0]).toMatchObject({ state: "signed_in", signInTo: [] });
    await receive(code);
    const [item] = await waiting();
    await t.data.pickups.release(admin, item.checkInId, null, true);
    expect((await find(login.phone)).children[0]).toMatchObject({ state: "ready", signInTo: [evening] });
  });

  it("touches no other family, campus or role", async () => {
    await signInAll();
    expect(await find("0800 555 9999")).toEqual({ isKnown: false, children: [] });
    await expect(find("12")).rejects.toMatchObject({ code: "invalid" });
    const { children } = await find(login.phone);
    await expect(signInWith(second.phone, [children[0].id])).rejects.toMatchObject(notFound);
    const lagos = t.actor("kiosk", "Lagos");
    expect((await find(login.phone, lagos)).children.some((child) => children.some((item) => item.id === child.id))).toBe(false);
    await expect(signInWith(login.phone, [children[0].id], lagos)).rejects.toMatchObject(notFound);
    for (const role of ["church_admin", "campus_admin", "hod", "worker"] as Role[]) {
      const actor = t.actor(role);
      for (const attempt of [find(login.phone, actor), receive("0000", actor), signInWith(login.phone, [children[0].id], actor)]) {
        await expect(attempt).rejects.toMatchObject(forbidden);
      }
    }
  });

  it("does not sign in to a closed service", async () => {
    const { children } = await find(login.phone);
    await t.data.services.close(t.actor("campus_admin"), serviceId);
    await expect(signInWith(login.phone, [children[0].id])).rejects.toMatchObject(conflict);
    expect((await find(login.phone)).children[0].signInTo).toEqual([]);
  });

  it("stops one phone after 60 numbers, and all phones after 150 that nobody has", async () => {
    const one = { ...kiosk, deviceId: "phone:one" };
    for (let index = 0; index < 60; index++) await find(login.phone, one);
    await expect(find(login.phone, one)).rejects.toMatchObject({ code: "rate_limited" });
    for (let index = 0; index < 150; index++) await find("0800 555 9999", { ...kiosk, deviceId: `phone:${index}` });
    const fresh = { ...kiosk, deviceId: "phone:fresh" };
    await expect(find(login.phone, fresh)).rejects.toMatchObject({ code: "rate_limited" });
    inMinutes(6);
    expect((await find(login.phone, fresh)).isKnown).toBe(true);
  });
});

describe("signing out several children together", () => {
  const items = (list: Awaited<ReturnType<typeof waiting>>, identityChecked = false) =>
    list.map((item) => ({ checkInId: item.checkInId, collectorId: item.collectors[0].id, identityChecked }));
  const left = async () => (await waiting()).length;

  it("works for two families at once, each with its own collector", async () => {
    for (const who of [login, second]) await t.data.kiosk.requestPickup(kiosk, (await signInAll(who)).code!);
    const list = await waiting();
    expect(new Set(list.map((item) => item.familyId)).size).toBe(2);
    const worker = t.actor("worker");
    await t.data.pickups.releaseMany(worker, items(list));
    expect(await left()).toBe(0);
    for (const item of list) {
      const checkIn = (await checkIns()).find((row) => row.id === item.checkInId);
      expect(checkIn).toMatchObject({ collectedByName: item.collectors[0].fullName, releasedByStaffId: worker.staffId });
    }
    // A second tap after a lost reply is fine.
    await expect(t.data.pickups.releaseMany(worker, items(list))).resolves.toBeUndefined();
  });

  it("signs nobody out when one of them has a problem", async () => {
    const { code } = await signInAll();
    const { code: secondCode } = await signInAll(second);
    await t.data.kiosk.requestPickup(kiosk, code!);
    const worker = t.actor("worker");
    const before = await waiting();
    // The second family has not asked yet.
    await expect(t.data.pickups.releaseMany(worker, items(before))).rejects.toMatchObject(conflict);
    expect(await left()).toBe(before.length);
    await t.data.kiosk.requestPickup(kiosk, secondCode!);
    // Someone from another family cannot collect.
    const mixed = items(before).map((item) => ({ ...item, collectorId: before[0].collectors[0].id }));
    await expect(t.data.pickups.releaseMany(worker, mixed)).rejects.toMatchObject({ code: "invalid" });
    await expect(t.data.pickups.releaseMany(t.actor("worker", "Lagos"), items(before))).rejects.toMatchObject(notFound);
    await expect(t.data.pickups.releaseMany(kiosk, items(before))).rejects.toMatchObject(forbidden);
    expect(await left()).toBe(before.length);
  });
});

describe("children nobody has registered", () => {
  const PHONE = "0800 555 0021";
  const child = (firstName: string, more = {}) => ({ firstName, lastName: "Mockperson", gender: null, dateOfBirth: "2020-01-01", allergies: null, ...more });
  const input = (more: Partial<FamilyRegistration> = {}): FamilyRegistration => ({
    phone: PHONE,
    name: "Robin Mockperson",
    children: [child("Zuri", { allergies: "Peanuts" }), child("Kito", { dateOfBirth: "2022-01-01" })],
    family: { relationship: "Mother", parent: null, pickups: [{ fullName: "Sam Example", relationship: "Uncle", phone: "0800 555 0022" }] },
    ...more,
  });
  const send = (more: Partial<FamilyRegistration> = {}, actor = kiosk) => t.data.kiosk.registerFamily(actor, input(more));
  const save = async (more: Partial<FamilyRegistration> = {}, actor = kiosk) => {
    const result = await send(more, actor);
    if (!result.saved) throw new Error("Not saved: a child is registered already");
    return result.family;
  };
  /** Registered, signed in and asked for, as on a parent's phone. */
  const saveAndReceive = async (more: Partial<FamilyRegistration> = {}) => {
    const { children } = await save(more);
    const phone = more.phone ?? PHONE;
    const ready = children.filter((item) => item.state === "ready").map((item) => item.id);
    const { code } = await t.data.kiosk.signInByPhone(kiosk, serviceId, phone, ready);
    await t.data.kiosk.requestPickup(kiosk, code);
  };
  const desk = { code: "conflict", message: "We cannot do this here. Please ask someone at the desk to help you." };
  const count = async () => (await t.rows()).children.length;

  it("are saved as one family with the people who may collect, and are first-timers once signed in", async () => {
    expect((await save()).children).toMatchObject([
      { firstName: "Zuri", state: "ready", signInTo: [serviceId] },
      { firstName: "Kito", state: "ready", signInTo: [serviceId] },
    ]);
    // Registering is not signing in.
    expect(await checkIns()).toEqual([]);
    await saveAndReceive();
    const list = await waiting();
    expect(list.map((item) => item.name).sort()).toEqual(["Kito Mockperson", "Zuri Mockperson"]);
    for (const item of list) {
      expect(item).toMatchObject({ needsCode: true, requestedAt: expect.any(String), signedInBy: { fullName: "Robin Mockperson" } });
      expect(item.collectors).toMatchObject([
        { fullName: "Robin Mockperson", relationship: "Mother", phone: "+2348005550021", isUnchecked: true },
        { fullName: "Sam Example", relationship: "Uncle", phone: "+2348005550022", isUnchecked: true },
      ]);
    }
    const { child_attendance, consents, families, check_ins } = await t.rows();
    expect(child_attendance.filter((item) => item.serviceId === serviceId)).toMatchObject([
      { status: "present", isFirstTimer: true, source: "kiosk" },
      { status: "present", isFirstTimer: true, source: "kiosk" },
    ]);
    expect(new Set(check_ins.filter((item) => item.serviceId === serviceId).map((item) => item.familyId)).size).toBe(1);
    expect(consents.at(-1)).toMatchObject({ kind: "data", granted: true, givenBy: "Robin Mockperson" });
    expect(families.at(-1)!.pinHash).toBeNull();
    expect(await t.data.children.viewCareNotes(t.actor("worker"), list[1].childId)).toMatchObject({ allergies: "Peanuts" });
    expect((await t.data.kiosk.familyByPhone(kiosk, "0800 555 0022")).children.map((item) => item.state)).toEqual(["asked", "asked"]);
  });

  it("are marked as brought by unchecked people until a worker has released a child to them", async () => {
    await saveAndReceive();
    const worker = t.actor("worker");
    const [first, other] = await waiting();
    const release = (checked?: boolean) => t.data.pickups.release(worker, first.checkInId, null, checked);
    // The server asks for the check. Leaving it out of the request does not get round it.
    await expect(release()).rejects.toMatchObject(conflict);
    await expect(release(false)).rejects.toMatchObject(conflict);
    expect((await checkIns()).find((item) => item.id === first.checkInId)!.signedOutAt).toBeNull();
    await release(true);
    // The other child has not been released to anyone yet, so everyone is still unchecked for them.
    expect((await waiting())[0].collectors.map((person) => person.isUnchecked)).toEqual([true, true]);
    await t.data.pickups.release(worker, other.checkInId, null, true);
    // At a later service, only the person nobody has checked is still marked.
    const admin = t.actor("campus_admin");
    const evening = await t.data.services.create(admin, { name: "Evening service", date: TODAY, startTime: "19:00" });
    await t.data.attendance.mark(admin, evening, first.childId, "present");
    const [again] = await t.data.pickups.listSignedIn(worker, evening);
    expect(again.collectors.map((person) => person.isUnchecked)).toEqual([false, true]);
    // People added by staff never are.
    await signInAll();
    expect((await waiting()).at(-1)!.collectors.some((person) => person.isUnchecked)).toBe(false);
  });

  it("take other people who may collect from a mother or father only", () => {
    const answers = { phone: PHONE, isKnown: false, name: "Robin", relationship: "", parentName: "", parentPhone: "", consent: true };
    const pickups = input().family!.pickups;
    const added = (relation: "Mother" | "Father" | "Guardian" | "pickup") =>
      toFamilyRegistration({ ...answers, relation, children: input().children, pickups }).family!.pickups.length;
    expect([added("Mother"), added("Father"), added("Guardian"), added("pickup")]).toEqual([1, 1, 0, 0]);
  });

  it("stay unchecked after a manual release to someone who is not on the list", async () => {
    await saveAndReceive({ phone: login.phone });
    const admin = t.actor("campus_admin");
    const item = (await waiting()).find((row) => row.name === "Zuri Mockperson")!;
    await t.data.pickups.releaseManually(admin, item.checkInId, { collectorId: null, otherName: "Pat Example", reason: "Aunt, parent called" });
    const evening = await t.data.services.create(admin, { name: "Evening service", date: TODAY, startTime: "19:00" });
    await t.data.attendance.mark(admin, evening, item.childId, "present");
    const [again] = await t.data.pickups.listSignedIn(admin, evening);
    expect(again.collectors.every((person) => person.isUnchecked)).toBe(true);
  });

  it("can be collected by someone the parent sent, who gives the parent's number", async () => {
    const parent = { name: "Robin Mockperson", phone: "0800 555 0023" };
    const family = { relationship: "Driver", parent, pickups: [] };
    await saveAndReceive({ name: "Sam Example", family });
    const [item] = await waiting();
    expect(item.collectors).toMatchObject([
      { fullName: "Robin Mockperson", relationship: "Parent", phone: "+2348005550023" },
      { fullName: "Sam Example", relationship: "Driver", phone: "+2348005550021", isUnchecked: true },
    ]);
    expect((await t.rows()).consents.at(-1)!.givenBy).toBe("Sam Example, for Robin Mockperson");
  });

  it("cannot be used to reach a family that is here already", async () => {
    const before = await count();
    const [sample] = (await t.rows()).children.filter((item) => item.campusId === kiosk.campusId);
    // Another birthday or other capitals do not make it another child.
    const again = child(` ${sample.firstName.toUpperCase()} `, { lastName: sample.lastName, dateOfBirth: "2019-05-05" });
    await expect(save({ children: [again] })).rejects.toMatchObject({ code: "conflict", message: expect.stringContaining("another date of birth") });
    const sent = { relationship: "Aunt", parent: { name: "Someone", phone: login.phone }, pickups: [] };
    await expect(save({ family: sent })).rejects.toMatchObject(desk);
    await expect(save({ family: { ...sent, parent: { name: "Someone", phone: PHONE } } })).rejects.toMatchObject({ code: "invalid" });
    await expect(save({ family: null })).rejects.toMatchObject(desk);
    expect(await count()).toBe(before);
  });

  it("join the family when the number is known, but no person does", async () => {
    const people = async () => {
      const { guardians, authorised_pickups } = await t.rows();
      return guardians.length + authorised_pickups.length;
    };
    const before = await people();
    await saveAndReceive({ phone: login.phone });
    expect(await people()).toBe(before);
    const item = (await waiting()).find((row) => row.name === "Zuri Mockperson")!;
    // The number may be known, but nobody has checked that these children belong to it.
    expect(item.collectors.every((person) => person.isUnchecked)).toBe(true);
    await expect(t.data.pickups.release(t.actor("worker"), item.checkInId, null)).rejects.toMatchObject(conflict);
    const [family] = await t.data.families.search(t.actor("worker"), login.phone);
    expect(family.childNames).toHaveLength(4);
  });

  describe("whose other parent registered them", () => {
    const FATHER = "0800 555 0041";
    const father = { phone: FATHER, name: "Kim Mockperson", family: { relationship: "Father", parent: null, pickups: [] } };
    const guardians = async () => (await t.rows()).guardians.filter((item) => item.phone === "+2348005550041");

    it("are not saved again, and the parent joins with the first parent's number", async () => {
      await save();
      const before = await count();
      const form = { ...father, children: [child(" ZURI "), child("Nia")] };
      expect(await send(form)).toEqual({ saved: false, childNames: [" ZURI  Mockperson"] });
      expect(await count()).toBe(before);
      expect(await guardians()).toEqual([]);

      const { children } = await save({ ...form, joinPhone: PHONE });
      expect(children.map((item) => item.firstName)).toEqual(["Zuri", "Kito", "Nia"]);
      expect(await count()).toBe(before + 1);
      expect(await guardians()).toMatchObject([{ fullName: "Kim Mockperson", relationship: "Father", isPrimary: false }]);
      // The reply was lost, so it is sent again.
      await save({ ...form, joinPhone: PHONE });
      expect(await guardians()).toHaveLength(1);
      expect(await count()).toBe(before + 1);
      expect((await t.rows()).audit_logs.some((item) => item.detail === "Parent joined while registering a child")).toBe(true);
    });

    it("leave the parent unchecked at pickup, and add nobody else", async () => {
      await save();
      await save({ ...father, family: { ...father.family, pickups: [{ fullName: "Lee Example", relationship: "Uncle", phone: "0800 555 0099" }] }, joinPhone: PHONE });
      const { code } = await t.data.kiosk.signInByPhone(kiosk, serviceId, FATHER, (await t.data.kiosk.familyByPhone(kiosk, FATHER)).children.map((item) => item.id));
      await t.data.kiosk.requestPickup(kiosk, code);
      const [item] = await waiting();
      expect(item.collectors.find((person) => person.fullName === "Kim Mockperson")).toMatchObject({ isUnchecked: true });
      expect(item.collectors.some((person) => person.fullName === "Lee Example")).toBe(false);
    });

    it("stay closed after five wrong numbers, even to the right one", async () => {
      await save();
      // Someone who may only collect is not a parent, so their number does not open the family.
      for (const joinPhone of ["0800 555 0022", "0800 555 0092", "0800 555 0093", "0800 555 0094", "0800 555 0095"]) {
        await expect(save({ ...father, joinPhone })).rejects.toMatchObject({ code: "invalid" });
      }
      await expect(save({ ...father, joinPhone: PHONE }, { ...kiosk, deviceId: "fresh" })).rejects.toMatchObject(desk);
      expect(await guardians()).toEqual([]);
    });

    it("are left to the desk when there is someone they must not go home with, or a sent person asks", async () => {
      await save();
      const sent = { relationship: "Driver", parent: { name: "Someone", phone: "0800 555 0043" }, pickups: [] };
      await expect(save({ ...father, family: sent, joinPhone: PHONE })).rejects.toMatchObject(desk);
      const { children, child_care_notes } = await t.rows();
      const note = child_care_notes.find((item) => item.childId === children.at(-1)!.id)!;
      await t.store.write(null, (tx) => void tx.update("child_care_notes", note.id, { doNotReleaseTo: "Kim" }));
      await expect(save({ ...father, joinPhone: PHONE })).rejects.toMatchObject(desk);
      expect(await guardians()).toEqual([]);
    });

    it("can be joined by a parent who has another family here", async () => {
      await save();
      const found = (await t.rows()).guardians.find((item) => item.phone === "+2348000000001")!;
      const known = { phone: login.phone, name: "Typed Differently", family: null, children: [child("Zuri")] };
      expect(await send(known)).toMatchObject({ saved: false });
      expect((await save({ ...known, joinPhone: PHONE })).children).toHaveLength(4);
      expect((await t.rows()).guardians.at(-1)).toMatchObject({ fullName: found.fullName, relationship: found.relationship });
      // With two families, a new child could belong to either.
      await expect(save({ ...known, children: [child("Nia")] })).rejects.toMatchObject(desk);
    });
  });

  it("can be registered from the link when no service is open, with limits of its own", async () => {
    await t.data.services.close(t.actor("campus_admin"), serviceId);
    const link = { ...kiosk, deviceId: "phone:link:203.0.113.7" };
    const { children } = await save({}, link);
    expect(children).toHaveLength(2);
    expect(children.every((item) => item.signInTo.length === 0)).toBe(true);
    // Guessing numbers on the link does not stop phones at the door.
    for (let index = 0; index < 150; index++) {
      await t.data.kiosk.familyByPhone({ ...link, deviceId: `phone:link:${index}` }, `0800 666 ${String(index).padStart(4, "0")}`);
    }
    await expect(t.data.kiosk.familyByPhone({ ...link, deviceId: "phone:link:new" }, PHONE)).rejects.toMatchObject({ code: "rate_limited" });
    expect((await t.data.kiosk.familyByPhone({ ...kiosk, deviceId: "phone:door" }, PHONE)).isKnown).toBe(true);
  });

  it("are saved once when the form is sent twice", async () => {
    await save();
    const before = await count();
    expect((await save()).children).toHaveLength(2);
    expect(await count()).toBe(before);
  });

  it("are not saved at all when one of them has a problem", async () => {
    const before = await count();
    await expect(save({ children: [child("Zuri"), child("Kito", { dateOfBirth: "1990-01-01" })] })).rejects.toMatchObject({ code: "invalid" });
    await expect(save({ children: [child("Zuri"), child("zuri")] })).rejects.toMatchObject({ code: "invalid" });
    await expect(save({ phone: "12" })).rejects.toMatchObject({ code: "invalid" });
    await expect(save({ family: { ...input().family!, pickups: [{ fullName: "Sam", relationship: "Uncle", phone: "1" }] } })).rejects.toMatchObject({
      code: "invalid",
    });
    expect(await count()).toBe(before);
  });

  it("count every form sent, also one with a mistake, before looking anyone up", async () => {
    const [sample] = (await t.rows()).children.filter((item) => item.campusId === kiosk.campusId);
    const here = child(sample.firstName, { lastName: sample.lastName, dateOfBirth: "1990-01-01" });
    // The mistake is named first, so the answer does not show that this child is registered.
    for (let index = 0; index < 10; index++) await expect(save({ children: [here] })).rejects.toMatchObject({ code: "invalid" });
    await expect(save()).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("need a kiosk and a service open today, and a limited number of forms", async () => {
    for (const role of ["church_admin", "campus_admin", "hod", "worker"] as Role[]) {
      await expect(save({}, t.actor(role))).rejects.toMatchObject(forbidden);
    }
    // Nothing is open in Lagos.
    await expect(save({}, t.actor("kiosk", "Lagos"))).rejects.toMatchObject(conflict);
    for (let index = 0; index < 10; index++) await save({ family: null }).catch(() => undefined);
    await expect(save()).rejects.toMatchObject({ code: "rate_limited" });
    await t.data.services.close(t.actor("campus_admin"), serviceId);
    await expect(save({}, { ...kiosk, deviceId: "fresh" })).rejects.toMatchObject(conflict);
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

describe("children who went home before the pickup was recorded", () => {
  const reason = "Went home before the pickup was recorded";
  const signOut = (ids: Id[], actor = t.actor("hod")) => t.data.pickups.signOutGoneHome(actor, ids, reason);
  const ids = async () => (await waiting()).map((item) => item.checkInId);

  it("can all be signed out together by a leader, even with an old pickup code, and each is logged", async () => {
    await signInAll();
    await signInAll(second);
    const list = await waiting();
    expect(list.every((item) => item.needsCode && !item.requestedAt)).toBe(true);
    await signOut(list.map((item) => item.checkInId));
    expect(await ids()).toEqual([]);
    for (const row of await checkIns()) {
      expect(row).toMatchObject({ releaseMethod: "manual", releaseReason: reason, collectedByName: "Not recorded" });
    }
    const logged = (await t.rows()).audit_logs.filter((item) => item.action === "release.manual").map((item) => item.entityId);
    expect(logged.sort()).toEqual(list.map((item) => item.checkInId).sort());
    // Nobody is left, so the service can be closed.
    await expect(t.data.services.close(t.actor("campus_admin"), serviceId)).resolves.toBeUndefined();
  });

  it("does not change a child who was collected meanwhile", async () => {
    const { code } = await signInAll();
    await t.data.kiosk.requestPickup(kiosk, code!);
    const [first, other] = await waiting();
    await t.data.pickups.release(t.actor("worker"), first.checkInId, first.collectors[0].id);
    await signOut([first.checkInId, other.checkInId]);
    expect((await checkIns()).find((item) => item.id === first.checkInId)).toMatchObject({ collectedByName: first.collectors[0].fullName });
    expect(await ids()).toEqual([]);
  });

  it("is refused to workers, kiosks and other campuses, and without a reason", async () => {
    await signInAll();
    const all = await ids();
    for (const role of ["worker", "kiosk"] as Role[]) await expect(signOut(all, t.actor(role))).rejects.toMatchObject(forbidden);
    await expect(signOut(all, t.actor("campus_admin", "Lagos"))).rejects.toMatchObject(notFound);
    await expect(t.data.pickups.signOutGoneHome(t.actor("hod"), all, " ")).rejects.toMatchObject({ code: "invalid" });
    expect(await ids()).toEqual(all);
  });

  it("needs each pickup warning to be read first, or nobody is signed out", async () => {
    await signInAll();
    const list = await waiting();
    const admin = t.actor("campus_admin");
    const care = await t.data.children.viewCareNotes(admin, list[0].childId);
    const { id, firstName, lastName, otherName, preferredName, gender, dateOfBirth, homeAddress, school, dateJoined } = (await t.rows()).children.find(
      (item) => item.id === list[0].childId,
    )!;
    const details = { firstName, lastName, otherName, preferredName, gender, dateOfBirth, homeAddress, school, dateJoined };
    await t.data.children.update(admin, id, details, { ...care, doNotReleaseTo: "Someone made up" });
    const all = list.map((item) => item.checkInId);
    await expect(signOut(all, admin)).rejects.toMatchObject(conflict);
    expect(await ids()).toHaveLength(all.length);
    await t.data.pickups.viewWarning(admin, list[0].checkInId);
    await signOut(all, admin);
    expect(await ids()).toEqual([]);
  });
});
