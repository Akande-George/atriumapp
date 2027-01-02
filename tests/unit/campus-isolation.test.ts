import { beforeEach, describe, expect, it } from "vitest";
import type { CareNotes, ChildDetailsInput, DataLayer } from "@/data/contracts";
import type { TableName } from "@/data/server/tables";
import type { Actor, Id, Role } from "@/types";
import { createTestData, TODAY, type TestData } from "./helpers";

/**
 * Someone at Lagos calls everything the app can do, with ids that belong to Ilorin.
 * A call must be refused, or answer with nothing from Ilorin. Ilorin must not change.
 */
type Call = (actor: Actor) => Promise<unknown>;
/** TypeScript refuses this file when a repository method is missing here, so a new one cannot be forgotten. */
type Calls = {
  [Repository in Exclude<keyof DataLayer, "auth" | "visits">]: { [Method in keyof DataLayer[Repository]]: { refused: Call; as?: string } | { nothingForeign: Call } };
};

const ROLES: Role[] = ["campus_admin", "hod", "worker", "kiosk"];
const REFUSALS = ["not_found", "forbidden"];
/** The first name of the Ilorin child and worker used here. Nobody else has it. */
const MARKER = "Onlyinilorin";
const PERIOD = { from: "2026-12-01", to: TODAY };
const BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);

const care: CareNotes = {
  allergies: null,
  medicalNotes: null,
  specialNeeds: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
  doNotReleaseTo: null,
};
const child: ChildDetailsInput = {
  firstName: "Changed",
  lastName: "Bylagos",
  otherName: null,
  preferredName: null,
  gender: "female",
  dateOfBirth: "2020-01-01",
  homeAddress: null,
  school: null,
  dateJoined: TODAY,
};
const guardian = { fullName: "Changed Bylagos", relationship: "Aunt", phone: "+2348000009999", whatsapp: null, email: null };
const texts = { highlights: "Changed", challenges: null, needs: null, remarks: null };
const summary = { openingNote: null, highlights: null, challenges: null, needs: null };

let t: TestData;
let calls: Calls;
/** Ids of an own record with a foreign one, which is how a check on only the first id would be missed. */
let mixed: Record<string, Call>;
let foreignIds: Set<Id>;

