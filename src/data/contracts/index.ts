import type { AnnouncementRepository } from "./announcements";
import type { BirthdayRepository } from "./birthdays";
import type { LessonRepository, SeriesRepository } from "./series";
import type { ChildRepository } from "./children";
import type { FamilyRepository } from "./families";
import type { FileRepository } from "./files";
import type { AuthProvider } from "./identity";
import type { PickupRepository } from "./pickups";
import type { AttendanceRepository, ServiceRepository } from "./services";
import type { KioskRepository, SignInRepository } from "./kiosk";
import type { CampusRepository, ClassRepository, SetupRepository, StaffRepository } from "./organisation";
import type { WorkerAttendanceRepository, WorkerRepository } from "./workers";

export type * from "./announcements";
export type * from "./birthdays";
export type * from "./series";
export type * from "./children";
export type * from "./families";
export type * from "./files";
export type * from "./identity";
export type * from "./kiosk";
export type * from "./organisation";
export type * from "./pickups";
export type * from "./services";
export type * from "./workers";

/** Everything the app can ask for. The mock and Supabase versions both provide this. */
export type DataLayer = {
  auth: AuthProvider;
  campuses: CampusRepository;
  setup: SetupRepository;
  classes: ClassRepository;
  staff: StaffRepository;
  children: ChildRepository;
  families: FamilyRepository;
  files: FileRepository;
  services: ServiceRepository;
  attendance: AttendanceRepository;
  pickups: PickupRepository;
  kiosk: KioskRepository;
  signIns: SignInRepository;
  workers: WorkerRepository;
  birthdays: BirthdayRepository;
  announcements: AnnouncementRepository;
  series: SeriesRepository;
  lessons: LessonRepository;
  workerAttendance: WorkerAttendanceRepository;
};
