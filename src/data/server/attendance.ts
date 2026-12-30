import type { AttendanceRepository, FollowUp, RegisterRow } from "@/data/contracts";
import { absencesInARow, attendancePercentage, oneADay, type CountedChild } from "@/lib/attendance";
import { addDays } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, can, campusOf } from "@/lib/permissions";
import type { Actor, AttendanceSource, Child, ChildAttendanceStatus, Id, Service } from "@/types";
import { canSeeChild, childName, findChild, primaryGuardian, todayAt } from "./access";
import { audit } from "./audit";
import { describeChild } from "./children";
import { findService, summarise } from "./services";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

/** The relationship of a person who is not a parent or on the pickup list. */
export const NOT_LISTED = "Not on the list";
const NEW_WITHIN_DAYS = 6;
const byTime = (a: Service, b: Service) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`);

function blockIdOf(rows: Rows, campusId: Id, classId: Id): Id {
  const placement = rows.campus_class_blocks.find((item) => item.campusId === campusId && item.classId === classId);
  if (!placement) throw new AppError("invalid", "This class is not in a block yet.");
  return placement.blockId;
}

/** New in the week before the service, and never present before it. Older members imported later are not first-timers. */
function wouldBeFirstTimer(rows: Rows, service: Service, child: Child): boolean {
  if (child.dateJoined < addDays(service.date, -NEW_WITHIN_DAYS)) return false;
  return !rows.child_attendance.some((item) => {
    if (item.childId !== child.id || item.status !== "present" || item.serviceId === service.id) return false;
    const other = rows.services.find((candidate) => candidate.id === item.serviceId);
    return other !== undefined && byTime(other, service) < 0;
  });
}

function save(tx: Transaction, service: Service, child: Child, status: ChildAttendanceStatus, source: AttendanceSource): void {
  const { rows } = tx;
  const record = rows.child_attendance.find((item) => item.serviceId === service.id && item.childId === child.id);
  const isFirstTimer = status === "present" && wouldBeFirstTimer(rows, service, child);
  if (record) {
    tx.update("child_attendance", record.id, { status, source, isFirstTimer });
    return;
  }
  const blockId = blockIdOf(rows, service.campusId, child.classId);
  tx.insert("child_attendance", {
    campusId: service.campusId,
    serviceId: service.id,
    childId: child.id,
    classId: child.classId,
    blockId,
    status,
    source,
    isFirstTimer,
  });
}

/** Marks a child present and signed in. Calling it again changes nothing. */
export function signIn(tx: Transaction, service: Service, child: Child, source: AttendanceSource, pickupCodeId: Id | null): void {
  const { rows } = tx;
  if (rows.check_ins.some((item) => item.serviceId === service.id && item.childId === child.id)) return;
  save(tx, service, child, "present", source);
  tx.insert("check_ins", {
    campusId: service.campusId,
    serviceId: service.id,
    childId: child.id,
    familyId: child.familyId,
    pickupCodeId,
    signedInAt: tx.now.toISOString(),
    pickupRequestedAt: null,
    signedOutAt: null,
    collectedByName: null,
    collectedByRelationship: null,
    releasedByStaffId: null,
    releasedByName: null,
    releaseMethod: null,
    releaseReason: null,
  });
}

/** Stops a code once every child it covers has been collected. */
export function endCodeIfDone(tx: Transaction, pickupCodeId: Id | null): void {
  if (!pickupCodeId) return;
  const waiting = tx.rows.check_ins.some((item) => item.pickupCodeId === pickupCodeId && !item.signedOutAt);
  if (!waiting) tx.update("pickup_codes", pickupCodeId, { status: "closed" });
}

/** Children who belong on the register: active on the day, plus anyone who already has a record. */
export function expectedChildren(rows: Rows, service: Service): Child[] {
  return rows.children.filter(
    (child) => child.campusId === service.campusId && child.status === "active" && child.dateJoined <= service.date,
  );
}

/** Closing marks everyone without a record absent. */
export function markRestAbsent(tx: Transaction, service: Service): void {
  const marked = new Set(tx.rows.child_attendance.filter((item) => item.serviceId === service.id).map((item) => item.childId));
  for (const child of expectedChildren(tx.rows, service)) {
    if (!marked.has(child.id)) save(tx, service, child, "absent", "close");
  }
}

export function createAttendanceRepository(store: DataStore): AttendanceRepository {
  return {
    async register(actor, serviceId) {
      assertCan(actor, "services.view");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        const now = store.now();
        const others: CountedChild[] = [];
        const list: RegisterRow[] = [];
        const describe = (child: Child, place: CountedChild): RegisterRow => {
          const item = describeChild(rows, child, now);
          const schoolClass = rows.classes.find((candidate) => candidate.id === place.classId);
          const checkIn = rows.check_ins.find((candidate) => candidate.serviceId === serviceId && candidate.childId === child.id);
          return {
            ...place,
            childId: child.id,
            name: item.name,
            initials: item.initials,
            photoFileId: item.photoFileId,
            ageYears: item.ageYears,
            className: schoolClass?.name ?? "",
            classGroup: schoolClass?.group ?? item.classGroup,
            hasCareAlert: item.hasCareAlert,
            signIn: checkIn ? (checkIn.signedOutAt ? "out" : "in") : null,
          };
        };

        const records = rows.child_attendance.filter((item) => item.serviceId === serviceId);
        for (const { childId, classId, blockId, status, isFirstTimer } of records) {
          const child = rows.children.find((item) => item.id === childId) as Child;
          const place = { status, gender: child.gender, isFirstTimer, classId, blockId };
          if (canSeeChild(actor, child)) list.push(describe(child, place));
          else others.push(place);
        }
        if (service.status === "open") {
          const marked = new Set(records.map((item) => item.childId));
          for (const child of expectedChildren(rows, service)) {
            if (marked.has(child.id) || !canSeeChild(actor, child)) continue;
            const { classId, gender } = child;
            const isFirstTimer = wouldBeFirstTimer(rows, service, child);
            list.push(describe(child, { status: null, gender, isFirstTimer, classId, blockId: blockIdOf(rows, service.campusId, classId) }));
          }
        }

        // Old services keep the block of that day, so blocks come from the records as well as today's setup.
        const usedBlockIds = new Set([...list, ...others].map((item) => item.blockId));
        const usedClassIds = new Set([...list, ...others].map((item) => item.classId));
        return {
          service: summarise(rows, service),
          rows: list.sort((a, b) => a.name.localeCompare(b.name)),
          others,
          waiting: rows.check_ins.filter(
            (item) =>
              item.serviceId === serviceId && item.pickupRequestedAt && !item.signedOutAt && list.some((row) => row.childId === item.childId),
          ).length,
          classes: rows.classes
            .filter((item) => usedClassIds.has(item.id))
            .sort((a, b) => a.position - b.position)
            .map(({ id, name, group }) => ({
              id,
              name,
              group,
              blockId: [...list, ...others].find((item) => item.classId === id)?.blockId ?? blockIdOf(rows, service.campusId, id),
            })),
          blocks: rows.blocks
            .filter((item) => usedBlockIds.has(item.id))
            .sort((a, b) => a.position - b.position)
            .map(({ id, name }) => ({ id, name })),
        };
      });
    },

    async mark(actor, serviceId, childId, status) {
      assertCan(actor, "attendance.mark");
      await store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const service = findService(rows, actor, serviceId);
        const child = findChild(rows, actor, childId);
        // A head admin on "All campuses" passes both checks above, so they are compared with each other too.
        if (child.campusId !== service.campusId) throw notFoundError();
        const record = rows.child_attendance.find((item) => item.serviceId === serviceId && item.childId === childId);
        if ((record?.status ?? null) === status) return;
        if (service.status === "closed") throw new AppError("conflict", "This service is closed. An admin or the HOD can correct it.");
        if (!record && (child.status !== "active" || child.dateJoined > service.date)) {
          throw new AppError("invalid", "This child was not on the register for this service.");
        }
        if (status === "present") {
          if (service.date > todayAt(rows, service.campusId, tx.now)) throw new AppError("invalid", "This service has not started yet.");
          // The newest one, but never the code of a person who is not on the family's list.
          const code = rows.pickup_codes
            .filter(
              (item) =>
                item.serviceId === serviceId &&
                item.familyId === child.familyId &&
                item.status === "open" &&
                item.signedInByRelationship !== NOT_LISTED,
            )
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .at(-1);
          signIn(tx, service, child, "register", code?.id ?? null);
          return;
        }

        const checkIn = rows.check_ins.find((item) => item.serviceId === serviceId && item.childId === childId);
        if (checkIn) {
          if (checkIn.signedOutAt) throw new AppError("conflict", "This child has already been collected.");
          if (checkIn.pickupRequestedAt) throw new AppError("conflict", "The family is collecting this child now.");
          if ((record?.source !== "register" || checkIn.pickupCodeId) && !can(actor, "attendance.correct")) {
            throw new AppError("conflict", "This family has a pickup code for this child. Ask the HOD or an admin to change it.");
          }
          tx.remove("check_ins", checkIn.id);
          // The code stays open, so marking the child present again cannot be used to skip it.
          if (checkIn.pickupCodeId) {
            audit(tx, actor, "attendance.corrected", { campusId: service.campusId, entityId: childId, detail: "Sign-in with a pickup code undone" });
          }
        }
        if (status) save(tx, service, child, status, "register");
        else if (record) tx.remove("child_attendance", record.id);
      });
    },

    async correct(actor, serviceId, childId, status, reason) {
      assertCan(actor, "attendance.correct");
      await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, serviceId);
        if (service.status !== "closed") throw new AppError("conflict", "This service is still open. Change the register instead.");
        const child = findChild(tx.rows, actor, childId);
        const record = tx.rows.child_attendance.find((item) => item.serviceId === serviceId && item.childId === childId);
        if (!record) {
          throw new AppError("invalid", "This child was not on the register for this service.");
        }
        if (record.status === status) throw new AppError("invalid", "That is already the saved answer.");
        const before = record.status;
        save(tx, service, child, status, "correction");
        audit(tx, actor, "attendance.corrected", {
          campusId: service.campusId,
          entityId: record.id,
          detail: `${before} to ${status}. Reason: ${reason}`,
        });
      });
    },

    async history(actor, childId) {
      assertCan(actor, "children.view");
      return store.read((rows) => {
        const child = findChild(rows, actor, childId);
        const entries = rows.child_attendance
          .filter((item) => item.childId === childId && item.campusId === child.campusId)
          .map((record) => ({ record, service: rows.services.find((item) => item.id === record.serviceId) as Service }))
          .filter(({ service }) => service.status === "closed")
          .sort((a, b) => byTime(b.service, a.service))
          .map(({ record, service }) => ({
            serviceId: service.id,
            date: service.date,
            serviceName: service.name,
            className: rows.classes.find((item) => item.id === record.classId)?.name ?? "",
            status: record.status,
          }));
        return { percentage: attendancePercentage(oneADay(entries)), entries };
      });
    },

    async followUps(actor: Actor) {
      assertCan(actor, "followUps.view");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        const afterAbsences = rows.campus_settings.find((item) => item.campusId === campusId)?.followUpAfterAbsences ?? 3;
        const closed = rows.services.filter((item) => item.campusId === campusId && item.status === "closed").sort((a, b) => byTime(b, a));
        const order = new Map(closed.map((service, index) => [service.id, index]));
        // While another service is still open that day, a child missing from the first one may yet come.
        const unfinished = new Set(rows.services.filter((item) => item.campusId === campusId && item.status === "open").map((item) => item.date));
        const children = rows.children
          .filter((child) => child.campusId === campusId && child.status === "active" && canSeeChild(actor, child))
          .flatMap((child): FollowUp[] => {
            const records = rows.child_attendance
              .filter((item) => item.childId === child.id && order.has(item.serviceId))
              .sort((a, b) => order.get(a.serviceId)! - order.get(b.serviceId)!);
            const days = records
              .map(({ serviceId, status }) => ({ date: closed[order.get(serviceId)!].date, status }))
              .filter(({ date, status }) => status !== "absent" || !unfinished.has(date));
            const absences = absencesInARow(oneADay(days));
            if (absences < afterAbsences) return [];
            const last = records.find((item) => item.status === "present");
            const guardian = primaryGuardian(rows, child.familyId);
            return [
              {
                childId: child.id,
                name: childName(child),
                className: rows.classes.find((item) => item.id === child.classId)?.name ?? "",
                absences,
                lastPresent: last ? closed[order.get(last.serviceId)!].date : null,
                guardianName: guardian?.fullName ?? "",
                guardianPhone: guardian?.phone ?? "",
                guardianWhatsapp: guardian?.whatsapp ?? null,
              },
            ];
          })
          .sort((a, b) => b.absences - a.absences || a.name.localeCompare(b.name));
        return { afterAbsences, children };
      });
    },
  };
}
