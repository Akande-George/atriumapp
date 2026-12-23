import { beforeEach, describe, expect, it } from "vitest";
import { absencesInARow, attendancePercentage, countAttendance, oneADay } from "@/lib/attendance";
import type { Actor, Child, Id, Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
beforeEach(async () => {
  t = await createTestData();
});

const conflict = { code: "conflict" };
const input = { name: "Midweek service", date: TODAY, startTime: "17:00" };
const openService = (campus = "Ilorin") => t.data.services.create(t.actor("campus_admin", campus), input);
const childrenFor = async (actor: Actor): Promise<Child[]> =>
  (await t.rows()).children.filter((child) => child.campusId === actor.campusId && (!actor.classIds.length || actor.classIds.includes(child.classId)));
const recordOf = async (serviceId: Id, childId: Id) =>
  (await t.rows()).child_attendance.filter((item) => item.serviceId === serviceId && item.childId === childId);
const checkInOf = async (serviceId: Id, childId: Id) =>
  (await t.rows()).check_ins.find((item) => item.serviceId === serviceId && item.childId === childId);
const lastService = async (campus = "Ilorin") =>
  (await t.rows()).services.filter((item) => item.campusId === t.campus(campus).id && item.status === "closed").at(-1)!;
const releaseAll = async (serviceId: Id) => {
  const admin = t.actor("campus_admin");
  for (const child of await t.data.pickups.listSignedIn(admin, serviceId)) {
    await t.data.pickups.release(admin, child.checkInId, child.collectors[0].id);
  }
};

describe("attendance sums", () => {
  it("counts boys, girls and first-timers only when present", () => {
    const child = (status: "present" | "absent" | null, gender: "male" | "female", isFirstTimer = false) => ({ status, gender, isFirstTimer });
    expect(countAttendance([child("present", "male", true), child("present", "female"), child("absent", "male", true), child(null, "female")])).toEqual({
      present: 2, absent: 1, excused: 0, notMarked: 1, firstTimers: 1, boys: 1, girls: 1,
    });
  });

  it("leaves excused services out of the percentage and the run of absences", () => {
    expect(attendancePercentage(["present", "absent", "excused"])).toBe(50);
    expect(attendancePercentage(["excused"])).toBeNull();
    expect(absencesInARow(["absent", "excused", "absent", "present", "absent"])).toBe(2);
    expect(absencesInARow([])).toBe(0);
  });
});

describe("services", () => {
  it("can be several a day, but not twice with the same name", async () => {
    const admin = t.actor("campus_admin");
    await openService();
    await expect(t.data.services.create(admin, { ...input, name: "midweek SERVICE" })).rejects.toMatchObject(conflict);
    await expect(t.data.services.create(admin, { ...input, name: "Evening service" })).resolves.toBeTruthy();
  });

  it("are opened and closed only by coordinators and admins", async () => {
    const id = await openService();
    for (const role of ["teacher", "desk", "kiosk"] as Role[]) {
      await expect(t.data.services.create(t.actor(role), input)).rejects.toMatchObject(forbidden);
      await expect(t.data.services.close(t.actor(role), id)).rejects.toMatchObject(forbidden);
    }
  });

  it("closing marks the rest absent, except children who joined later or left", async () => {
    const admin = t.actor("campus_admin");
    const id = await openService();
    const [present, inactive, late] = await childrenFor(admin);
    await t.data.children.setStatus(admin, inactive.id, "inactive");
    await t.store.write(null, (tx) => void tx.update("children", late.id, { dateJoined: "2027-03-11" }));
    await t.data.attendance.mark(admin, id, present.id, "present");
    await releaseAll(id);
    await t.data.services.close(admin, id);
    const records = (await t.rows()).child_attendance.filter((item) => item.serviceId === id);
    expect(records.filter((item) => item.status === "present").map((item) => item.childId)).toEqual([present.id]);
    expect(records.map((item) => item.childId)).not.toContain(inactive.id);
    expect(records.map((item) => item.childId)).not.toContain(late.id);
    expect(records).toHaveLength((await childrenFor(admin)).length - 2);
  });

  it("cannot close while a child is signed in", async () => {
    const admin = t.actor("campus_admin");
    const id = await openService();
    const [child] = await childrenFor(admin);
    await t.data.attendance.mark(admin, id, child.id, "present");
    await expect(t.data.services.close(admin, id)).rejects.toMatchObject(conflict);
    expect((await t.data.services.get(admin, id)).status).toBe("open");
    await releaseAll(id);
    await expect(t.data.services.close(admin, id)).resolves.toBeUndefined();
  });
});

describe("marking attendance", () => {
  it("keeps one record however many times the same tap arrives", async () => {
    const teacher = t.actor("teacher");
    const id = await openService();
    const [child] = await childrenFor(teacher);
    await Promise.all([1, 2, 3].map(() => t.data.attendance.mark(teacher, id, child.id, "present")));
    expect(await recordOf(id, child.id)).toHaveLength(1);
    expect((await t.rows()).check_ins.filter((item) => item.serviceId === id)).toHaveLength(1);
    await t.data.attendance.mark(teacher, id, child.id, null);
    expect(await recordOf(id, child.id)).toHaveLength(0);
    expect(await checkInOf(id, child.id)).toBeUndefined();
  });

  it("saves the class and block of the day, and keeps them after a move", async () => {
    const admin = t.actor("campus_admin");
    const id = await openService();
    const [child] = await childrenFor(admin);
    await t.data.attendance.mark(admin, id, child.id, "present");
    const [before] = await recordOf(id, child.id);
    const other = (await t.rows()).classes.find((item) => item.position === 9)!;
    await t.data.children.changeClass(admin, child.id, other.id, "Test move");
    expect((await recordOf(id, child.id))[0]).toMatchObject({ classId: before.classId, blockId: before.blockId });
  });

  it("counts a first-timer once, and never someone who joined long ago", async () => {
    const admin = t.actor("campus_admin");
    const first = await openService();
    const second = await t.data.services.create(admin, { ...input, name: "Evening service", startTime: "19:00" });
    const [child, longTime] = await childrenFor(admin);
    await t.store.write(null, (tx) => {
      for (const item of [...tx.rows.child_attendance.filter((row) => row.childId === child.id)]) tx.remove("child_attendance", item.id);
      tx.update("children", child.id, { dateJoined: TODAY });
    });
    for (const serviceId of [first, second]) {
      for (const id of [child.id, longTime.id]) await t.data.attendance.mark(admin, serviceId, id, "present");
    }
    expect((await recordOf(first, child.id))[0].isFirstTimer).toBe(true);
    expect((await recordOf(second, child.id))[0].isFirstTimer).toBe(false);
    expect((await recordOf(first, longTime.id))[0].isFirstTimer).toBe(false);
  });

  it("stops a teacher marking another class, and everyone marking another campus", async () => {
    const teacher = t.actor("teacher");
    const id = await openService();
    const lagosService = await openService("Lagos");
    const own = (await childrenFor(teacher))[0];
    const other = (await childrenFor(t.actor("campus_admin"))).find((child) => !teacher.classIds.includes(child.classId))!;
    const [foreign] = await childrenFor(t.actor("campus_admin", "Lagos"));
    await expect(t.data.attendance.mark(teacher, id, other.id, "present")).rejects.toMatchObject(notFound);
    for (const role of ["campus_admin", "coordinator", "teacher"] as Role[]) {
      await expect(t.data.attendance.mark(t.actor(role), id, foreign.id, "present")).rejects.toMatchObject(notFound);
      await expect(t.data.attendance.mark(t.actor(role), lagosService, own.id, "present")).rejects.toMatchObject(notFound);
      await expect(t.data.attendance.register(t.actor(role), lagosService)).rejects.toMatchObject(notFound);
    }
    for (const role of ["desk", "kiosk"] as Role[]) {
      await expect(t.data.attendance.mark(t.actor(role), id, own.id, "present")).rejects.toMatchObject(forbidden);
      await expect(t.data.attendance.register(t.actor(role), id)).rejects.toMatchObject(forbidden);
    }
  });

  it("cannot be undone after the child has been collected", async () => {
    const teacher = t.actor("teacher");
    const id = await openService();
    const [child] = await childrenFor(teacher);
    await t.data.attendance.mark(teacher, id, child.id, "present");
    await releaseAll(id);
    await expect(t.data.attendance.mark(teacher, id, child.id, null)).rejects.toMatchObject(conflict);
  });
});

describe("the register", () => {
  it("shows a teacher only their own class", async () => {
    const teacher = t.actor("teacher");
    const id = await openService();
    const { rows, classes } = await t.data.attendance.register(teacher, id);
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((row) => row.classId))).toEqual(new Set(teacher.classIds));
    expect(classes).toHaveLength(1);
  });

  it("counts a child who has since moved without naming them", async () => {
    const teacher = t.actor("teacher");
    const service = await lastService();
    const [child] = await childrenFor(teacher);
    const before = await t.data.attendance.register(teacher, service.id);
    const other = (await t.rows()).classes.find((item) => item.position === 9)!;
    await t.data.children.changeClass(t.actor("campus_admin"), child.id, other.id, "Test move");
    const after = await t.data.attendance.register(teacher, service.id);
    expect(after.rows).toHaveLength(before.rows.length - 1);
    expect(after.others).toHaveLength(1);
    expect(JSON.stringify(after.others)).not.toContain(child.id);
    expect(countAttendance([...after.rows, ...after.others])).toEqual(countAttendance(before.rows));
  });
});

