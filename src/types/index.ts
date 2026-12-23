import type { ClassGroup } from "@/lib/class-groups";

export type Id = string;
/** YYYY-MM-DD */
export type IsoDate = string;
/** ISO 8601 in UTC */
export type IsoDateTime = string;
/** HH:MM, 24 hour, campus local time */
export type ClockTime = string;

export type RecordBase = {
  id: Id;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  createdBy: Id | null;
};

export const ROLES = ["church_admin", "campus_admin", "coordinator", "teacher", "desk", "kiosk"] as const;
export type Role = (typeof ROLES)[number];

export type Campus = RecordBase & {
  name: string;
  address: string;
  timezone: string;
  phoneCountryCode: string;
  logoText: string;
  active: boolean;
  setupComplete: boolean;
};

export type CampusSettings = RecordBase & {
  campusId: Id;
  followUpAfterAbsences: number;
};

/** Removed blocks are archived, so past attendance keeps its block name. */
export type Block = RecordBase & {
  campusId: Id;
  name: string;
  position: number;
  archived: boolean;
};

export type SchoolClass = RecordBase & {
  name: string;
  group: ClassGroup;
  fromAge: number;
  /** Not included in the class. */
  upToAge: number;
  position: number;
};

export type CampusClassBlock = RecordBase & { campusId: Id; classId: Id; blockId: Id };

export type StaffStatus = "invited" | "active" | "inactive";
export type StaffProfile = RecordBase & {
  /** Null only for church admins. */
  campusId: Id | null;
  fullName: string;
  email: string;
  role: Role;
  status: StaffStatus;
};

/** One row per block (coordinators) or per class (teachers). */
export type StaffAssignment = RecordBase & {
  campusId: Id;
  staffId: Id;
  blockId: Id | null;
  classId: Id | null;
};

export type Family = RecordBase & {
  campusId: Id;
  name: string;
  pinHash: string | null;
  pinFailedCount: number;
  pinLockedUntil: IsoDateTime | null;
};

export type Guardian = RecordBase & {
  campusId: Id;
  familyId: Id;
  fullName: string;
  relationship: string;
  /** E.164, for example +2348000000001 */
  phone: string;
  whatsapp: string | null;
  email: string | null;
  isPrimary: boolean;
};

export type AuthorisedPickup = RecordBase & {
  campusId: Id;
  familyId: Id;
  fullName: string;
  phone: string;
  relationship: string;
  photoFileId: Id | null;
};

export type FilePurpose = "child_photo" | "pickup_photo" | "worker_photo" | "announcement_image" | "series_cover" | "lesson_file";
/** What we know about an upload. The bytes are kept in file storage. */
export type StoredFile = RecordBase & {
  /** Null only for files above campus level. */
  campusId: Id | null;
  purpose: FilePurpose;
  contentType: string;
  size: number;
  /** Shown when downloading. Null for photos. */
  name: string | null;
};

export type Gender = "male" | "female";
export type ChildStatus = "active" | "inactive" | "graduated";
export type Child = RecordBase & {
  campusId: Id;
  familyId: Id;
  firstName: string;
  lastName: string;
  otherName: string | null;
  preferredName: string | null;
  gender: Gender | null;
  dateOfBirth: IsoDate;
  photoFileId: Id | null;
  classId: Id;
  classOverrideReason: string | null;
  homeAddress: string | null;
  school: string | null;
  dateJoined: IsoDate;
  status: ChildStatus;
};

/** Sensitive. Kept apart from the child record so access can be checked and logged on its own. */
export type ChildCareNote = RecordBase & {
  campusId: Id;
  childId: Id;
  allergies: string | null;
  medicalNotes: string | null;
  specialNeeds: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  doNotReleaseTo: string | null;
};

export type ChildClassHistory = RecordBase & {
  campusId: Id;
  childId: Id;
  classId: Id;
  fromDate: IsoDate;
  toDate: IsoDate | null;
  reason: string;
};

export type ConsentKind = "data" | "photo";
export type Consent = RecordBase & {
  campusId: Id;
  childId: Id;
  kind: ConsentKind;
  granted: boolean;
  givenBy: string;
  recordedOn: IsoDate;
  recordedByName: string;
};

export type ServiceStatus = "open" | "closed";
export type Service = RecordBase & {
  campusId: Id;
  date: IsoDate;
  name: string;
  startTime: ClockTime;
  status: ServiceStatus;
  closedAt: IsoDateTime | null;
};

export type ChildAttendanceStatus = "present" | "absent" | "excused";
export type AttendanceSource = "kiosk" | "desk" | "register" | "close" | "correction";
export type ChildAttendance = RecordBase & {
  campusId: Id;
  serviceId: Id;
  childId: Id;
  /** Class and block on the day. Never updated when a child or class moves. */
  classId: Id;
  blockId: Id;
  status: ChildAttendanceStatus;
  isFirstTimer: boolean;
  source: AttendanceSource;
};

