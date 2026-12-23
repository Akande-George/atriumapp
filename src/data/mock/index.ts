import "server-only";
import path from "node:path";
import type { DataLayer, FileStorage } from "@/data/contracts";
import { createAnnouncementRepository } from "./announcements";
import { createAttendanceRepository } from "./attendance";
import { createDemoAuth } from "./auth";
import { createBirthdayRepository } from "./birthdays";
import { createChildRepository } from "./children";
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
import { buildSeed } from "./seed";
import { createSeriesRepository } from "./series";
import { createServiceReportRepository } from "./service-reports";
import { createServiceRepository } from "./services";
import { createLocalStorage } from "./storage";
import { MockStore } from "./store";
import { createWorkerAttendanceRepository, createWorkerRepository } from "./workers";

const globalStore = globalThis as typeof globalThis & { atriumStore?: MockStore };

function dataFolder(): string {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.ATRIUM_DATA_DIR ?? ".data");
}

/** Next.js can load this file more than once, so the store is shared through globalThis. */
export function getMockStore(): MockStore {
  globalStore.atriumStore ??= new MockStore(path.join(dataFolder(), "db.json"), () => buildSeed());
  return globalStore.atriumStore;
}

export function createMockData(
  store: MockStore = getMockStore(),
  storage: FileStorage = createLocalStorage(path.join(dataFolder(), "uploads")),
): DataLayer {
  return {
    auth: createDemoAuth(store, dataFolder()),
    campuses: createCampusRepository(store),
    setup: createSetupRepository(store),
    classes: createClassRepository(store),
    staff: createStaffRepository(store),
    children: createChildRepository(store, storage),
    families: createFamilyRepository(store, storage.remove),
    files: createFileRepository(store, storage),
    services: createServiceRepository(store),
    attendance: createAttendanceRepository(store),
    pickups: createPickupRepository(store),
    kiosk: createKioskRepository(store),
    signIns: createSignInRepository(store),
    workers: createWorkerRepository(store),
    birthdays: createBirthdayRepository(store),
    announcements: createAnnouncementRepository(store, storage),
    series: createSeriesRepository(store),
    lessons: createLessonRepository(store),
    reports: createReportRepository(store),
    serviceReports: createServiceReportRepository(store),
    overallReports: createOverallReportRepository(store),
    workerAttendance: createWorkerAttendanceRepository(store),
  };
}
