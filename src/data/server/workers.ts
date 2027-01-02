import type { FileStorage, WorkerAttendanceRepository, WorkerHistory, WorkerInput, WorkerRepository, WorkerRow, WorkerSummary } from "@/data/contracts";
import { oneADay, workerPercentage } from "@/lib/attendance";
import { clockIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { initialsOf } from "@/lib/initials";
import { assertCan, campusOf } from "@/lib/permissions";
import type { Actor, Id, Service, Worker } from "@/types";
import { campusRow, isInCampus, toPhone, todayAt } from "./access";
import { audit } from "./audit";
import { blockAt, placeAt, workerOf } from "./schedule-rules";
import { findService, summarise } from "./services";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

/** Active, and here by the day of the service. Only those on the schedule become absent when nobody marks them. */
export const expectedAt = (worker: Worker, service: Service): boolean => worker.status === "active" && worker.dateJoined <= service.date;

/** The same checks whoever fills them in. */
export function checkDetails<Details extends Pick<Worker, "phone" | "dateJoined">>(tx: Transaction, campusId: Id, details: Details): Details {
  if (details.dateJoined > todayAt(tx.rows, campusId, tx.now)) throw new AppError("invalid", "The date joined cannot be in the future.");
  return { ...details, phone: toPhone(tx.rows, campusId, details.phone) };
}

export function findWorker(rows: Rows, actor: Actor, id: Id): Worker {
  const worker = rows.workers.find((item) => item.id === id);
  if (!worker || !isInCampus(actor, worker)) throw notFoundError();
  return worker;
}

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
      place: placeAt(rows, service.id, workerId),
      status: record.status,
      arrivalTime: record.arrivalTime,
    }));
  return { percentage: workerPercentage(oneADay(entries)), entries };
}

function describe(rows: Rows, worker: Worker): WorkerSummary {
  const { id, fullName, photoFileId, roleTitle, status, phone } = worker;
  return {
    id,
    fullName,
    photoFileId,
    roleTitle,
    status,
    phone,
    initials: initialsOf(fullName),
    percentage: historyOf(rows, id).percentage,
    hasAccount: worker.staffId !== null,
    hasFilledDetails: Boolean(worker.detailsFilledAt),
  };
}

/** Closing a service marks everyone who had a duty and no record absent. Nobody else was expected. */
export function markRestOfWorkersAbsent(tx: Transaction, service: Service): void {
  const marked = new Set(tx.rows.worker_attendance.filter((item) => item.serviceId === service.id).map((item) => item.workerId));
  for (const { worker, blockId } of expectedWorkers(tx.rows, service)) {
    if (marked.has(worker.id)) continue;
    tx.insert("worker_attendance", {
      campusId: service.campusId,
      serviceId: service.id,
      workerId: worker.id,
      blockId,
      status: "absent",
      arrivalTime: null,
    });
  }
}

const expectedWorkers = (rows: Rows, service: Service): { worker: Worker; blockId: Id | null }[] =>
  [...new Set(rows.service_duties.filter((item) => item.serviceId === service.id).map((item) => item.workerId))]
    .map((id) => ({ worker: rows.workers.find((item) => item.id === id) as Worker, blockId: blockAt(rows, service.id, id) }))
    .filter(({ worker }) => expectedAt(worker, service));

export function createWorkerRepository(store: DataStore, storage: FileStorage): WorkerRepository {
  function accountsFor(rows: Rows, campusId: Id, workerId: Id | null) {
    const used = new Set(rows.workers.filter((item) => item.id !== workerId).map((item) => item.staffId));
    return rows.staff_profiles.filter((item) => item.campusId === campusId && item.role !== "kiosk" && !used.has(item.id));
  }

  function prepare(tx: Transaction, actor: Actor, campusId: Id, workerId: Id | null, input: WorkerInput) {
    const { staffId, ...details } = input;
    if (staffId !== undefined) {
      assertCan(actor, "staff.manage");
      if (staffId && !accountsFor(tx.rows, campusId, workerId).some((item) => item.id === staffId)) {
        throw new AppError("invalid", "Choose an account from this campus that no other worker uses.");
      }
    }
    return { ...checkDetails(tx, campusId, details), ...(staffId === undefined ? {} : { staffId }) };
  }

  const add = (tx: Transaction, actor: Actor, campusId: Id, input: WorkerInput): Id =>
    tx.insert("workers", { staffId: null, detailsFilledAt: null, ...prepare(tx, actor, campusId, null, input), campusId, photoFileId: null, status: "active" }).id;

  return {
    async list(actor) {
      assertCan(actor, "workers.view");
      return store.read((rows) =>
        rows.workers
          .filter((item) => isInCampus(actor, item))
          .map((item) => describe(rows, item))
          .sort((a, b) => a.fullName.localeCompare(b.fullName)),
      );
    },

    async get(actor, id) {
      assertCan(actor, "workers.view");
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
      return store.write(actor.staffId, (tx) => add(tx, actor, campusId, input));
    },

    async createMany(actor, inputs) {
      assertCan(actor, "workers.manage");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => inputs.map((input) => add(tx, actor, campusId, input)).length);
    },

    async update(actor, id, input) {
      assertCan(actor, "workers.manage");
      await store.write(actor.staffId, (tx) => {
        const worker = findWorker(tx.rows, actor, id);
        tx.update("workers", id, prepare(tx, actor, worker.campusId, id, input));
      });
    },

    async setStatus(actor, id, status) {
      assertCan(actor, "workers.manage");
      await store.write(actor.staffId, (tx) => {
        const worker = findWorker(tx.rows, actor, id);
        if (worker.status === status) return;
        audit(tx, actor, "staff.updated", { campusId: worker.campusId, entityId: id, detail: `Worker changed from ${worker.status} to ${status}` });
        tx.update("workers", id, { status });
      });
    },

    async deletePermanently(actor, id) {
      assertCan(actor, "workers.manage");
      const photoFileId = await store.write(actor.staffId, (tx) => {
        const worker = findWorker(tx.rows, actor, id);
        for (const table of ["worker_attendance", "service_duties"] as const) {
          for (const row of tx.rows[table].filter((item) => item.workerId === id)) tx.remove(table, row.id);
        }
        for (const plan of tx.rows.campus_lessons.filter((item) => item.teacherWorkerId === id)) {
          tx.update("campus_lessons", plan.id, { teacherWorkerId: null });
        }
        tx.remove("workers", id);
        if (worker.photoFileId) tx.remove("stored_files", worker.photoFileId);
        audit(tx, actor, "staff.updated", { campusId: worker.campusId, entityId: id, detail: "Worker permanently deleted" });
        return worker.photoFileId;
      });
      if (photoFileId) await storage.remove(photoFileId);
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
        const worker = workerOf(rows, actor.staffId);
        return worker ? historyOf(rows, worker.id) : null;
      });
    },
  };
}

