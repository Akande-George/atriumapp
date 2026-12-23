import "server-only";
import { addDays, birthdayInYear, mondayOf, todayIn } from "@/lib/dates";
import type { ClassGroup } from "@/lib/class-groups";
import { hashPin } from "@/lib/pin";
import { STARTING_LAYOUTS, type StartingLayout } from "@/lib/starting-layouts";
import type { AccountRole, Announcement, Block, Campus, Child, Id, IsoDate, SchoolClass, Series, StaffProfile } from "@/types";
import { startSchedule } from "./schedule-rules";
import { reportNumbers } from "./service-reports";
import { Transaction } from "./store";
import { emptyRows, type Rows } from "./tables";

const CLASS_LIST: [string, ClassGroup, number, number][] = [
  ["Sparkling Stars 1", "sparkling-stars", 0, 2],
  ["Sparkling Stars 2", "sparkling-stars", 2, 3],
  ["Sparkling Stars 3", "sparkling-stars", 3, 4],
  ["Masterpiece 1", "masterpiece", 4, 5],
  ["Masterpiece 2", "masterpiece", 5, 6],
  ["Masterpiece 3", "masterpiece", 6, 7],
  ["Young Disciples 1", "young-disciples", 7, 8],
  ["Young Disciples 2", "young-disciples", 8, 10],
  ["Kings and Priests 1", "kings-and-priests", 10, 12],
  ["Kings and Priests 2", "kings-and-priests", 12, 16],
];

type CampusPlan = {
  name: string;
  city: string;
  timezone: string;
  code: string;
  /** Only campuses with a plan get blocks, people and services. */
  people?: { layout: StartingLayout; children: number; families: number; workers: number; services: number };
};

const NIGERIA = { timezone: "Africa/Lagos", code: "+234" };
const CAMPUSES: CampusPlan[] = [
  { name: "Lagos (Maryland)", city: "Lagos", ...NIGERIA, people: { layout: "one", children: 25, families: 15, workers: 10, services: 6 } },
  { name: "Ilorin", city: "Ilorin", ...NIGERIA, people: { layout: "two", children: 64, families: 35, workers: 25, services: 12 } },
  { name: "Ogbomoso", city: "Ogbomoso", ...NIGERIA },
  { name: "Ibadan", city: "Ibadan", ...NIGERIA },
  { name: "Abuja", city: "Abuja", ...NIGERIA },
  { name: "Osogbo", city: "Osogbo", ...NIGERIA },
  { name: "Uyo", city: "Uyo", ...NIGERIA },
  { name: "Manchester", city: "Manchester", timezone: "Europe/London", code: "+44", people: { layout: "one", children: 25, families: 15, workers: 10, services: 6 } },
];

const GIRLS = ["Ada", "Bisi", "Chidera", "Dara", "Ella", "Funmi", "Grace", "Hope", "Ife", "Joy", "Kemi", "Lola", "Mercy", "Nneka", "Ope", "Peace"];
const BOYS = ["Ayo", "Ben", "Chike", "David", "Emeka", "Femi", "Gideon", "Henry", "Ike", "Jide", "Kola", "Luke", "Musa", "Nathan", "Obi", "Paul"];
const ADULTS = ["Alex", "Blessing", "Charity", "Dayo", "Esther", "Faith", "Gbenga", "Hannah", "Isaac", "Janet", "Kunle", "Lydia", "Moses"];
/** Joined together these give 35 surnames that are plainly invented, such as Samplewood and Testfield. */
const SURNAME_STARTS = ["Sample", "Test", "Demo", "Mock", "Example", "Trial", "Dummy"];
const SURNAME_ENDS = ["wood", "field", "ton", "ford", "well"];

const surname = (index: number) =>
  SURNAME_STARTS[index % SURNAME_STARTS.length] + SURNAME_ENDS[Math.floor(index / SURNAME_STARTS.length) % SURNAME_ENDS.length];

/** The same family always has the same demo PIN. SETUP.md lists a few of them. */
export const demoPin = (familyIndex: number) => String(1200 + familyIndex * 37);

/** Ofcom reserves 07700 900xxx for fiction. +234 800 000 xxxx is not given to people. */
const demoPhone = (code: string, index: number) =>
  code === "+44" ? `+447700900${String(index).padStart(3, "0")}` : `+234800000${String(index).padStart(4, "0")}`;

