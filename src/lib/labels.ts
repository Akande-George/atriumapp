import type { Role, StaffStatus } from "@/types";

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
