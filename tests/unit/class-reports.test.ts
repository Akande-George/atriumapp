import { inflateSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { classReportTextsSchema } from "@/features/class-reports/schemas";
import { ClassReportsPdf } from "@/features/reports/pdf/ClassReportsPdf";
import { pdfResponse } from "@/features/reports/pdf/render";
import { SchedulePdf } from "@/features/reports/pdf/SchedulePdf";
import { countAndNames, serviceFileName } from "@/lib/report-text";
import type { Actor, ClassReportTexts, Id, Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

const texts = (changes: Partial<ClassReportTexts> = {}): ClassReportTexts => ({
  lesson: "The good shepherd",
  response: "They sang along",
  observations: null,
  challenges: null,
  suggestions: null,
  itemsToReplace: "Two crayon boxes",
  ...changes,
});

let t: TestData;
let admin: Actor;
let worker: Actor;
let classId: Id;
let serviceId: Id;

beforeEach(async () => {
  t = await createTestData();
  admin = t.actor("campus_admin");
  worker = t.actor("worker");
  classId = t.classId(2);
  serviceId = await t.data.services.create(admin, { name: "First service", date: TODAY, startTime: "08:00" });
});

const childrenIn = async (id: Id) =>
  (await t.rows()).children.filter((item) => item.campusId === admin.campusId && item.classId === id && item.status === "active");

describe("a class report", () => {
  it("takes attendance and workers from the register and schedule, for that class and service only", async () => {
    const other = await t.data.services.create(admin, { name: "Second service", date: TODAY, startTime: "10:00" });
    const [here, away] = await childrenIn(classId);
    await t.data.attendance.mark(worker, serviceId, here.id, "present");
    await t.data.attendance.mark(worker, serviceId, away.id, "absent");
    const [person] = (await t.data.workers.list(admin)).filter((item) => item.status === "active");
    await t.schedule(admin, serviceId, { classId }, [person.id]);

    const sheet = await t.data.classReports.get(worker, serviceId, classId);
    expect(sheet).toMatchObject({ workers: [person.fullName], report: null, presentNotNamed: 0 });
    expect(sheet.present).toHaveLength(1);
    expect(sheet.present[0]).toContain(here.lastName);
    expect(sheet.absent).toHaveLength(1);
    expect(sheet.absent[0]).toContain(away.lastName);
    expect(await t.data.classReports.get(worker, other, classId)).toMatchObject({ present: [], absent: [], workers: [] });
  });

  it("is saved once per class and service, and never holds a child's name of its own", async () => {
    await t.data.classReports.save(worker, serviceId, classId, texts());
    await t.data.classReports.save(admin, serviceId, classId, texts({ challenges: "Noise" }));
    const saved = (await t.rows()).class_reports.filter((item) => item.serviceId === serviceId);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ lesson: "The good shepherd", challenges: "Noise", savedByName: admin.name });
    expect(Object.keys(saved[0])).not.toEqual(expect.arrayContaining(["present"]));
    const empty = texts({ lesson: null, response: null, itemsToReplace: null });
    await expect(t.data.classReports.save(worker, serviceId, classId, empty)).rejects.toMatchObject({ code: "invalid" });
    expect(classReportTextsSchema.safeParse({ ...texts(), lesson: "x".repeat(1501) }).success).toBe(false);
  });

  it("can be written by any worker in the campus, and is closed to other campuses and the kiosk", async () => {
    await t.data.classReports.save(t.actor("worker", "Ilorin", 1), serviceId, classId, texts());
    for (const role of ["campus_admin", "hod", "worker"] as Role[]) {
      await expect(t.data.classReports.get(t.actor(role), serviceId, classId)).resolves.toMatchObject({ report: { lesson: "The good shepherd" } });
      for (const actor of [t.actor(role, "Lagos")]) {
        await expect(t.data.classReports.get(actor, serviceId, classId)).rejects.toMatchObject(notFound);
        await expect(t.data.classReports.save(actor, serviceId, classId, texts())).rejects.toMatchObject(notFound);
        await expect(t.data.classReports.download(actor, serviceId, classId)).rejects.toMatchObject(notFound);
      }
    }
    const kiosk = t.actor("kiosk");
    await expect(t.data.classReports.get(kiosk, serviceId, classId)).rejects.toMatchObject(forbidden);
    await expect(t.data.classReports.save(kiosk, serviceId, classId, texts())).rejects.toMatchObject(forbidden);
    await expect(t.data.classReports.download(kiosk, serviceId, null)).rejects.toMatchObject(forbidden);
  });

  it("is recorded each time it is downloaded, and a download holds only written reports", async () => {
    await expect(t.data.classReports.download(admin, serviceId, null)).rejects.toMatchObject(notFound);
    await t.data.classReports.save(worker, serviceId, classId, texts());
    await t.data.classReports.save(worker, serviceId, t.classId(8), texts());
    expect(await t.data.classReports.download(admin, serviceId, null)).toHaveLength(2);
    expect(await t.data.classReports.download(worker, serviceId, classId)).toHaveLength(1);
    const { audit_logs, classes } = await t.rows();
    const name = classes.find((item) => item.id === classId)!.name;
    expect(audit_logs.at(-1)).toMatchObject({ action: "data.exported", actorName: worker.name, detail: `Class reports as PDF, ${name}` });
  });
});