/** A small repeatable random number maker, so every reset gives the same people. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function birthDate(today: IsoDate, age: number, birthdayOffsetDays: number): IsoDate {
  const birthday = addDays(today, birthdayOffsetDays);
  const [year, month, day] = birthday.split("-").map(Number);
  return birthdayInYear(month, day, year - age);
}

type Special = Partial<Pick<Child, "dateOfBirth" | "classId" | "dateJoined" | "homeAddress">> & {
  allergies?: string;
  medicalNotes?: string;
  doNotReleaseTo?: string;
  missedLastThree?: boolean;
  noEmergencyContact?: boolean;
};

/** The cases that must always be there to test with. */
function specialCases(today: IsoDate, classes: SchoolClass[], lastSunday: IsoDate): Special[] {
  const inClass = (position: number) => classes[position - 1].id;
  return [
    { dateOfBirth: birthDate(today, 9, 0), classId: inClass(8) },
    { dateOfBirth: birthDate(today, 11, 3), classId: inClass(9) },
    { dateOfBirth: birthDate(today, 3, -10), classId: inClass(2) },
    { dateOfBirth: birthDate(today, 7, -5), classId: inClass(6) },
    { dateOfBirth: birthDate(today, 16, -8), classId: inClass(10) },
    { allergies: "Peanuts (demo note)", medicalNotes: "Carries an inhaler (demo note)" },
    { allergies: "Milk (demo note)", doNotReleaseTo: "Anyone not on the pickup list (demo note)" },
    { homeAddress: null, noEmergencyContact: true },
    { missedLastThree: true },
    { missedLastThree: true },
    { dateJoined: lastSunday },
    { dateJoined: addDays(lastSunday, -7) },
  ];
}

function seedStaff(
  tx: Transaction,
  campus: Campus | null,
  role: AccountRole,
  label: string,
  blockId?: Id,
): StaffProfile {
  const place = campus?.name.split(" ")[0] ?? "Church";
  const staff = tx.insert("staff_profiles", {
    campusId: campus?.id ?? null,
    fullName: `${place} ${label}`,
    email: `${label.toLowerCase().replaceAll(" ", "-")}.${place.toLowerCase()}@example.com`,
    role,
    status: "active",
  });
  if (campus && blockId) tx.insert("staff_assignments", { campusId: campus.id, staffId: staff.id, blockId });
  return staff;
}

