import type { ServiceReportRepository, SubmittedServiceReport } from "@/data/contracts";
import { countAttendance, countWorkers } from "@/lib/attendance";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan, can } from "@/lib/permissions";
import type { Actor, Id, ReportTexts, Service, ServiceReport, ServiceReportNumbers } from "@/types";
import { campusRow, isInCampus } from "./access";
import { audit } from "./audit";
import { findService } from "./services";
import type { MockStore, Transaction } from "./store";
import type { Rows } from "./tables";

const versionsOf = (rows: Rows, serviceId: Id): ServiceReport[] =>
  rows.service_reports.filter((item) => item.serviceId === serviceId).sort((a, b) => b.version - a.version);

/** The newest version, draft or submitted. */
export const latestReport = (rows: Rows, serviceId: Id): ServiceReport | undefined => versionsOf(rows, serviceId)[0];

const isSubmitted = (report: ServiceReport): report is SubmittedServiceReport => report.status === "submitted";
export const latestSubmitted = (rows: Rows, serviceId: Id): SubmittedServiceReport | undefined => versionsOf(rows, serviceId).find(isSubmitted);

/** Reports hold numbers only. This catches a phone number or a child's full name typed by mistake. */
export function assertNoChildDetails(rows: Rows, campusId: Id | null, texts: Record<string, string | null>, place = ""): void {
  const text = Object.values(texts).filter(Boolean).join("\n").toLowerCase();
  if (/\d(?:[\s().\/-]{0,3}\d){9,}/.test(text)) throw new AppError("invalid", `Take out the phone number${place}. Reports hold numbers of people only.`);
  const named = rows.children.some(
    (child) =>
      (campusId === null || child.campusId === campusId) &&
      [child.firstName, child.preferredName].some((first) => first && text.includes(`${first} ${child.lastName}`.toLowerCase())),
  );
  if (named) throw new AppError("invalid", `Take out the child's name${place}. Reports never name children.`);
}

function lessonsTaught(rows: Rows, service: Service): ServiceReportNumbers["lessons"] {
  const taught = rows.campus_lessons.filter(
    (item) => item.campusId === service.campusId && item.date === service.date && item.status === "taught",
  );
  return taught
    .map((plan) => rows.lessons.find((item) => item.id === plan.lessonId)!)
    .filter((lesson) => !lesson.archived)
    .map(({ topic, biblePassage, classId }) => ({
      topic,
      biblePassage,
      className: rows.classes.find((item) => item.id === classId)?.name ?? null,
    }));
}

