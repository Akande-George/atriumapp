import type { ChildAttendanceStatus, Gender, Id } from "@/types";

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
