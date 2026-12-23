import type { ChildAttendanceStatus, Gender, Id, IsoDate, WorkerAttendanceStatus } from "@/types";

/** What counting needs to know. It holds nothing that says who a child is. */
export type CountedChild = {
  status: ChildAttendanceStatus | null;
  gender: Gender | null;
  isFirstTimer: boolean;
  classId: Id;
  blockId: Id;
};

export type AttendanceCount = {
  present: number;
  absent: number;
  excused: number;
  notMarked: number;
  firstTimers: number;
  boys: number;
  girls: number;
};

/** First-timers, boys and girls count only the children who were present. */
export function countAttendance(children: Pick<CountedChild, "status" | "gender" | "isFirstTimer">[]): AttendanceCount {
  const present = children.filter((child) => child.status === "present");
  const withStatus = (status: ChildAttendanceStatus | null) => children.filter((child) => child.status === status).length;
  return {
    present: present.length,
    absent: withStatus("absent"),
    excused: withStatus("excused"),
    notMarked: withStatus(null),
    firstTimers: present.filter((child) => child.isFirstTimer).length,
    boys: present.filter((child) => child.gender === "male").length,
    girls: present.filter((child) => child.gender === "female").length,
  };
}

const BEST_FIRST: WorkerAttendanceStatus[] = ["present", "late", "excused", "absent"];

/**
 * One answer for each day, in the order the days came. A campus can hold several services in a day,
 * and coming to any one of them means the person came that day.
 */
export function oneADay<Status extends WorkerAttendanceStatus>(entries: { date: IsoDate; status: Status }[]): Status[] {
  const days = new Map<IsoDate, Status>();
  for (const { date, status } of entries) {
    const known = days.get(date);
    if (!known || BEST_FIRST.indexOf(status) < BEST_FIRST.indexOf(known)) days.set(date, status);
  }
  return [...days.values()];
}

/** Excused services do not count for or against a child. Null when there is nothing to work from. */
export function attendancePercentage(statuses: ChildAttendanceStatus[]): number | null {
  const counted = statuses.filter((status) => status !== "excused");
  if (counted.length === 0) return null;
  return Math.round((counted.filter((status) => status === "present").length / counted.length) * 100);
}

/** Newest first. An excused service is skipped: it neither adds to the run nor ends it. */
export function absencesInARow(newestFirst: ChildAttendanceStatus[]): number {
  const counted = newestFirst.filter((status) => status !== "excused");
  const end = counted.findIndex((status) => status !== "absent");
  return end === -1 ? counted.length : end;
}

/** Late counts as served. Present and late are also given on their own. */
export function countWorkers(statuses: (WorkerAttendanceStatus | null)[]) {
  const count = (status: WorkerAttendanceStatus | null) => statuses.filter((item) => item === status).length;
  const present = count("present");
  const late = count("late");
  return { served: present + late, present, late, absent: count("absent"), excused: count("excused"), notMarked: count(null) };
}

/** Served services out of all those not excused. Null when there is nothing to work from. */
export function workerPercentage(statuses: WorkerAttendanceStatus[]): number | null {
  const { served, absent } = countWorkers(statuses);
  return served + absent === 0 ? null : Math.round((served / (served + absent)) * 100);
}