/** Everything the app fills in. It holds counts and place names, and nothing about any one child. */
export function reportNumbers(rows: Rows, service: Service): ServiceReportNumbers {
  const recordsOf = (serviceId: Id) =>
    rows.child_attendance
      .filter((item) => item.serviceId === serviceId)
      .map((item) => ({ ...item, gender: rows.children.find((child) => child.id === item.childId)?.gender ?? null }));
  const workersOf = (serviceId: Id) => countWorkers(rows.worker_attendance.filter((item) => item.serviceId === serviceId).map((item) => item.status));

  const campus = campusRow(rows, service.campusId);
  const records = recordsOf(service.id);
  const { present, absent, excused, firstTimers, boys, girls } = countAttendance(records);
  const workers = workersOf(service.id);
  const inPlace = (name: string, own: typeof records) => {
    const counts = countAttendance(own);
    return { name, present: counts.present, absent: counts.absent, excused: counts.excused };
  };
  const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;
  const blocks = rows.blocks.filter((block) => records.some((item) => item.blockId === block.id)).sort(byPosition);

  const [before] = rows.services
    .filter(
      (item) =>
        item.campusId === service.campusId &&
        item.status === "closed" &&
        item.date < service.date &&
        item.name.toLowerCase() === service.name.toLowerCase(),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  const beforeCounts = before && countAttendance(recordsOf(before.id));

  return {
    campusName: campus.name,
    logoText: campus.logoText,
    date: service.date,
    serviceName: service.name,
    startTime: service.startTime,
    counts: { present, absent, excused, firstTimers, boys, girls },
    classes: rows.classes
      .filter((item) => records.some((record) => record.classId === item.id))
      .sort(byPosition)
      .map((item) => inPlace(item.name, records.filter((record) => record.classId === item.id))),
    blocks: blocks.length > 1 ? blocks.map((block) => inPlace(block.name, records.filter((item) => item.blockId === block.id))) : [],
    workers: { present: workers.present, late: workers.late, absent: workers.absent, excused: workers.excused },
    lessons: lessonsTaught(rows, service),
    previous: beforeCounts
      ? { date: before.date, present: beforeCounts.present, firstTimers: beforeCounts.firstTimers, workersServed: workersOf(before.id).served }
      : null,
  };
}

const sharesDay = (rows: Rows, service: Service): boolean =>
  rows.services.some((item) => item.id !== service.id && item.campusId === service.campusId && item.date === service.date);

export function createServiceReportRepository(store: MockStore): ServiceReportRepository {
  function saveTexts(tx: Transaction, actor: Actor, serviceId: Id, texts: ReportTexts): { service: Service; report: ServiceReport } {
    const service = findService(tx.rows, actor, serviceId);
    if (service.status !== "closed") throw new AppError("conflict", "Close the service before writing its report.");
    assertNoChildDetails(tx.rows, service.campusId, texts);
    const latest = latestReport(tx.rows, serviceId);
    if (latest?.status === "draft") return { service, report: tx.update("service_reports", latest.id, texts) };
    const report = tx.insert("service_reports", {
      ...texts,
      campusId: service.campusId,
      serviceId,
      version: (latest?.version ?? 0) + 1,
      status: "draft",
      preparedByName: actor.name,
      submittedByName: null,
      submittedAt: null,
      numbers: null,
    });
    return { service, report };
  }

  return {
    async forService(actor, serviceId) {
      assertCan(actor, "reports.view");
      return store.read((rows) => {
        const service = findService(rows, actor, serviceId);
        const { id, date, name, startTime, status } = service;
        const latest = latestReport(rows, serviceId);
        return {
          service: { id, date, name, startTime, status },
          live: reportNumbers(rows, service),
          // Unfinished words are only for the people who write them.
          draft: latest?.status === "draft" && can(actor, "reports.submit") ? latest : null,
          submitted: versionsOf(rows, serviceId).filter(isSubmitted),
          sharesDay: sharesDay(rows, service),
        };
      });
    },

    async saveDraft(actor, serviceId, texts) {
      assertCan(actor, "reports.submit");
      await store.write(actor.staffId, (tx) => void saveTexts(tx, actor, serviceId, texts));
    },

    async submit(actor, serviceId, texts) {
      assertCan(actor, "reports.submit");
      await store.write(actor.staffId, (tx) => {
        const { service, report } = saveTexts(tx, actor, serviceId, texts);
        const numbers = reportNumbers(tx.rows, service);
        const typed = [service.name, ...numbers.lessons.flatMap(({ topic, biblePassage }) => [topic, biblePassage])];
        assertNoChildDetails(tx.rows, service.campusId, Object.fromEntries(typed.entries()), " from the service name or lesson");
        tx.update("service_reports", report.id, {
          status: "submitted",
          submittedByName: actor.name,
          submittedAt: tx.now.toISOString(),
          numbers,
        });
      });
    },

    async download(actor, id) {
      assertCan(actor, "reports.view");
      return store.write(actor.staffId, (tx) => {
        const { rows } = tx;
        const report = rows.service_reports.find((item) => item.id === id);
        if (!report || !isInCampus(actor, report) || !isSubmitted(report)) throw notFoundError();
        const service = findService(rows, actor, report.serviceId);
        audit(tx, actor, "data.exported", { campusId: report.campusId, entityId: id, detail: `Service report PDF, version ${report.version}` });
        return { report, sharesDay: sharesDay(rows, service), timezone: campusRow(rows, report.campusId).timezone };
      });
    },
  };
}
