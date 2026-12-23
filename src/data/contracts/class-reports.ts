import type { ClassGroup } from "@/lib/class-groups";
import type { Actor, ClassReportTexts, Id, IsoDateTime } from "@/types";
import type { ScheduleService } from "./schedules";

/** The names come from the register each time. The saved report holds only what was written. */
export type ClassReportSheet = {
  service: ScheduleService;
  campusName: string;
  timezone: string;
  schoolClass: { id: Id; name: string; group: ClassGroup };
  present: string[];
  absent: string[];
  /** Also in the present list. */
  firstTimers: string[];
  /** Counted, but not named: children who have since moved out of this person's sight. */
  presentNotNamed: number;
  /** Children with no mark yet, while the service is open. */
  notMarked: number;
  workers: string[];
  /** Null until someone writes it. */
  report: (ClassReportTexts & { savedByName: string; savedAt: IsoDateTime }) | null;
  /** The lesson planned for this class that day, to start from. */
  plannedLesson: string | null;
};
export type ClassReportSummary = { classId: Id; name: string; present: number; workers: string[]; savedByName: string | null };

export interface ClassReportRepository {
  /** One for each class this person covers at the service. */
  list(actor: Actor, serviceId: Id): Promise<ClassReportSummary[]>;
  get(actor: Actor, serviceId: Id, classId: Id): Promise<ClassReportSheet>;
  save(actor: Actor, serviceId: Id, classId: Id, texts: ClassReportTexts): Promise<void>;
  /** For a PDF. No class means every written report this person covers. It names children, so it goes in the audit log. */
  download(actor: Actor, serviceId: Id, classId: Id | null): Promise<ClassReportSheet[]>;
}
