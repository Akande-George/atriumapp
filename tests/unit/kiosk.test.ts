import { beforeEach, describe, expect, it } from "vitest";
import type { PickupRegistration } from "@/data/contracts";
import { toPickupRegistration } from "@/features/kiosk/schemas";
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
    return (await t.data.signIns.signIn(worker, service, familyId, children.map((child) => child.id))).code!;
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

describe("collecting with a phone number", () => {
  const ask = (phone: string, actor = kiosk) => t.data.kiosk.requestPickupByPhone(actor, phone);
  const asked = async () => (await checkIns()).filter((item) => item.pickupRequestedAt).length;

  it("tells the teacher, says no names, and still needs a worker to release each child", async () => {
    await signInAll();
    expect(await ask(login.phone)).toEqual({ status: "asked" });
    expect(await asked()).toBe(2);
    expect((await checkIns()).every((item) => item.signedOutAt === null)).toBe(true);
    const admin = t.actor("campus_admin");
    const [child] = await waiting();
    await t.data.pickups.release(admin, child.checkInId, child.collectors[0].id);
    // A code was given out, but it is not what was used.
    expect((await checkIns()).find((item) => item.id === child.checkInId)).toMatchObject({ releaseMethod: "register" });
  });

  it("works for someone on the pickup list, and for children a teacher marked by hand", async () => {
    const admin = t.actor("campus_admin");
    const [family] = await t.data.families.search(admin, login.phone);
    const { children, pickups } = await t.data.families.get(admin, family.id);
    await t.data.attendance.mark(admin, serviceId, children[0].id, "present");
    expect(await ask(pickups[0].phone)).toEqual({ status: "asked" });
    expect(await asked()).toBe(1);
  });

  it("touches no other family or campus, and tells a known number from a new one", async () => {
    await signInAll();
    expect(await ask(second.phone)).toEqual({ status: "not_signed_in" });
    expect(await ask("0800 555 9999")).toEqual({ status: "unknown" });
    await expect(ask("12")).rejects.toMatchObject({ code: "invalid" });
    await ask(login.phone, t.actor("kiosk", "Lagos"));
    expect(await asked()).toBe(0);
    for (const role of ["church_admin", "campus_admin", "hod", "worker"] as Role[]) {
      await expect(ask(login.phone, t.actor(role))).rejects.toMatchObject(forbidden);
    }
  });

  it("stops searching for known numbers on phones, without stopping the kiosk", async () => {
    await signInAll();
    for (let index = 0; index < 60; index++) await ask("0800 555 9999", { ...kiosk, deviceId: `phone:${index}` });
    await expect(ask(login.phone, { ...kiosk, deviceId: "phone:fresh" })).rejects.toMatchObject({ code: "rate_limited" });
    expect(await ask(login.phone)).toEqual({ status: "asked" });
  });
});

describe("children nobody has registered, at pickup", () => {
  const PHONE = "0800 555 0021";
  const child = (firstName: string, more = {}) => ({ firstName, lastName: "Mockperson", gender: null, dateOfBirth: "2020-01-01", allergies: null, ...more });
  const input = (more: Partial<PickupRegistration> = {}): PickupRegistration => ({
    phone: PHONE,
    name: "Robin Mockperson",
    children: [child("Zuri", { allergies: "Peanuts" }), child("Kito", { dateOfBirth: "2022-01-01" })],
    family: { relationship: "Mother", parent: null, pickups: [{ fullName: "Sam Example", relationship: "Uncle", phone: "0800 555 0022" }] },
    ...more,
  });
  const save = (more: Partial<PickupRegistration> = {}, actor = kiosk) => t.data.kiosk.registerForPickup(actor, serviceId, input(more));
  const desk = { code: "conflict", message: "We cannot do this here. Please ask someone at the desk to help you." };
  const count = async () => (await t.rows()).children.length;

  it("are saved as one family, signed in as first-timers and asked for, with the people who may collect", async () => {
    await save();
    const list = await waiting();
    expect(list.map((item) => item.name).sort()).toEqual(["Kito Mockperson", "Zuri Mockperson"]);
    for (const item of list) {
      expect(item).toMatchObject({ needsCode: false, requestedAt: expect.any(String) });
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
    expect(await t.data.kiosk.requestPickupByPhone(kiosk, "0800 555 0022")).toEqual({ status: "asked" });
  });

  it("are marked as brought by unchecked people until a worker has released a child to them", async () => {
    await save();
    const worker = t.actor("worker");
    const [first, other] = await waiting();
    const release = (checked?: boolean) => t.data.pickups.release(worker, first.checkInId, first.collectors[0].id, checked);
    // The server asks for the check. Leaving it out of the request does not get round it.
    await expect(release()).rejects.toMatchObject(conflict);
    await expect(release(false)).rejects.toMatchObject(conflict);
    expect((await checkIns()).find((item) => item.id === first.checkInId)!.signedOutAt).toBeNull();
    await release(true);
    // The other child has not been released to anyone yet, so everyone is still unchecked for them.
    expect((await waiting())[0].collectors.map((person) => person.isUnchecked)).toEqual([true, true]);
    await t.data.pickups.release(worker, other.checkInId, other.collectors[0].id, true);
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
    const answers = { serviceId, phone: PHONE, isKnown: false, name: "Robin", relationship: "", parentName: "", parentPhone: "", consent: true };
    const pickups = input().family!.pickups;
    const added = (relation: "Mother" | "Father" | "Guardian" | "pickup") =>
      toPickupRegistration({ ...answers, relation, children: input().children, pickups }).family!.pickups.length;
    expect([added("Mother"), added("Father"), added("Guardian"), added("pickup")]).toEqual([1, 1, 0, 0]);
  });

  it("stay unchecked after a manual release to someone who is not on the list", async () => {
    await save({ phone: login.phone });
    const admin = t.actor("campus_admin");
    const [item] = await waiting();
    await t.data.pickups.releaseManually(admin, item.checkInId, { collectorId: null, otherName: "Pat Example", reason: "Aunt, parent called" });
    const evening = await t.data.services.create(admin, { name: "Evening service", date: TODAY, startTime: "19:00" });
    await t.data.attendance.mark(admin, evening, item.childId, "present");
    const [again] = await t.data.pickups.listSignedIn(admin, evening);
    expect(again.collectors.every((person) => person.isUnchecked)).toBe(true);
  });

  it("can be collected by someone the parent sent, who gives the parent's number", async () => {
    const parent = { name: "Robin Mockperson", phone: "0800 555 0023" };
    const family = { relationship: "Driver", parent, pickups: [] };
    await save({ name: "Sam Example", family });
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
    await expect(save({ children: [again] })).rejects.toMatchObject(desk);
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
    await save({ phone: login.phone });
    expect(await people()).toBe(before);
    const [item] = await waiting();
    // The number may be known, but nobody has checked that these children belong to it.
    expect(item).toMatchObject({ askedByPhone: true });
    expect(item.collectors.every((person) => person.isUnchecked)).toBe(true);
    await expect(t.data.pickups.release(t.actor("worker"), item.checkInId, item.collectors[0].id)).rejects.toMatchObject(conflict);
    const [family] = await t.data.families.search(t.actor("worker"), login.phone);
    expect(family.childNames).toHaveLength(4);
  });

  it("are saved once when the form is sent twice", async () => {
    await save();
    const before = await count();
    await expect(save()).resolves.toBeUndefined();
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
    await expect(save({}, t.actor("kiosk", "Lagos"))).rejects.toMatchObject(notFound);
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