describe("closed services", () => {
  it("are changed only by a coordinator or admin, with a reason in the audit log", async () => {
    const service = await lastService();
    const teacher = t.actor("teacher");
    const [child] = await childrenFor(teacher);
    const [record] = await recordOf(service.id, child.id);
    const to = record.status === "excused" ? "absent" : "excused";
    await expect(t.data.attendance.mark(teacher, service.id, child.id, to)).rejects.toMatchObject(conflict);
    await expect(t.data.attendance.correct(teacher, service.id, child.id, to, "Told us later")).rejects.toMatchObject(forbidden);
    await t.data.attendance.correct(t.actor("coordinator"), service.id, child.id, to, "Told us later");
    expect((await recordOf(service.id, child.id))[0]).toMatchObject({ status: to, source: "correction" });
    const log = (await t.rows()).audit_logs.at(-1)!;
    expect(log).toMatchObject({ action: "attendance.corrected", entityId: record.id });
    expect(log.detail).toContain("Told us later");
  });

  it("cannot be corrected by a coordinator of another block", async () => {
    const service = await lastService();
    const [child] = await childrenFor(t.actor("coordinator", "Ilorin", 1));
    await expect(t.data.attendance.correct(t.actor("coordinator"), service.id, child.id, "excused", "Test")).rejects.toMatchObject(notFound);
  });
});

