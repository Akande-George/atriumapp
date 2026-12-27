import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, ClockTime, Id } from "@/types";

export type Collector = { id: Id; fullName: string; relationship: string; phone: string; photoFileId: Id | null };
/** `isUnchecked`: typed in at the kiosk or on a phone, and no worker has released a child to them yet. */
export type ListedCollector = Collector & { isUnchecked: boolean };

export type SignedInChild = {
  checkInId: Id;
  childId: Id;
  name: string;
  initials: string;
  photoFileId: Id | null;
  className: string;
  classGroup: ClassGroup;
  signedInAt: ClockTime;
  /** Set once the family has entered its pickup code. */
  requestedAt: ClockTime | null;
  /** The family has a pickup code, so it must be entered before release. */
  needsCode: boolean;
  /** There is a "do not release to" note. Read it with `viewWarning`. */
  hasWarning: boolean;
  /** Parents first, then the authorised pickup list. */
  collectors: ListedCollector[];
};

export type ManualReleaseInput = {
  /** Null for someone who is not on the list. */
  collectorId: Id | null;
  otherName: string;
  reason: string;
};

export interface PickupRepository {
  /** Children still signed in, in the classes this person covers. Pickup requests come first. */
  listSignedIn(actor: Actor, serviceId: Id): Promise<SignedInChild[]>;
  /** The "do not release to" note. Logged each time. */
  viewWarning(actor: Actor, checkInId: Id): Promise<string | null>;
  /** The only way a child is signed out. The collector must be a parent or on the pickup list. */
  release(actor: Actor, checkInId: Id, collectorId: Id): Promise<void>;
  /** For a lost code, after checking who the person is. The reason goes in the audit log. */
  releaseManually(actor: Actor, checkInId: Id, input: ManualReleaseInput): Promise<void>;
}
