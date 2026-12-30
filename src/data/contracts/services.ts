import type { CountedChild } from "@/lib/attendance";
import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, ChildAttendanceStatus, Id, IsoDate, Service } from "@/types";

export type ServiceInput = Pick<Service, "date" | "name" | "startTime">;

export type ServiceSummary = Pick<Service, "id" | "campusId" | "date" | "name" | "startTime" | "status"> & {
  /** Children present in the classes this person covers. */
  present: number;
  /** Children in the whole campus who have not been collected yet. */
  signedIn: number;
};

export interface ServiceRepository {
  /** Newest first, for the chosen campus. */
  list(actor: Actor): Promise<ServiceSummary[]>;
  get(actor: Actor, id: Id): Promise<ServiceSummary>;
  create(actor: Actor, input: ServiceInput): Promise<Id>;
  /** Only while the service is open. */
  update(actor: Actor, id: Id, input: ServiceInput): Promise<void>;
  /** Refused while any child is signed in. Children with no record become absent. */
  close(actor: Actor, id: Id): Promise<void>;
  /** Open or closed, with everything that belongs to it, submitted reports too. Refused while any child is signed in. */
  deletePermanently(actor: Actor, id: Id, typedName: string): Promise<void>;
}

export type RegisterRow = CountedChild & {
  childId: Id;
  name: string;
  initials: string;
  photoFileId: Id | null;
  ageYears: number;
  className: string;
  classGroup: ClassGroup;
  hasCareAlert: boolean;
  /** Null when the child has not been signed in. */
  signIn: "in" | "out" | null;
};

export type Register = {
  service: ServiceSummary;
  rows: RegisterRow[];
  /** Counted, but not named: children who have since moved to a class or campus this person cannot see. */
  others: CountedChild[];
  /** Children this person covers whose family has asked to collect them. */
  waiting: number;
  /** The classes and blocks this person covers, in order. */
  classes: { id: Id; name: string; group: ClassGroup; blockId: Id }[];
  blocks: { id: Id; name: string }[];
};

export type AttendanceHistory = {
  percentage: number | null;
  /** Newest first. Only services in this person's campus. */
  entries: { serviceId: Id; date: IsoDate; serviceName: string; className: string; status: ChildAttendanceStatus }[];
};

export type FollowUp = {
  childId: Id;
  name: string;
  className: string;
  absences: number;
  lastPresent: IsoDate | null;
  guardianName: string;
  guardianPhone: string;
  guardianWhatsapp: string | null;
};

export interface AttendanceRepository {
  register(actor: Actor, serviceId: Id): Promise<Register>;
  /** Safe to send twice. Null clears the mark. Only while the service is open. */
  mark(actor: Actor, serviceId: Id, childId: Id, status: ChildAttendanceStatus | null): Promise<void>;
  /** For closed services. The reason goes in the audit log. */
  correct(actor: Actor, serviceId: Id, childId: Id, status: ChildAttendanceStatus, reason: string): Promise<void>;
  history(actor: Actor, childId: Id): Promise<AttendanceHistory>;
  /** Active children absent as many times in a row as the campus setting says. */
  followUps(actor: Actor): Promise<{ afterAbsences: number; children: FollowUp[] }>;
}