describe("two services on one day", () => {
  it("counts the best answer of the day, once", () => {
    const on = (date: string, status: "present" | "absent" | "excused") => ({ date, status });
    expect(oneADay([on("2027-03-07", "absent"), on("2027-03-07", "present"), on("2027-02-28", "excused"), on("2027-02-28", "absent")])).toEqual(["present", "excused"]);
  });

  it("does not hold a missed service against a child who came to the other one, and counts a missed day once", async () => {
    const admin = t.actor("campus_admin");
    await t.data.campuses.updateSettings(admin, { followUpAfterAbsences: 1 });
    const last = await lastService();
    const { child_attendance } = await t.rows();
    const [came, missed] = child_attendance.filter((item) => item.serviceId === last.id && item.status === "present").map((item) => item.childId);
    const before = (await t.data.attendance.history(admin, came)).percentage!;
    const followUp = async (childId: Id) => (await t.data.attendance.followUps(admin)).children.find((item) => item.childId === childId)?.absences;

    const first = await t.data.services.create(admin, { name: "First service", date: TODAY, startTime: "08:00" });
    const second = await t.data.services.create(admin, { name: "Second service", date: TODAY, startTime: "10:00" });
    await t.data.services.close(admin, first);
    expect(await followUp(missed)).toBeUndefined();
    await t.data.services.close(admin, second);
    await t.data.attendance.correct(admin, first, came, "present", "Test");

    expect(await followUp(came)).toBeUndefined();
    expect(await followUp(missed)).toBe(1);
    expect((await t.data.attendance.history(admin, came)).percentage).toBeGreaterThanOrEqual(before);
    const report = await t.data.reports.attendance(admin, { from: TODAY, to: TODAY, blockId: null, classId: null });
    expect(report.services).toHaveLength(2);
    expect(report.children.find((item) => item.childId === came)).toMatchObject({ present: 1, absent: 0, percentage: 100 });
    expect(report.absentees.find((item) => item.childId === came)).toBeUndefined();
    expect(report.absentees.find((item) => item.childId === missed)).toMatchObject({ absences: 1 });
  });

  it("counts a worker who served at one of the services as serving that day", async () => {
    const admin = t.actor("campus_admin");
    const first = await t.data.services.create(admin, { name: "First service", date: TODAY, startTime: "08:00" });
    const second = await t.data.services.create(admin, { name: "Second service", date: TODAY, startTime: "10:00" });
    const [{ id: workerId }] = (await t.data.workers.list(admin)).filter((item) => item.status === "active");
    for (const id of [first, second]) await t.schedule(admin, id, { classId: t.actor("teacher").classIds[0] }, [workerId]);
    await t.data.workerAttendance.mark(admin, first, workerId, { status: "late" });
    for (const id of [first, second]) await t.data.services.close(admin, id);
    const report = await t.data.reports.attendance(admin, { from: TODAY, to: TODAY, blockId: null, classId: null });
    expect(report.workers.find((item) => item.workerId === workerId)).toMatchObject({ served: 1, absent: 0, percentage: 100 });
  });
});