beforeEach(async () => {
  t = await createTestData();
  const { data } = t;
  const ilorin = t.actor("campus_admin");
  const lagos = t.actor("campus_admin", "Lagos");
  const today = { date: TODAY, name: "Midweek", startTime: "17:00" };
  const openService = await data.services.create(ilorin, today);
  const ownService = await data.services.create(lagos, today);
  const before = await t.rows();
  const foreignChild = before.children.find((item) => item.campusId === ilorin.campusId && item.status === "active")!;
  const { familyId } = foreignChild;
  await data.children.update(ilorin, foreignChild.id, { ...child, firstName: MARKER, dateOfBirth: foreignChild.dateOfBirth }, care);
  const sent = { name: "Lee Example", phone: "+2348000009999" };
  const { code } = await data.signIns.signIn(ilorin, openService, familyId, [foreignChild.id], sent);
  const collector = before.guardians.find((item) => item.familyId === familyId)!;
  const phone = collector.phone;
  await data.families.savePickup(ilorin, familyId, null, { fullName: "Uncle Sample", relationship: "Uncle", phone: "+2348000008888" });
  const announcement = {
    title: "Ilorin only",
    message: "Made up",
    audience: "workers" as const,
    blockId: null,
    classId: null,
    publishOn: TODAY,
    expiresOn: null,
    pinned: false,
    isDraft: false,
    campusIds: [],
  };
  const { id: foreignWorker } = before.workers.find((item) => item.campusId === ilorin.campusId)!;
  const announcementId = await data.announcements.save(ilorin, null, announcement);
  const seriesInput = {
    title: "Ilorin series",
    season: null,
    theme: null,
    description: null,
    startDate: TODAY,
    endDate: "2027-04-30",
    classIds: [foreignChild.classId],
  };
  await data.workers.update(ilorin, foreignWorker, {
    fullName: `${MARKER} Worker`,
    phone: "+2348000006666",
    email: null,
    birthDay: 11,
    birthMonth: 3,
    birthYear: null,
    roleTitle: "Teacher",
    dateJoined: TODAY,
  });
  await data.schedules.saveDetails(ilorin, openService, { team: MARKER, arrivalTime: null, dressCode: null, note: null });
  const classPost = async (actor: Actor, serviceId: Id) =>
    (await data.schedules.get(actor, serviceId)).rows.find((row) => row.classIds.includes(foreignChild.classId))!.postId;
  const postId = await classPost(ilorin, openService);
  const ownPostId = await classPost(lagos, ownService);
  await data.schedules.addPeople(ilorin, postId, [foreignWorker]);
  const classTexts = { lesson: MARKER, response: null, observations: null, challenges: null, suggestions: null, itemsToReplace: null };
  await data.classReports.save(ilorin, openService, foreignChild.classId, classTexts);
  const seriesId = await data.series.create(ilorin, seriesInput);
  const lessonInput = {
    topic: "Ilorin lesson",
    biblePassage: null,
    memoryVerse: null,
    aim: null,
    activity: null,
    materials: null,
    classId: null,
    date: TODAY,
  };
  const lessonId = await data.lessons.create(ilorin, seriesId, lessonInput);
  await data.files.addLessonFile(ilorin, lessonId, "picture.jpg", BYTES);
  await data.files.setAnnouncementImage(ilorin, announcementId, BYTES);

  const rows = await t.rows();
  const own = (table: "blocks" | "workers" | "staff_profiles" | "children" | "families" | "guardians") =>
    rows[table].find((item) => item.campusId === lagos.campusId)!.id;
  const blockId = rows.blocks.find((item) => item.campusId === ilorin.campusId)!.id;
  const worker = rows.workers.find((item) => item.campusId === ilorin.campusId)!;
  const pickupId = rows.authorised_pickups.find((item) => item.campusId === ilorin.campusId)!.id;
  const checkInId = rows.check_ins.find((item) => item.childId === foreignChild.id && item.serviceId === openService)!.id;
  const foreignCode = rows.pickup_codes.find((item) => item.serviceId === openService)!;
  const closedService = rows.services.find((item) => item.campusId === ilorin.campusId && item.status === "closed")!.id;
  const reportId = rows.service_reports.find((item) => item.campusId === ilorin.campusId)!.id;
  const fileId = rows.lesson_files.find((item) => item.lessonId === lessonId)!.fileId;
  const imageId = rows.announcements.find((item) => item.id === announcementId)!.imageFileId!;
  const staffId = rows.staff_profiles.find((item) => item.campusId === ilorin.campusId && item.role === "worker")!.id;
  const campusId = ilorin.campusId!;
  const campusInput = { name: "Changed", address: "", timezone: "Africa/Lagos", phoneCountryCode: "+234", logoText: "x" };
  const newChild = { ...child, classId: null, classReason: null, care, photoConsent: null, consentGivenBy: "Someone" };
  const workerInput = {
    fullName: "Changed Bylagos",
    phone: "+2348000007777",
    email: null,
    birthDay: null,
    birthMonth: null,
    birthYear: null,
    roleTitle: "Teacher",
    dateJoined: TODAY,
  };

  const NAMES: TableName[] = Object.keys(rows) as TableName[];
  foreignIds = new Set(
    NAMES.flatMap((name) =>
      (rows[name] as { id: Id; campusId?: Id | null }[]).filter((item) => item.campusId === campusId).map((item) => item.id),
    ),
  );

  calls = {
    campuses: {
      list: { nothingForeign: (a) => data.campuses.list(a) },
      get: { refused: (a) => data.campuses.get(a, campusId) },
      // Campus names are public. The login page and the parents' page show them.
      create: { refused: (a) => data.campuses.create(a, campusInput) },
      update: { refused: (a) => data.campuses.update(a, campusId, campusInput) },
      setActive: { refused: (a) => data.campuses.setActive(a, campusId, false) },
      getSettings: { nothingForeign: (a) => data.campuses.getSettings(a) },
      updateSettings: { nothingForeign: (a) => data.campuses.updateSettings(a, { followUpAfterAbsences: 9 }) },
    },
    setup: {
      getLayout: { nothingForeign: (a) => data.setup.getLayout(a) },
      applyStartingLayout: { nothingForeign: (a) => data.setup.applyStartingLayout(a, "one") },
      addBlock: { nothingForeign: (a) => data.setup.addBlock(a, "Extra") },
      renameBlock: { refused: (a) => data.setup.renameBlock(a, blockId, "Changed") },
      removeBlock: { refused: (a) => data.setup.removeBlock(a, blockId) },
      assignClass: { refused: (a) => data.setup.assignClass(a, foreignChild.classId, blockId) },
      finish: { nothingForeign: (a) => data.setup.finish(a) },
    },
    classes: {
      list: { nothingForeign: () => data.classes.list() },
      updateAll: { refused: (a) => data.classes.updateAll(a, []) },
    },
    staff: {
      list: { nothingForeign: (a) => data.staff.list(a) },
      invite: { nothingForeign: (a) => data.staff.invite(a, { fullName: "New", email: "new@example.com", role: "kiosk" }) },
      passwordLink: { refused: (a) => data.staff.passwordLink(a, staffId) },
      updateRole: { refused: (a) => data.staff.updateRole(a, staffId, "kiosk") },
      setStatus: { refused: (a) => data.staff.setStatus(a, staffId, "inactive") },
    },
    children: {
      list: { nothingForeign: (a) => data.children.list(a) },
      get: { refused: (a) => data.children.get(a, foreignChild.id) },
      viewCareNotes: { refused: (a) => data.children.viewCareNotes(a, foreignChild.id) },
      create: { refused: (a) => data.children.create(a, { ...newChild, family: { familyId } }, true) },
      findDuplicates: {
        nothingForeign: (a) =>
          data.children.findDuplicates(a, [{ ...newChild, family: { parentName: "Someone", relationship: "Aunt", phone: "+2348000008888" } }]),
      },
      createMany: { refused: (a) => data.children.createMany(a, [{ ...newChild, family: { familyId } }]) },
      update: { refused: (a) => data.children.update(a, foreignChild.id, child, care) },
      setStatus: { refused: (a) => data.children.setStatus(a, foreignChild.id, "inactive") },
      changeClass: { refused: (a) => data.children.changeClass(a, foreignChild.id, rows.classes[0].id, "No") },
      recordConsent: { refused: (a) => data.children.recordConsent(a, foreignChild.id, { kind: "photo", granted: true, givenBy: "No" }) },
      listMoves: { nothingForeign: (a) => data.children.listMoves(a) },
      confirmMoves: { nothingForeign: (a) => data.children.confirmMoves(a, [foreignChild.id]) },
      deletePermanently: { refused: (a) => data.children.deletePermanently(a, foreignChild.id, `${MARKER} ${child.lastName}`) },
      // Children this person cannot see are left out of the file.
      exportRows: { nothingForeign: (a) => data.children.exportRows(a, [foreignChild.id]) },
    },
    families: {
      search: { nothingForeign: (a) => data.families.search(a, MARKER) },
      get: { refused: (a) => data.families.get(a, familyId) },
      saveGuardian: { refused: (a) => data.families.saveGuardian(a, familyId, collector.id, guardian) },
      removeGuardian: { refused: (a) => data.families.removeGuardian(a, collector.id) },
      savePickup: { refused: (a) => data.families.savePickup(a, familyId, pickupId, guardian) },
      removePickup: { refused: (a) => data.families.removePickup(a, pickupId) },
      setPin: { refused: (a) => data.families.setPin(a, familyId, "9753") },
      transfer: { refused: (a) => data.families.transfer(a, familyId, lagos.campusId!) },
    },
    files: {
      open: { refused: (a) => data.files.open(a, fileId) },
      setChildPhoto: { refused: (a) => data.files.setChildPhoto(a, foreignChild.id, BYTES) },
      setPickupPhoto: { refused: (a) => data.files.setPickupPhoto(a, pickupId, BYTES) },
      setAnnouncementImage: { refused: (a) => data.files.setAnnouncementImage(a, announcementId, null) },
      setSeriesCover: { refused: (a) => data.files.setSeriesCover(a, seriesId, BYTES) },
      addLessonFile: { refused: (a) => data.files.addLessonFile(a, lessonId, "picture.jpg", BYTES) },
      removeLessonFile: { refused: (a) => data.files.removeLessonFile(a, lessonId, fileId) },
      setWorkerPhoto: { refused: (a) => data.files.setWorkerPhoto(a, worker.id, BYTES) },
    },
    services: {
      list: { nothingForeign: (a) => data.services.list(a) },
      get: { refused: (a) => data.services.get(a, openService) },
      create: { nothingForeign: (a) => data.services.create(a, { ...today, name: "Another" }) },
      update: { refused: (a) => data.services.update(a, openService, { ...today, name: "Changed" }) },
      close: { refused: (a) => data.services.close(a, openService) },
      deletePermanently: { refused: (a) => data.services.deletePermanently(a, openService, today.name) },
    },
    schedules: {
      list: { nothingForeign: (a) => data.schedules.list(a) },
      get: { refused: (a) => data.schedules.get(a, openService) },
      plan: { refused: (a) => data.schedules.plan(a, openService) },
      saveDetails: { refused: (a) => data.schedules.saveDetails(a, openService, { team: "Changed", arrivalTime: null, dressCode: null, note: null }) },
      savePost: { refused: (a) => data.schedules.savePost(a, openService, postId, { kind: "class", name: "", classIds: [foreignChild.classId], blockId: null }) },
      removePost: { refused: (a) => data.schedules.removePost(a, postId) },
      addPeople: { refused: (a) => data.schedules.addPeople(a, postId, [own("workers")]) },
      removePerson: { refused: (a) => data.schedules.removePerson(a, postId, foreignWorker) },
      makeLead: { refused: (a) => data.schedules.makeLead(a, postId, foreignWorker) },
      copyTo: { refused: (a) => data.schedules.copyTo(a, ownService, [openService]) },
      mine: { nothingForeign: (a) => data.schedules.mine(a) },
    },
    classReports: {
      list: { refused: (a) => data.classReports.list(a, openService) },
      get: { refused: (a) => data.classReports.get(a, openService, foreignChild.classId) },
      save: { refused: (a) => data.classReports.save(a, openService, foreignChild.classId, classTexts) },
      download: { refused: (a) => data.classReports.download(a, openService, null) },
    },
    classReportLinks: {
      create: { refused: (a) => data.classReportLinks.create(a, openService) },
      // These take no person, only a signed link. A made-up one opens nothing.
      open: { nothingForeign: () => data.classReportLinks.open(`${openService}.AAAAAAAAAAAAAAAAAAAAAA`) },
      findWorkers: { refused: () => data.classReportLinks.findWorkers(openService, phone, null) },
      submit: {
        refused: () =>
          data.classReportLinks.submit(openService, { phone, workerId: worker.id, classId: foreignChild.classId, texts: classTexts }, null),
      },
    },
    attendance: {
      register: { refused: (a) => data.attendance.register(a, openService) },
      mark: { refused: (a) => data.attendance.mark(a, openService, foreignChild.id, "excused") },
      correct: { refused: (a) => data.attendance.correct(a, closedService, foreignChild.id, "excused", "No") },
      history: { refused: (a) => data.attendance.history(a, foreignChild.id) },
      followUps: { nothingForeign: (a) => data.attendance.followUps(a) },
    },
    pickups: {
      listSignedIn: { refused: (a) => data.pickups.listSignedIn(a, openService) },
      enterCode: { refused: (a) => data.pickups.enterCode(a, openService, code) },
      viewWarning: { refused: (a) => data.pickups.viewWarning(a, checkInId) },
      release: { refused: (a) => data.pickups.release(a, checkInId, collector.id) },
      releaseMany: { refused: (a) => data.pickups.releaseMany(a, [{ checkInId, collectorId: collector.id, identityChecked: true }]) },
      signOutGoneHome: { refused: (a) => data.pickups.signOutGoneHome(a, [checkInId], "No") },
      releaseManually: { refused: (a) => data.pickups.releaseManually(a, checkInId, { collectorId: collector.id, otherName: "", reason: "No" }) },
    },
    kiosk: {
      openServices: { nothingForeign: (a) => data.kiosk.openServices(a) },
      findChildren: { refused: (a) => data.kiosk.findChildren(a, openService, { phone, pin: "1200" }) },
      signIn: { refused: (a) => data.kiosk.signIn(a, openService, { phone, pin: "1200" }, [foreignChild.id]) },
      family: { nothingForeign: (a) => data.kiosk.family(a, { pickupCodeId: foreignCode.id, code: foreignCode.code }) },
      familyByPhone: { nothingForeign: (a) => data.kiosk.familyByPhone(a, phone) },
      signInByPhone: { refused: (a) => data.kiosk.signInByPhone(a, openService, phone, [foreignChild.id]) },
      registerFamily: {
        nothingForeign: (a) =>
          data.kiosk.registerFamily(a, {
            phone: "+2348000005555",
            name: "Changed Bylagos",
            children: [{ firstName: "Changed", lastName: "Bylagos", gender: null, dateOfBirth: "2020-01-01", allergies: null }],
            family: { relationship: "Mother", parent: null, pickups: [] },
          }),
      },
      setFirstPin: { refused: (a) => data.kiosk.setFirstPin(a, { phone, code: foreignCode.code, pin: "9753" }), as: "invalid" },
      // Checked on its own below, because a wrong code is "invalid", not "not found".
      requestPickup: { nothingForeign: (a) => data.kiosk.requestPickup(a, code).catch(() => null) },
    },
    signIns: {
      openServices: { nothingForeign: (a) => data.signIns.openServices(a) },
      options: { refused: (a) => data.signIns.options(a, openService, familyId) },
      signIn: { refused: (a) => data.signIns.signIn(a, openService, familyId, [foreignChild.id], sent) },
    },
    workers: {
      list: { nothingForeign: (a) => data.workers.list(a) },
      get: { refused: (a) => data.workers.get(a, worker.id) },
      create: { refused: (a) => data.workers.create(a, { ...workerInput, staffId }), as: "invalid" },
      createMany: { refused: (a) => data.workers.createMany(a, [{ ...workerInput, staffId }]), as: "invalid" },
      update: { refused: (a) => data.workers.update(a, worker.id, workerInput) },
      deletePermanently: { refused: (a) => data.workers.deletePermanently(a, worker.id) },
      setStatus: { refused: (a) => data.workers.setStatus(a, worker.id, "inactive") },
      accountOptions: { nothingForeign: (a) => data.workers.accountOptions(a, worker.id) },
      mine: { nothingForeign: (a) => data.workers.mine(a) },
    },
    workerLinks: {
      create: { nothingForeign: (a) => data.workerLinks.create(a) },
      // These take no person, only a signed link. A made-up one opens nothing.
      open: { nothingForeign: () => data.workerLinks.open(`${worker.campusId}.2027-12-31.AAAAAAAAAAAAAAAAAAAAAA`) },
      findNames: { refused: () => data.workerLinks.findNames(`${worker.campusId}.2027-12-31.x`, worker.fullName, null) },
      submit: { refused: () => data.workerLinks.submit(`${worker.campusId}.2027-12-31.x`, { workerId: worker.id, worker: workerInput }, null) },
    },
    birthdays: { list: { nothingForeign: (a) => data.birthdays.list(a, "2027-01-01", "2027-12-31") } },
    announcements: {
      list: { nothingForeign: (a) => data.announcements.list(a) },
      get: { refused: (a) => data.announcements.get(a, announcementId) },
      save: { refused: (a) => data.announcements.save(a, announcementId, announcement) },
      archive: { refused: (a) => data.announcements.archive(a, announcementId) },
      forMe: { nothingForeign: (a) => data.announcements.forMe(a) },
      markRead: { refused: (a) => data.announcements.markRead(a, announcementId) },
      publicNotices: { nothingForeign: () => data.announcements.publicNotices("lagos-maryland") },
      publicImage: { refused: () => data.announcements.publicImage("lagos-maryland", imageId) },
    },
    series: {
      list: { nothingForeign: (a) => data.series.list(a) },
      get: { refused: (a) => data.series.get(a, seriesId) },
      create: { nothingForeign: (a) => data.series.create(a, { ...seriesInput, title: "Lagos series" }) },
      update: { refused: (a) => data.series.update(a, seriesId, seriesInput) },
      share: { refused: (a) => data.series.share(a, seriesId) },
      duplicate: { refused: (a) => data.series.duplicate(a, seriesId, { title: "Copy", startDate: TODAY }) },
      archive: { refused: (a) => data.series.archive(a, seriesId) },
    },
    lessons: {
      list: { nothingForeign: (a) => data.lessons.list(a, "2027-01-01", "2027-12-31") },
      get: { refused: (a) => data.lessons.get(a, lessonId) },
      create: { refused: (a) => data.lessons.create(a, seriesId, lessonInput) },
      update: { refused: (a) => data.lessons.update(a, lessonId, lessonInput) },
      archive: { refused: (a) => data.lessons.archive(a, lessonId) },
      setTeacher: { refused: (a) => data.lessons.setTeacher(a, lessonId, worker.id) },
      setTaught: { refused: (a) => data.lessons.setTaught(a, lessonId, true) },
      move: { refused: (a) => data.lessons.move(a, lessonId, "2027-04-01", true) },
    },
    reports: {
      attendance: { nothingForeign: (a) => data.reports.attendance(a, { ...PERIOD, blockId: null, classId: null }) },
      exportRows: { nothingForeign: (a) => data.reports.exportRows(a, { ...PERIOD, blockId: null, classId: null }, "children") },
      dashboard: { nothingForeign: (a) => data.reports.dashboard(a) },
      campusTotals: { refused: (a) => data.reports.campusTotals(a, PERIOD) },
    },
    serviceReports: {
      forService: { refused: (a) => data.serviceReports.forService(a, closedService) },
      saveDraft: { refused: (a) => data.serviceReports.saveDraft(a, closedService, texts) },
      submit: { refused: (a) => data.serviceReports.submit(a, closedService, texts) },
      download: { refused: (a) => data.serviceReports.download(a, reportId) },
    },
    overallReports: {
      list: { refused: (a) => data.overallReports.list(a) },
      submissions: { refused: (a) => data.overallReports.submissions(a, PERIOD) },
      start: { refused: (a) => data.overallReports.start(a, PERIOD) },
      get: { refused: (a) => data.overallReports.get(a, reportId) },
      download: { refused: (a) => data.overallReports.download(a, reportId) },
      save: { refused: (a) => data.overallReports.save(a, reportId, summary) },
      finish: { refused: (a) => data.overallReports.finish(a, reportId, summary) },
    },
    workerAttendance: {
      register: { refused: (a) => data.workerAttendance.register(a, openService) },
      mark: { refused: (a) => data.workerAttendance.mark(a, openService, worker.id, { status: "present" }) },
      correct: { refused: (a) => data.workerAttendance.correct(a, closedService, worker.id, "excused", "No") },
    },
  };

  mixed = {
    "own schedule, their worker": (a) => data.schedules.addPeople(a, ownPostId, [foreignWorker]),
    "own schedule, their row": (a) => data.schedules.savePost(a, ownService, postId, { kind: "class", name: "", classIds: [foreignChild.classId], blockId: null }),
    "own schedule, their block": (a) => data.schedules.savePost(a, ownService, null, { kind: "door", name: "Door", classIds: [], blockId }),
    "own service, their child": (a) => data.attendance.mark(a, ownService, foreignChild.id, "present"),
    "own service, their worker": (a) => data.workerAttendance.mark(a, ownService, worker.id, { status: "present" }),
    "own service, their child, by phone": (a) => data.kiosk.signInByPhone(a, ownService, phone, [foreignChild.id]),
    "own service, their family": (a) => data.signIns.signIn(a, ownService, familyId, [foreignChild.id], sent),
    "own family, their child": (a) => data.signIns.signIn(a, ownService, own("families"), [foreignChild.id], sent),
    "own family, their guardian": (a) => data.families.saveGuardian(a, own("families"), collector.id, guardian),
    "own family, their pickup person": (a) => data.families.savePickup(a, own("families"), pickupId, guardian),
    "own worker, their account": (a) => data.workers.update(a, own("workers"), { ...workerInput, staffId }),
    "own class plan, their block": (a) => data.setup.assignClass(a, foreignChild.classId, blockId),
    "own announcement, their block": (a) => data.announcements.save(a, null, { ...announcement, audience: "block", blockId }),
  };
});

