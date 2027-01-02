import type { Actor, ClockTime, Id, IsoDate, Worker, WorkerAttendanceStatus } from "@/types";
import type { ServiceSummary } from "./services";

export type WorkerSummary = Pick<Worker, "id" | "fullName" | "photoFileId" | "roleTitle" | "status" | "phone"> & {
  initials: string;
  /** Present or late, out of every closed service that was not excused. */
  percentage: number | null;
  hasAccount: boolean;
};

export type WorkerHistory = {
  percentage: number | null;
  /** Newest first. */
  entries: {
    serviceId: Id;
    date: IsoDate;
    serviceName: string;
    /** What they did that day, from the schedule. */
    place: string | null;
    status: WorkerAttendanceStatus;
    arrivalTime: ClockTime | null;
  }[];
};

export type WorkerDetails = WorkerSummary &
  Pick<Worker, "email" | "birthDay" | "birthMonth" | "birthYear" | "dateJoined" | "staffId"> & {
    countryCode: string;
    history: WorkerHistory;
  };

export type WorkerInput = Pick<
  Worker,
  "fullName" | "phone" | "email" | "birthDay" | "birthMonth" | "birthYear" | "roleTitle" | "dateJoined"
> & {
  /** The account this worker signs in with. Left out when the person saving may not manage accounts. */
  staffId?: Id | null;
};

export interface WorkerRepository {
  /** Everyone in the campus. No worker belongs to one block. */
  list(actor: Actor): Promise<WorkerSummary[]>;
  get(actor: Actor, id: Id): Promise<WorkerDetails>;
  create(actor: Actor, input: WorkerInput): Promise<Id>;
  /** Saves all of them or none, and says how many. */
  createMany(actor: Actor, inputs: WorkerInput[]): Promise<number>;
  update(actor: Actor, id: Id, input: WorkerInput): Promise<void>;
  setStatus(actor: Actor, id: Id, status: Worker["status"]): Promise<void>;
  /** Also deletes their attendance, duties and photo, and leaves their lessons without a teacher. Their account stays. */
  deletePermanently(actor: Actor, id: Id): Promise<void>;
  /** Accounts in this campus that no other worker uses. */
  accountOptions(actor: Actor, workerId: Id | null): Promise<{ id: Id; name: string }[]>;
  /** The signed-in person's own attendance. Null when their account is not linked to a worker. */
  mine(actor: Actor): Promise<WorkerHistory | null>;
}

export type WorkerMark = { status: WorkerAttendanceStatus; arrivalTime?: ClockTime | null };
export type WorkerRow = {
  workerId: Id;
  name: string;
  initials: string;
  photoFileId: Id | null;
  roleTitle: string;
  /** From the schedule, for example a class or the reception. */
  place: string | null;
  blockId: Id | null;
  status: WorkerAttendanceStatus | null;
  arrivalTime: ClockTime | null;
};
export type WorkerRegister = {
  service: ServiceSummary;
  rows: WorkerRow[];
  blocks: { id: Id; name: string }[];
};

export interface WorkerAttendanceRepository {
  /** Every active worker while the service is open, those on the schedule first. Once closed, everyone who has a record. */
  register(actor: Actor, serviceId: Id): Promise<WorkerRegister>;
  /** Safe to send twice. Null clears the mark. The time now is used when no arrival time is given. */
  mark(actor: Actor, serviceId: Id, workerId: Id, mark: WorkerMark | null): Promise<WorkerMark | null>;
  /** For closed services. The reason goes in the audit log. */
  correct(actor: Actor, serviceId: Id, workerId: Id, status: WorkerAttendanceStatus, reason: string): Promise<void>;
}
