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

/** Everyone who works in a campus sees all of its children. Which campus is theirs comes from the session. */
export const canSeeChild = (actor: Actor, child: Child): boolean => isInCampus(actor, child);

export function findChild(rows: Rows, actor: Actor, id: Id): Child {
  const child = rows.children.find((item) => item.id === id);
  if (!child || !canSeeChild(actor, child)) throw notFoundError();
  return child;
}

export function findFamily(rows: Rows, actor: Actor, id: Id): Family {
  const family = rows.families.find((item) => item.id === id);
  if (!family || !isInCampus(actor, family)) throw notFoundError();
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
