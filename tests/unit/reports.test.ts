import { beforeEach, describe, expect, it } from "vitest";
import type { ReportFilter } from "@/data/contracts";
import { overallReportFileName, serviceReportFileName } from "@/lib/report-text";
import type { OverallReportTexts, ReportTexts, Role } from "@/types";
import { createTestData, forbidden, notFound, type TestData } from "./helpers";

let t: TestData;
const LAST_WEEK = { from: "2027-03-01", to: "2027-03-07" };
const SUNDAY = "2027-03-07";
const everything: ReportFilter = { from: "2026-12-01", to: "2027-03-10", blockId: null, classId: null };
const words = (changes: Partial<ReportTexts> = {}): ReportTexts => ({ highlights: null, challenges: null, needs: null, remarks: null, ...changes });
const summary = (changes: Partial<OverallReportTexts> = {}): OverallReportTexts => ({ openingNote: null, highlights: null, challenges: null, needs: null, ...changes });
const invalid = { code: "invalid" };
const conflict = { code: "conflict" };

beforeEach(async () => {
  t = await createTestData();
});
async function serviceOn(campusName: string, date = SUNDAY): Promise<string> {
  const campusId = t.campus(campusName).id;
  return (await t.rows()).services.find((item) => item.campusId === campusId && item.date === date)!.id;
}

describe("attendance reports", () => {
  it("adds up closed services, and counts each child once in different children", async () => {
    const report = await t.data.reports.attendance(t.actor("campus_admin"), everything);
    const { child_attendance } = await t.rows();
    const present = child_attendance.filter((item) => item.campusId === t.campus("Ilorin").id && item.status === "present");
    expect(report.services).toHaveLength(12);
    expect(report.totals.present).toBe(present.length);
    expect(report.differentChildren).toBe(new Set(present.map((item) => item.childId)).size);
    expect(report.services.reduce((sum, item) => sum + item.counts.present, 0)).toBe(present.length);
    expect(report.children.reduce((sum, item) => sum + item.present, 0)).toBe(present.length);
  });

  it("filters by date, block and class, and hides the block choice when there is one block", async () => {
    const admin = t.actor("campus_admin");
    const { blocks, classes, totals } = await t.data.reports.attendance(admin, everything);
    const parts = await Promise.all(blocks.map((block) => t.data.reports.attendance(admin, { ...everything, blockId: block.id })));
    expect(parts.reduce((sum, item) => sum + item.totals.present, 0)).toBe(totals.present);
    const one = await t.data.reports.attendance(admin, { ...everything, ...LAST_WEEK, classId: classes[0].id });
    expect(one.services).toHaveLength(1);
    expect(new Set(one.children.map((item) => item.className))).toEqual(new Set([classes[0].name]));
    expect((await t.data.reports.attendance(t.actor("campus_admin", "Lagos"), everything)).blocks).toEqual([]);
  });

  it("gives the HOD and workers the whole campus, lets only leaders export, and gives the kiosk nothing", async () => {
    const all = await t.data.reports.attendance(t.actor("campus_admin"), everything);
    expect(all.totals.present).toBeGreaterThan(0);
    for (const role of ["hod", "worker"] as Role[]) expect(await t.data.reports.attendance(t.actor(role), everything)).toEqual(all);
    await expect(t.data.reports.exportRows(t.actor("hod"), everything, "children")).resolves.toBeTruthy();
    await expect(t.data.reports.attendance(t.actor("kiosk"), everything)).rejects.toMatchObject(forbidden);
    for (const role of ["worker", "kiosk"] as Role[]) {
      await expect(t.data.reports.exportRows(t.actor(role), everything, "children")).rejects.toMatchObject(forbidden);
    }
    for (const role of ["campus_admin", "hod", "worker"] as Role[]) {
      await expect(t.data.reports.campusTotals(t.actor(role), LAST_WEEK)).rejects.toMatchObject(forbidden);
    }
  });

  it("writes exports to the audit log without names", async () => {
    const list = await t.data.reports.exportRows(t.actor("campus_admin"), everything, "children");
    const entry = (await t.rows()).audit_logs.find((item) => item.action === "data.exported")!;
    expect(entry.detail).toContain(`${list.length - 1} rows`);
    expect(entry.detail).not.toContain(String(list[1][0]));
  });

  it("shows a worker the same dashboard as an admin", async () => {
    const all = await t.data.reports.dashboard(t.actor("campus_admin"));
    expect(all.trend).toHaveLength(8);
    expect(all.trend.at(-1)?.date).toBe(SUNDAY);
    expect(await t.data.reports.dashboard(t.actor("worker"))).toEqual(all);
    await expect(t.data.reports.dashboard(t.actor("kiosk"))).rejects.toMatchObject(forbidden);
  });
});

