import type { Actor, Id } from "@/types";
import type { Rows } from "./tables";

/** What the session remembers. All of it is checked again here on every request. */
export type SessionChoice = { campusId?: Id | null; deviceId?: string };

/** Builds the signed-in person from stored records, so a changed role or closed account applies at once. */
export function resolveActor(rows: Rows, staffId: Id, choice: SessionChoice = {}): Actor | null {
  const staff = rows.staff_profiles.find((item) => item.id === staffId);
  if (!staff || staff.status !== "active") return null;
  const person = { staffId, name: staff.fullName, role: staff.role, deviceId: choice.deviceId ?? staffId };

  if (staff.role === "church_admin") {
    const chosen = rows.campuses.find((campus) => campus.id === choice.campusId);
    return { ...person, campusId: chosen?.id ?? null };
  }
  // The session's chosen campus is ignored for everyone else.
  const campus = rows.campuses.find((item) => item.id === staff.campusId);
  return campus?.active ? { ...person, campusId: campus.id } : null;
}
