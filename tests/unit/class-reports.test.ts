import { inflateSync } from "node:zlib";
import { beforeEach, describe, expect, it } from "vitest";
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
let teacher: Actor;
let classId: Id;
let serviceId: Id;

beforeEach(async () => {
  t = await createTestData();
  admin = t.actor("campus_admin");
  teacher = t.actor("teacher");
  [classId] = teacher.classIds;
  serviceId = await t.data.services.create(admin, { name: "First service", date: TODAY, startTime: "08:00" });
});

const childrenIn = async (id: Id) =>
  (await t.rows()).children.filter((item) => item.campusId === admin.campusId && item.classId === id && item.status === "active");

describe("a class report", () => {
  it("takes attendance and workers from the register and schedule, for that class and service only", async () => {
    const other = await t.data.services.create(admin, { name: "Second service", date: TODAY, startTime: "10:00" });
    const [here, away] = await childrenIn(classId);
    await t.data.attendance.mark(teacher, serviceId, here.id, "present");
    await t.data.attendance.mark(teacher, serviceId, away.id, "absent");
    const [worker] = (await t.data.workers.list(admin)).filter((item) => item.status === "active");
    await t.schedule(admin, serviceId, { classId }, [worker.id]);

    const sheet = await t.data.classReports.get(teacher, serviceId, classId);
    expect(sheet).toMatchObject({ workers: [worker.fullName], report: null, presentNotNamed: 0 });
    expect(sheet.present).toHaveLength(1);
    expect(sheet.present[0]).toContain(here.lastName);
    expect(sheet.absent).toHaveLength(1);
    expect(sheet.absent[0]).toContain(away.lastName);
    expect(await t.data.classReports.get(teacher, other, classId)).toMatchObject({ present: [], absent: [], workers: [] });
  });

  it("is saved once per class and service, and never holds a child's name of its own", async () => {
    await t.data.classReports.save(teacher, serviceId, classId, texts());
    await t.data.classReports.save(admin, serviceId, classId, texts({ challenges: "Noise" }));
    const saved = (await t.rows()).class_reports.filter((item) => item.serviceId === serviceId);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ lesson: "The good shepherd", challenges: "Noise", savedByName: admin.name });
    expect(Object.keys(saved[0])).not.toEqual(expect.arrayContaining(["present"]));
    const empty = texts({ lesson: null, response: null, itemsToReplace: null });
    await expect(t.data.classReports.save(teacher, serviceId, classId, empty)).rejects.toMatchObject({ code: "invalid" });
    expect(classReportTextsSchema.safeParse({ ...texts(), lesson: "x".repeat(1501) }).success).toBe(false);
  });

  it("is closed to other classes, other blocks, other campuses, reception, workers off duty and the kiosk", async () => {
    await t.data.classReports.save(teacher, serviceId, classId, texts());
    const blocks = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const outsider = blocks.find((item) => !item.classIds.includes(classId))!;
    for (const actor of [t.actor("teacher", "Ilorin", 1), outsider, t.actor("campus_admin", "Lagos")]) {
      await expect(t.data.classReports.get(actor, serviceId, classId)).rejects.toMatchObject(notFound);
      await expect(t.data.classReports.save(actor, serviceId, classId, texts())).rejects.toMatchObject(notFound);
      await expect(t.data.classReports.download(actor, serviceId, classId)).rejects.toMatchObject(notFound);
    }
    for (const role of ["worker", "desk", "kiosk"] as Role[]) {
      await expect(t.data.classReports.get(t.actor(role), serviceId, classId)).rejects.toMatchObject(forbidden);
      await expect(t.data.classReports.save(t.actor(role), serviceId, classId, texts())).rejects.toMatchObject(forbidden);
      await expect(t.data.classReports.download(t.actor(role), serviceId, null)).rejects.toMatchObject(forbidden);
    }
    expect((await t.data.classReports.list(teacher, serviceId)).map((item) => item.classId)).toEqual([classId]);
  });

  it("is recorded each time it is downloaded, and a download holds only written reports", async () => {
    await expect(t.data.classReports.download(admin, serviceId, null)).rejects.toMatchObject(notFound);
    const second = t.actor("teacher", "Ilorin", 1);
    await t.data.classReports.save(teacher, serviceId, classId, texts());
    await t.data.classReports.save(second, serviceId, second.classIds[0], texts());
    expect(await t.data.classReports.download(admin, serviceId, null)).toHaveLength(2);
    expect(await t.data.classReports.download(teacher, serviceId, null)).toHaveLength(1);
    const { audit_logs, classes } = await t.rows();
    const name = classes.find((item) => item.id === classId)!.name;
    expect(audit_logs.at(-1)).toMatchObject({ action: "data.exported", actorName: teacher.name, detail: `Class reports as PDF, ${name}` });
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
    const second = t.actor("teacher", "Ilorin", 1);
    await t.data.classReports.save(teacher, serviceId, classId, texts());
    await t.data.classReports.save(second, serviceId, second.classIds[0], texts());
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
      for (const id of ids.slice(index * 2, index * 2 + 2)) await t.data.schedules.addPerson(admin, row.postId, id);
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
