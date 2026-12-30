import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, ClockTime, Id } from "@/types";

export type Collector = { id: Id; fullName: string; relationship: string; phone: string; photoFileId: Id | null };
/** `isUnchecked`: this person, or the child, was registered at the kiosk or on a phone, and no worker has confirmed them at a pickup yet. */
export type ListedCollector = Collector & { isUnchecked: boolean };

export type SignedInChild = {
  checkInId: Id;
  childId: Id;
  familyId: Id;
  name: string;
  initials: string;
  photoFileId: Id | null;
  className: string;
  classGroup: ClassGroup;
  signedInAt: ClockTime;
  /** Set once the family has asked for the child. */
  requestedAt: ClockTime | null;
  /** There is a pickup code, so it must be entered before release. */
  needsCode: boolean;
  /** The only person who may collect. Null when a teacher marked the child, and then the list below is used. */
  signedInBy: { codeId: Id; fullName: string; relationship: string; phone: string } | null;
  /** There is a "do not release to" note. Read it with `viewWarning`. */
  hasWarning: boolean;
  /** Parents first, then the authorised pickup list. */
  collectors: ListedCollector[];
};

/** `identityChecked` is the worker's word that they checked the person. */
/** `collectorId` is null for the person who signed the child in. */
export type ReleaseInput = { checkInId: Id; collectorId: Id | null; identityChecked: boolean };

export type ManualReleaseInput = {
  /** Null for someone who is not on the list. */
  collectorId: Id | null;
  otherName: string;
  reason: string;
};

export interface PickupRepository {
  /** Children still signed in, in the classes this person covers. Pickup requests come first. */
  listSignedIn(actor: Actor, serviceId: Id): Promise<SignedInChild[]>;
  /** For a person without a phone, who tells the worker their code. Wrong codes are counted, as on phones. */
  enterCode(actor: Actor, serviceId: Id, code: string): Promise<void>;
  /** The "do not release to" note. Logged each time. */
  viewWarning(actor: Actor, checkInId: Id): Promise<string | null>;
  /**
   * The only way a child is signed out. A child with a pickup code goes only to the person who signed them in,
   * after the code is entered. Otherwise the collector must be a parent or on the pickup list. `identityChecked` is the worker's word that
   * they checked the person. It is refused without that when the collector is unchecked.
   */
  release(actor: Actor, checkInId: Id, collectorId: Id | null, identityChecked?: boolean): Promise<void>;
  /** The same for several children, also from different families. All are signed out, or none. */
  releaseMany(actor: Actor, items: ReleaseInput[]): Promise<void>;
  /** For someone not on the list, after checking who the person is. The reason goes in the audit log. */
  releaseManually(actor: Actor, checkInId: Id, input: ManualReleaseInput): Promise<void>;
  /**
   * For children who left without a pickup being recorded. Nobody is named as the collector. Each child goes in the audit log with the
   * reason. A child who was signed out meanwhile is left as they are.
   */
  signOutGoneHome(actor: Actor, checkInIds: Id[], reason: string): Promise<void>;
}
