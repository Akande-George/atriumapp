import type { OverallReportRepository, Period } from "@/data/contracts";
import { addDays, daysBetween, todayIn } from "@/lib/dates";
import { AppError, notFoundError } from "@/lib/errors";
import { assertCan } from "@/lib/permissions";
import type { Actor, Campus, Id, OverallCampus, OverallNumbers, OverallReport, OverallReportTexts, Service } from "@/types";
import { audit } from "./audit";
import { differentChildren, isWithin } from "./reports";
import { assertNoChildDetails, latestReport, latestSubmitted } from "./service-reports";
import type { DataStore, Transaction } from "./store";
import type { Rows } from "./tables";

const MAX_DAYS = 366;
const oldestFirst = (a: Service, b: Service) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`);
const total = (items: OverallCampus[], key: "attendance" | "firstTimers" | "workersServed") => items.reduce((sum, item) => sum + item[key], 0);

/** Active campuses, plus any that submitted a report in the period before being turned off. */
function campusesFor(rows: Rows, period: Period): Campus[] {
  const reported = new Set(
    rows.services.filter((item) => isWithin(item, period) && latestSubmitted(rows, item.id)).map((item) => item.campusId),
  );
  return rows.campuses.filter((item) => item.active || reported.has(item.id)).sort((a, b) => a.name.localeCompare(b.name));
}

function campusNumbers(rows: Rows, campus: Campus, period: Period): Omit<OverallCampus, "previousAttendance"> {
  const services = rows.services.filter((item) => item.campusId === campus.id && isWithin(item, period)).sort(oldestFirst);
  const reports = services.flatMap((service) => latestSubmitted(rows, service.id) ?? []);
  const reported = new Set(reports.map((item) => item.serviceId));
  return {
    campusId: campus.id,
    name: campus.name,
    submitted: reports.length > 0,
    missingServices: services.length - reports.length,
    attendance: reports.reduce((sum, { numbers }) => sum + numbers.counts.present, 0),
    firstTimers: reports.reduce((sum, { numbers }) => sum + numbers.counts.firstTimers, 0),
    workersServed: reports.reduce((sum, { numbers }) => sum + numbers.workers.present + numbers.workers.late, 0),
    differentChildren: differentChildren(rows.child_attendance.filter((item) => reported.has(item.serviceId))),
    services: reports.map(({ version, preparedByName, submittedAt, numbers, highlights, challenges, needs, remarks }) => ({
      version,
      preparedByName,
      submittedOn: todayIn(campus.timezone, new Date(submittedAt)),
      numbers,
      highlights,
      challenges,
      needs,
      remarks,
    })),
  };
}

/** Built only from submitted reports. A campus that has not submitted is marked so, and is never counted as zero. */
function overallNumbers(rows: Rows, period: Period): OverallNumbers {
  const days = daysBetween(period.from, period.to) + 1;
  const before = { from: addDays(period.from, -days), to: addDays(period.from, -1) };
  const previous = new Map(campusesFor(rows, before).map((campus) => [campus.id, campusNumbers(rows, campus, before)]));
  const campuses = campusesFor(rows, period).map((campus): OverallCampus => {
    const earlier = previous.get(campus.id);
    return { ...campusNumbers(rows, campus, period), previousAttendance: earlier?.submitted ? earlier.attendance : null };
  });
  const included = campuses.filter((item) => item.submitted);
  const earlier = [...previous.values()].filter((item) => item.submitted).map((item) => ({ ...item, previousAttendance: null }));
  const reported = new Set(rows.services.filter((item) => isWithin(item, period) && latestSubmitted(rows, item.id)).map((item) => item.id));
  return {
    ...period,
    campusCount: campuses.length,
    includedCount: included.length,
    attendance: total(included, "attendance"),
    firstTimers: total(included, "firstTimers"),
    workersServed: total(included, "workersServed"),
    differentChildren: differentChildren(rows.child_attendance.filter((item) => reported.has(item.serviceId))),
    previous:
      earlier.length > 0
        ? {
            ...before,
            campuses: earlier.length,
            attendance: total(earlier, "attendance"),
            firstTimers: total(earlier, "firstTimers"),
            workersServed: total(earlier, "workersServed"),
          }
        : null,
    campuses,
  };
}

/** What the campuses wrote, with the campus name before each part. */
function suggestedTexts({ campuses }: OverallNumbers): Omit<OverallReportTexts, "openingNote"> {
  const gather = (key: "highlights" | "challenges" | "needs") =>
    campuses.flatMap(({ name, services }) => services.flatMap((item) => (item[key] ? [`${name}: ${item[key]}`] : []))).join("\n") || null;
  return { highlights: gather("highlights"), challenges: gather("challenges"), needs: gather("needs") };
}

export function createOverallReportRepository(store: DataStore): OverallReportRepository {
  function find(rows: Rows, id: Id): OverallReport {
    const report = rows.overall_reports.find((item) => item.id === id);
    if (!report) throw notFoundError();
    return report;
  }

  function saveTexts(tx: Transaction, id: Id, texts: OverallReportTexts): OverallReport {
    const report = find(tx.rows, id);
    if (report.status === "submitted") throw new AppError("conflict", "This report is finished. Start a correction to change it.");
    assertNoChildDetails(tx.rows, null, texts);
    return tx.update("overall_reports", id, texts);
  }
  const assertChurchAdmin = (actor: Actor) => assertCan(actor, "reports.overall");

  return {
    async list(actor) {
      assertChurchAdmin(actor);
      return store.read((rows) =>
        rows.overall_reports
          .map(({ id, from, to, version, status, preparedByName, submittedAt }) => ({ id, from, to, version, status, preparedByName, submittedAt }))
          .sort((a, b) => b.from.localeCompare(a.from) || b.to.localeCompare(a.to) || b.version - a.version),
      );
    },

    async submissions(actor, period) {
      assertChurchAdmin(actor);
      return store.read((rows) =>
        campusesFor(rows, period).map((campus) => ({
          campusId: campus.id,
          name: campus.name,
          services: rows.services
            .filter((item) => item.campusId === campus.id && isWithin(item, period))
            .sort(oldestFirst)
            .map(({ id, date, name, status }) => {
              const latest = latestReport(rows, id);
              const submitted = latestSubmitted(rows, id);
              return {
                serviceId: id,
                date,
                name,
                isOpen: status === "open",
                report: submitted ? "submitted" : (latest?.status ?? null),
                version: submitted?.version ?? 0,
              };
            }),
        })),
      );
    },

    async start(actor, period) {
      assertChurchAdmin(actor);
      const { from, to } = period;
      const days = daysBetween(from, to) + 1;
      if (days < 1 || days > MAX_DAYS) throw new AppError("invalid", "Choose a period of up to one year.");
      return store.write(actor.staffId, (tx) => {
        const [latest] = tx.rows.overall_reports.filter((item) => item.from === from && item.to === to).sort((a, b) => b.version - a.version);
        if (latest?.status === "draft") return latest.id;
        const texts: OverallReportTexts = latest
          ? { openingNote: latest.openingNote, highlights: latest.highlights, challenges: latest.challenges, needs: latest.needs }
          : { openingNote: null, ...suggestedTexts(overallNumbers(tx.rows, period)) };
        return tx.insert("overall_reports", {
          from,
          to,
          ...texts,
          version: (latest?.version ?? 0) + 1,
          status: "draft",
          preparedByName: actor.name,
          submittedAt: null,
          numbers: null,
        }).id;
      });
    },

    async get(actor, id) {
      assertChurchAdmin(actor);
      return store.read((rows) => {
        const report = find(rows, id);
        const numbers = report.numbers ?? overallNumbers(rows, { from: report.from, to: report.to });
        return { report, numbers, suggested: suggestedTexts(numbers) };
      });
    },

    async download(actor, id) {
      assertChurchAdmin(actor);
      return store.write(actor.staffId, (tx) => {
        const report = find(tx.rows, id);
        const { numbers, submittedAt } = report;
        if (!numbers || !submittedAt) throw notFoundError();
        audit(tx, actor, "data.exported", { campusId: null, entityId: id, detail: `Overall report PDF, version ${report.version}` });
        return { report: { ...report, submittedAt }, numbers };
      });
    },

    async save(actor, id, texts) {
      assertChurchAdmin(actor);
      await store.write(actor.staffId, (tx) => void saveTexts(tx, id, texts));
    },

    async finish(actor, id, texts) {
      assertChurchAdmin(actor);
      await store.write(actor.staffId, (tx) => {
        const { from, to } = saveTexts(tx, id, texts);
        const numbers = overallNumbers(tx.rows, { from, to });
        if (numbers.includedCount === 0) throw new AppError("conflict", "No campus has submitted a report for this period yet.");
        tx.update("overall_reports", id, { status: "submitted", submittedAt: tx.now.toISOString(), numbers });
      });
    },
  };
}
