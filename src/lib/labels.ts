import type { ChildAttendanceStatus, ChildStatus, Gender, Role, StaffStatus } from "@/types";

export const ROLE_LABELS: Record<Role, string> = {
  church_admin: "Church admin",
  campus_admin: "Campus admin",
  coordinator: "Coordinator",
  teacher: "Teacher",
  desk: "Desk",
  kiosk: "Kiosk",
};

export const STAFF_STATUS_LABELS: Record<StaffStatus, string> = {
  invited: "Invited",
  active: "Active",
  inactive: "Turned off",
};

export const CHILD_STATUS_LABELS: Record<ChildStatus, string> = { active: "Active", inactive: "Inactive", graduated: "Graduated" };

export const GENDER_LABELS: Record<Gender, string> = { female: "Girl", male: "Boy" };

export const ATTENDANCE_LABELS: Record<ChildAttendanceStatus, string> = { present: "Present", absent: "Absent", excused: "Excused" };
