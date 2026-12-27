import "server-only";
import { randomInt } from "node:crypto";
import type { FamilyLogin, KioskChild, KioskRepository, KioskService, SignInRepository } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, campusOf } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import { hashPin, verifyPin } from "@/lib/pin";
import type { Actor, AttendanceSource, Child, Family, Id, PickupCode, Service } from "@/types";
import { campusRow, canSeeChild, childName, findFamily, todayAt } from "./access";
import { signIn } from "./attendance";
import { savePin } from "./families";
import { addTry, dailyFamilyKey, dailyLoginKey, PHONE_DEVICE, triesUsed } from "./limits";
import { findService } from "./services";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

const PIN_TRIES = 5;
const LOCK_MINUTES = 10;
/** After this many wrong PINs in a day, only staff can help. Short locks alone would let someone keep guessing. */
const PIN_TRIES_PER_DAY = 15;
const DAY_MINUTES = 24 * 60;
/** Wrong pickup codes for one phone number when setting a first PIN. The short limits alone would let someone guess all service long. */
const FIRST_PIN_TRIES_PER_DAY = 10;
/**
 * Wrong pickup codes in a campus in a day, from every screen and phone, collecting included. A code found by guessing there could
 * otherwise be used to set a PIN. Reaching it stops only first PINs, never collecting.
 */
const WRONG_CODES_BEFORE_NO_FIRST_PIN = 60;
const wrongCodesDayKey = (campusId: Id) => `code-day:${campusId}`;
const DEVICE_WINDOW_MINUTES = 5;
/** Finding a family and then signing in uses two, so this is 30 families. */
const LOGINS_PER_DEVICE = 60;
/** For all parents' phones in a campus together, because scanning again makes a phone look like a new device. */
const WRONG_LOGINS_ALL_PHONES = 60;
const WRONG_CODES_PER_DEVICE = 10;
/** Also counted for the whole campus, so starting a new kiosk session does not start the count again. */
const WRONG_CODES_PER_CAMPUS = 40;
/** Phones are counted apart from the kiosk, so someone guessing on a phone cannot stop pickup at the kiosk. */
const WRONG_CODES_ALL_PHONES = 20;
/** A lost reply can be asked for again within this time. After that, a code cannot be shown a second time. */
const REPEAT_WINDOW_MS = 2 * 60_000;

const wrongLogin = () => new AppError("invalid", "That phone number and PIN do not match. Try again, or ask someone at the desk.");
const lockedLogin = () => new AppError("locked", "Too many tries. Wait 10 minutes, or ask someone at the desk.");
const lockedForToday = () => new AppError("locked", "Too many tries today. Ask someone at the desk to help you.");
const deviceLimit = () => new AppError("rate_limited", "Too many tries on this screen. Wait 5 minutes, or ask someone at the desk.");

const phonesLimit = () => new AppError("rate_limited", "Too many wrong tries on phones just now. Use the screen at the door, or ask someone at the desk.");

/** Compared when a phone number is unknown, so both kinds of wrong answer take the same time. */
const NO_PIN = hashPin("none");

function listOpenServices(rows: Rows, campusId: Id, now: Date): KioskService[] {
  const today = todayAt(rows, campusId, now);
  return rows.services
    .filter((item) => item.campusId === campusId && item.status === "open" && item.date <= today)
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    .map(({ id, name, startTime, date }) => ({ id, name, startTime, canSignIn: date === today }));
}

function stateOf(rows: Rows, serviceId: Id, childId: Id): KioskChild["state"] {
  const checkIn = rows.check_ins.find((item) => item.serviceId === serviceId && item.childId === childId);
  if (!checkIn) return "ready";
  return checkIn.signedOutAt ? "collected" : "signed_in";
}

const className = (rows: Rows, child: Child) => rows.classes.find((item) => item.id === child.classId)?.name ?? "";
const kioskChild = (rows: Rows, serviceId: Id, child: Child): KioskChild => ({
  id: child.id,
  firstName: child.preferredName ?? child.firstName,
  className: className(rows, child),
  state: stateOf(rows, serviceId, child.id),
});
const activeChildren = (rows: Rows, familyId: Id) => rows.children.filter((child) => child.familyId === familyId && child.status === "active");

function serviceForSignIn(tx: Transaction, actor: Actor, serviceId: Id): Service {
  const service = findService(tx.rows, actor, serviceId);
  if (service.status !== "open" || service.date !== todayAt(tx.rows, service.campusId, tx.now)) {
    throw new AppError("conflict", "Sign-in is not open for this service.");
  }
  return service;
}