export function createWorkerAttendanceRepository(store: DataStore): WorkerAttendanceRepository {
  return {
    async register(actor, serviceId) {
      assertCan(actor, "workers.view");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        const row = (worker: Worker, mark: Pick<WorkerRow, "status" | "arrivalTime" | "blockId">): WorkerRow => ({
          workerId: worker.id,
          name: worker.fullName,
          initials: initialsOf(worker.fullName),
          photoFileId: worker.photoFileId,
          roleTitle: worker.roleTitle,
          place: placeAt(rows, serviceId, worker.id),
          ...mark,
        });
        const list: WorkerRow[] = [];
        const records = rows.worker_attendance.filter((item) => item.serviceId === serviceId);
        for (const { workerId, status, arrivalTime, blockId } of records) {
          list.push(row(rows.workers.find((item) => item.id === workerId) as Worker, { status, arrivalTime, blockId }));
        }
        if (service.status === "open") {
          const marked = new Set(records.map((item) => item.workerId));
          for (const worker of rows.workers.filter((item) => item.campusId === service.campusId && expectedAt(item, service))) {
            if (marked.has(worker.id)) continue;
            list.push(row(worker, { status: null, arrivalTime: null, blockId: blockAt(rows, serviceId, worker.id) }));
          }
        }
        const usedBlockIds = new Set(list.map((item) => item.blockId));
        return {
          service: summarise(rows, service),
          // People on the schedule come first.
          rows: list.sort((a, b) => Number(a.place === null) - Number(b.place === null) || a.name.localeCompare(b.name)),
          blocks: rows.blocks
            .filter((item) => usedBlockIds.has(item.id))
            .sort((a, b) => a.position - b.position)
            .map(({ id, name }) => ({ id, name })),
        };
      });
    },

    async mark(actor, serviceId, workerId, mark) {
      assertCan(actor, "attendance.mark");
      return store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const service = findService(rows, actor, serviceId);
        const worker = findWorker(rows, actor, workerId);
        if (worker.campusId !== service.campusId) throw notFoundError();
        if (service.status === "closed") throw new AppError("conflict", "This service is closed. Correct it with a reason instead.");
        const record = rows.worker_attendance.find((item) => item.serviceId === serviceId && item.workerId === workerId);
        const blockId = record ? record.blockId : blockAt(rows, serviceId, workerId);
        if (!mark) {
          if (record) tx.remove("worker_attendance", record.id);
          return null;
        }
        if (!record && !expectedAt(worker, service)) throw new AppError("invalid", "This person is not active, or joined after this service.");
        const today = todayAt(rows, service.campusId, tx.now);
        const served = mark.status === "present" || mark.status === "late";
        if (served && service.date > today) throw new AppError("invalid", "This service has not started yet.");
        const timeNow = service.date === today ? clockIn(campusRow(rows, service.campusId).timezone, tx.now) : null;
        const arrivalTime = served ? (mark.arrivalTime ?? record?.arrivalTime ?? timeNow) : null;
        const saved = { status: mark.status, arrivalTime };
        if (record) tx.update("worker_attendance", record.id, saved);
        else tx.insert("worker_attendance", { campusId: service.campusId, serviceId, workerId, blockId, ...saved });
        return saved;
      });
    },

    async correct(actor, serviceId, workerId, status, reason) {
      assertCan(actor, "attendance.correct");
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
