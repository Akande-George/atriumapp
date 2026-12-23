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

export const TABLE_NAMES = [
  "campuses",
  "campus_settings",
  "blocks",
  "classes",
  "campus_class_blocks",
  "staff_profiles",
  "stored_files",
  "families",
  "guardians",
  "authorised_pickups",
  "children",
  "child_care_notes",
  "child_class_history",
  "consents",
  "services",
  "child_attendance",
  "check_ins",
  "pickup_codes",
  "workers",
  "service_posts",
  "service_duties",
  "service_schedules",
  "class_reports",
  "worker_attendance",
  "announcements",
  "announcement_reads",
  "series",
  "series_classes",
  "lessons",
  "lesson_files",
  "campus_lessons",
  "service_reports",
  "overall_reports",
  "audit_logs",
  "rate_limits",
] as const satisfies TableName[];

export function emptyRows(): Rows {
  return Object.fromEntries(TABLE_NAMES.map((name) => [name, []])) as unknown as Rows;
}
