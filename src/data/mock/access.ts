import { todayIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertSameCampus } from "@/lib/permissions";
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

/** Coordinators and teachers are limited to their classes. Other staff see their whole campus. */
export function coversClass(actor: Actor, classId: Id): boolean {
  return (actor.role !== "coordinator" && actor.role !== "teacher") || actor.classIds.includes(classId);
}

export const canSeeChild = (actor: Actor, child: Child): boolean => isInCampus(actor, child) && coversClass(actor, child.classId);

export function findChild(rows: Rows, actor: Actor, id: Id): Child {
  const child = rows.children.find((item) => item.id === id);
  if (!child || !canSeeChild(actor, child)) throw notFoundError();
  return child;
}

/** A coordinator can open a family only through a child in their own blocks. */
export function findFamily(rows: Rows, actor: Actor, id: Id): Family {
  const family = rows.families.find((item) => item.id === id);
  assertSameCampus(actor, family);
  const children = rows.children.filter((child) => child.familyId === id);
  if (children.length > 0 && !children.some((child) => canSeeChild(actor, child))) throw notFoundError();
  return family as Family;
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
