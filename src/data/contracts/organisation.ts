import type { StartingLayout } from "@/lib/starting-layouts";
import type { Role, Actor, Block, Campus, CampusSettings, Id, SchoolClass, StaffProfile, StaffStatus } from "@/types";

export type CampusInput = Pick<Campus, "name" | "address" | "timezone" | "phoneCountryCode" | "logoText">;

export interface CampusRepository {
  /** Head admins see every campus. Everyone else sees only their own. */
  list(actor: Actor): Promise<Campus[]>;
  get(actor: Actor, id: Id): Promise<Campus>;
  create(actor: Actor, input: CampusInput): Promise<Campus>;
  update(actor: Actor, id: Id, input: CampusInput): Promise<Campus>;
  setActive(actor: Actor, id: Id, active: boolean): Promise<Campus>;
  getSettings(actor: Actor): Promise<CampusSettings>;
  updateSettings(actor: Actor, input: Pick<CampusSettings, "followUpAfterAbsences">): Promise<CampusSettings>;
}

export type BlockLayout = {
  setupComplete: boolean;
  blocks: Pick<Block, "id" | "name">[];
  classes: (Pick<SchoolClass, "id" | "name" | "group" | "fromAge" | "upToAge"> & { blockId: Id | null })[];
};

export interface SetupRepository {
  getLayout(actor: Actor): Promise<BlockLayout>;
  /** Only while setup is unfinished. Replaces any blocks added so far. */
  applyStartingLayout(actor: Actor, layout: StartingLayout): Promise<void>;
  addBlock(actor: Actor, name: string): Promise<Block>;
  renameBlock(actor: Actor, blockId: Id, name: string): Promise<Block>;
  removeBlock(actor: Actor, blockId: Id): Promise<void>;
  assignClass(actor: Actor, classId: Id, blockId: Id): Promise<void>;
  finish(actor: Actor): Promise<void>;
}

export type ClassInput = Pick<SchoolClass, "id" | "name" | "fromAge" | "upToAge">;

export interface ClassRepository {
  list(): Promise<SchoolClass[]>;
  updateAll(actor: Actor, classes: ClassInput[]): Promise<void>;
}

export type StaffMember = Pick<StaffProfile, "id" | "campusId" | "fullName" | "email" | "role" | "status"> & {
  campusName: string | null;
  /** False for your own account, and for accounts at your level or above. */
  canEdit: boolean;
};
export type StaffInvite = Pick<StaffProfile, "fullName" | "email" | "role">;

export type PasswordLink = {
  /** The secret part of the link. Works once, for 3 days. */
  token: string;
  /** "off" when email is not set up, and for kiosks, which have no inbox. */
  email: "sent" | "failed" | "off";
};

export interface StaffRepository {
  list(actor: Actor): Promise<StaffMember[]>;
  invite(actor: Actor, input: StaffInvite): Promise<Id>;
  /** Makes a link with which this person chooses a password, and emails it to them when email is set up. */
  passwordLink(actor: Actor, staffId: Id): Promise<PasswordLink>;
  updateRole(actor: Actor, staffId: Id, role: Role): Promise<void>;
  setStatus(actor: Actor, staffId: Id, status: Exclude<StaffStatus, "invited">): Promise<void>;
}
