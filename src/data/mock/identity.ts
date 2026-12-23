import type { DemoAccount } from "@/data/contracts";
import type { Actor, Id } from "@/types";
import type { Rows } from "./tables";

/** Builds the signed-in person from stored records, so a changed role or closed account applies at once. */
export function resolveActor(rows: Rows, staffId: Id, chosenCampusId: Id | null, deviceId: string = staffId): Actor | null {
  const staff = rows.staff_profiles.find((item) => item.id === staffId);
  if (!staff || staff.status !== "active") return null;

  if (staff.role === "church_admin") {
    const chosen = rows.campuses.find((campus) => campus.id === chosenCampusId);
    return { staffId, name: staff.fullName, role: staff.role, campusId: chosen?.id ?? null, blockIds: [], classIds: [], deviceId };
  }

  // The session's chosen campus is ignored for everyone else.
  const campus = rows.campuses.find((item) => item.id === staff.campusId);
  if (!campus?.active) return null;
  const assignments = rows.staff_assignments.filter((item) => item.staffId === staffId);
  const blockIds = assignments.flatMap((item) => item.blockId ?? []);
  const classIds =
    staff.role === "coordinator"
      ? rows.campus_class_blocks
          .filter((item) => item.campusId === campus.id && blockIds.includes(item.blockId))
          .map((item) => item.classId)
      : assignments.flatMap((item) => item.classId ?? []);
  return { staffId, name: staff.fullName, role: staff.role, campusId: campus.id, blockIds, classIds, deviceId };
}

export function demoAccounts(rows: Rows): DemoAccount[] {
  return rows.staff_profiles
    .filter((staff) => staff.status === "active" && resolveActor(rows, staff.id, null) !== null)
    .map((staff) => {
      const assignments = rows.staff_assignments.filter((item) => item.staffId === staff.id);
      const names = assignments.map(
        (item) =>
          rows.blocks.find((block) => block.id === item.blockId)?.name ??
          rows.classes.find((schoolClass) => schoolClass.id === item.classId)?.name ??
          "",
      );
      return { staffId: staff.id, campusId: staff.campusId, role: staff.role, scope: names.filter(Boolean).join(", ") };
    });
}