export type ReleaseMethod = "code" | "register" | "manual";
export type CheckIn = RecordBase & {
  campusId: Id;
  serviceId: Id;
  childId: Id;
  familyId: Id;
  pickupCodeId: Id | null;
  signedInAt: IsoDateTime;
  pickupRequestedAt: IsoDateTime | null;
  signedOutAt: IsoDateTime | null;
  collectedByName: string | null;
  collectedByRelationship: string | null;
  releasedByStaffId: Id | null;
  releasedByName: string | null;
  releaseMethod: ReleaseMethod | null;
  releaseReason: string | null;
};

export type PickupCode = RecordBase & {
  campusId: Id;
  serviceId: Id;
  familyId: Id;
  code: string;
  status: "open" | "closed";
};

export type Worker = RecordBase & {
  campusId: Id;
  staffId: Id | null;
  fullName: string;
  photoFileId: Id | null;
  phone: string;
  email: string | null;
  birthDay: number | null;
  birthMonth: number | null;
  birthYear: number | null;
  roleTitle: string;
  dateJoined: IsoDate;
  status: "active" | "inactive";
};

export type WorkerClassAssignment = RecordBase & { campusId: Id; workerId: Id; classId: Id };

export type WorkerAttendanceStatus = "present" | "late" | "absent" | "excused";
export type WorkerAttendance = RecordBase & {
  campusId: Id;
  serviceId: Id;
  workerId: Id;
  blockId: Id | null;
  status: WorkerAttendanceStatus;
  arrivalTime: ClockTime | null;
};

export type AuditAction =
  | "care_notes.viewed"
  | "child.created"
  | "child.updated"
  | "child.deleted"
  | "family.updated"
  | "family.transferred"
  | "release.manual"
  | "attendance.corrected"
  | "data.exported"
  | "staff.invited"
  | "staff.updated"
  | "campus.updated"
  | "classes.updated";

export type AuditLog = RecordBase & {
  campusId: Id | null;
  actorName: string;
  actorRole: Role;
  action: AuditAction;
  entityId: Id | null;
  /** Never holds names, phone numbers, PINs or care details. */
  detail: string;
};

export type AnnouncementAudience = "workers" | "block" | "class" | "parents";
export type AnnouncementStatus = "draft" | "scheduled" | "published" | "expired";
export type Announcement = RecordBase & {
  /** Null for a church-wide announcement. */
  campusId: Id | null;
  /** For church-wide ones: the campuses that get it. Empty means all of them. */
  campusIds: Id[];
  title: string;
  message: string;
  imageFileId: Id | null;
  audience: AnnouncementAudience;
  blockId: Id | null;
  classId: Id | null;
  publishOn: IsoDate;
  /** The last day it is shown. */
  expiresOn: IsoDate | null;
  pinned: boolean;
  isDraft: boolean;
  archived: boolean;
};
export type AnnouncementRead = RecordBase & { announcementId: Id; staffId: Id };

export type Series = RecordBase & {
  /** Null when shared with every campus. */
  campusId: Id | null;
  title: string;
  season: string | null;
  theme: string | null;
  description: string | null;
  coverFileId: Id | null;
  startDate: IsoDate;
  endDate: IsoDate;
  archived: boolean;
};
export type SeriesClass = RecordBase & { seriesId: Id; classId: Id };
export type Lesson = RecordBase & {
  /** The same as its series. */
  campusId: Id | null;
  seriesId: Id;
  /** Null when every class in the series has this lesson. */
  classId: Id | null;
  topic: string;
  biblePassage: string | null;
  memoryVerse: string | null;
  aim: string | null;
  activity: string | null;
  materials: string | null;
  /** The first plan. A campus's own date is in `CampusLesson`. */
  date: IsoDate;
  archived: boolean;
};
export type LessonFile = RecordBase & { lessonId: Id; fileId: Id };
export type LessonStatus = "planned" | "taught" | "moved";
/** One campus's own date, teacher and status for a lesson. */
export type CampusLesson = RecordBase & {
  campusId: Id;
  lessonId: Id;
  date: IsoDate;
  status: LessonStatus;
  teacherWorkerId: Id | null;
};

/** Counts tries, to slow down guessing. */
export type RateLimit = RecordBase & {
  /** A hash, so it never holds a phone number. */
  key: string;
  count: number;
  endsAt: IsoDateTime;
};

/** The signed-in person, resolved on the server for every request. */
export type Actor = {
  staffId: Id;
  name: string;
  role: Role;
  /** Null only for a church admin looking at all campuses. */
  campusId: Id | null;
  blockIds: Id[];
  classIds: Id[];
  /** This sign-in on this device. Used to limit guessing at a kiosk. */
  deviceId: string;
};
