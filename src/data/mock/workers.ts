import type { WorkerAttendanceRepository, WorkerHistory, WorkerInput, WorkerRepository, WorkerRow, WorkerSummary } from "@/data/contracts";
import { workerPercentage } from "@/lib/attendance";
import { clockIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, can, campusOf } from "@/lib/permissions";
import type { Actor, Id, SchoolClass, Service, Worker } from "@/types";
import { campusRow, coversClass, isInCampus, toPhone, todayAt } from "./access";
import { audit } from "./audit";
import { findService, summarise } from "./services";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";

/** In class order, so the first one decides which block the worker is counted in. */
function classesOf(rows: Rows, workerId: Id): SchoolClass[] {
  const ids = new Set(rows.worker_class_assignments.filter((item) => item.workerId === workerId).map((item) => item.classId));
  return rows.classes.filter((item) => ids.has(item.id)).sort((a, b) => a.position - b.position);
}

const blockOf = (rows: Rows, campusId: Id, classId: Id | undefined): Id | null =>
  rows.campus_class_blocks.find((item) => item.campusId === campusId && item.classId === classId)?.blockId ?? null;

export function canSeeWorker(rows: Rows, actor: Actor, worker: Worker): boolean {
  return isInCampus(actor, worker) && (actor.role !== "coordinator" || classesOf(rows, worker.id).some((item) => coversClass(actor, item.id)));
}

export function findWorker(rows: Rows, actor: Actor, id: Id): Worker {
  const worker = rows.workers.find((item) => item.id === id);
  if (!worker || !canSeeWorker(rows, actor, worker)) throw notFoundError();
  return worker;
}

export const initialsOf = (name: string): string => {
  const words = name.split(/\s+/);
  return `${words[0]?.[0] ?? ""}${words.length > 1 ? (words.at(-1)?.[0] ?? "") : ""}`.toUpperCase();
};

function historyOf(rows: Rows, workerId: Id): WorkerHistory {
  const entries = rows.worker_attendance
    .filter((item) => item.workerId === workerId)
    .map((record) => ({ record, service: rows.services.find((item) => item.id === record.serviceId) as Service }))
    .filter(({ service }) => service.status === "closed")
    .sort((a, b) => `${b.service.date}${b.service.startTime}`.localeCompare(`${a.service.date}${a.service.startTime}`))
    .map(({ record, service }) => ({
      serviceId: service.id,
      date: service.date,
      serviceName: service.name,
      status: record.status,
      arrivalTime: record.arrivalTime,
    }));
  return { percentage: workerPercentage(entries.map((entry) => entry.status)), entries };
}

function describe(rows: Rows, worker: Worker): WorkerSummary {
  const classes = classesOf(rows, worker.id);
  const { id, campusId, fullName, photoFileId, roleTitle, status, phone } = worker;
  return {
    id,
    fullName,
    photoFileId,
    roleTitle,
    status,
    phone,
    initials: initialsOf(fullName),
    classes: classes.map((item) => ({ id: item.id, name: item.name, group: item.group })),
    blockIds: [...new Set(classes.map((item) => blockOf(rows, campusId, item.id)).filter((item) => item !== null))],
    percentage: historyOf(rows, id).percentage,
  };
}

/** Closing a service marks every active worker without a record absent, as it does for children. */
export function markRestOfWorkersAbsent(tx: Transaction, service: Service): void {
  const marked = new Set(tx.rows.worker_attendance.filter((item) => item.serviceId === service.id).map((item) => item.workerId));
  for (const worker of expectedWorkers(tx.rows, service)) {
    if (marked.has(worker.id)) continue;
    tx.insert("worker_attendance", {
      campusId: service.campusId,
      serviceId: service.id,
      workerId: worker.id,
      blockId: blockOf(tx.rows, service.campusId, classesOf(tx.rows, worker.id)[0]?.id),
      status: "absent",
      arrivalTime: null,
    });
  }
}

const expectedWorkers = (rows: Rows, service: Service): Worker[] =>
  rows.workers.filter((item) => item.campusId === service.campusId && item.status === "active" && item.dateJoined <= service.date);

