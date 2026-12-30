import { campusRequiredError, forbiddenError, notFoundError } from "@/lib/errors";
import type { Actor, Id, Role } from "@/types";

const HEAD: Role[] = ["church_admin"];
/** The HOD of Atrium runs the campus as its admin does. They differ only in whose accounts they may change: see `outranks`. */
const ADMINS: Role[] = [...HEAD, "campus_admin", "hod"];
/** Workers see everything in their campus and do the work of the day. They change no plans, accounts or saved records. */
const STAFF: Role[] = [...ADMINS, "worker"];

/** The single source of truth for what each role can do. */
export const PERMISSIONS = {
  "campuses.manage": HEAD,
  "classes.manage": HEAD,
  "reports.overall": HEAD,
  "series.share": HEAD,
  "families.transfer": HEAD,
  "staff.manage": ADMINS,
  "setup.manage": ADMINS,
  "services.manage": ADMINS,
  "services.delete": ADMINS,
  "schedules.manage": ADMINS,
  "workers.manage": ADMINS,
  "announcements.manage": ADMINS,
  "series.manage": ADMINS,
  "reports.submit": ADMINS,
  "children.manage": ADMINS,
  "children.delete": ADMINS,
  "attendance.correct": ADMINS,
  "release.manual": ADMINS,
  "data.export": ADMINS,
  "staffArea.view": STAFF,
  "services.view": STAFF,
  "children.view": STAFF,
  "workers.view": STAFF,
  "lessons.view": STAFF,
  "reports.view": STAFF,
  "followUps.view": STAFF,
  "families.search": STAFF,
  "children.register": STAFF,
  "signin.assist": STAFF,
  "attendance.mark": STAFF,
  "pickup.confirm": STAFF,
  "classReports.write": STAFF,
  "attendance.own": ["worker"],
  "kiosk.use": ["kiosk"],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(actor: Pick<Actor, "role">, permission: Permission): boolean {
  return (PERMISSIONS[permission] as Role[]).includes(actor.role);
}

export function assertCan(actor: Actor, permission: Permission): void {
  if (!can(actor, permission)) throw forbiddenError();
}

const RANK: Record<Role, number> = { church_admin: 3, campus_admin: 2, hod: 1, worker: 0, kiosk: 0 };

/** People give and change accounts below their own level only, so nobody can raise themselves or an equal. */
export const outranks = (actor: Pick<Actor, "role">, role: Role): boolean => RANK[actor.role] > RANK[role];

/** The campus this person is working in. A head admin on "All campuses" must choose one first. */
export function campusOf(actor: Actor): Id {
  if (!actor.campusId) throw campusRequiredError();
  return actor.campusId;
}

/** Another campus's record is reported as missing, so nobody learns that it exists. */
export function assertSameCampus(actor: Actor, record: { campusId: Id | null } | undefined): void {
  if (!record) throw notFoundError();
  if (actor.role === "church_admin" && actor.campusId === null) return;
  if (record.campusId !== actor.campusId) throw notFoundError();
}
