import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, Child, ChildCareNote, Consent, Id, IsoDate } from "@/types";

export type CareNotes = Pick<
  ChildCareNote,
  "allergies" | "medicalNotes" | "specialNeeds" | "emergencyContactName" | "emergencyContactPhone" | "doNotReleaseTo"
>;

export type ChildDetailsInput = Pick<
  Child,
  "firstName" | "lastName" | "otherName" | "preferredName" | "gender" | "dateOfBirth" | "homeAddress" | "school" | "dateJoined"
>;

export type FamilyChoice =
  | { familyId: Id }
  | { parentName: string; relationship: string; phone: string };

export type NewChildInput = ChildDetailsInput & {
  /** Null uses the class suggested by age. */
  classId: Id | null;
  classReason: string | null;
  care: CareNotes;
  family: FamilyChoice;
  /** Null when nobody has been asked yet. */
  photoConsent: boolean | null;
  consentGivenBy: string;
};

export type ChildListItem = {
  id: Id;
  campusId: Id;
  campusName: string;
  familyId: Id;
  name: string;
  initials: string;
  photoFileId: Id | null;
  dateOfBirth: IsoDate;
  ageYears: number;
  gender: Child["gender"];
  classId: Id;
  className: string;
  classGroup: ClassGroup;
  blockId: Id | null;
  blockName: string;
  status: Child["status"];
  hasCareAlert: boolean;
  /** What is still to be filled in. Empty when the profile is complete. */
  missing: string[];
  guardianName: string;
  guardianPhone: string;
  /** The same number written the way people in that campus write it. */
  guardianPhoneText: string;
};

export type ChildDetail = ChildListItem &
  ChildDetailsInput & {
    classOverrideReason: string | null;
    /** Only when the age points to a different class. */
    suggestedClass: { id: Id; name: string } | null;
    countryCode: string;
    familyName: string;
    guardians: { id: Id; fullName: string; relationship: string; phone: string; whatsapp: string | null; email: string | null }[];
    pickups: { id: Id; fullName: string; relationship: string; phone: string; photoFileId: Id | null }[];
    siblings: { id: Id; name: string; className: string }[];
    /** The latest answer of each kind. */
    consents: Pick<Consent, "kind" | "granted" | "givenBy" | "recordedOn" | "recordedByName">[];
    classHistory: { className: string; fromDate: IsoDate; toDate: IsoDate | null; reason: string }[];
  };

export type DuplicateMatch = {
  kind: "child" | "phone";
  /** Null when the family is outside this person's blocks, so nothing about it is revealed. */
  familyId: Id;
  description: string;
};

export type SaveChildResult =
  /** `visible` is false when the child went to a class outside this person's blocks. */
  { saved: true; id: Id } | { saved: false; matches: DuplicateMatch[] };

export type ClassMove = {
  childId: Id;
  name: string;
  ageYears: number;
  fromClass: string;
  toClass: string | null;
};

export interface ChildRepository {
  list(actor: Actor): Promise<ChildListItem[]>;
  get(actor: Actor, id: Id): Promise<ChildDetail>;
  /** Logged each time. */
  viewCareNotes(actor: Actor, id: Id): Promise<CareNotes>;
  /** Stops and returns likely duplicates unless they have been confirmed. */
  create(actor: Actor, input: NewChildInput, duplicatesConfirmed: boolean): Promise<SaveChildResult>;
  /** Checks each new child without saving. The result lines up with the input. */
  findDuplicates(actor: Actor, inputs: NewChildInput[]): Promise<DuplicateMatch[][]>;
  /** All or none. Children with the same parent phone share one family. */
  createMany(actor: Actor, inputs: NewChildInput[]): Promise<number>;
  update(actor: Actor, id: Id, details: ChildDetailsInput, care: CareNotes): Promise<void>;
  setStatus(actor: Actor, id: Id, status: "active" | "inactive"): Promise<void>;
  changeClass(actor: Actor, id: Id, classId: Id, reason: string): Promise<void>;
  recordConsent(actor: Actor, id: Id, consent: Pick<Consent, "kind" | "granted" | "givenBy">): Promise<void>;
  listMoves(actor: Actor): Promise<{ moveUp: ClassMove[]; graduate: ClassMove[] }>;
  /** Moves or graduates the children who are due. Returns how many changed. */
  confirmMoves(actor: Actor, childIds: Id[]): Promise<number>;
  /** For a parent's data removal request. The typed name must match. */
  deletePermanently(actor: Actor, id: Id, typedName: string): Promise<void>;
  /** Logged. Returns rows for a CSV file, without care notes. */
  exportRows(actor: Actor, childIds: Id[]): Promise<(string | number | null)[][]>;
}
