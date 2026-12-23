import { todayIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { normalisePhone } from "@/lib/phone";
import type { Actor, Campus, Child, Family, Id, IsoDate } from "@/types";
import type { Rows } from "./tables";

export function campusRow(rows: Rows, campusId: Id): Campus {
  const campus = rows.campuses.find((item) => item.id === campusId);
  if (!campus) throw notFoundError();
  return campus;
}

export const todayAt = (rows: Rows, campusId: Id, now: Date): IsoDate => todayIn(campusRow(rows, campusId).timezone, now);

export function isInCampus(actor: Actor, record: { campusId: Id | null }): boolean {
  return (actor.role === "church_admin" && actor.campusId === null) || record.campusId === actor.campusId;
}

/** Coordinators and teachers are limited to their classes, and a worker without a duty has none. Other staff see their whole campus. */
export function coversClass(actor: Actor, classId: Id): boolean {
  return !["coordinator", "teacher", "worker"].includes(actor.role) || actor.classIds.includes(classId);
}

/** Lessons hold nothing about children, and nobody knows their next class for long, so workers see every class's lessons. */
export const coversLessons = (actor: Actor, classId: Id): boolean => actor.role !== "coordinator" || actor.classIds.includes(classId);

/** A duty opens one service and no other. */
export const servesAt = (actor: Actor, serviceId: Id): boolean => actor.dutyServiceId === null || actor.dutyServiceId === serviceId;

export const canSeeChild = (actor: Actor, child: Child): boolean => isInCampus(actor, child) && coversClass(actor, child.classId);

export function findChild(rows: Rows, actor: Actor, id: Id): Child {
  const child = rows.children.find((item) => item.id === id);
  if (!child || !canSeeChild(actor, child)) throw notFoundError();
  return child;
}

/** A coordinator can reach a family only through a child in their own blocks. */
export function canSeeFamily(rows: Rows, actor: Actor, family: Family): boolean {
  const children = rows.children.filter((child) => child.familyId === family.id);
  return isInCampus(actor, family) && (children.length === 0 || children.some((child) => canSeeChild(actor, child)));
}

export function findFamily(rows: Rows, actor: Actor, id: Id): Family {
  const family = rows.families.find((item) => item.id === id);
  if (!family || !canSeeFamily(rows, actor, family)) throw notFoundError();
  return family;
}

export const childName = (child: Pick<Child, "firstName" | "lastName" | "preferredName">): string =>
  `${child.preferredName ?? child.firstName} ${child.lastName}`;

export function toPhone(rows: Rows, campusId: Id, raw: string): string {
  const phone = normalisePhone(raw, campusRow(rows, campusId).phoneCountryCode);
  if (!phone) throw new AppError("invalid", "Enter a valid phone number.");
  return phone;
}

export const primaryGuardian = (rows: Rows, familyId: Id) => {
  const guardians = rows.guardians.filter((item) => item.familyId === familyId);
  return guardians.find((item) => item.isPrimary) ?? guardians[0];
};