async function ilorinRows() {
  const rows = await t.rows();
  const id = t.campus("Ilorin").id;
  return Object.entries(rows).map(([name, list]) => [
    name,
    (list as { id: Id; campusId?: Id | null }[]).filter((item) => item.campusId === id || item.id === id),
  ]);
}

describe.each(ROLES)("a Lagos %s with ids from Ilorin", (role) => {
  it("is refused or learns nothing, whatever is called, and changes nothing there", async () => {
    const actor = t.actor(role, "Lagos");
    const before = structuredClone(await ilorinRows());
    const problems: string[] = [];
    for (const [repository, methods] of Object.entries(calls)) {
      for (const [method, call] of Object.entries(methods)) {
        const name = `${repository}.${method}`;
        const run = "refused" in call ? call.refused : call.nothingForeign;
        try {
          const text = JSON.stringify((await run(actor)) ?? null);
          if ("refused" in call) problems.push(`${name} was allowed`);
          if ([...foreignIds].some((id) => text.includes(id))) problems.push(`${name} gave out an Ilorin id`);
          if (text.includes(MARKER)) problems.push(`${name} gave out an Ilorin name`);
        } catch (error) {
          const code = (error as { code?: string }).code;
          if ("refused" in call && ![...REFUSALS, call.as].includes(code)) problems.push(`${name} stopped with ${code ?? error}`);
        }
      }
    }
    expect(problems).toEqual([]);
    expect(await ilorinRows()).toEqual(before);
  });

  it("is refused when one id is their own and the other is not", async () => {
    const actor = t.actor(role, "Lagos");
    const before = structuredClone(await ilorinRows());
    const allowed: string[] = [];
    for (const [name, run] of Object.entries(mixed)) {
      const worked = await run(actor).then(
        () => true,
        () => false,
      );
      if (worked) allowed.push(name);
    }
    expect(allowed).toEqual([]);
    expect(await ilorinRows()).toEqual(before);
  });
});

