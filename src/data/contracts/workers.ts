import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, ClockTime, Id, IsoDate, Worker, WorkerAttendanceStatus } from "@/types";
import type { ServiceSummary } from "./services";

export type WorkerClass = { id: Id; name: string; group: ClassGroup };

export type WorkerSummary = Pick<Worker, "id" | "fullName" | "photoFileId" | "roleTitle" | "status" | "phone"> & {
  initials: string;
  classes: WorkerClass[];
  blockIds: Id[];
  /** Present or late, out of every closed service that was not excused. */
  percentage: number | null;
};

export type WorkerHistory = {
  percentage: number | null;
  /** Newest first. */
  entries: { serviceId: Id; date: IsoDate; serviceName: string; status: WorkerAttendanceStatus; arrivalTime: ClockTime | null }[];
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
  classIds: Id[];
  /** The account this worker signs in with. Left out when the person saving may not manage accounts. */
  staffId?: Id | null;
};

export interface WorkerRepository {
  /** Coordinators get only the workers who serve in their blocks. */
  list(actor: Actor): Promise<WorkerSummary[]>;
  get(actor: Actor, id: Id): Promise<WorkerDetails>;
  create(actor: Actor, input: WorkerInput): Promise<Id>;
  update(actor: Actor, id: Id, input: WorkerInput): Promise<void>;
  setStatus(actor: Actor, id: Id, status: Worker["status"]): Promise<void>;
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
  classNames: string[];
  blockId: Id | null;
  status: WorkerAttendanceStatus | null;
  arrivalTime: ClockTime | null;
};
export type WorkerRegister = {
  service: ServiceSummary;
  rows: WorkerRow[];
  /** Counted, but not named: workers who have since moved out of this coordinator's blocks. */
  others: Pick<WorkerRow, "status" | "blockId">[];
  blocks: { id: Id; name: string }[];
};

export interface WorkerAttendanceRepository {
  register(actor: Actor, serviceId: Id): Promise<WorkerRegister>;
  /** Safe to send twice. Null clears the mark. The time now is used when no arrival time is given. */
  mark(actor: Actor, serviceId: Id, workerId: Id, mark: WorkerMark | null): Promise<WorkerMark | null>;
  /** For closed services. The reason goes in the audit log. */
  correct(actor: Actor, serviceId: Id, workerId: Id, status: WorkerAttendanceStatus, reason: string): Promise<void>;
}
