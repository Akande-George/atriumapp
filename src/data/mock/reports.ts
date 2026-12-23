import type { AttendanceReport, CampusTotals, Period, ReportFilter, ReportRepository, ReportView, WorkerCount } from "@/data/contracts";
import { attendancePercentage, countAttendance, countWorkers, oneADay, workerPercentage } from "@/lib/attendance";
import { assertCan, campusOf } from "@/lib/permissions";
import type { Actor, Child, ChildAttendance, Id, Service, Worker, WorkerAttendance } from "@/types";
import { canSeeChild, childName, coversClass, todayAt } from "./access";
import { audit } from "./audit";
import { latestReport } from "./service-reports";
import type { MockStore } from "./store";
import type { Rows } from "./tables";
import { canSeeWorker } from "./workers";

const TREND_LENGTH = 8;

export const newestFirst = (a: Service, b: Service) => `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`);
export const isWithin = (service: Service, { from, to }: Period): boolean => service.date >= from && service.date <= to;

const withGender = (rows: Rows, records: ChildAttendance[]) => {
  const genders = new Map(rows.children.map((child) => [child.id, child.gender]));
  return records.map((item) => ({ ...item, gender: genders.get(item.childId) ?? null }));
};
export const countRecords = (rows: Rows, records: ChildAttendance[]) => countAttendance(withGender(rows, records));

const workerCounts = (statuses: WorkerAttendance["status"][]): WorkerCount => {
  const { served, present, late, absent, excused } = countWorkers(statuses);
  return { served, present, late, absent, excused };
};

export const differentChildren = (records: ChildAttendance[]): number =>
  new Set(records.filter((item) => item.status === "present").map((item) => item.childId)).size;