describe("the link for workers", () => {
  const links = () => t.data.classReportLinks;
  const PHONE = "0800 555 0061";
  let token: string;
  let workerId: Id;
  const send = (more = {}, client: string | null = "203.0.113.7") => links().submit(token, { phone: PHONE, workerId, classId, texts: texts(), ...more }, client);
  const addWorker = (fullName: string, actor = admin) =>
    t.data.workers.create(actor, { fullName, phone: PHONE, email: null, birthDay: null, birthMonth: null, birthYear: null, roleTitle: "Teacher", dateJoined: TODAY });

  beforeEach(async () => {
    for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) vi.stubEnv(name, "not-used-in-this-test");
    workerId = await addWorker("Morgan Example");
    token = (await links().create(worker, serviceId))!;
  });

  it("shows a worker their duties for that service, and whether they are on the schedule", async () => {
    const find = () => links().findWorkers(token, "+234 800 555 0061", null);
    expect(await find()).toEqual([{ id: workerId, name: "Morgan Example", duties: [], classIds: [] }]);
    await t.schedule(admin, serviceId, { classId }, [workerId]);
    const name = (await t.rows()).classes.find((item) => item.id === classId)!.name;
    expect(await find()).toMatchObject([{ duties: [name], classIds: [classId] }]);
    // A family's number is not a worker's.
    await expect(links().findWorkers(token, "0800 000 0001", null)).rejects.toMatchObject({ code: "invalid" });
    await t.data.workers.setStatus(admin, workerId, "inactive");
    await expect(find()).rejects.toMatchObject({ code: "invalid" });
  });

  it("saves the report under the worker's name, once, and never gives out a child's name or the report", async () => {
    const [here] = await childrenIn(classId);
    await t.data.attendance.mark(worker, serviceId, here.id, "present");
    await send();
    await send();
    expect(await t.data.classReports.get(admin, serviceId, classId)).toMatchObject({ report: { lesson: "The good shepherd", savedByName: "Morgan Example" } });
    await expect(send({ texts: texts({ lesson: "Another" }) })).rejects.toMatchObject({ code: "conflict" });
    await expect(send({ classId: t.classId(8), texts: texts({ lesson: null, response: null, itemsToReplace: null }) })).rejects.toMatchObject({ code: "invalid" });
    const opened = await links().open(token);
    expect(opened!.classes.find((item) => item.id === classId)).toMatchObject({ present: 1, isWritten: true });
    const shown = JSON.stringify(opened);
    for (const hidden of [here.firstName, here.lastName, "The good shepherd", "Morgan"]) expect(shown).not.toContain(hidden);
  });

  it("lets workers who share a number say who they are, in their own campus only", async () => {
    const other = await addWorker("Lee Example");
    const away = await addWorker("Kim Example", t.actor("campus_admin", "Lagos"));
    expect((await links().findWorkers(token, PHONE, null)).map((item) => item.id).sort()).toEqual([workerId, other].sort());
    await expect(send({ workerId: away })).rejects.toMatchObject({ code: "invalid" });
    await send({ workerId: other });
    expect((await t.rows()).class_reports.at(-1)).toMatchObject({ savedByName: "Lee Example", campusId: admin.campusId });
  });

  it("opens one service, until 7 days after it", async () => {
    const next = await t.data.services.create(admin, { name: "Second service", date: TODAY, startTime: "10:00" });
    for (const changed of [`${next}.${token.split(".")[1]}`, serviceId, `${token}.x`, ""]) expect(await links().open(changed)).toBeNull();
    await t.data.services.close(admin, serviceId);
    t.clock.set(new Date("2027-03-17T20:00:00.000Z"));
    expect(await links().open(token)).not.toBeNull();
    await send();
    t.clock.set(new Date("2027-03-18T10:00:00.000Z"));
    expect(await links().open(token)).toBeNull();
    expect(await links().create(admin, serviceId)).toBeNull();
    await expect(send({ classId: t.classId(8) })).rejects.toMatchObject(notFound);
    await expect(links().create(t.actor("kiosk"), serviceId)).rejects.toMatchObject(forbidden);
  });

  it("stops a network that tries many numbers, and no other", async () => {
    for (let index = 10; index < 30; index++) {
      await expect(links().findWorkers(token, `0800 666 00${index}`, "203.0.113.7")).rejects.toMatchObject({ code: "invalid" });
    }
    await expect(send()).rejects.toMatchObject({ code: "rate_limited" });
    await expect(send({}, "203.0.113.8")).resolves.toEqual({ saved: true });
  });
});

