import "server-only";
import type { DataLayer, FileStorage } from "@/data/contracts";
import { createAnnouncementRepository } from "./announcements";
import { createAttendanceRepository } from "./attendance";
import { createAuth, signPasswordLink } from "./auth";
import { createBirthdayRepository } from "./birthdays";
import { createChildRepository } from "./children";
import { createClassReportLinkRepository } from "./class-report-links";
import { createClassReportRepository } from "./class-reports";
import { resendMailer, type Mailer } from "./email";
import { createFamilyRepository } from "./families";
import { createFileRepository } from "./files";
import { createKioskRepository, createSignInRepository } from "./kiosk";
import {
  createCampusRepository,
  createClassRepository,
  createSetupRepository,
  createStaffRepository,
} from "./organisation";
import { createLessonRepository } from "./lessons";
import { createOverallReportRepository } from "./overall-reports";
import { createPickupRepository } from "./pickups";
import { createReportRepository } from "./reports";
import { createScheduleRepository } from "./schedules";
import { createSeriesRepository } from "./series";
import { createServiceReportRepository } from "./service-reports";
import { createServiceRepository } from "./services";
import { inPlace } from "./place";
import { DataStore } from "./store";
import { supabaseDatabase, supabaseLogins, supabaseStorage, type Logins } from "./supabase";
import { createVisits } from "./visits";
import { createWorkerLinkRepository } from "./worker-links";
import { createWorkerAttendanceRepository, createWorkerRepository } from "./workers";

const shared = globalThis as typeof globalThis & { atriumStore?: DataStore };

/** Next.js can load this file more than once, so what is kept in memory is shared through globalThis. */
const sharedStore = (): DataStore => (shared.atriumStore ??= new DataStore(supabaseDatabase));

export function createData(
  store: DataStore = sharedStore(),
  storage: FileStorage = supabaseStorage,
  logins: Logins = supabaseLogins,
  mailer: Mailer = resendMailer,
): DataLayer {
  const repositories: DataLayer = {
    auth: createAuth(store, logins, mailer),
    campuses: createCampusRepository(store),
    setup: createSetupRepository(store),
    classes: createClassRepository(store),
    staff: createStaffRepository(store, signPasswordLink, mailer),
    children: createChildRepository(store, storage),
    families: createFamilyRepository(store, storage.remove),
    files: createFileRepository(store, storage),
    services: createServiceRepository(store),
    schedules: createScheduleRepository(store),
    classReports: createClassReportRepository(store),
    classReportLinks: createClassReportLinkRepository(store),
    attendance: createAttendanceRepository(store),
    pickups: createPickupRepository(store),
    kiosk: createKioskRepository(store),
    signIns: createSignInRepository(store),
    visits: createVisits(store),
    workers: createWorkerRepository(store, storage),
    workerLinks: createWorkerLinkRepository(store),
    birthdays: createBirthdayRepository(store),
    announcements: createAnnouncementRepository(store, storage),
    series: createSeriesRepository(store),
    lessons: createLessonRepository(store),
    reports: createReportRepository(store),
    serviceReports: createServiceReportRepository(store),
    overallReports: createOverallReportRepository(store),
    workerAttendance: createWorkerAttendanceRepository(store),
  };
  return Object.fromEntries(Object.entries(repositories).map(([name, repository]) => [name, inPlace(repository)])) as DataLayer;
}
