import type { ClassReportRepository, ClassReportSheet } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan } from "@/lib/permissions";
import type { Actor, Id, SchoolClass, Service } from "@/types";
import { campusRow, canSeeChild, childName, coversClass } from "./access";
import { expectedChildren } from "./attendance";
import { audit } from "./audit";
import { canSeeLesson, planOf } from "./lessons";
import { postsOf } from "./schedule-rules";
import { findService } from "./services";
import type { MockStore } from "./store";
import type { Rows } from "./tables";

const reportOf = (rows: Rows, serviceId: Id, classId: Id) => rows.class_reports.find((item) => item.serviceId === serviceId && item.classId === classId);

/** Classes that met that day: the ones in the campus now, and any others on the old register. */
function classesAt(rows: Rows, actor: Actor, service: Service): SchoolClass[] {
  const ids = new Set([
    ...rows.campus_class_blocks.filter((item) => item.campusId === service.campusId).map((item) => item.classId),
    ...rows.child_attendance.filter((item) => item.serviceId === service.id).map((item) => item.classId),
  ]);
  return rows.classes.filter((item) => ids.has(item.id) && coversClass(actor, item.id)).sort((a, b) => a.position - b.position);
}

function workersIn(rows: Rows, serviceId: Id, classId: Id): string[] {
  const postIds = postsOf(rows, serviceId).filter((item) => item.classIds.includes(classId)).map((item) => item.id);
  const absent = new Set(
    rows.worker_attendance
      .filter((item) => item.serviceId === serviceId && (item.status === "absent" || item.status === "excused"))
      .map((item) => item.workerId),
  );
  return rows.service_duties
    .filter((item) => postIds.includes(item.postId) && !absent.has(item.workerId))
    .sort((a, b) => a.position - b.position)
    .map((item) => rows.workers.find((worker) => worker.id === item.workerId)?.fullName ?? "");
}

function sheet(rows: Rows, actor: Actor, service: Service, schoolClass: SchoolClass): ClassReportSheet {
  const campus = campusRow(rows, service.campusId);
  const records = rows.child_attendance.filter((item) => item.serviceId === service.id && item.classId === schoolClass.id);
  const childOf = (childId: Id) => rows.children.find((item) => item.id === childId)!;
  const names = (list: typeof records) =>
    list
      .map((item) => childOf(item.childId))
      .filter((child) => canSeeChild(actor, child))
      .map(childName)
      .sort((a, b) => a.localeCompare(b));
  const present = records.filter((item) => item.status === "present");
  const presentNames = names(present);
  const marked = new Set(rows.child_attendance.filter((item) => item.serviceId === service.id).map((item) => item.childId));
  const saved = reportOf(rows, service.id, schoolClass.id);
  const planned = rows.lessons
    .filter((item) => canSeeLesson(rows, actor, item) && (item.classId === null || item.classId === schoolClass.id))
    .filter((item) => rows.series_classes.some((row) => row.seriesId === item.seriesId && row.classId === schoolClass.id))
    .filter((item) => planOf(rows, { ...actor, campusId: service.campusId }, item).date === service.date);
  const { id, name, date, startTime, status } = service;
  return {
    service: { id, name, date, startTime, status },
    campusName: campus.name,
    timezone: campus.timezone,
    schoolClass: { id: schoolClass.id, name: schoolClass.name, group: schoolClass.group },
    present: presentNames,
    absent: names(records.filter((item) => item.status === "absent")),
    firstTimers: names(present.filter((item) => item.isFirstTimer)),
    presentNotNamed: present.length - presentNames.length,
    notMarked: status === "open" ? expectedChildren(rows, service).filter((item) => item.classId === schoolClass.id && !marked.has(item.id)).length : 0,
    workers: workersIn(rows, id, schoolClass.id),
    report: saved
      ? {
          lesson: saved.lesson,
          response: saved.response,
          observations: saved.observations,
          challenges: saved.challenges,
          suggestions: saved.suggestions,
          itemsToReplace: saved.itemsToReplace,
          savedByName: saved.savedByName,
          savedAt: saved.updatedAt,
        }
      : null,
    plannedLesson: planned.map((item) => item.topic).join("\n") || null,
  };
}

export function createClassReportRepository(store: MockStore): ClassReportRepository {
  function findClass(rows: Rows, actor: Actor, service: Service, classId: Id): SchoolClass {
    const found = classesAt(rows, actor, service).find((item) => item.id === classId);
    if (!found) throw notFoundError();
    return found;
  }

  return {
    async list(actor, serviceId) {
      assertCan(actor, "classReports.write");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        return classesAt(rows, actor, service).map(({ id, name }) => ({
          classId: id,
          name,
          present: rows.child_attendance.filter((item) => item.serviceId === serviceId && item.classId === id && item.status === "present").length,
          workers: workersIn(rows, serviceId, id),
          savedByName: reportOf(rows, serviceId, id)?.savedByName ?? null,
        }));
      });
    },

    async get(actor, serviceId, classId) {
      assertCan(actor, "classReports.write");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        return sheet(rows, actor, service, findClass(rows, actor, service, classId));
      });
    },

    async save(actor, serviceId, classId, texts) {
      assertCan(actor, "classReports.write");
      await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, serviceId);
        findClass(tx.rows, actor, service, classId);
        if (!Object.values(texts).some(Boolean)) throw new AppError("invalid", "Write something before you save.");
        const saved = reportOf(tx.rows, serviceId, classId);
        const values = { ...texts, savedByName: actor.name };
        if (saved) tx.update("class_reports", saved.id, values);
        else tx.insert("class_reports", { ...values, campusId: service.campusId, serviceId, classId });
      });
    },

    async download(actor, serviceId, classId) {
      assertCan(actor, "classReports.write");
      return store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, serviceId);
        const classes = classId
          ? [findClass(tx.rows, actor, service, classId)]
          : classesAt(tx.rows, actor, service).filter((item) => reportOf(tx.rows, serviceId, item.id));
        if (classes.length === 0) throw notFoundError();
        audit(tx, actor, "data.exported", {
          campusId: service.campusId,
          entityId: serviceId,
          detail: `Class reports as PDF, ${classes.map((item) => item.name).join(", ")}`,
        });
        return classes.map((item) => sheet(tx.rows, actor, service, item));
      });
    },
  };
}