describe("service reports", () => {
  it("fills the numbers, compares with the service before, and holds nothing about any one child", async () => {
    const serviceId = await serviceOn("Manchester");
    const { live } = await t.data.serviceReports.forService(t.actor("campus_admin", "Manchester"), serviceId);
    const { child_attendance, children, guardians } = await t.rows();
    const records = child_attendance.filter((item) => item.serviceId === serviceId);
    expect(live.counts.present).toBe(records.filter((item) => item.status === "present").length);
    expect(live.counts.boys + live.counts.girls).toBe(live.counts.present);
    expect(live.classes.reduce((sum, item) => sum + item.present, 0)).toBe(live.counts.present);
    expect(live.previous?.date).toBe("2027-02-28");
    expect(live.lessons.map((item) => item.topic)).toEqual(["The two builders"]);
    // One block, so there is nothing to divide.
    expect(live.blocks).toEqual([]);
    const text = JSON.stringify(live);
    for (const child of children) expect(text).not.toContain(`${child.firstName} ${child.lastName}`);
    for (const { phone } of guardians) expect(text).not.toContain(phone);
    expect(text).not.toContain(records[0].childId);
    const ilorin = await t.data.serviceReports.forService(t.actor("campus_admin"), await serviceOn("Ilorin"));
    expect(ilorin.live.blocks).toHaveLength(2);
  });

  it("is written and submitted by leaders, and a worker sees it only once it is submitted", async () => {
    const admin = t.actor("campus_admin", "Manchester");
    const [hod, worker] = [t.actor("hod", "Manchester"), t.actor("worker", "Manchester")];
    const serviceId = await serviceOn("Manchester");
    await t.data.serviceReports.saveDraft(hod, serviceId, words({ highlights: "Good singing" }));
    expect((await t.data.serviceReports.forService(admin, serviceId)).draft).toMatchObject({ highlights: "Good singing" });
    expect(await t.data.serviceReports.forService(worker, serviceId)).toMatchObject({ draft: null, submitted: [] });
    await expect(t.data.serviceReports.saveDraft(worker, serviceId, words())).rejects.toMatchObject(forbidden);
    await expect(t.data.serviceReports.submit(worker, serviceId, words())).rejects.toMatchObject(forbidden);
    await t.data.serviceReports.submit(admin, serviceId, words({ highlights: "Great singing" }));
    const { draft, submitted } = await t.data.serviceReports.forService(worker, serviceId);
    expect(draft).toBeNull();
    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toMatchObject({ version: 1, highlights: "Great singing", preparedByName: hod.name, submittedByName: admin.name });
    await expect(t.data.serviceReports.submit(hod, serviceId, words({ highlights: "Corrected" }))).resolves.toBeUndefined();
  });

  it("keeps a fixed copy, and a correction makes a new version", async () => {
    const admin = t.actor("campus_admin");
    const serviceId = await serviceOn("Ilorin");
    const before = (await t.data.serviceReports.forService(admin, serviceId)).submitted[0];
    const { child_attendance } = await t.rows();
    const absent = child_attendance.find((item) => item.serviceId === serviceId && item.status === "absent")!;
    await t.data.attendance.correct(admin, serviceId, absent.childId, "present", "Missed on the day");
    const unchanged = await t.data.serviceReports.download(admin, before.id);
    expect(unchanged.report.numbers).toEqual(before.numbers);

    await t.data.serviceReports.submit(admin, serviceId, words({ remarks: "Count corrected" }));
    const { submitted } = await t.data.serviceReports.forService(admin, serviceId);
    expect(submitted.map((item) => item.version)).toEqual([2, 1]);
    expect(submitted[0].numbers.counts.present).toBe(before.numbers.counts.present + 1);
    expect(submitted[1]).toEqual(before);
  });

  it("refuses an open service, a child's name and a phone number", async () => {
    const admin = t.actor("campus_admin");
    const open = await t.data.services.create(admin, { date: "2027-03-10", name: "Midweek", startTime: "17:00" });
    await expect(t.data.serviceReports.saveDraft(admin, open, words())).rejects.toMatchObject(conflict);
    const serviceId = await serviceOn("Ilorin");
    const child = (await t.rows()).children.find((item) => item.campusId === admin.campusId)!;
    for (const text of [`Well done ${child.firstName.toUpperCase()} ${child.lastName}`, "Call 0803 000 0001 today", "Call +234-803-000-0001", "Call 0803.123.4567"]) {
      await expect(t.data.serviceReports.saveDraft(admin, serviceId, words({ remarks: text }))).rejects.toMatchObject(invalid);
    }
    await expect(t.data.serviceReports.saveDraft(admin, serviceId, words({ needs: "20 chairs by 2027-04-01" }))).resolves.toBeUndefined();
  });

  it("refuses a child's name that comes from a lesson topic", async () => {
    const admin = t.actor("campus_admin", "Manchester");
    const serviceId = await serviceOn("Manchester");
    const { children, lessons } = await t.rows();
    const child = children.find((item) => item.campusId === admin.campusId)!;
    const lesson = lessons.find((item) => item.topic === "The two builders")!;
    await t.store.write(null, (tx) => void tx.update("lessons", lesson.id, { topic: `Prayer for ${child.firstName} ${child.lastName}` }));
    await expect(t.data.serviceReports.submit(admin, serviceId, words())).rejects.toMatchObject(invalid);
  });

  it("writes each PDF download to the audit log", async () => {
    const admin = t.actor("campus_admin");
    const [{ id }] = (await t.data.serviceReports.forService(admin, await serviceOn("Ilorin"))).submitted;
    await t.data.serviceReports.download(admin, id);
    expect((await t.rows()).audit_logs).toContainEqual(expect.objectContaining({ action: "data.exported", entityId: id, actorName: admin.name }));
  });

  it("cannot be read or written from another campus, or by the kiosk", async () => {
    const lagos = t.actor("campus_admin", "Lagos");
    const serviceId = await serviceOn("Ilorin");
    const [{ id }] = (await t.data.serviceReports.forService(t.actor("campus_admin"), serviceId)).submitted;
    await expect(t.data.serviceReports.forService(lagos, serviceId)).rejects.toMatchObject(notFound);
    await expect(t.data.serviceReports.download(lagos, id)).rejects.toMatchObject(notFound);
    await expect(t.data.serviceReports.submit(lagos, serviceId, words())).rejects.toMatchObject(notFound);
    await expect(t.data.serviceReports.download(t.actor("kiosk"), id)).rejects.toMatchObject(forbidden);
  });
});

