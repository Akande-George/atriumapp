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

/** What an account can be. Nobody is permanently a teacher or on the desk. */
export const ACCOUNT_ROLES = ["church_admin", "campus_admin", "coordinator", "worker", "kiosk"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];
/** What someone is right now. A worker becomes a teacher or the desk through their duty at a service. */
export type Role = AccountRole | "teacher" | "desk";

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
  role: AccountRole;
  status: StaffStatus;
};

/** The blocks a coordinator looks after. */
export type StaffAssignment = RecordBase & {
  campusId: Id;
  staffId: Id;
  blockId: Id;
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

export const POST_KINDS = ["class", "door", "reception", "other"] as const;
export type PostKind = (typeof POST_KINDS)[number];

/** One row of a service's schedule. A class row may join classes. Only class and reception rows open anything in the app. */
export type ServicePost = RecordBase & {
  campusId: Id;
  serviceId: Id;
  kind: PostKind;
  /** Empty for a class row, which takes the names of its classes. */
  name: string;
  classIds: Id[];
  /** For a row that is not a class. Null when it serves the whole campus. */
  blockId: Id | null;
  position: number;
};

/** One person in one row. Someone may be in several rows of a service. The first person in a row leads it. */
export type ServiceDuty = RecordBase & { campusId: Id; serviceId: Id; postId: Id; workerId: Id; position: number };

/** What the whole team needs to know for one service. */
export type ServiceSchedule = RecordBase & {
  campusId: Id;
  serviceId: Id;
  team: string | null;
  arrivalTime: ClockTime | null;
  dressCode: string | null;
  note: string | null;
};

/** What a class's workers write after a service. */
export type ClassReportTexts = {
  lesson: string | null;
  response: string | null;
  observations: string | null;
  challenges: string | null;
  suggestions: string | null;
  itemsToReplace: string | null;
};
export type ClassReport = RecordBase & ClassReportTexts & { campusId: Id; serviceId: Id; classId: Id; savedByName: string };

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

export type ReportStatus = "draft" | "submitted";
export type ReportTexts = { highlights: string | null; challenges: string | null; needs: string | null; remarks: string | null };
type PlaceCount = { name: string; present: number; absent: number; excused: number };
/** What the app fills in. It never holds anything about one child. */
export type ServiceReportNumbers = {
  campusName: string;
  logoText: string;
  date: IsoDate;
  serviceName: string;
  startTime: ClockTime;
  /** First-timers, boys and girls count only the children who were present. */
  counts: { present: number; absent: number; excused: number; firstTimers: number; boys: number; girls: number };
  classes: PlaceCount[];
  /** Empty when the campus had one block that day. */
  blocks: PlaceCount[];
  workers: { present: number; late: number; absent: number; excused: number };
  lessons: { topic: string; biblePassage: string | null; className: string | null }[];
  /** The service before it with the same name. */
  previous: { date: IsoDate; present: number; firstTimers: number; workersServed: number } | null;
};
/** One row for each version. A submitted version never changes. */
export type ServiceReport = RecordBase &
  ReportTexts & {
    campusId: Id;
    serviceId: Id;
    version: number;
    status: ReportStatus;
    preparedByName: string;
    submittedByName: string | null;
    submittedAt: string | null;
    /** The fixed copy. Null while it is a draft. */
    numbers: ServiceReportNumbers | null;
  };

export type OverallReportTexts = { openingNote: string | null; highlights: string | null; challenges: string | null; needs: string | null };
export type OverallCampus = {
  campusId: Id;
  name: string;
  /** False means not submitted. The numbers are then left out, not zero. */
  submitted: boolean;
  /** Services in the period with no submitted report. */
  missingServices: number;
  attendance: number;
  firstTimers: number;
  workersServed: number;
  differentChildren: number;
  previousAttendance: number | null;
  services: (ReportTexts & { version: number; preparedByName: string; submittedOn: IsoDate; numbers: ServiceReportNumbers })[];
};
export type OverallNumbers = {
  from: IsoDate;
  to: IsoDate;
  campusCount: number;
  includedCount: number;
  attendance: number;
  firstTimers: number;
  workersServed: number;
  differentChildren: number;
  /** The same number of days just before. Null when no campus submitted then. */
  previous: { from: IsoDate; to: IsoDate; campuses: number; attendance: number; firstTimers: number; workersServed: number } | null;
  campuses: OverallCampus[];
};
export type OverallReport = RecordBase &
  OverallReportTexts & {
    from: IsoDate;
    to: IsoDate;
    version: number;
    status: ReportStatus;
    preparedByName: string;
    submittedAt: string | null;
    numbers: OverallNumbers | null;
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
  /** The one service a teacher or desk person may open. Null for everyone whose access does not come from a duty. */
  dutyServiceId: Id | null;
  /** This sign-in on this device. Used to limit guessing at a kiosk. */
  deviceId: string;
};