function seedCampusPeople(tx: Transaction, campus: Campus, plan: Required<CampusPlan>, classes: SchoolClass[], seed: number): void {
  const random = createRandom(seed);
  const { people, code } = plan;
  const campusId = campus.id;
  const today = todayIn(campus.timezone, tx.now);
  // The Sunday that ended last week, so "last week" always has a service.
  const lastSunday = addDays(mondayOf(today), -1);

  const blocks: Block[] = STARTING_LAYOUTS[people.layout].map((template, index) => {
    const block = tx.insert("blocks", { campusId, name: template.name, position: index + 1, archived: false });
    for (const position of template.classPositions) {
      tx.insert("campus_class_blocks", { campusId, classId: classes[position - 1].id, blockId: block.id });
    }
    return block;
  });
  const blockOf = (classId: Id): Id =>
    tx.rows.campus_class_blocks.find((item) => item.campusId === campusId && item.classId === classId)?.blockId ?? blocks[0].id;

  for (const [index, block] of blocks.entries()) {
    seedStaff(tx, campus, "coordinator", `Coordinator ${index + 1}`, block.id);
  }
  // At past services two were in a class and one at reception. They start with no duty at the next one.
  const accounts = [1, 2, 3].map((number) => seedStaff(tx, campus, "worker", `Worker ${number}`));
  seedStaff(tx, campus, "kiosk", "Kiosk");

  const families = Array.from({ length: people.families }, (_, index) => {
    const family = tx.insert("families", {
      campusId,
      name: surname(index),
      pinHash: hashPin(demoPin(index)),
      pinFailedCount: 0,
      pinLockedUntil: null,
    });
    const parent = `${ADULTS[index % ADULTS.length]} ${family.name}`;
    const phone = demoPhone(code, index + 1);
    tx.insert("guardians", {
      campusId,
      familyId: family.id,
      fullName: parent,
      relationship: index % 3 === 0 ? "Father" : "Mother",
      phone,
      whatsapp: phone,
      email: null,
      isPrimary: true,
    });
    tx.insert("authorised_pickups", {
      campusId,
      familyId: family.id,
      fullName: `${ADULTS[(index + 5) % ADULTS.length]} ${family.name}`,
      phone: demoPhone(code, index + 101),
      relationship: index % 2 === 0 ? "Aunt" : "Uncle",
      photoFileId: null,
    });
    return { ...family, parent };
  });

  const special = specialCases(today, classes, lastSunday);
  const children = Array.from({ length: people.children }, (_, index) => {
    const extra = special[index] ?? {};
    const schoolClass = classes[index % classes.length];
    const family = families[index % families.length];
    // Stay 20 days clear of each end of the age range, so only the special cases are due to move up.
    const from = schoolClass.fromAge * 365.25 + 20;
    const until = schoolClass.upToAge * 365.25 - 20;
    const isGirl = index % 2 === 0;
    const child = tx.insert("children", {
      campusId,
      familyId: family.id,
      firstName: (isGirl ? GIRLS : BOYS)[Math.floor(index / 2) % 16],
      lastName: family.name,
      otherName: null,
      preferredName: null,
      gender: isGirl ? "female" : "male",
      dateOfBirth: extra.dateOfBirth ?? addDays(today, -Math.round(from + random() * (until - from))),
      photoFileId: null,
      classId: extra.classId ?? schoolClass.id,
      classOverrideReason: null,
      homeAddress: extra.homeAddress === null ? null : `${index + 1} Example Street, ${plan.city}`,
      school: null,
      dateJoined: extra.dateJoined ?? addDays(lastSunday, -7 * (people.services + 8)),
      status: "active",
    });
    tx.insert("child_care_notes", {
      campusId,
      childId: child.id,
      allergies: extra.allergies ?? null,
      medicalNotes: extra.medicalNotes ?? null,
      specialNeeds: null,
      emergencyContactName: extra.noEmergencyContact ? null : family.parent,
      emergencyContactPhone: extra.noEmergencyContact ? null : demoPhone(code, (index % families.length) + 1),
      doNotReleaseTo: extra.doNotReleaseTo ?? null,
    });
    tx.insert("child_class_history", {
      campusId,
      childId: child.id,
      classId: child.classId,
      fromDate: child.dateJoined,
      toDate: null,
      reason: "Joined",
    });
    for (const kind of ["data", "photo"] as const) {
      tx.insert("consents", {
        campusId,
        childId: child.id,
        kind,
        granted: kind === "data" || index % 4 !== 0,
        givenBy: family.parent,
        recordedOn: child.dateJoined,
        recordedByName: `${campus.name} Desk`,
      });
    }
    return { ...child, missedLastThree: extra.missedLastThree ?? false, parent: family.parent };
  });

  const workers = Array.from({ length: people.workers }, (_, index) => {
    const birthday = index === 0 ? today : index === 1 ? addDays(today, 4) : addDays(today, 20 + Math.floor(random() * 320));
    const [, month, day] = birthday.split("-").map(Number);
    const account = accounts[index];
    const classId = index === 2 ? null : classes[index < 2 ? [2, 8][index] - 1 : index % classes.length].id;
    const worker = tx.insert("workers", {
      campusId,
      staffId: account?.id ?? null,
      fullName: account?.fullName ?? `${ADULTS[index % ADULTS.length]} ${surname(index + 9)}`,
      photoFileId: null,
      phone: demoPhone(code, index + 201),
      email: null,
      birthDay: day,
      birthMonth: month,
      birthYear: null,
      roleTitle: index < accounts.length || index % 3 !== 0 ? "Teacher" : "Helper",
      dateJoined: addDays(lastSunday, -7 * (people.services + 20)),
      status: "active",
    });
    return { ...worker, classId, blockId: classId && blockOf(classId) };
  });

  for (let weeksAgo = people.services - 1; weeksAgo >= 0; weeksAgo--) {
    const date = addDays(lastSunday, -7 * weeksAgo);
    const service = tx.insert("services", {
      campusId,
      date,
      name: "Sunday service",
      startTime: "09:00",
      status: "closed",
      closedAt: `${date}T12:00:00.000Z`,
    });
    const posts = startSchedule(tx, service);
    for (const child of children.filter((item) => item.dateJoined <= date)) {
      const isFirstTimer = child.dateJoined === date;
      const roll = random();
      const missing = child.missedLastThree && weeksAgo < 3;
      // Anyone else is present on one of the last three Sundays, so only the planned cases need a follow-up.
      const mustAttend = isFirstTimer || (!child.missedLastThree && weeksAgo === 1) || (child.missedLastThree && weeksAgo === 3);
      const status = missing ? "absent" : mustAttend || roll < 0.78 ? "present" : roll < 0.95 ? "absent" : "excused";
      tx.insert("child_attendance", {
        campusId,
        serviceId: service.id,
        childId: child.id,
        classId: child.classId,
        blockId: blockOf(child.classId),
        status,
        isFirstTimer,
        source: status === "present" ? "register" : "close",
      });
      if (status !== "present") continue;
      tx.insert("check_ins", {
        campusId,
        serviceId: service.id,
        childId: child.id,
        familyId: child.familyId,
        pickupCodeId: null,
        signedInAt: `${date}T08:00:00.000Z`,
        pickupRequestedAt: null,
        signedOutAt: `${date}T11:00:00.000Z`,
        collectedByName: child.parent,
        collectedByRelationship: "Parent",
        releasedByStaffId: accounts[0].id,
        releasedByName: accounts[0].fullName,
        releaseMethod: "register",
        releaseReason: null,
      });
    }
    for (const worker of workers) {
      const roll = random();
      const status = roll < 0.72 ? "present" : roll < 0.86 ? "late" : roll < 0.95 ? "absent" : "excused";
      const post = posts.find((item) => (worker.classId ? item.classIds.includes(worker.classId) : item.kind === "reception"))!;
      tx.insert("service_duties", { campusId, serviceId: service.id, postId: post.id, workerId: worker.id, position: workers.indexOf(worker) + 1 });
      tx.insert("worker_attendance", {
        campusId,
        serviceId: service.id,
        workerId: worker.id,
        blockId: worker.blockId,
        status,
        arrivalTime: status === "present" ? "08:15" : status === "late" ? "09:20" : null,
      });
    }
  }
}

