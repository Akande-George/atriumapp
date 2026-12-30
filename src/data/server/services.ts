import type { ServiceRepository, ServiceSummary } from "@/data/contracts";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, campusOf } from "@/lib/permissions";
import type { Actor, Id, Service } from "@/types";
import { campusRow, isInCampus, todayAt } from "./access";
import { markRestAbsent } from "./attendance";
import { audit } from "./audit";
import { startSchedule } from "./schedule-rules";
import type { DataStore } from "./store";
import type { Rows } from "./tables";
import { markRestOfWorkersAbsent } from "./workers";

export function findService(rows: Rows, actor: Actor, id: Id): Service {
  const service = rows.services.find((item) => item.id === id);
  if (!service || !isInCampus(actor, service)) throw notFoundError();
  return service;
}

export function summarise(rows: Rows, service: Service): ServiceSummary {
  const { id, campusId, date, name, startTime, status } = service;
  return {
    id,
    campusId,
    date,
    name,
    startTime,
    status,
    present: rows.child_attendance.filter((item) => item.serviceId === id && item.status === "present").length,
    signedIn: rows.check_ins.filter((item) => item.serviceId === id && !item.signedOutAt).length,
  };
}

/** Everything that belongs to one service. A record comes before the ones it points to. */
const BELONGS_TO_SERVICE = [
  "check_ins",
  "pickup_codes",
  "child_attendance",
  "worker_attendance",
  "class_reports",
  "service_reports",
  "service_duties",
  "service_posts",
  "service_schedules",
] as const;

const nameTaken = (rows: Rows, campusId: Id, date: string, name: string, exceptId?: Id): boolean =>
  rows.services.some(
    (item) => item.campusId === campusId && item.date === date && item.name.toLowerCase() === name.toLowerCase() && item.id !== exceptId,
  );
const nameTakenError = () => new AppError("conflict", "There is already a service with this name on that day.");

export function createServiceRepository(store: DataStore): ServiceRepository {
  return {
    async list(actor) {
      assertCan(actor, "services.view");
      const campusId = campusOf(actor);
      return store.read((rows) =>
        rows.services
          .filter((service) => service.campusId === campusId)
          .sort((a, b) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`))
          .map((service) => summarise(rows, service)),
      );
    },

    async get(actor, id) {
      assertCan(actor, "services.view");
      return store.read((rows) => summarise(rows, findService(rows, actor, id)));
    },

    async create(actor, input) {
      assertCan(actor, "services.manage");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        if (!campusRow(tx.rows, campusId).setupComplete) throw new AppError("invalid", "Finish the block setup before adding a service.");
        if (nameTaken(tx.rows, campusId, input.date, input.name)) throw nameTakenError();
        const service = tx.insert("services", { ...input, campusId, status: "open", closedAt: null });
        startSchedule(tx, service);
        return service.id;
      });
    },

    async update(actor, id, input) {
      assertCan(actor, "services.manage");
      await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, id);
        if (service.status === "closed") throw new AppError("conflict", "This service is closed.");
        if (nameTaken(tx.rows, service.campusId, input.date, input.name, id)) throw nameTakenError();
        if (input.date !== service.date && tx.rows.child_attendance.some((item) => item.serviceId === id)) {
          throw new AppError("conflict", "The register has been started, so the date cannot change.");
        }
        tx.update("services", id, input);
      });
    },

    async close(actor, id) {
      assertCan(actor, "services.manage");
      await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, id);
        if (service.status === "closed") return;
        if (service.date > todayAt(tx.rows, service.campusId, tx.now)) throw new AppError("invalid", "This service has not started yet.");
        const { signedIn } = summarise(tx.rows, service);
        if (signedIn > 0) {
          const who = signedIn === 1 ? "1 child is" : `${signedIn} children are`;
          throw new AppError("conflict", `${who} still signed in. Record each pickup before closing.`);
        }
        markRestAbsent(tx, service);
        markRestOfWorkersAbsent(tx, service);
        for (const code of tx.rows.pickup_codes.filter((item) => item.serviceId === id && item.status === "open")) {
          tx.update("pickup_codes", code.id, { status: "closed" });
        }
        tx.update("services", id, { status: "closed", closedAt: tx.now.toISOString() });
      });
    },

    async deletePermanently(actor, id, typedName) {
      assertCan(actor, "services.delete");
      await store.write(actor.staffId, (tx) => {
        const service = findService(tx.rows, actor, id);
        if (typedName.trim().toLowerCase() !== service.name.trim().toLowerCase()) throw new AppError("invalid", "The name does not match.");
        if (summarise(tx.rows, service).signedIn > 0) {
          throw new AppError("conflict", "Children are still signed in to this service. Record each pickup first.");
        }
        for (const table of BELONGS_TO_SERVICE) {
          for (const row of tx.rows[table].filter((item) => item.serviceId === id)) tx.remove(table, row.id);
        }
        tx.remove("services", id);
        audit(tx, actor, "service.deleted", {
          campusId: service.campusId,
          entityId: id,
          detail: `Service on ${service.date} at ${service.startTime} permanently deleted with all its records`,
        });
      });
    },
  };
}