/** Codes are never shared by two families in the campus while either is open. */
function newCode(rows: Rows, service: Service): string {
  const taken = new Set(
    rows.pickup_codes
      .filter((item) => item.serviceId === service.id || (item.campusId === service.campusId && item.status === "open"))
      .map((item) => item.code),
  );
  for (;;) {
    const code = String(randomInt(10_000)).padStart(4, "0");
    if (!taken.has(code)) return code;
  }
}

/** One code covers the whole family for a service, including a child a teacher marked by hand. */
function signInFamily(tx: Transaction, service: Service, familyId: Id, children: Child[], source: AttendanceSource): { code: string | null; pickupCodeId: Id } {
  const { rows } = tx;
  const states = children.map((child) => stateOf(rows, service.id, child.id));
  if (states.includes("collected")) throw new AppError("conflict", "A child you chose has already been collected from this service.");
  const code = rows.pickup_codes.find((item) => item.serviceId === service.id && item.familyId === familyId);
  const isOpen = code?.status === "open";
  const alreadyShown = isOpen && tx.now.getTime() - Date.parse(code.updatedAt) > REPEAT_WINDOW_MS;
  if (alreadyShown && states.every((state) => state === "signed_in")) {
    throw new AppError("conflict", "These children are already signed in. If you have lost your code, ask the HOD.");
  }

  const current = isOpen
    ? code
    : code
      ? tx.update("pickup_codes", code.id, { code: newCode(rows, service), status: "open" })
      : tx.insert("pickup_codes", { campusId: service.campusId, serviceId: service.id, familyId, code: newCode(rows, service), status: "open" });
  for (const child of children) signIn(tx, service, child, source, current.id);
  for (const checkIn of rows.check_ins) {
    if (checkIn.serviceId === service.id && checkIn.familyId === familyId && !checkIn.signedOutAt && !checkIn.pickupCodeId) {
      tx.update("check_ins", checkIn.id, { pickupCodeId: current.id });
    }
  }
  return { code: alreadyShown ? null : current.code, pickupCodeId: current.id };
}

function chosenFrom(children: Child[], childIds: Id[]): Child[] {
  const chosen = children.filter((child) => childIds.includes(child.id));
  if (chosen.length === 0 || chosen.length !== new Set(childIds).size) throw notFoundError();
  return chosen;
}

/**
 * Returns the problem instead of throwing it. A throw would undo the change, and the count of wrong tries with it.
 */
function checkLogin(tx: Transaction, actor: Actor, campusId: Id, { phone: typed, pin }: FamilyLogin): Family | AppError {
  const { rows } = tx;
  if (addTry(tx, `login:${actor.deviceId}`, DEVICE_WINDOW_MINUTES) > LOGINS_PER_DEVICE) return deviceLimit();
  const isPhone = actor.deviceId.startsWith(PHONE_DEVICE);
  const phonesKey = `login-phones:${campusId}`;
  if (isPhone && triesUsed(rows, phonesKey, tx.now) >= WRONG_LOGINS_ALL_PHONES) return phonesLimit();
  const countForPhones = () => isPhone && addTry(tx, phonesKey, DEVICE_WINDOW_MINUTES);
  const now = tx.now.toISOString();
  const phone = normalisePhone(typed, campusRow(rows, campusId).phoneCountryCode);
  const typedNumber = phone ?? typed.replace(/\D/g, "");
  const dayKey = dailyLoginKey(campusId, typedNumber);
  if (triesUsed(rows, dayKey, tx.now) >= PIN_TRIES_PER_DAY) return lockedForToday();
  // Someone who may collect the children may also bring them, with the same family PIN. A parent's own family comes first.
  const familiesOf = (people: { familyId: Id; phone: string }[]) =>
    rows.families.filter((family) => family.campusId === campusId && people.some((item) => item.familyId === family.id && item.phone === phone));
  const known = [...new Set([...familiesOf(rows.guardians), ...familiesOf(rows.authorised_pickups)])];
  const families = known.filter((family) => triesUsed(rows, dailyFamilyKey(family.id), tx.now) < PIN_TRIES_PER_DAY);
  if (known.length > 0 && families.length === 0) return lockedForToday();
  if (families.length === 0) {
    const key = `phone:${campusId}:${typedNumber}`;
    verifyPin(pin, NO_PIN);
    if (triesUsed(rows, key, tx.now) >= PIN_TRIES) return lockedLogin();
    countForPhones();
    addTry(tx, dayKey, DAY_MINUTES);
    return addTry(tx, key, LOCK_MINUTES) >= PIN_TRIES ? lockedLogin() : wrongLogin();
  }

  const unlocked = families.filter((family) => !family.pinLockedUntil || family.pinLockedUntil <= now);
  const match = unlocked.find((family) => verifyPin(pin, family.pinHash ?? NO_PIN) && family.pinHash);
  if (match) {
    if (match.pinFailedCount > 0 || match.pinLockedUntil) tx.update("families", match.id, { pinFailedCount: 0, pinLockedUntil: null });
    return match;
  }
  if (unlocked.length > 0) addTry(tx, dayKey, DAY_MINUTES);
  countForPhones();
  let locked = families.length - unlocked.length;
  for (const family of unlocked) {
    addTry(tx, dailyFamilyKey(family.id), DAY_MINUTES);
    const failed = family.pinFailedCount + 1;
    const lock = failed >= PIN_TRIES;
    if (lock) locked += 1;
    tx.update("families", family.id, {
      pinFailedCount: lock ? 0 : failed,
      pinLockedUntil: lock ? new Date(tx.now.getTime() + LOCK_MINUTES * 60_000).toISOString() : null,
    });
  }
  return locked === families.length ? lockedLogin() : wrongLogin();
}