function seedAnnouncements(tx: Transaction, today: IsoDate, campusId: Id | null): void {
  const add = (title: string, message: string, extra: Partial<Announcement> = {}) =>
    tx.insert("announcements", {
      campusId,
      campusIds: [],
      title,
      message,
      imageFileId: null,
      audience: "workers",
      blockId: null,
      classId: null,
      publishOn: addDays(today, -2),
      expiresOn: addDays(today, 30),
      pinned: false,
      isDraft: false,
      archived: false,
      ...extra,
    });
  if (campusId === null) {
    add("Prayer week for all campuses", "Each campus prays for its children's church this week. (Demo announcement)");
    add("Welcome to children's church", "We are glad your family is here. Ask the desk if you need help. (Demo notice)", { audience: "parents" });
    return;
  }
  add("Workers' meeting on Saturday", "We meet at 10:00 to plan the month. (Demo announcement)", { pinned: true });
  add("Please label water bottles", "Write your family name on bottles and bags. (Demo notice)", { audience: "parents" });
  add("Sports day", "Wear comfortable shoes. (Demo notice)", { audience: "parents", publishOn: addDays(today, 7) });
  add("New craft cupboard", "Where to find things. (Demo announcement)", { isDraft: true });
  add("Last month's rota", "This one has passed. (Demo announcement)", { publishOn: addDays(today, -40), expiresOn: addDays(today, -10) });
}

type SeriesPlan = Pick<Series, "campusId" | "title" | "season" | "theme" | "startDate"> & {
  classIds: Id[];
  lessons: { topic: string; passage: string; weeks: number; classId?: Id }[];
};

function seedSeries(tx: Transaction, { classIds, lessons, ...plan }: SeriesPlan): void {
  const lastWeek = Math.max(...lessons.map((item) => item.weeks));
  const series = tx.insert("series", {
    ...plan,
    description: "A made-up series for the demo.",
    coverFileId: null,
    endDate: addDays(plan.startDate, lastWeek * 7),
    archived: false,
  });
  for (const classId of classIds) tx.insert("series_classes", { seriesId: series.id, classId });
  for (const { topic, passage, weeks, classId } of lessons) {
    const date = addDays(plan.startDate, weeks * 7);
    const lesson = tx.insert("lessons", {
      campusId: plan.campusId,
      seriesId: series.id,
      classId: classId ?? null,
      topic,
      biblePassage: passage,
      memoryVerse: null,
      aim: "Children can retell the story and say one thing they learned.",
      activity: "Act out the story in small groups.",
      materials: "Paper and crayons",
      date,
      archived: false,
    });
    // Past lessons are taught in every campus that has data.
    for (const campus of tx.rows.campuses.filter((item) => item.setupComplete && (!plan.campusId || item.id === plan.campusId))) {
      if (date >= todayIn(campus.timezone, tx.now)) continue;
      const teacher = tx.rows.workers.find((item) => item.campusId === campus.id);
      tx.insert("campus_lessons", { campusId: campus.id, lessonId: lesson.id, date, status: "taught", teacherWorkerId: teacher?.id ?? null });
    }
  }
}

