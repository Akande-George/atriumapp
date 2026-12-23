import type {
  Announcement,
  AnnouncementRead,
  AuditLog,
  AuthorisedPickup,
  Block,
  Campus,
  CampusClassBlock,
  CampusLesson,
  CampusSettings,
  CheckIn,
  Child,
  ChildAttendance,
  ChildCareNote,
  ChildClassHistory,
  ClassReport,
  Consent,
  Family,
  Guardian,
  Lesson,
  LessonFile,
  OverallReport,
  PickupCode,
  RateLimit,
  SchoolClass,
  Series,
  SeriesClass,
  Service,
  ServiceDuty,
  ServicePost,
  ServiceReport,
  ServiceSchedule,
  StaffAssignment,
  StaffProfile,
  StoredFile,
  Worker,
  WorkerAttendance,
} from "@/types";

export type Tables = {
  campuses: Campus;
  campus_settings: CampusSettings;
  blocks: Block;
  classes: SchoolClass;
  campus_class_blocks: CampusClassBlock;
  staff_profiles: StaffProfile;
  staff_assignments: StaffAssignment;
  stored_files: StoredFile;
  families: Family;
  guardians: Guardian;
  authorised_pickups: AuthorisedPickup;
  children: Child;
  child_care_notes: ChildCareNote;
  child_class_history: ChildClassHistory;
  consents: Consent;
  services: Service;
  child_attendance: ChildAttendance;
  check_ins: CheckIn;
  pickup_codes: PickupCode;
  workers: Worker;
  service_posts: ServicePost;
  service_duties: ServiceDuty;
  service_schedules: ServiceSchedule;
  class_reports: ClassReport;
  worker_attendance: WorkerAttendance;
  announcements: Announcement;
  announcement_reads: AnnouncementRead;
  series: Series;
  series_classes: SeriesClass;
  lessons: Lesson;
  lesson_files: LessonFile;
  campus_lessons: CampusLesson;
  service_reports: ServiceReport;
  overall_reports: OverallReport;
  audit_logs: AuditLog;
  rate_limits: RateLimit;
};

export type TableName = keyof Tables;
export type Rows = { [Name in TableName]: Tables[Name][] };

type Rule<Name extends TableName> = {
  /** Column sets that must be unique together. */
  unique?: (keyof Tables[Name] & string)[][];
  /** Column to the table it must point at. Null values are allowed. */
  links?: Partial<Record<keyof Tables[Name] & string, TableName>>;
};

const campus = { campusId: "campuses" } as const;

/** The same rules the database will enforce in phase 11. */
export const RULES: { [Name in TableName]: Rule<Name> } = {
  campuses: { unique: [["name"]] },
  campus_settings: { unique: [["campusId"]], links: campus },
  blocks: { links: campus },
  classes: { unique: [["name"]] },
  campus_class_blocks: { unique: [["campusId", "classId"]], links: { ...campus, classId: "classes", blockId: "blocks" } },
  staff_profiles: { unique: [["email"]], links: campus },
  staff_assignments: {
    unique: [["staffId", "blockId"]],
    links: { ...campus, staffId: "staff_profiles", blockId: "blocks" },
  },
  stored_files: { links: campus },
  families: { links: campus },
  guardians: { links: { ...campus, familyId: "families" } },
  authorised_pickups: { links: { ...campus, familyId: "families", photoFileId: "stored_files" } },
  children: { links: { ...campus, familyId: "families", classId: "classes", photoFileId: "stored_files" } },
  child_care_notes: { unique: [["childId"]], links: { ...campus, childId: "children" } },
  child_class_history: { links: { ...campus, childId: "children", classId: "classes" } },
  consents: { links: { ...campus, childId: "children" } },
  services: { unique: [["campusId", "date", "name"]], links: campus },
  child_attendance: {
    unique: [["serviceId", "childId"]],
    links: { ...campus, serviceId: "services", childId: "children", classId: "classes", blockId: "blocks" },
  },
  check_ins: {
    unique: [["serviceId", "childId"]],
    links: { ...campus, serviceId: "services", childId: "children", familyId: "families", pickupCodeId: "pickup_codes" },
  },
  pickup_codes: {
    unique: [["serviceId", "code"], ["serviceId", "familyId"]],
    links: { ...campus, serviceId: "services", familyId: "families" },
  },
  workers: { links: { ...campus, staffId: "staff_profiles", photoFileId: "stored_files" } },
  service_posts: { links: { ...campus, serviceId: "services", blockId: "blocks" } },
  service_duties: {
    unique: [["postId", "workerId"]],
    links: { ...campus, serviceId: "services", postId: "service_posts", workerId: "workers" },
  },
  service_schedules: { unique: [["serviceId"]], links: { ...campus, serviceId: "services" } },
  class_reports: { unique: [["serviceId", "classId"]], links: { ...campus, serviceId: "services", classId: "classes" } },
  worker_attendance: {
    unique: [["serviceId", "workerId"]],
    links: { ...campus, serviceId: "services", workerId: "workers", blockId: "blocks" },
  },
  announcements: { links: { ...campus, imageFileId: "stored_files", blockId: "blocks", classId: "classes" } },
  announcement_reads: {
    unique: [["announcementId", "staffId"]],
    links: { announcementId: "announcements", staffId: "staff_profiles" },
  },
  series: { links: { ...campus, coverFileId: "stored_files" } },
  series_classes: { unique: [["seriesId", "classId"]], links: { seriesId: "series", classId: "classes" } },
  lessons: { links: { ...campus, seriesId: "series", classId: "classes" } },
  lesson_files: { unique: [["lessonId", "fileId"]], links: { lessonId: "lessons", fileId: "stored_files" } },
  campus_lessons: { unique: [["campusId", "lessonId"]], links: { ...campus, lessonId: "lessons", teacherWorkerId: "workers" } },
  service_reports: { unique: [["serviceId", "version"]], links: { ...campus, serviceId: "services" } },
  overall_reports: { unique: [["from", "to", "version"]] },
  audit_logs: { links: campus },
  rate_limits: { unique: [["key"]] },
};

export const TABLE_NAMES = Object.keys(RULES) as TableName[];

export function emptyRows(): Rows {
  return Object.fromEntries(TABLE_NAMES.map((name) => [name, []])) as unknown as Rows;
}
