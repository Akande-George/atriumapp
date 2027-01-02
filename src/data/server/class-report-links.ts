import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { ClassReportLinkRepository } from "@/data/contracts";
import { addDays } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { assertCan } from "@/lib/permissions";
import { normalisePhone } from "@/lib/phone";
import type { Id, Service, Worker } from "@/types";
import { campusRow, todayAt } from "./access";
import { sessionKey } from "./auth";
import { classesAt, findClass, reportOf } from "./class-reports";
import { addTry, clientKey, triesUsed, writeCounted } from "./limits";
import { classIdsOf, postName, postsFor } from "./schedule-rules";
import { findService } from "./services";
import type { DataStore } from "./store";
import { isConfigured } from "./supabase";
import type { Rows } from "./tables";

/** Late reports still get in, but an old link does not work for ever. */
const DAYS_AFTER_SERVICE = 7;
/** Numbers no worker has. Everyone in one church building can share a network. */
const WRONG_PER_NETWORK = 20;
const WRONG_WINDOW_MINUTES = 5;
const WRONG_PER_SERVICE_PER_DAY = 200;
const DAY_MINUTES = 24 * 60;

const oldLink = () => new AppError("not_found", "This link no longer works. Ask a leader for a new one.");

export function createClassReportLinkRepository(store: DataStore): ClassReportLinkRepository {
  const key = () => createHmac("sha256", sessionKey()).update("atrium-class-report-link").digest();
  const mac = (serviceId: Id) => createHmac("sha256", key()).update(serviceId).digest().subarray(0, 16);

  const isCurrent = (rows: Rows, service: Service) => {
    const { active } = campusRow(rows, service.campusId);
    return active && todayAt(rows, service.campusId, store.now()) <= addDays(service.date, DAYS_AFTER_SERVICE);
  };

  /** The service comes only from a link we signed, so changing the address never opens another one. */
  function serviceOf(rows: Rows, token: string): Service | null {
    const [serviceId, signature, ...rest] = token.split(".");
    const given = Buffer.from(signature ?? "", "base64url");
    if (rest.length > 0 || given.length !== 16 || !timingSafeEqual(given, mac(serviceId))) return null;
    const service = rows.services.find((item) => item.id === serviceId);
    return service && isCurrent(rows, service) ? service : null;
  }

  function workersWith(rows: Rows, service: Service, typed: string): Worker[] {
    const phone = normalisePhone(typed, campusRow(rows, service.campusId).phoneCountryCode);
    return rows.workers.filter((item) => item.campusId === service.campusId && item.status === "active" && item.phone === phone);
  }

  /** Runs for the active workers who have this number. Wrong numbers are counted, so nobody can search for one. */
  const withWorkers = <Result>(
    token: string,
    phone: string,
    client: string | null,
    run: (tx: Parameters<Parameters<DataStore["write"]>[1]>[0], service: Service, workers: Worker[]) => Result | AppError,
  ): Promise<Result> =>
    writeCounted(store, null, (tx) => {
      const service = serviceOf(tx.rows, token);
      if (!service) return oldLink();
      const networkKey = `report-link:${clientKey(client)}`;
      const dayKey = `report-link-day:${service.id}`;
      if (triesUsed(tx.rows, networkKey, tx.now) >= WRONG_PER_NETWORK || triesUsed(tx.rows, dayKey, tx.now) >= WRONG_PER_SERVICE_PER_DAY) {
        return new AppError("rate_limited", "Too many wrong numbers. Try again later, or sign in to write the report.");
      }
      const workers = workersWith(tx.rows, service, phone);
      if (workers.length === 0) {
        addTry(tx, networkKey, WRONG_WINDOW_MINUTES);
        addTry(tx, dayKey, DAY_MINUTES);
        return new AppError("invalid", "No active worker in this campus has this number. Check it, or ask a leader to look at your details.");
      }
      return run(tx, service, workers);
    });

  return {
    async create(actor, serviceId) {
      assertCan(actor, "classReports.write");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        return isCurrent(rows, service) ? `${serviceId}.${mac(serviceId).toString("base64url")}` : null;
      });
    },

    async open(token) {
      if (!isConfigured()) return null;
      return store.read((rows) => {
        const service = serviceOf(rows, token);
        if (!service) return null;
        const { id, name, date, startTime } = service;
        return {
          logoText: campusRow(rows, service.campusId).logoText,
          service: { name, date, startTime },
          classes: classesAt(rows, service).map((item) => ({
            id: item.id,
            name: item.name,
            present: rows.child_attendance.filter((row) => row.serviceId === id && row.classId === item.id && row.status === "present").length,
            isWritten: reportOf(rows, id, item.id) !== undefined,
          })),
        };
      });
    },

    findWorkers: async (token, phone, client) =>
      withWorkers(token, phone, client, ({ rows }, service, workers) =>
        workers.map((worker) => {
          const posts = postsFor(rows, service.id, worker.id);
          return { id: worker.id, name: worker.fullName, duties: posts.map((post) => postName(rows, post)), classIds: classIdsOf(posts) };
        }),
      ),

    submit: async (token, { phone, workerId, classId, texts }, client) =>
      withWorkers(token, phone, client, (tx, service, workers): { saved: true } | AppError => {
        const worker = workers.find((item) => item.id === workerId);
        if (!worker) return new AppError("invalid", "Enter your phone number again.");
        findClass(tx.rows, service, classId);
        if (!Object.values(texts).some(Boolean)) return new AppError("invalid", "Write something before you save.");
        const values = { ...texts, savedByName: worker.fullName };
        const before = reportOf(tx.rows, service.id, classId);
        if (before) {
          // Sent twice, because the first reply was lost.
          const isSame = Object.entries(values).every(([name, value]) => before[name as keyof typeof values] === value);
          return isSame ? { saved: true } : new AppError("conflict", "This class has a report already. Sign in to change it.");
        }
        tx.insert("class_reports", { ...values, campusId: service.campusId, serviceId: service.id, classId });
        return { saved: true };
      }),
  };
}