/** Builds the starting data. Dates are set around the day it runs. */
export function buildSeed(now: Date = new Date()): Rows {
  const tx = new Transaction(emptyRows(), null, now);
  const classes = CLASS_LIST.map(([name, group, fromAge, upToAge], index) =>
    tx.insert("classes", { name, group, fromAge, upToAge, position: index + 1 }),
  );
  seedStaff(tx, null, "church_admin", "Admin");

  for (const [index, plan] of CAMPUSES.entries()) {
    const campus = tx.insert("campuses", {
      name: plan.name,
      address: `1 Example Road, ${plan.city}`,
      timezone: plan.timezone,
      phoneCountryCode: plan.code,
      logoText: `CLC ${plan.city}`,
      active: true,
      setupComplete: Boolean(plan.people),
    });
    tx.insert("campus_settings", { campusId: campus.id, followUpAfterAbsences: 3 });
    seedStaff(tx, campus, "campus_admin", "Campus Admin");
    if (plan.people) seedCampusPeople(tx, campus, plan as Required<CampusPlan>, classes, index + 1);
  }
  seedAnnouncements(tx, todayIn("Africa/Lagos", now), null);
  for (const campus of tx.rows.campuses.filter((item) => item.setupComplete)) {
    seedAnnouncements(tx, todayIn(campus.timezone, now), campus.id);
  }
  // Lessons are on Sundays, with some already taught and one this Sunday.
  const sunday = addDays(mondayOf(todayIn("Africa/Lagos", now)), 6);
  const all = classes.map((item) => item.id);
  seedSeries(tx, {
    campusId: null,
    title: "Stories Jesus told",
    season: null,
    theme: "Listening to Jesus",
    startDate: addDays(sunday, -28),
    classIds: all,
    lessons: [
      { topic: "The good Samaritan", passage: "Luke 10:25-37", weeks: 0 },
      { topic: "The lost sheep", passage: "Luke 15:1-7", weeks: 1 },
      { topic: "The lost son", passage: "Luke 15:11-32", weeks: 2 },
      { topic: "The two builders", passage: "Matthew 7:24-27", weeks: 3 },
      { topic: "The sower", passage: "Mark 4:1-20", weeks: 4 },
      { topic: "The mustard seed", passage: "Matthew 13:31-32", weeks: 5 },
    ],
  });
  seedSeries(tx, {
    campusId: null,
    title: "Brave people",
    season: "New term",
    theme: "God gives us courage",
    startDate: addDays(sunday, 14),
    classIds: all,
    lessons: [
      { topic: "David", passage: "1 Samuel 17", weeks: 0 },
      { topic: "Esther", passage: "Esther 4", weeks: 1 },
      { topic: "Daniel", passage: "Daniel 6", weeks: 2 },
      { topic: "Ruth", passage: "Ruth 1", weeks: 3 },
    ],
  });
  const ilorin = tx.rows.campuses.find((item) => item.name === "Ilorin")!;
  const [older, oldest] = all.slice(-2);
  seedSeries(tx, {
    campusId: ilorin.id,
    title: "Growing in prayer",
    season: null,
    theme: "Talking with God",
    startDate: addDays(sunday, -7),
    classIds: [older, oldest],
    lessons: [
      { topic: "Why we pray", passage: "Matthew 6:5-13", weeks: 0 },
      { topic: "Praying for friends", passage: "James 5:16", weeks: 1, classId: older },
      { topic: "Leading a prayer group", passage: "Acts 12:5-17", weeks: 1, classId: oldest },
    ],
  });
  // The week before last, every campus submitted. Last week, Manchester did not.
  const lastSunday = addDays(sunday, -7);
  for (const service of tx.rows.services.filter((item) => item.date >= addDays(lastSunday, -7))) {
    const campus = tx.rows.campuses.find((item) => item.id === service.campusId)!;
    if (service.date === lastSunday && campus.name === "Manchester") continue;
    const place = campus.name.split(" ")[0];
    tx.insert("service_reports", {
      campusId: campus.id,
      serviceId: service.id,
      version: 1,
      status: "submitted",
      preparedByName: `${place} Coordinator 1`,
      submittedByName: `${place} Campus Admin`,
      submittedAt: `${service.date}T15:00:00.000Z`,
      highlights: "The children acted out the story and joined in the songs.",
      challenges: "The sound system stopped during worship.",
      needs: "More crayons and paper.",
      remarks: null,
      numbers: reportNumbers(tx.rows, service),
    });
  }
  return tx.rows;
}