/** Finds an open pickup code. Every wrong one counts towards the limits, so nobody can guess. The problem is returned, as above. */
function checkCode(tx: Transaction, actor: Actor, campusId: Id, code: string, wrongCode: string, fits: (found: PickupCode) => boolean = () => true) {
  const { rows } = tx;
  const key = `code:${actor.deviceId}`;
  const isPhone = actor.deviceId.startsWith(PHONE_DEVICE);
  const campusKey = isPhone ? `code-phones:${campusId}` : `code:${campusId}`;
  const campusLimit = isPhone ? WRONG_CODES_ALL_PHONES : WRONG_CODES_PER_CAMPUS;
  if (triesUsed(rows, key, tx.now) >= WRONG_CODES_PER_DEVICE || triesUsed(rows, campusKey, tx.now) >= campusLimit) {
    return isPhone ? phonesLimit() : deviceLimit();
  }
  const found = rows.pickup_codes.find((item) => item.campusId === campusId && item.code === code && item.status === "open");
  if (found && fits(found)) return found;
  addTry(tx, key, DEVICE_WINDOW_MINUTES);
  addTry(tx, campusKey, DEVICE_WINDOW_MINUTES);
  addTry(tx, wrongCodesDayKey(campusId), DAY_MINUTES);
  return new AppError("invalid", wrongCode);
}

