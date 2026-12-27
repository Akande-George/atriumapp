import type { Actor, Child, ClockTime, Id, IsoDate } from "@/types";
import type { FamilyPass } from "./visits";

/** Everything the kiosk may know about a child. Do not add to it without a reason a parent would accept. */
export type KioskChild = { id: Id; firstName: string; className: string; state: "ready" | "signed_in" | "collected" };
export type KioskService = { id: Id; name: string; startTime: ClockTime; canSignIn: boolean };
export type FamilyLogin = { phone: string; pin: string };

/**
 * What a phone shows for a number, on request: anyone who scanned the code and knows a number sees these first names.
 * "asked": the teacher has been told that the family is here.
 */
export type PhoneChild = Omit<KioskChild, "state"> & {
  state: "ready" | "signed_in" | "asked" | "collected";
  /** Services open today that the child can still be signed in to. Empty while they are signed in somewhere. */
  signInTo: Id[];
};
/** `isKnown` is false when nobody has the number. Then the family can be registered. */
export type PhoneFamily = { isKnown: boolean; children: PhoneChild[] };
export type FamilyRegistration = {
  /** The number of the person filling in the form. */
  phone: string;
  name: string;
  children: (Pick<Child, "firstName" | "lastName" | "gender"> & { dateOfBirth: IsoDate; allergies: string | null })[];
  /** Null, and ignored, when the number belongs to a family already. */
  family: {
    relationship: string;
    /** Set when that person is not a parent or guardian. */
    parent: { name: string; phone: string } | null;
    /** Others who may collect. */
    pickups: { fullName: string; relationship: string; phone: string }[];
  } | null;
};

/**
 * Parents use a phone number only, on request. The methods with a PIN or a pickup code have no screen now. They are kept, with their tests,
 * because the PIN was left out "for now".
 */
export interface KioskRepository {
  /** Open services at this kiosk's campus. Signing in is only for today's. */
  openServices(actor: Actor): Promise<KioskService[]>;
  /** Wrong phone and wrong PIN give the same error, and both lock after 5 tries. */
  findChildren(actor: Actor, serviceId: Id, login: FamilyLogin): Promise<KioskChild[]>;
  /** Checks the PIN again, then returns the pickup code. Null means it was shown earlier and still works. Safe to send twice. */
  signIn(actor: Actor, serviceId: Id, login: FamilyLogin, childIds: Id[]): Promise<{ code: string | null; pickupCodeId: Id }>;
  /** Asks a worker to bring the children. It never signs a child out. */
  requestPickup(actor: Actor, code: string): Promise<{ firstNames: string[] }>;
  /** Every active child this number may bring or collect, as a parent or as someone on the pickup list. */
  familyByPhone(actor: Actor, phone: string): Promise<PhoneFamily>;
  /** Signs children in with no pickup code. Safe to send twice. */
  signInByPhone(actor: Actor, serviceId: Id, phone: string, childIds: Id[]): Promise<PhoneFamily>;
  /** Tells the teacher that the family is here for every child who is signed in. It never signs a child out. */
  receiveByPhone(actor: Actor, phone: string): Promise<PhoneFamily>;
  /** For children nobody has registered. It does not sign them in. People can only be added with a new family. */
  registerFamily(actor: Actor, input: FamilyRegistration): Promise<PhoneFamily>;
  /** For a parent whose family has no PIN. Needs their own number and the pickup code they were given today. Staff replace a PIN. */
  setFirstPin(actor: Actor, input: FamilyLogin & { code: string }): Promise<void>;
  /** For the phone that was given the code. Null once everyone is collected or the service is closed. */
  family(actor: Actor, pass: FamilyPass): Promise<{ children: KioskChild[]; pickupAsked: boolean } | null>;
}

export type SignInOption = { id: Id; name: string; className: string; state: KioskChild["state"] };

/** For staff signing children in on a parent's behalf. */
export interface SignInRepository {
  openServices(actor: Actor): Promise<KioskService[]>;
  options(actor: Actor, serviceId: Id, familyId: Id): Promise<{ hasPin: boolean; children: SignInOption[] }>;
  /** Gives a pickup code only when asked to. No screen asks now, because there is nowhere to type one. */
  signIn(actor: Actor, serviceId: Id, familyId: Id, childIds: Id[], giveCode?: boolean): Promise<{ code: string | null }>;
}