function groupBy<Item>(items: Item[], keyOf: (item: Item) => Id): Map<Id, Item[]> {
  const groups = new Map<Id, Item[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

function build(rows: Rows, actor: Actor, campusId: Id, filter: ReportFilter): AttendanceReport {
  const services = rows.services
    .filter((item) => item.campusId === campusId && item.status === "closed" && isWithin(item, filter))
    .sort(newestFirst);
  const order = new Map(services.map((item, index) => [item.id, index]));
  const byService = (a: { serviceId: Id }, b: { serviceId: Id }) => order.get(a.serviceId)! - order.get(b.serviceId)!;

  const records = rows.child_attendance
    .filter(
      (item) =>
        order.has(item.serviceId) &&
        coversClass(actor, item.classId) &&
        (!filter.blockId || item.blockId === filter.blockId) &&
        (!filter.classId || item.classId === filter.classId),
    )
    .sort(byService);

  const workers = new Map(rows.workers.map((item) => [item.id, item]));
  const inClass = new Set(rows.worker_class_assignments.filter((item) => item.classId === filter.classId).map((item) => item.workerId));
  const workerRecords = rows.worker_attendance.filter(
    (item) =>
      order.has(item.serviceId) &&
      (canSeeWorker(rows, actor, workers.get(item.workerId) as Worker) || (item.blockId !== null && actor.blockIds.includes(item.blockId))) &&
      (!filter.blockId || item.blockId === filter.blockId) &&
      (!filter.classId || inClass.has(item.workerId)),
  );

  /** Totals for one person go by day, because nobody is expected at every service of a day. */
  const daysOf = <Status extends WorkerAttendance["status"]>(own: { serviceId: Id; status: Status }[]): Status[] =>
    oneADay(own.map(({ serviceId, status }) => ({ date: services[order.get(serviceId)!].date, status })));

  const recordsOf = groupBy(records, (item) => item.serviceId);
  const workerRecordsOf = groupBy(workerRecords, (item) => item.serviceId);
  const classNames = new Map(rows.classes.map((item) => [item.id, item.name]));
  // Children who have since moved out of sight are counted above, but not named here.
  const named = [...groupBy(records, (item) => item.childId)]
    .map(([childId, own]) => ({ child: rows.children.find((item) => item.id === childId) as Child, own }))
    .filter(({ child }) => canSeeChild(actor, child))
    .map(({ child, own }) => ({ childId: child.id, name: childName(child), className: classNames.get(child.classId) ?? "", own }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const blocks = rows.blocks
    .filter((item) => item.campusId === campusId && !item.archived && (actor.role !== "coordinator" || actor.blockIds.includes(item.id)))
    .sort((a, b) => a.position - b.position);

  return {
    totals: countRecords(rows, records),
    workerTotals: workerCounts(workerRecords.map((item) => item.status)),
    differentChildren: differentChildren(records),
    services: services.map(({ id, date, name, startTime }) => ({
      id,
      date,
      name,
      startTime,
      counts: countRecords(rows, recordsOf.get(id) ?? []),
      workers: workerCounts((workerRecordsOf.get(id) ?? []).map((item) => item.status)),
      report: latestReport(rows, id)?.status ?? null,
    })),
    children: named.map(({ own, ...child }) => {
      const days = daysOf(own);
      const count = (status: ChildAttendance["status"]) => days.filter((item) => item === status).length;
      return { ...child, present: count("present"), absent: count("absent"), excused: count("excused"), percentage: attendancePercentage(days) };
    }),
    workers: [...groupBy(workerRecords, (item) => item.workerId)]
      .map(([workerId, own]) => ({ worker: workers.get(workerId) as Worker, own }))
      .filter(({ worker }) => canSeeWorker(rows, actor, worker))
      .map(({ worker, own }) => ({
        workerId: worker.id,
        name: worker.fullName,
        roleTitle: worker.roleTitle,
        ...workerCounts(daysOf(own)),
        percentage: workerPercentage(daysOf(own)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    firstTimers: named
      .flatMap(({ own, childId, name, className }) =>
        own
          .filter((item) => item.isFirstTimer && item.status === "present")
          .map((item) => ({ childId, name, className, service: services[order.get(item.serviceId)!] })),
      )
      .sort((a, b) => newestFirst(a.service, b.service))
      .map(({ service, ...child }) => ({ ...child, date: service.date, serviceName: service.name })),
    absentees: named
      .map(({ own, ...child }) => {
        const last = own.find((item) => item.status === "present");
        return {
          ...child,
          absences: daysOf(own).filter((status) => status === "absent").length,
          lastPresent: last ? services[order.get(last.serviceId)!].date : null,
        };
      })
      .filter((item) => item.absences > 0)
      .sort((a, b) => b.absences - a.absences || a.name.localeCompare(b.name)),
    blocks: blocks.length > 1 ? blocks.map(({ id, name }) => ({ id, name })) : [],
    classes: rows.classes
      .filter((item) => coversClass(actor, item.id))
      .sort((a, b) => a.position - b.position)
      .map(({ id, name }) => ({ id, name })),
  };
}

function toRows(report: AttendanceReport, view: ReportView): (string | number | null)[][] {
  switch (view) {
    case "services":
      return [
        ["Date", "Service", "Present", "Absent", "Excused", "Boys", "Girls", "First-timers", "Workers served", "Workers absent"],
        ...report.services.map(({ date, name, counts, workers }) => [
          date,
          name,
          counts.present,
          counts.absent,
          counts.excused,
          counts.boys,
          counts.girls,
          counts.firstTimers,
          workers.served,
          workers.absent,
        ]),
      ];
    case "children":
      return [
        ["Child", "Class", "Present", "Absent", "Excused", "Attendance %"],
        ...report.children.map((item) => [item.name, item.className, item.present, item.absent, item.excused, item.percentage]),
      ];
    case "workers":
      return [
        ["Worker", "Role", "Present", "Late", "Absent", "Excused", "Attendance %"],
        ...report.workers.map((item) => [item.name, item.roleTitle, item.present, item.late, item.absent, item.excused, item.percentage]),
      ];
    case "first-timers":
      return [
        ["Child", "Class", "Date", "Service"],
        ...report.firstTimers.map((item) => [item.name, item.className, item.date, item.serviceName]),
      ];
    case "absentees":
      return [
        ["Child", "Class", "Absences", "Last present"],
        ...report.absentees.map((item) => [item.name, item.className, item.absences, item.lastPresent]),
      ];
  }
}

export function createReportRepository(store: MockStore): ReportRepository {
  return {
    async attendance(actor, filter) {
      assertCan(actor, "reports.view");
      const campusId = campusOf(actor);
      return store.read((rows) => build(rows, actor, campusId, filter));
    },

    async exportRows(actor, filter, view) {
      assertCan(actor, "data.export");
      const campusId = campusOf(actor);
      return store.write(actor.staffId, (tx) => {
        const list = toRows(build(tx.rows, actor, campusId, filter), view);
        audit(tx, actor, "data.exported", {
          campusId,
          entityId: null,
          detail: `Report: ${view}, ${filter.from} to ${filter.to}, ${list.length - 1} rows`,
        });
        return list;
      });
    },

    async dashboard(actor) {
      assertCan(actor, "services.view");
      const campusId = campusOf(actor);
      return store.read((rows) => {
        const today = todayAt(rows, campusId, store.now());
        const services = rows.services.filter((item) => item.campusId === campusId).sort(newestFirst);
        const recordsOf = (serviceId: Id) => rows.child_attendance.filter((item) => item.serviceId === serviceId && coversClass(actor, item.classId));
        return {
          today: services
            .filter((item) => item.date === today)
            .reverse()
            .map(({ id, name, startTime, status }) => {
              const records = recordsOf(id);
              const covered = new Set(records.map((item) => item.childId));
              const waiting = rows.check_ins.filter((item) => item.serviceId === id && !item.signedOutAt && covered.has(item.childId));
              return { id, name, startTime, status, counts: countRecords(rows, records), signedIn: waiting.length };
            }),
          trend: services
            .filter((item) => item.status === "closed")
            .slice(0, TREND_LENGTH)
            .reverse()
            .map(({ id, date, name }) => {
              const { present, firstTimers } = countRecords(rows, recordsOf(id));
              return { serviceId: id, date, name, present, firstTimers };
            }),
        };
      });
    },

    async campusTotals(actor, period) {
      assertCan(actor, "reports.overall");
      return store.read((rows) =>
        rows.campuses
          .filter((campus) => campus.active)
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((campus): CampusTotals => {
            const closed = new Set(
              rows.services
                .filter((item) => item.campusId === campus.id && item.status === "closed" && isWithin(item, period))
                .map((item) => item.id),
            );
            const records = rows.child_attendance.filter((item) => closed.has(item.serviceId));
            const { present, firstTimers } = countRecords(rows, records);
            return {
              campusId: campus.id,
              name: campus.name,
              services: closed.size,
              attendance: present,
              firstTimers,
              workersServed: workerCounts(rows.worker_attendance.filter((item) => closed.has(item.serviceId)).map((item) => item.status)).served,
              differentChildren: differentChildren(records),
              signedInNow: rows.check_ins.filter((item) => item.campusId === campus.id && !item.signedOutAt).length,
            };
          }),
      );
    },
  };
}
