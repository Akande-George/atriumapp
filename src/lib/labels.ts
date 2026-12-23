import type { AnnouncementStatus, ChildAttendanceStatus, ChildStatus, Gender, LessonStatus, PostKind, Role, StaffStatus, WorkerAttendanceStatus } from "@/types";

export const ROLE_LABELS: Record<Role, string> = {
  church_admin: "Church admin",
  campus_admin: "Campus admin",
  coordinator: "Coordinator",
  worker: "Worker",
  teacher: "Teacher",
  desk: "Reception",
  kiosk: "Kiosk",
};

export const POST_KIND_LABELS: Record<PostKind, string> = { class: "Class", door: "Door manager", reception: "Reception", other: "Another job" };

export const STAFF_STATUS_LABELS: Record<StaffStatus, string> = {
  invited: "Invited",
  active: "Active",
  inactive: "Turned off",
};

export const CHILD_STATUS_LABELS: Record<ChildStatus, string> = { active: "Active", inactive: "Inactive", graduated: "Graduated" };

export const GENDER_LABELS: Record<Gender, string> = { female: "Girl", male: "Boy" };

export const ATTENDANCE_LABELS: Record<ChildAttendanceStatus, string> = { present: "Present", absent: "Absent", excused: "Excused" };

export const WORKER_ATTENDANCE_LABELS: Record<WorkerAttendanceStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
};

/** Always shown beside the words above, so colour is never the only sign. */
export const ATTENDANCE_TONES = { present: "success", late: "warning", absent: "danger", excused: "info" } as const;

export const ANNOUNCEMENT_STATUS_LABELS: Record<AnnouncementStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  expired: "Expired",
};

export const LESSON_STATUS_LABELS: Record<LessonStatus, string> = { planned: "Planned", taught: "Taught", moved: "Moved" };
export const LESSON_TONES = { planned: "info", taught: "success", moved: "warning" } as const;

/** Holds no name, because the words travel in a WhatsApp link. The sender can add one. */
export const birthdayMessage = (logoText: string): string => `Happy birthday from all of us at ${logoText} children's church!`;