/** The size and number of pages. The words are checked by looking at the file, since the PDF stores glyphs. */
async function pages(response: Response): Promise<number> {
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  const text = bytes.toString("latin1");
  const streams = [...text.matchAll(/stream\r?\n/g)].map(({ index, 0: match }) => {
    try {
      return inflateSync(bytes.subarray(index + match.length)).toString("latin1");
    } catch {
      return "";
    }
  });
  return [text, ...streams].join("\n").match(/\/Type \/Page\b(?!s)/g)?.length ?? 0;
}

describe("PDFs", () => {
  it("put each class report on its own page, are never kept by the browser, and name no child in the file name", async () => {
    await t.data.classReports.save(worker, serviceId, classId, texts());
    await t.data.classReports.save(worker, serviceId, t.classId(8), texts());
    const sheets = await t.data.classReports.download(admin, serviceId, null);
    const name = serviceFileName("Class reports", sheets[0].campusName, sheets[0].service);
    expect(name).toBe(`Atrium-Class-reports-Ilorin-${TODAY}-First-service.pdf`);
    const response = await pdfResponse(async () => ({ name, canChange: true, document: ClassReportsPdf({ sheets, generatedOn: "10 March 2027" }) }));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await pages(response)).toBe(2);
  });

  it("fit a full schedule on one page", async () => {
    const ids = (await t.data.workers.list(admin)).filter((item) => item.status === "active").map((item) => item.id);
    const { rows } = await t.data.schedules.get(admin, serviceId);
    for (const [index, row] of rows.entries()) {
      for (const id of ids.slice(index * 2, index * 2 + 2)) await t.data.schedules.addPeople(admin, row.postId, [id]);
    }
    await t.data.schedules.saveDetails(admin, serviceId, { team: "Team C", arrivalTime: "05:00", dressCode: "White top", note: "Thank you" });
    const schedule = await t.data.schedules.get(admin, serviceId);
    const response = await pdfResponse(async () => ({ name: "Schedule.pdf", document: SchedulePdf({ schedule, generatedOn: "10 March 2027" }) }));
    expect(await pages(response)).toBe(1);
  });

  it("write a count beside the names", () => {
    expect(countAndNames([])).toBe("None");
    expect(countAndNames(["A Sample", "B Sample"])).toBe("2: A Sample, B Sample");
    expect(countAndNames(["A Sample"], 2)).toBe("3: A Sample, 2 who changed class since");
  });
});
