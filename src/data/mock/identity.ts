import type { DemoAccount } from "@/data/contracts";
import type { Actor, Id } from "@/types";
import { activeDuties, classIdsOf, placeAt, workerOf } from "./schedule-rules";
import type { Rows } from "./tables";

/** What the session remembers. All of it is checked again here on every request. */
export type SessionChoice = { campusId?: Id | null; serviceId?: Id | null; deviceId?: string };

/** Builds the signed-in person from stored records, so a changed role, duty or closed account applies at once. */
export function resolveActor(rows: Rows, staffId: Id, now: Date, choice: SessionChoice = {}): Actor | null {
  const staff = rows.staff_profiles.find((item) => item.id === staffId);
  if (!staff || staff.status !== "active") return null;
  const person = { staffId, name: staff.fullName, deviceId: choice.deviceId ?? staffId, blockIds: [], classIds: [], dutyServiceId: null };

  if (staff.role === "church_admin") {
    const chosen = rows.campuses.find((campus) => campus.id === choice.campusId);
    return { ...person, role: staff.role, campusId: chosen?.id ?? null };
  }

  // The session's chosen campus is ignored for everyone else.
  const campus = rows.campuses.find((item) => item.id === staff.campusId);
  if (!campus?.active) return null;
  const member = { ...person, campusId: campus.id };

  if (staff.role === "coordinator") {
    const blockIds = rows.staff_assignments.filter((item) => item.staffId === staffId).map((item) => item.blockId);
    const classIds = rows.campus_class_blocks
      .filter((item) => item.campusId === campus.id && blockIds.includes(item.blockId))
      .map((item) => item.classId);
    return { ...member, role: staff.role, blockIds, classIds };
  }

  if (staff.role === "worker") {
    // Nobody belongs to a class. What a worker can open comes from their duty at one service.
    const duties = activeDuties(rows, staffId, campus.id, now);
    const chosen = duties.find(({ service }) => service.id === choice.serviceId) ?? duties[0];
    if (chosen) {
      const classIds = classIdsOf(chosen.posts);
      return { ...member, role: classIds.length > 0 ? "teacher" : "desk", classIds, dutyServiceId: chosen.service.id };
    }
  }
  return { ...member, role: staff.role };
}

export function demoAccounts(rows: Rows, now: Date): DemoAccount[] {
  return rows.staff_profiles
    .filter((staff) => resolveActor(rows, staff.id, now) !== null)
    .map(({ id, campusId, role }) => {
      const blocks = rows.staff_assignments
        .filter((item) => item.staffId === id)
        .map((item) => rows.blocks.find((block) => block.id === item.blockId)?.name ?? "");
      const duties = role === "worker" && campusId ? activeDuties(rows, id, campusId, now) : [];
      const places = duties.map(({ service }) => `${placeAt(rows, service.id, workerOf(rows, id)!.id)} (${service.name})`);
      const scope = [...blocks, ...places].filter(Boolean).join("; ");
      return { staffId: id, campusId, role, scope: scope || (role === "worker" ? "No duty today" : "") };
    });
}