export function createKioskRepository(store: DataStore): KioskRepository {
  /** Saves counts of wrong tries first, then reports the problem. */
  async function attempt<Result>(actor: Actor, run: (tx: Transaction, campusId: Id) => Result | AppError): Promise<Result> {
    assertCan(actor, "kiosk.use");
    const campusId = campusOf(actor);
    const result = await store.write(actor.staffId, (tx) => {
      const outcome = run(tx, campusId);
      return outcome instanceof AppError ? { problem: { code: outcome.code, message: outcome.message } } : { value: outcome };
    });
    if ("problem" in result && result.problem) throw new AppError(result.problem.code, result.problem.message);
    return (result as { value: Result }).value;
  }

  return {
    async openServices(actor) {
      assertCan(actor, "kiosk.use");
      const campusId = campusOf(actor);
      return store.read((rows) => listOpenServices(rows, campusId, store.now()));
    },

    findChildren: async (actor, serviceId, login) =>
      attempt(actor, (tx, campusId) => {
        const service = serviceForSignIn(tx, actor, serviceId);
        const family = checkLogin(tx, actor, campusId, login);
        if (family instanceof AppError) return family;
        return activeChildren(tx.rows, family.id).map((child) => kioskChild(tx.rows, service.id, child));
      }),

    signIn: async (actor, serviceId, login, childIds) =>
      attempt(actor, (tx, campusId) => {
        const service = serviceForSignIn(tx, actor, serviceId);
        const family = checkLogin(tx, actor, campusId, login);
        if (family instanceof AppError) return family;
        return signInFamily(tx, service, family.id, chosenFrom(activeChildren(tx.rows, family.id), childIds), "kiosk");
      }),

    requestPickup: async (actor, code) =>
      attempt(actor, (tx, campusId) => {
        const { rows } = tx;
        const found = checkCode(tx, actor, campusId, code, "That code is not right. Check it, or ask someone at the desk.");
        if (found instanceof AppError) return found;
        const waiting = rows.check_ins.filter((item) => item.pickupCodeId === found.id && !item.signedOutAt);
        if (waiting.length === 0) return new AppError("conflict", "None of your children are signed in. Please ask someone at the desk.");
        for (const checkIn of waiting) {
          if (!checkIn.pickupRequestedAt) tx.update("check_ins", checkIn.id, { pickupRequestedAt: tx.now.toISOString() });
        }
        const firstName = (childId: Id) => {
          const child = rows.children.find((item) => item.id === childId);
          return child?.preferredName ?? child?.firstName ?? "";
        };
        return { firstNames: waiting.map((item) => firstName(item.childId)) };
      }),

    setFirstPin: async (actor, { phone: typed, code, pin }) =>
      attempt(actor, (tx, campusId) => {
        const { rows } = tx;
        const phone = normalisePhone(typed, campusRow(rows, campusId).phoneCountryCode);
        const today = todayAt(rows, campusId, tx.now);
        // Counted the same way for numbers nobody has, so the limit does not show which ones exist.
        const dayKey = `first-pin-day:${campusId}:${phone ?? typed.replace(/\D/g, "")}`;
        if (triesUsed(rows, dayKey, tx.now) >= FIRST_PIN_TRIES_PER_DAY) return lockedForToday();
        if (triesUsed(rows, wrongCodesDayKey(campusId), tx.now) >= WRONG_CODES_BEFORE_NO_FIRST_PIN) {
          return new AppError("locked", "A PIN cannot be set here today. Ask someone at the desk to set it for you.");
        }
        // One answer for a wrong number, a wrong code and an old code, so none of them can be checked alone here.
        const found = checkCode(
          tx,
          actor,
          campusId,
          code,
          "That phone number and pickup code do not match. Check them, or ask someone at the desk.",
          (item) =>
            rows.guardians.some((person) => person.familyId === item.familyId && person.phone === phone) &&
            rows.services.some((service) => service.id === item.serviceId && service.status === "open" && service.date === today),
        );
        if (found instanceof AppError) {
          if (found.code === "invalid") addTry(tx, dayKey, DAY_MINUTES);
          return found;
        }
        if (!rows.check_ins.some((item) => item.pickupCodeId === found.id && !item.signedOutAt)) {
          return new AppError("conflict", "None of your children are signed in. Please ask someone at the desk.");
        }
        const family = tx.find("families", found.familyId);
        if (family.pinHash) return new AppError("conflict", "Your family already has a PIN. If you have forgotten it, ask the HOD for a new one.");
        savePin(tx, actor, family, pin, "First family PIN set by a parent");
      }),

    async family(actor, pass) {
      assertCan(actor, "kiosk.use");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        // The code is compared too: a family signed in again later has a new one, which this phone was not given.
        const found = rows.pickup_codes.find(
          (item) => item.id === pass.pickupCodeId && item.campusId === campusId && item.code === pass.code && item.status === "open",
        );
        const checkIns = rows.check_ins.filter((item) => found && item.pickupCodeId === found.id);
        if (!found || checkIns.length === 0) return null;
        const here = checkIns.filter((item) => !item.signedOutAt);
        return {
          children: rows.children
            .filter((child) => checkIns.some((item) => item.childId === child.id))
            .map((child) => kioskChild(rows, found.serviceId, child)),
          pickupAsked: here.length > 0 && here.every((item) => item.pickupRequestedAt !== null),
        };
      });
    },
  };
}

export function createSignInRepository(store: DataStore): SignInRepository {
  const familyChildren = (rows: Rows, actor: Actor, familyId: Id) =>
    activeChildren(rows, findFamily(rows, actor, familyId).id).filter((child) => canSeeChild(actor, child));
  return {
    async openServices(actor) {
      assertCan(actor, "signin.assist");
      const campusId = campusOf(actor);
      return store.read((rows) => listOpenServices(rows, campusId, store.now()));
    },

    async options(actor, serviceId, familyId) {
      assertCan(actor, "signin.assist");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        return {
          hasPin: findFamily(rows, actor, familyId).pinHash !== null,
          children: familyChildren(rows, actor, familyId).map((child) => ({
            id: child.id,
            name: childName(child),
            className: className(rows, child),
            state: stateOf(rows, service.id, child.id),
          })),
        };
      });
    },

    async signIn(actor, serviceId, familyId, childIds) {
      assertCan(actor, "signin.assist");
      return store.write(actor.staffId, (tx) => {
        const service = serviceForSignIn(tx, actor, serviceId);
        const children = chosenFrom(familyChildren(tx.rows, actor, familyId), childIds);
        if (children.some((child) => child.campusId !== service.campusId)) throw notFoundError();
        const { code } = signInFamily(tx, service, familyId, children, "desk");
        return { code };
      });
    },
  };
}
