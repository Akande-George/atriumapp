import "server-only";
import { randomInt } from "node:crypto";
import type {
  BroughtBy,
  FamilyLogin,
  FamilyRegistration,
  FamilyRegistrationResult,
  KioskChild,
  KioskRepository,
  KioskService,
  PhoneFamily,
  SignInRepository,
} from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, campusOf } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import { hashPin, verifyPin } from "@/lib/pin";
import type { Actor, AttendanceSource, Child, Family, Id, PickupCode, Service } from "@/types";
import { campusRow, canSeeChild, childName, findFamily, todayAt, toPhone } from "./access";
import { NOT_LISTED, signIn } from "./attendance";
import { audit } from "./audit";
import { addChild, classFor, plain } from "./children";
import { savePin } from "./families";
import { addTry, dailyFamilyKey, dailyLoginKey, LINK_DEVICE, PHONE_DEVICE, triesUsed } from "./limits";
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
/** Looking up a number, signing in and receiving each use one. A parent's phone needs about four in a visit. */
const NUMBERS_PER_DEVICE = 60;
/**
 * Numbers nobody has, typed on all phones in a campus. The first stops a burst, the second slow searching. They leave room for a first
 * Sunday, when almost every family is new, and are still far too few to find a number by guessing.
 */
const UNKNOWN_NUMBERS_ALL_PHONES = 150;
const UNKNOWN_NUMBERS_ALL_PHONES_PER_DAY = 1000;
const REGISTRATIONS_PER_DEVICE = 10;
/** The link knows only the network, and many parents can share one. */
const REGISTRATIONS_PER_NETWORK = 60;
/** Wrong numbers given to join one family, in a day. After that, only the desk can help. */
const WRONG_JOINS_PER_DAY = 5;
/** Counted apart for a kiosk, for phones at the door and for the registration link. */
const REGISTRATIONS_PER_DAY = 400;
/** A lost reply can be asked for again within this time. After that, a code cannot be shown a second time. */
const REPEAT_WINDOW_MS = 2 * 60_000;

const wrongLogin = () => new AppError("invalid", "That phone number and PIN do not match. Try again, or ask someone at the desk.");
const lockedLogin = () => new AppError("locked", "Too many tries. Wait 10 minutes, or ask someone at the desk.");
const lockedForToday = () => new AppError("locked", "Too many tries today. Ask someone at the desk to help you.");
const deviceLimit = () => new AppError("rate_limited", "Too many tries on this screen. Wait 5 minutes, or ask someone at the desk.");

const phonesLimit = () => new AppError("rate_limited", "Too many wrong tries on phones just now. Wait 5 minutes, or ask someone at the desk.");

/** Compared when a phone number is unknown, so both kinds of wrong answer take the same time. */
const NO_PIN = hashPin("none");

const isLink = (actor: Actor) => actor.deviceId.startsWith(LINK_DEVICE);
/** Each has its own limits. */
const channelOf = (actor: Actor) => (isLink(actor) ? "link" : actor.deviceId.startsWith(PHONE_DEVICE) ? "phones" : "kiosk");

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
  const code = rows.pickup_codes.find((item) => item.serviceId === service.id && item.familyId === familyId && !item.signedInByName);
  const isOpen = code?.status === "open";
  const alreadyShown = isOpen && tx.now.getTime() - Date.parse(code.updatedAt) > REPEAT_WINDOW_MS;
  if (alreadyShown && states.every((state) => state === "signed_in")) {
    throw new AppError("conflict", "These children are already signed in. If you have lost your code, ask the HOD.");
  }

  const current = isOpen
    ? code
    : code
      ? tx.update("pickup_codes", code.id, { code: newCode(rows, service), status: "open" })
      : tx.insert("pickup_codes", {
          campusId: service.campusId,
          serviceId: service.id,
          familyId,
          code: newCode(rows, service),
          status: "open",
          signedInByName: null,
          signedInByPhone: null,
          signedInByRelationship: null,
          signedInDevice: null,
        });
  for (const child of children) signIn(tx, service, child, source, current.id);
  for (const checkIn of rows.check_ins) {
    if (checkIn.serviceId === service.id && checkIn.familyId === familyId && !checkIn.signedOutAt && !checkIn.pickupCodeId) {
      tx.update("check_ins", checkIn.id, { pickupCodeId: current.id });
    }
  }
  return { code: alreadyShown ? null : current.code, pickupCodeId: current.id };
}

type Signer = { name: string; phone: string; relationship: string };

