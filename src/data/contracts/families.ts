import type { Actor, AuthorisedPickup, Guardian, Id } from "@/types";

export type FamilySummary = {
  id: Id;
  name: string;
  guardianName: string;
  guardianPhone: string;
  /** Only children this person may see. */
  childNames: string[];
};

export type GuardianInput = Pick<Guardian, "fullName" | "relationship" | "phone" | "whatsapp" | "email">;
export type PickupInput = Pick<AuthorisedPickup, "fullName" | "relationship" | "phone">;

export type FamilyDetail = {
  id: Id;
  campusId: Id;
  name: string;
  countryCode: string;
  hasPin: boolean;
  guardians: (GuardianInput & { id: Id; isPrimary: boolean })[];
  pickups: (PickupInput & { id: Id; photoFileId: Id | null })[];
  children: { id: Id; name: string; className: string }[];
};

export interface FamilyRepository {
  /** By parent name, child name or phone. Empty for fewer than 3 letters or digits. */
  search(actor: Actor, query: string): Promise<FamilySummary[]>;
  get(actor: Actor, id: Id): Promise<FamilyDetail>;
  saveGuardian(actor: Actor, familyId: Id, guardianId: Id | null, input: GuardianInput): Promise<void>;
  removeGuardian(actor: Actor, guardianId: Id): Promise<void>;
  savePickup(actor: Actor, familyId: Id, pickupId: Id | null, input: PickupInput): Promise<void>;
  removePickup(actor: Actor, pickupId: Id): Promise<void>;
  /** Desk staff can set a first PIN. Only coordinators and admins can replace one. */
  setPin(actor: Actor, familyId: Id, pin: string): Promise<void>;
  /** Church admins only. Past attendance stays with the campus where it happened. */
  transfer(actor: Actor, familyId: Id, toCampusId: Id): Promise<void>;
}