describe("the overall report", () => {
  it("marks a campus that has not submitted, and leaves it out of the totals", async () => {
    const church = t.actor("church_admin", null);
    const id = await t.data.overallReports.start(church, LAST_WEEK);
    const { numbers, report } = await t.data.overallReports.get(church, id);
    expect(numbers).toMatchObject({ campusCount: 8, includedCount: 2 });
    const [ilorin, lagos, manchester] = ["Ilorin", "Lagos", "Manchester"].map((name) => numbers.campuses.find((item) => item.name.startsWith(name))!);
    expect(manchester).toMatchObject({ submitted: false, missingServices: 1 });
    expect(manchester.previousAttendance).toBeGreaterThan(0);
    expect(numbers.attendance).toBe(ilorin.attendance + lagos.attendance);
    expect(numbers.previous?.campuses).toBe(3);
    // The campuses' own words are gathered with their names.
    expect(report.highlights).toMatch(/^Ilorin: .+\nLagos \(Maryland\): /);
  });

  it("adds several services as attendance, and counts different children once", async () => {
    const church = t.actor("church_admin", null);
    const id = await t.data.overallReports.start(church, { from: "2027-02-22", to: "2027-03-07" });
    const { numbers } = await t.data.overallReports.get(church, id);
    const ilorin = numbers.campuses.find((item) => item.name === "Ilorin")!;
    expect(ilorin.services).toHaveLength(2);
    expect(ilorin.attendance).toBe(ilorin.services.reduce((sum, item) => sum + item.numbers.counts.present, 0));
    expect(ilorin.differentChildren).toBeLessThan(ilorin.attendance);
    expect(numbers.campuses.find((item) => item.name === "Manchester")).toMatchObject({ submitted: true, missingServices: 1 });
  });

  it("keeps a fixed copy when finished, and a correction is a new version", async () => {
    const church = t.actor("church_admin", null);
    const id = await t.data.overallReports.start(church, LAST_WEEK);
    expect(await t.data.overallReports.start(church, LAST_WEEK)).toBe(id);
    await expect(t.data.overallReports.download(church, id)).rejects.toMatchObject(notFound);
    await t.data.overallReports.finish(church, id, summary({ openingNote: "Thank you all" }));
    await t.data.serviceReports.submit(t.actor("campus_admin", "Manchester"), await serviceOn("Manchester"), words());
    expect((await t.data.overallReports.get(church, id)).numbers.includedCount).toBe(2);
    await expect(t.data.overallReports.save(church, id, summary())).rejects.toMatchObject(conflict);

    const next = await t.data.overallReports.start(church, LAST_WEEK);
    const revised = await t.data.overallReports.get(church, next);
    expect(revised.report).toMatchObject({ version: 2, status: "draft", openingNote: "Thank you all" });
    expect(revised.numbers.includedCount).toBe(3);
    expect(await t.data.overallReports.list(church)).toHaveLength(2);
  });

  it("is for head admins only, and needs at least one submitted report", async () => {
    const church = t.actor("church_admin", null);
    const id = await t.data.overallReports.start(church, LAST_WEEK);
    for (const role of ["campus_admin", "hod", "worker", "kiosk"] as Role[]) {
      const actor = t.actor(role);
      for (const attempt of [
        t.data.overallReports.list(actor),
        t.data.overallReports.submissions(actor, LAST_WEEK),
        t.data.overallReports.start(actor, LAST_WEEK),
        t.data.overallReports.get(actor, id),
        t.data.overallReports.download(actor, id),
        t.data.overallReports.finish(actor, id, summary()),
      ]) {
        await expect(attempt).rejects.toMatchObject(forbidden);
      }
    }
    const empty = await t.data.overallReports.start(church, { from: "2027-03-08", to: "2027-03-14" });
    await expect(t.data.overallReports.finish(church, empty, summary())).rejects.toMatchObject(conflict);
  });
});

describe("file names", () => {
  it("follow the agreed pattern", async () => {
    const { live } = await t.data.serviceReports.forService(t.actor("campus_admin", "Lagos"), await serviceOn("Lagos"));
    expect(serviceReportFileName({ ...live, campusName: "Ilorin", date: "2027-01-03" }, 1, false)).toBe("Atrium-Ilorin-2027-01-03.pdf");
    expect(serviceReportFileName(live, 2, true)).toBe("Atrium-Lagos-Maryland-2027-03-07-Sunday-service-v2.pdf");
    expect(overallReportFileName("2027-01-04", "2027-01-10", 1)).toBe("Atrium-All-Campuses-2027-W01.pdf");
    expect(overallReportFileName("2027-01-01", "2027-01-31", 1)).toBe("Atrium-All-Campuses-2027-01-01-to-2027-01-31.pdf");
  });
});