/** Signs children in and gives a code to the person who brought them. Only that person can collect with it. */
function signInWithCode(tx: Transaction, actor: Actor, service: Service, children: Child[], signer: Signer, source: AttendanceSource) {
  const { rows } = tx;
  const checkIns = rows.check_ins.filter((item) => item.serviceId === service.id && children.some((child) => child.id === item.childId));
  if (checkIns.some((item) => item.signedOutAt)) throw new AppError("conflict", "A child you chose has already been collected from this service.");
  // Sent twice, because the first reply was lost. Only the same phone or screen may see the code again, and only for a short time.
  const last = rows.pickup_codes.find((item) => item.id === checkIns[0]?.pickupCodeId);
  const isRepeat =
    last?.status === "open" &&
    last.signedInDevice === actor.deviceId &&
    last.signedInByName === signer.name &&
    last.signedInByPhone === signer.phone &&
    checkIns.length === children.length &&
    checkIns.every((item) => item.pickupCodeId === last.id) &&
    tx.now.getTime() - Date.parse(last.createdAt) <= REPEAT_WINDOW_MS;
  if (isRepeat) return { code: last.code, pickupCodeId: last.id };
  if (checkIns.some((item) => item.pickupCodeId)) {
    throw new AppError("conflict", "A child you chose is already signed in. Please ask someone at the desk.");
  }
  // A child the teacher marked is here already, so a person nobody knows must not get a code for them.
  if (checkIns.length > 0 && signer.relationship === NOT_LISTED) {
    throw new AppError("conflict", "A teacher has already marked a child you chose. Please ask someone at the desk.");
  }
  const { id, code } = tx.insert("pickup_codes", {
    campusId: service.campusId,
    serviceId: service.id,
    familyId: children[0].familyId,
    code: newCode(rows, service),
    status: "open",
    signedInByName: signer.name,
    signedInByPhone: signer.phone,
    signedInByRelationship: signer.relationship,
    signedInDevice: actor.deviceId,
  });
  for (const checkIn of checkIns) tx.update("check_ins", checkIn.id, { pickupCodeId: id });
  for (const child of children) signIn(tx, service, child, source, id);
  return { code, pickupCodeId: id };
}

const peopleOf = (rows: Rows, familyIds: Id[]) =>
  [...rows.guardians, ...rows.authorised_pickups].filter((item) => familyIds.includes(item.familyId));

/** The name on record for a number. People who share one number are all named, so the teacher can check. */
function listedSigner(rows: Rows, familyIds: Id[], phone: string): Signer | null {
  const people = peopleOf(rows, familyIds).filter((item) => item.phone === phone);
  if (people.length === 0) return null;
  const join = (values: string[]) => [...new Set(values)].join(" or ");
  return { name: join(people.map((item) => item.fullName)), phone, relationship: join(people.map((item) => item.relationship)) };
}