export function createWorkerRepository(store: MockStore): WorkerRepository {
  function accountsFor(rows: Rows, campusId: Id, workerId: Id | null) {
    const used = new Set(rows.workers.filter((item) => item.id !== workerId).map((item) => item.staffId));
    return rows.staff_profiles.filter((item) => item.campusId === campusId && item.role !== "kiosk" && !used.has(item.id));
  }

  /** Classes outside a coordinator's blocks are kept as they were, because they cannot see or change them. */
  function saveClasses(tx: Transaction, actor: Actor, worker: Worker, classIds: Id[]): void {
    const chosen = new Set(classIds);
    if (classIds.some((id) => !coversClass(actor, id))) throw new AppError("invalid", "Choose classes in your own blocks.");
    if (actor.role === "coordinator" && chosen.size === 0) throw new AppError("invalid", "Choose at least one class.");
    const current = tx.rows.worker_class_assignments.filter((item) => item.workerId === worker.id);
    for (const row of current) if (coversClass(actor, row.classId) && !chosen.has(row.classId)) tx.remove("worker_class_assignments", row.id);
    for (const classId of chosen) {
      if (!current.some((item) => item.classId === classId)) {
        tx.insert("worker_class_assignments", { campusId: worker.campusId, workerId: worker.id, classId });
      }
    }
  }

  function prepare(tx: Transaction, actor: Actor, campusId: Id, workerId: Id | null, input: WorkerInput) {
    const { classIds, staffId, ...details } = input;
    if (staffId !== undefined) {
      assertCan(actor, "staff.manage");
      if (staffId && !accountsFor(tx.rows, campusId, workerId).some((item) => item.id === staffId)) {
        throw new AppError("invalid", "Choose an account from this campus that no other worker uses.");
      }
    }
    if (details.dateJoined > todayAt(tx.rows, campusId, tx.now)) throw new AppError("invalid", "The date joined cannot be in the future.");
    return { classIds, values: { ...details, phone: toPhone(tx.rows, campusId, details.phone), ...(staffId === undefined ? {} : { staffId }) } };
  }

  return {
    async list(actor) {
      assertCan(actor, "workers.manage");
      return store.read((rows) =>
        rows.workers
          .filter((item) => canSeeWorker(rows, actor, item))
          .map((item) => describe(rows, item))
          .sort((a, b) => a.fullName.localeCompare(b.fullName)),
      );
    },

    async get(actor, id) {
      assertCan(actor, "workers.manage");
      return store.read((rows) => {
        const worker = findWorker(rows, actor, id);
        const { email, birthDay, birthMonth, birthYear, dateJoined, staffId } = worker;
        return {
          ...describe(rows, worker),
          email,
          birthDay,
          birthMonth,
          birthYear,
          dateJoined,
          staffId,
          countryCode: campusRow(rows, worker.campusId).phoneCountryCode,
          history: historyOf(rows, id),
        };
      });
    },

    async create(actor, input) {
      assertCan(actor, "workers.manage");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const { classIds, values } = prepare(tx, actor, campusId, null, input);
        const worker = tx.insert("workers", { staffId: null, ...values, campusId, photoFileId: null, status: "active" });
        saveClasses(tx, actor, worker, classIds);
        return worker.id;
      });
    },

    async update(actor, id, input) {
      assertCan(actor, "workers.manage");
      await store.write(actor.staffId, (tx) => {
        const worker = findWorker(tx.rows, actor, id);
        const { classIds, values } = prepare(tx, actor, worker.campusId, id, input);
        tx.update("workers", id, values);
        saveClasses(tx, actor, worker, classIds);
      });
    },

    async setStatus(actor, id, status) {
      assertCan(actor, "workers.manage");
      await store.write(actor.staffId, (tx) => void tx.update("workers", findWorker(tx.rows, actor, id).id, { status }));
    },

    async accountOptions(actor, workerId) {
      assertCan(actor, "staff.manage");
      const campusId = campusOf(actor);
      return store.read((rows) =>
        accountsFor(rows, campusId, workerId)
          .map((item) => ({ id: item.id, name: item.fullName }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    },

    async mine(actor) {
      assertCan(actor, "staffArea.view");
      return store.read((rows) => {
        const worker = rows.workers.find((item) => item.staffId === actor.staffId);
        return worker ? historyOf(rows, worker.id) : null;
      });
    },
  };
}

export function createWorkerAttendanceRepository(store: MockStore): WorkerAttendanceRepository {
  return {
    async register(actor, serviceId) {
      assertCan(actor, "workers.manage");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        const row = (worker: Worker, mark: Pick<WorkerRow, "status" | "arrivalTime" | "blockId">): WorkerRow => ({
          workerId: worker.id,
          name: worker.fullName,
          initials: initialsOf(worker.fullName),
          photoFileId: worker.photoFileId,
          roleTitle: worker.roleTitle,
          classNames: classesOf(rows, worker.id).map((item) => item.name),
          ...mark,
        });
        const list: WorkerRow[] = [];
        const others: Pick<WorkerRow, "status" | "blockId">[] = [];
        const records = rows.worker_attendance.filter((item) => item.serviceId === serviceId);
        for (const { workerId, status, arrivalTime, blockId } of records) {
          const worker = rows.workers.find((item) => item.id === workerId) as Worker;
          if (canSeeWorker(rows, actor, worker)) list.push(row(worker, { status, arrivalTime, blockId }));
          else if (blockId && actor.blockIds.includes(blockId)) others.push({ status, blockId });
        }
        if (service.status === "open") {
          const marked = new Set(records.map((item) => item.workerId));
          for (const worker of expectedWorkers(rows, service)) {
            if (marked.has(worker.id) || !canSeeWorker(rows, actor, worker)) continue;
            const blockId = blockOf(rows, service.campusId, classesOf(rows, worker.id)[0]?.id);
            list.push(row(worker, { status: null, arrivalTime: null, blockId }));
          }
        }
        const usedBlockIds = new Set([...list, ...others].map((item) => item.blockId));
        return {
          service: summarise(rows, actor, service),
          rows: list.sort((a, b) => a.name.localeCompare(b.name)),
          others,
          blocks: rows.blocks
            .filter((item) => usedBlockIds.has(item.id))
            .sort((a, b) => a.position - b.position)
            .map(({ id, name }) => ({ id, name })),
        };
      });
    },

    async mark(actor, serviceId, workerId, mark) {
      assertCan(actor, "workers.manage");
      return store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const service = findService(rows, actor, serviceId);
        const worker = findWorker(rows, actor, workerId);
        if (worker.campusId !== service.campusId) throw notFoundError();
        if (service.status === "closed") throw new AppError("conflict", "This service is closed. Correct it with a reason instead.");
        const record = rows.worker_attendance.find((item) => item.serviceId === serviceId && item.workerId === workerId);
        if (!mark) {
          if (record) tx.remove("worker_attendance", record.id);
          return null;
        }
        if (!record && (worker.status !== "active" || worker.dateJoined > service.date)) {
          throw new AppError("invalid", "This worker was not expected at this service.");
        }
        const today = todayAt(rows, service.campusId, tx.now);
        const served = mark.status === "present" || mark.status === "late";
        if (served && service.date > today) throw new AppError("invalid", "This service has not started yet.");
        const timeNow = service.date === today ? clockIn(campusRow(rows, service.campusId).timezone, tx.now) : null;
        const arrivalTime = served ? (mark.arrivalTime ?? record?.arrivalTime ?? timeNow) : null;
        const saved = { status: mark.status, arrivalTime };
        if (record) tx.update("worker_attendance", record.id, saved);
        else {
          const blockId = blockOf(rows, service.campusId, classesOf(rows, workerId)[0]?.id);
          tx.insert("worker_attendance", { campusId: service.campusId, serviceId, workerId, blockId, ...saved });
        }
        return saved;
      });
    },

    async correct(actor, serviceId, workerId, status, reason) {
      assertCan(actor, "workers.manage");
      if (!can(actor, "attendance.correct")) throw new AppError("forbidden", "You do not have permission to do that.");
      await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, serviceId);
        if (service.status !== "closed") throw new AppError("conflict", "This service is still open. Change the register instead.");
        findWorker(tx.rows, actor, workerId);
        const record = tx.rows.worker_attendance.find((item) => item.serviceId === serviceId && item.workerId === workerId);
        if (!record) throw new AppError("invalid", "This worker was not expected at this service.");
        if (record.status === status) throw new AppError("invalid", "That is already the saved answer.");
        const before = record.status;
        const served = status === "present" || status === "late";
        tx.update("worker_attendance", record.id, { status, arrivalTime: served ? record.arrivalTime : null });
        audit(tx, actor, "attendance.corrected", {
          campusId: service.campusId,
          entityId: record.id,
          detail: `Worker: ${before} to ${status}. Reason: ${reason}`,
        });
      });
    },
  };
}