describe("follow-up", () => {
  it("lists children absent as many times in a row as the setting says", async () => {
    const admin = t.actor("campus_admin");
    const { afterAbsences, children } = await t.data.attendance.followUps(admin);
    expect(afterAbsences).toBe(3);
    expect(children.length).toBeGreaterThan(0);
    for (const child of children) {
      const history = await t.data.attendance.history(admin, child.childId);
      expect(absencesInARow(history.entries.map((entry) => entry.status))).toBe(child.absences);
      expect(child.absences).toBeGreaterThanOrEqual(3);
    }
    await expect(t.data.attendance.followUps(t.actor("teacher"))).rejects.toMatchObject(forbidden);
  });

  it("keeps a transferred child's old attendance with the old campus", async () => {
    const church = t.actor("church_admin", "Ilorin");
    const [child] = await childrenFor(church);
    await t.data.families.transfer(church, child.familyId, t.campus("Lagos").id);
    expect((await t.data.attendance.history(t.actor("campus_admin", "Lagos"), child.id)).entries).toEqual([]);
    await expect(t.data.attendance.history(t.actor("campus_admin"), child.id)).rejects.toMatchObject(notFound);
  });
});

describe("pickup", () => {
  const signedIn = async (actor: Actor) => {
    const id = await openService();
    const [child] = await childrenFor(actor);
    await t.data.attendance.mark(actor, id, child.id, "present");
    const [item] = await t.data.pickups.listSignedIn(actor, id);
    return { id, child, item };
  };

  it("records when, who collected and who released", async () => {
    const teacher = t.actor("teacher");
    const { id, child, item } = await signedIn(teacher);
    await t.data.pickups.release(teacher, item.checkInId, item.collectors[1].id);
    expect(await checkInOf(id, child.id)).toMatchObject({
      signedOutAt: "2027-03-10T10:00:00.000Z",
      collectedByName: item.collectors[1].fullName,
      releasedByStaffId: teacher.staffId,
      releaseMethod: "register",
    });
    await expect(t.data.pickups.release(teacher, item.checkInId, item.collectors[1].id)).resolves.toBeUndefined();
    await expect(t.data.pickups.release(teacher, item.checkInId, item.collectors[0].id)).rejects.toMatchObject(conflict);
  });

  it("refuses anyone who is not on the family's list", async () => {
    const teacher = t.actor("teacher");
    const { child, item } = await signedIn(teacher);
    const stranger = (await t.rows()).guardians.find((guardian) => guardian.familyId !== child.familyId)!;
    await expect(t.data.pickups.release(teacher, item.checkInId, stranger.id)).rejects.toMatchObject({ code: "invalid" });
  });

  it("is closed to other classes, other campuses, the desk and the kiosk", async () => {
    const { id, item } = await signedIn(t.actor("teacher"));
    const collector = item.collectors[0].id;
    for (const actor of [t.actor("teacher", "Ilorin", 1), t.actor("campus_admin", "Lagos")]) {
      await expect(t.data.pickups.release(actor, item.checkInId, collector)).rejects.toMatchObject(notFound);
      await expect(t.data.pickups.viewWarning(actor, item.checkInId)).rejects.toMatchObject(notFound);
    }
    for (const role of ["desk", "kiosk"] as Role[]) {
      await expect(t.data.pickups.release(t.actor(role), item.checkInId, collector)).rejects.toMatchObject(forbidden);
      await expect(t.data.pickups.listSignedIn(t.actor(role), id)).rejects.toMatchObject(forbidden);
    }
  });

  it("logs each time the pickup warning is opened", async () => {
    const teacher = t.actor("teacher");
    const { item } = await signedIn(teacher);
    await t.data.pickups.viewWarning(teacher, item.checkInId);
    expect((await t.rows()).audit_logs.at(-1)).toMatchObject({ action: "care_notes.viewed", entityId: item.childId });
  });
});