/** Someone the parent sent. If their own number is on the family's list, they are that person. */
function sentSigner(rows: Rows, campusId: Id, familyIds: Id[], { name, phone: typed }: { name: string; phone: string }): Signer {
  const phone = toPhone(rows, campusId, typed);
  return listedSigner(rows, familyIds, phone) ?? { name: name.trim(), phone, relationship: NOT_LISTED };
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
export function checkCode(tx: Transaction, actor: Actor, campusId: Id, code: string, wrongCode: string, fits: (found: PickupCode) => boolean = () => true) {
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

/** Families this number may collect for: as a parent, or as someone on the pickup list. */
function familiesWith(rows: Rows, campusId: Id, phone: string): Id[] {
  const people = [...rows.guardians, ...rows.authorised_pickups];
  return [...new Set(people.filter((item) => item.campusId === campusId && item.phone === phone).map((item) => item.familyId))];
}

/** The families for a typed number. Every use is counted, and unknown numbers on phones are counted together. The problem is returned, as above. */
function lookUpNumber(tx: Transaction, actor: Actor, campusId: Id, typed: string): Id[] | AppError {
  const { rows } = tx;
  const isPhone = actor.deviceId.startsWith(PHONE_DEVICE);
  const [burstKey, dayKey] = [`collect-${channelOf(actor)}:${campusId}`, `collect-${channelOf(actor)}-day:${campusId}`];
  if (addTry(tx, `collect:${actor.deviceId}`, DEVICE_WINDOW_MINUTES) > NUMBERS_PER_DEVICE) return deviceLimit();
  if (isPhone && triesUsed(rows, burstKey, tx.now) >= UNKNOWN_NUMBERS_ALL_PHONES) return phonesLimit();
  if (isPhone && triesUsed(rows, dayKey, tx.now) >= UNKNOWN_NUMBERS_ALL_PHONES_PER_DAY) return lockedForToday();
  const phone = normalisePhone(typed, campusRow(rows, campusId).phoneCountryCode);
  if (!phone) return new AppError("invalid", "Enter a valid phone number.");
  const familyIds = familiesWith(rows, campusId, phone);
  if (familyIds.length === 0 && isPhone) {
    addTry(tx, burstKey, DEVICE_WINDOW_MINUTES);
    addTry(tx, dayKey, DAY_MINUTES);
  }
  return familyIds;
}

/** What the phone shows for these families. */
function phoneFamily({ rows, now }: Transaction, campusId: Id, familyIds: Id[]): PhoneFamily {
  const open = listOpenServices(rows, campusId, now);
  const children = familyIds.flatMap((familyId) => activeChildren(rows, familyId));
  return {
    isKnown: familyIds.length > 0,
    children: children.map((child) => {
      const checkIns = rows.check_ins.filter((item) => item.childId === child.id && open.some((service) => service.id === item.serviceId));
      const waiting = checkIns.filter((item) => !item.signedOutAt);
      const free = open.filter((service) => service.canSignIn && !checkIns.some((item) => item.serviceId === service.id)).map((service) => service.id);
      const about = { id: child.id, firstName: child.preferredName ?? child.firstName, className: className(rows, child) };
      // Marked by a teacher, with no code yet. The person who brought them can still sign them in and get one.
      const uncoded = waiting.length === 1 && !waiting[0].pickupCodeId && open.find((service) => service.id === waiting[0].serviceId && service.canSignIn);
      if (uncoded) return { ...about, signInTo: [uncoded.id], state: "ready" };
      if (waiting.length > 0) return { ...about, signInTo: [], state: waiting.every((item) => item.pickupRequestedAt) ? "asked" : "signed_in" };
      return { ...about, signInTo: free, state: free.length === 0 && checkIns.length > 0 ? "collected" : "ready" };
    }),
  };
}

/** Tells the teacher that the person with this code is here. It never signs a child out. */
export function askWithCode(tx: Transaction, found: PickupCode): Id[] {
  const waiting = tx.rows.check_ins.filter((item) => item.pickupCodeId === found.id && !item.signedOutAt);
  for (const checkIn of waiting) {
    if (!checkIn.pickupRequestedAt) tx.update("check_ins", checkIn.id, { pickupRequestedAt: tx.now.toISOString() });
  }
  return waiting.map((item) => item.childId);
}

/** The error that a check throws, if any. */
function mistakeIn(check: () => void): AppError | null {
  try {
    check();
    return null;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
}

const NO_CARE = { medicalNotes: null, specialNeeds: null, emergencyContactName: null, emergencyContactPhone: null, doNotReleaseTo: null };
/** Never says why, so nobody learns here who is registered. */
const askDesk = () => new AppError("conflict", "We cannot do this here. Please ask someone at the desk to help you.");

type TypedChild = FamilyRegistration["children"][number];
const fullName = (child: Pick<Child, "firstName" | "lastName">) => `${plain(child.firstName)} ${plain(child.lastName)}`;
const isNamed = (child: Child, typed: TypedChild) =>
  [child.firstName, child.preferredName ?? child.firstName].some((firstName) => fullName({ ...child, firstName }) === fullName(typed));

/** Which of these children are in a family here already. All of them must be in the same one. */
function matchChildren(rows: Rows, campusId: Id, children: TypedChild[]): { familyId?: Id; children: TypedChild[] } | AppError {
  const familyIds = new Set<Id>();
  const matched: TypedChild[] = [];
  for (const child of children) {
    const namesakes = rows.children.filter((item) => item.campusId === campusId && isNamed(item, child));
    if (namesakes.length === 0) continue;
    const same = namesakes.filter((item) => item.dateOfBirth === child.dateOfBirth);
    if (same.length === 0) {
      return new AppError("conflict", "A child with this name is registered with another date of birth. Check the date, or ask someone at the desk.");
    }
    if (same.some((item) => item.status !== "active")) return askDesk();
    for (const item of same) familyIds.add(item.familyId);
    matched.push(child);
  }
  return familyIds.size > 1 ? askDesk() : { familyId: [...familyIds][0], children: matched };
}

/** A name and a birthday are easy to find out, so the number of a parent in the family is needed too. */
function problemWithJoining(tx: Transaction, campusId: Id, familyId: Id, parentPhone: string): AppError | null {
  const { rows } = tx;
  const key = `join-day:${campusId}:${familyId}`;
  if (triesUsed(rows, key, tx.now) >= WRONG_JOINS_PER_DAY) return askDesk();
  if (!rows.guardians.some((item) => item.familyId === familyId && item.phone === parentPhone)) {
    addTry(tx, key, DAY_MINUTES);
    return new AppError("invalid", "That is not the number we have. Check it, or ask someone at the desk.");
  }
  // There is someone a child here must not go home with. A person decides who joins this family.
  const childIds = rows.children.filter((item) => item.familyId === familyId).map((item) => item.id);
  return rows.child_care_notes.some((item) => childIds.includes(item.childId) && item.doNotReleaseTo) ? askDesk() : null;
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
        const childIds = askWithCode(tx, found);
        if (childIds.length === 0) return new AppError("conflict", "None of your children are signed in. Please ask someone at the desk.");
        const firstName = (childId: Id) => {
          const child = rows.children.find((item) => item.id === childId);
          return child?.preferredName ?? child?.firstName ?? "";
        };
        return { firstNames: childIds.map(firstName) };
      }),

    familyByPhone: async (actor, typed) =>
      attempt(actor, (tx, campusId) => {
        const familyIds = lookUpNumber(tx, actor, campusId, typed);
        return familyIds instanceof AppError ? familyIds : phoneFamily(tx, campusId, familyIds);
      }),

    signInByPhone: async (actor, serviceId, typed, childIds, sent) =>
      attempt(actor, (tx, campusId) => {
        const service = serviceForSignIn(tx, actor, serviceId);
        const familyIds = lookUpNumber(tx, actor, campusId, typed);
        if (familyIds instanceof AppError) return familyIds;
        const children = chosenFrom(familyIds.flatMap((familyId) => activeChildren(tx.rows, familyId)), childIds);
        const phone = toPhone(tx.rows, campusId, typed);
        const signer = sent ? sentSigner(tx.rows, campusId, familyIds, sent) : listedSigner(tx.rows, familyIds, phone);
        if (!signer) return askDesk();
        if (sent && signer.phone === phone) return new AppError("invalid", "Enter your own phone number, not the parent's.");
        return signInWithCode(tx, actor, service, children, signer, "kiosk");
      }),

    registerFamily: async (actor, { phone: typed, name, children, family, joinPhone }) =>
      attempt(actor, (tx, campusId): FamilyRegistrationResult | AppError => {
        const { rows } = tx;
        if (!isLink(actor) && !listOpenServices(rows, campusId, tx.now).some((service) => service.canSignIn)) {
          return new AppError("conflict", "No service is open today. Please ask someone at the desk.");
        }
        const mostForms = isLink(actor) ? REGISTRATIONS_PER_NETWORK : REGISTRATIONS_PER_DEVICE;
        if (addTry(tx, `register:${actor.deviceId}`, DEVICE_WINDOW_MINUTES) > mostForms) return deviceLimit();
        if (addTry(tx, `register-day:${channelOf(actor)}:${campusId}`, DAY_MINUTES) > REGISTRATIONS_PER_DAY) return askDesk();

        // Everything is checked before anything is saved. The answers themselves come first, and a mistake in them is returned, not thrown.
        // Otherwise a form with one wrong answer could look for names and numbers without being counted.
        const today = todayAt(rows, campusId, tx.now);
        const mistake = mistakeIn(() => {
          for (const child of children) classFor(rows, campusId, tx.now, { ...child, dateJoined: today });
          const others = [...(family?.parent ? [family.parent] : []), ...(family?.pickups ?? [])];
          for (const raw of [typed, ...others.map((item) => item.phone), ...(joinPhone ? [joinPhone] : [])]) toPhone(rows, campusId, raw);
        });
        if (mistake) return mistake;
        const phone = toPhone(rows, campusId, typed);
        const known = familiesWith(rows, campusId, phone);
        if ((known.length === 0 && !family) || children.length === 0) return askDesk();
        const names = children.map(fullName);
        if (new Set(names).size !== names.length) return new AppError("invalid", "Two of the children have the same name. Enter each child once.");

        // Children this person has already, also when the form is sent twice because the first reply was lost.
        const isMine = (child: TypedChild) => rows.children.some((item) => known.includes(item.familyId) && isNamed(item, child));
        const others = children.filter((child) => !isMine(child));
        if (others.length === 0) return { saved: true, family: phoneFamily(tx, campusId, known) };
        const match = matchChildren(rows, campusId, others);
        if (match instanceof AppError) return match;
        const added = others.filter((child) => !match.children.includes(child));
        // With two families, we cannot tell which one a new child belongs to.
        if (known.length > 1 && added.length > 0) return askDesk();
        const parent = known.length === 0 && family?.parent ? { name: family.parent.name, phone: toPhone(rows, campusId, family.parent.phone) } : null;
        if (parent?.phone === phone) return new AppError("invalid", "Enter the parent's own phone number, not yours.");
        if (parent && familiesWith(rows, campusId, parent.phone).length > 0) return askDesk();

        if (match.familyId) {
          // Only a parent or guardian can join. Someone a parent sent, or who may only collect, is helped at the desk.
          const me = rows.guardians.find((item) => item.campusId === campusId && item.phone === phone);
          const relationship = known.length > 0 ? me?.relationship : family?.relationship;
          if (parent || !relationship) return askDesk();
          if (!joinPhone) return { saved: false, childNames: match.children.map((child) => `${child.firstName} ${child.lastName}`) };
          const problem = problemWithJoining(tx, campusId, match.familyId, toPhone(rows, campusId, joinPhone));
          if (problem) return problem;
          tx.insert("guardians", {
            campusId,
            familyId: match.familyId,
            fullName: me?.fullName ?? name,
            relationship,
            phone,
            whatsapp: phone,
            email: null,
            isPrimary: false,
          });
          audit(tx, actor, "family.updated", { campusId, entityId: match.familyId, detail: "Parent joined while registering a child" });
        }

        let familyId = known[0] ?? match.familyId;
        for (const { allergies, ...child } of added) {
          const saved = addChild(tx, actor, campusId, {
            ...child,
            otherName: null,
            preferredName: null,
            homeAddress: null,
            school: null,
            dateJoined: today,
            classId: null,
            classReason: null,
            care: { ...NO_CARE, allergies },
            family: familyId
              ? { familyId }
              : { parentName: parent?.name ?? name, relationship: parent ? "Parent" : family!.relationship, phone: parent?.phone ?? phone },
            photoConsent: null,
            consentGivenBy: parent ? `${name}, for ${parent.name}` : name,
          });
          familyId = saved.familyId;
        }
        if (known.length === 0 && !match.familyId && family) {
          const people = parent ? [{ fullName: name, relationship: family.relationship, phone }] : family.pickups;
          for (const person of people) {
            tx.insert("authorised_pickups", { ...person, phone: toPhone(rows, campusId, person.phone), campusId, familyId, photoFileId: null });
          }
        }
        return { saved: true, family: phoneFamily(tx, campusId, familiesWith(rows, campusId, phone)) };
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
          people: peopleOf(rows, [familyId]).map(({ id, fullName, relationship }) => ({ id, fullName, relationship })),
          children: familyChildren(rows, actor, familyId).map((child) => ({
            id: child.id,
            name: childName(child),
            className: className(rows, child),
            // One a teacher marked has no code yet, so they can still be signed in here.
            state: rows.check_ins.some((item) => item.serviceId === service.id && item.childId === child.id && !item.signedOutAt && !item.pickupCodeId)
              ? "ready"
              : stateOf(rows, service.id, child.id),
          })),
        };
      });
    },

    async signIn(actor, serviceId, familyId, childIds, broughtBy) {
      assertCan(actor, "signin.assist");
      return store.write(actor.staffId, (tx) => {
        const service = serviceForSignIn(tx, actor, serviceId);
        const children = chosenFrom(familyChildren(tx.rows, actor, familyId), childIds);
        if (children.some((child) => child.campusId !== service.campusId)) throw notFoundError();
        const { rows } = tx;
        const listed = "personId" in broughtBy ? peopleOf(rows, [familyId]).find((item) => item.id === broughtBy.personId) : undefined;
        if ("personId" in broughtBy && !listed) throw notFoundError();
        const signer = listed
          ? { name: listed.fullName, phone: listed.phone, relationship: listed.relationship }
          : sentSigner(rows, service.campusId, [familyId], broughtBy as Exclude<BroughtBy, { personId: Id }>);
        const { code } = signInWithCode(tx, actor, service, children, signer, "desk");
        return { code };
      });
    },
  };
}
