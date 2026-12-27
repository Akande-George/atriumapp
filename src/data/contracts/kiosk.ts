import type { Actor, ClockTime, Id } from "@/types";
import type { FamilyPass } from "./visits";

/** Everything the kiosk may know about a child. Do not add to it without a reason a parent would accept. */
export type KioskChild = { id: Id; firstName: string; className: string; state: "ready" | "signed_in" | "collected" };
export type KioskService = { id: Id; name: string; startTime: ClockTime; canSignIn: boolean };
export type FamilyLogin = { phone: string; pin: string };

export interface KioskRepository {
  /** Open services at this kiosk's campus. Signing in is only for today's. */
  openServices(actor: Actor): Promise<KioskService[]>;
  /** Wrong phone and wrong PIN give the same error, and both lock after 5 tries. */
  findChildren(actor: Actor, serviceId: Id, login: FamilyLogin): Promise<KioskChild[]>;
  /** Checks the PIN again, then returns the pickup code. Null means it was shown earlier and still works. Safe to send twice. */
  signIn(actor: Actor, serviceId: Id, login: FamilyLogin, childIds: Id[]): Promise<{ code: string | null; pickupCodeId: Id }>;
  /** Asks a worker to bring the children. It never signs a child out. */
  requestPickup(actor: Actor, code: string): Promise<{ firstNames: string[] }>;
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
  signIn(actor: Actor, serviceId: Id, familyId: Id, childIds: Id[]): Promise<{ code: string | null }>;
}
