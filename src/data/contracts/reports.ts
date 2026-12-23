import type { AttendanceCount } from "@/lib/attendance";
import type {
  Actor,
  Id,
  IsoDate,
  OverallNumbers,
  OverallReport,
  OverallReportTexts,
  ReportStatus,
  ReportTexts,
  Service,
  ServiceReport,
  ServiceReportNumbers,
} from "@/types";

export type Period = { from: IsoDate; to: IsoDate };
export type ReportFilter = Period & { blockId: Id | null; classId: Id | null };
export type ReportView = "services" | "children" | "workers" | "first-timers" | "absentees";
export type WorkerCount = { served: number; present: number; late: number; absent: number; excused: number };

/** Closed services only, for the classes this person covers. Both days are included. */
export type AttendanceReport = {
  totals: AttendanceCount;
  workerTotals: WorkerCount;
  /** Each child is counted once, however many services they came to. */
  differentChildren: number;
  services: (Pick<Service, "id" | "date" | "name" | "startTime"> & {
    counts: AttendanceCount;
    workers: WorkerCount;
    report: ReportStatus | null;
  })[];
  children: { childId: Id; name: string; className: string; present: number; absent: number; excused: number; percentage: number | null }[];
  workers: (WorkerCount & { workerId: Id; name: string; roleTitle: string; percentage: number | null })[];
  firstTimers: { childId: Id; name: string; className: string; date: IsoDate; serviceName: string }[];
  absentees: { childId: Id; name: string; className: string; absences: number; lastPresent: IsoDate | null }[];
  /** To choose from. Empty when there is one block. */
  blocks: { id: Id; name: string }[];
  classes: { id: Id; name: string }[];
};

export type DashboardNumbers = {
  today: (Pick<Service, "id" | "name" | "startTime" | "status"> & { counts: AttendanceCount; signedIn: number })[];
  /** The last 8 closed services, oldest first. */
  trend: { serviceId: Id; date: IsoDate; name: string; present: number; firstTimers: number }[];
};

export type CampusTotals = {
  campusId: Id;
  name: string;
  /** Closed services in the period. Zero means there is nothing to show, not that nobody came. */
  services: number;
  attendance: number;
  firstTimers: number;
  workersServed: number;
  differentChildren: number;
  signedInNow: number;
};

export interface ReportRepository {
  attendance(actor: Actor, filter: ReportFilter): Promise<AttendanceReport>;
  /** Rows for a CSV file, with a heading row. Written to the audit log. */
  exportRows(actor: Actor, filter: ReportFilter, view: ReportView): Promise<(string | number | null)[][]>;
  dashboard(actor: Actor): Promise<DashboardNumbers>;
  /** Church admins only. Live numbers for every active campus. */
  campusTotals(actor: Actor, period: Period): Promise<CampusTotals[]>;
}

export type SubmittedServiceReport = ServiceReport & { status: "submitted"; numbers: ServiceReportNumbers; submittedAt: string };
export type ServiceReportPage = {
  service: Pick<Service, "id" | "date" | "name" | "startTime" | "status">;
  /** The numbers as they are now. */
  live: ServiceReportNumbers;
  draft: (ReportTexts & { preparedByName: string }) | null;
  /** Newest first. Old versions are kept. */
  submitted: SubmittedServiceReport[];
  /** True when the campus has another service that day, so file names need the service name. */
  sharesDay: boolean;
};

export interface ServiceReportRepository {
  forService(actor: Actor, serviceId: Id): Promise<ServiceReportPage>;
  /** Only after the service closes. After a report is submitted, this starts a correction. */
  saveDraft(actor: Actor, serviceId: Id, texts: ReportTexts): Promise<void>;
  /** Campus and church admins only. Keeps a fixed copy of the numbers. */
  submit(actor: Actor, serviceId: Id, texts: ReportTexts): Promise<void>;
  /** One submitted version, for its PDF. Written to the audit log. */
  download(actor: Actor, id: Id): Promise<{ report: SubmittedServiceReport; sharesDay: boolean; timezone: string }>;
}

export type CampusSubmissions = {
  campusId: Id;
  name: string;
  services: { serviceId: Id; date: IsoDate; name: string; isOpen: boolean; report: ReportStatus | null; version: number }[];
};
export type OverallReportSummary = Pick<OverallReport, "id" | "from" | "to" | "version" | "status" | "preparedByName" | "submittedAt">;

/** Church admins only. */
export interface OverallReportRepository {
  list(actor: Actor): Promise<OverallReportSummary[]>;
  /** Who has submitted, for every active campus. */
  submissions(actor: Actor, period: Period): Promise<CampusSubmissions[]>;
  /** Opens the draft for this period, or makes one. After a report is finished, this starts a correction. */
  start(actor: Actor, period: Period): Promise<Id>;
  /** A draft has numbers as they are now. A finished report has its fixed copy. */
  get(actor: Actor, id: Id): Promise<{ report: OverallReport; numbers: OverallNumbers; suggested: Omit<OverallReportTexts, "openingNote"> }>;
  /** A finished report, for its PDF. Written to the audit log. */
  download(actor: Actor, id: Id): Promise<{ report: OverallReport & { submittedAt: string }; numbers: OverallNumbers }>;
  save(actor: Actor, id: Id, texts: OverallReportTexts): Promise<void>;
  finish(actor: Actor, id: Id, texts: OverallReportTexts): Promise<void>;
}