it("an export or report that names another campus's child or block leaves it out", async () => {
  const lagos = t.actor("campus_admin", "Lagos");
  const rows = await t.rows();
  const theirs = rows.children.find((item) => item.firstName === MARKER)!;
  const own = rows.children.find((item) => item.campusId === lagos.campusId && item.status === "active")!;
  expect(await t.data.children.exportRows(lagos, [own.id, theirs.id])).toHaveLength(2);
  const blockId = rows.blocks.find((item) => item.campusId === theirs.campusId)!.id;
  const report = await t.data.reports.attendance(lagos, { ...PERIOD, blockId, classId: null });
  expect(report.totals.present).toBe(0);
  expect(report.children).toEqual([]);
  expect(JSON.stringify(report)).not.toContain(MARKER);
});

it("a pickup code from another campus does nothing at this kiosk", async () => {
  const { code } = (await t.rows()).pickup_codes.find((item) => item.campusId === t.campus("Ilorin").id)!;
  await expect(t.data.kiosk.requestPickup(t.actor("kiosk", "Lagos"), code)).rejects.toMatchObject({ code: "invalid" });
});

it("a child or worker cannot be marked at another campus's service, even by a head admin on all campuses", async () => {
  const church = t.actor("church_admin", null);
  const rows = await t.rows();
  const lagos = t.campus("Lagos").id;
  const service = rows.services.find((item) => item.campusId === t.campus("Ilorin").id && item.status === "open")!;
  const theirs = rows.children.find((item) => item.campusId === lagos && item.status === "active")!;
  const worker = rows.workers.find((item) => item.campusId === lagos)!;
  await expect(t.data.attendance.mark(church, service.id, theirs.id, "present")).rejects.toMatchObject({ code: "not_found" });
  await expect(t.data.workerAttendance.mark(church, service.id, worker.id, { status: "present" })).rejects.toMatchObject({ code: "not_found" });
});

it("a head admin working in Lagos does not reach Ilorin either, until they choose it", async () => {
  const child = (await t.rows()).children.find((item) => item.campusId === t.campus("Ilorin").id)!;
  await expect(t.data.children.get(t.actor("church_admin", "Lagos"), child.id)).rejects.toMatchObject({ code: "not_found" });
  await expect(t.data.children.get(t.actor("church_admin", "Ilorin"), child.id)).resolves.toMatchObject({ id: child.id });
});
