import type { Actor, ClockTime, Id, IsoDate, PostKind, Service, ServiceSchedule } from "@/types";

export type ScheduleService = Pick<Service, "id" | "name" | "date" | "startTime" | "status">;
export type ScheduleDetails = Pick<ServiceSchedule, "team" | "arrivalTime" | "dressCode" | "note">;

export type ScheduleRow = {
  postId: Id;
  kind: PostKind;
  name: string;
  classIds: Id[];
  blockId: Id | null;
  /** The first person leads. */
  people: { workerId: Id; name: string }[];
};
/** Names of workers only, so everyone who works in the campus may see it. */
export type Schedule = {
  service: ScheduleService;
  campusName: string;
  timezone: string;
  details: ScheduleDetails;
  rows: ScheduleRow[];
};
export type SchedulePlan = Schedule & {
  workers: { workerId: Id; name: string; /** Without an account, a duty opens nothing for them. */ hasAccount: boolean; place: string | null }[];
  classes: { id: Id; name: string }[];
  blocks: { id: Id; name: string }[];
  /** The campus's other open services, soonest first, which can be given the same schedule. */
  others: (Omit<ScheduleService, "status"> & { people: number })[];
};
/** Someone who is not active on the day of one of the other services, so they were left off it. */
export type CopySkip = { workerName: string; serviceId: Id };
export type PostInput = { kind: PostKind; name: string; classIds: Id[]; blockId: Id | null };

export type ScheduleSummary = ScheduleService & { team: string | null; people: number; /** The signed-in person's own duty. */ mine: string | null };

export type MyDuty = {
  serviceId: Id;
  serviceName: string;
  date: IsoDate;
  startTime: ClockTime;
  arrivalTime: ClockTime | null;
  place: string;
  isToday: boolean;
};

export interface ScheduleRepository {
  /** Open services soonest first, then the last few closed ones. */
  list(actor: Actor): Promise<ScheduleSummary[]>;
  get(actor: Actor, serviceId: Id): Promise<Schedule>;
  /** The schedule with what is needed to change it. */
  plan(actor: Actor, serviceId: Id): Promise<SchedulePlan>;
  saveDetails(actor: Actor, serviceId: Id, details: ScheduleDetails): Promise<void>;
  /** Null adds a row. A class picked here leaves the row it was in. The kind of a row never changes. */
  savePost(actor: Actor, serviceId: Id, postId: Id | null, input: PostInput): Promise<void>;
  removePost(actor: Actor, postId: Id): Promise<void>;
  /** Adds everyone or nobody, in this order. People already in the row stay where they are. */
  addPeople(actor: Actor, postId: Id, workerIds: Id[]): Promise<void>;
  removePerson(actor: Actor, postId: Id, workerId: Id): Promise<void>;
  makeLead(actor: Actor, postId: Id, workerId: Id): Promise<void>;
  /**
   * Gives other open services the same rows and people, all at once or not at all. What was there is replaced.
   * The arrival time is copied only to services that start at the same time.
   */
  copyTo(actor: Actor, serviceId: Id, targetIds: Id[]): Promise<CopySkip[]>;
  /** The signed-in person's duties at open services, soonest first. Null when their account is not linked to a worker. */
  mine(actor: Actor): Promise<MyDuty[] | null>;
}
