import { campusRequiredError, forbiddenError, notFoundError } from "@/lib/errors";
import type { Actor, Id, Role } from "@/types";

const CHURCH: Role[] = ["church_admin"];
const ADMINS: Role[] = [...CHURCH, "campus_admin"];
const LEADERS: Role[] = [...ADMINS, "coordinator"];
/** "worker" is someone without a duty now. A duty at a service makes them "teacher" or "desk". */
const WORKERS: Role[] = ["worker", "teacher", "desk"];

/** The single source of truth for what each role can do. */
export const PERMISSIONS = {
  "campuses.manage": CHURCH,
  "classes.manage": CHURCH,
  "reports.overall": CHURCH,
  "series.share": CHURCH,
  "families.transfer": CHURCH,
  "staff.manage": ADMINS,
  "setup.manage": ADMINS,
  "reports.submit": ADMINS,
  "children.delete": ADMINS,
  "children.manage": LEADERS,
  "services.manage": LEADERS,
  "attendance.correct": LEADERS,
  "release.manual": LEADERS,
  "workers.manage": LEADERS,
  "announcements.manage": LEADERS,
  "series.manage": LEADERS,
  "reports.view": LEADERS,
  "data.export": LEADERS,
  "children.register": [...LEADERS, "desk"],
  "families.search": [...LEADERS, "desk"],
  "signin.assist": [...LEADERS, "desk"],
  "followUps.view": LEADERS,
  "services.view": [...LEADERS, "teacher"],
  "attendance.mark": [...LEADERS, "teacher"],
  "pickup.confirm": [...LEADERS, "teacher"],
  "classReports.write": [...LEADERS, "teacher"],
  "children.view": [...LEADERS, "teacher", "desk"],
  "lessons.view": [...LEADERS, ...WORKERS],
  "staffArea.view": [...LEADERS, ...WORKERS],
  "attendance.own": WORKERS,
  "kiosk.use": ["kiosk"],
} satisfies Record<string, Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(actor: Pick<Actor, "role">, permission: Permission): boolean {
  return (PERMISSIONS[permission] as Role[]).includes(actor.role);
}

export function assertCan(actor: Actor, permission: Permission): void {
  if (!can(actor, permission)) throw forbiddenError();
}

/** The campus this person is working in. A church admin on "All campuses" must choose one first. */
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
