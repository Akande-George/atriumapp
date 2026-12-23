import { beforeEach, describe, expect, it } from "vitest";
import type { WorkerInput } from "@/data/contracts";
import { workerSchema } from "@/features/workers/schemas";
import { countWorkers, workerPercentage } from "@/lib/attendance";
import type { Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
const conflict = { code: "conflict" };
const invalid = { code: "invalid" };

beforeEach(async () => {
  t = await createTestData();
});

const input = (changes: Partial<WorkerInput> = {}): WorkerInput => ({
  fullName: "Testname Sampleworker",
  phone: "0800 000 0999",
  email: null,
  birthDay: 29,
  birthMonth: 2,
  birthYear: null,
  roleTitle: "Teacher",
  dateJoined: "2027-01-01",
  classIds: [],
  ...changes,
});
const openService = () => t.data.services.create(t.actor("campus_admin"), { name: "Midweek service", date: TODAY, startTime: "17:00" });

describe("worker profiles", () => {
  it("can exist without a sign-in account", async () => {
    const admin = t.actor("campus_admin");
    const [first] = await t.data.classes.list();
    const id = await t.data.workers.create(admin, input({ classIds: [first.id] }));
    const worker = await t.data.workers.get(admin, id);
    expect(worker).toMatchObject({ staffId: null, status: "active", phone: "+2348000000999", percentage: null });
    expect(worker.classes.map((item) => item.name)).toEqual([first.name]);
  });

  it("are hidden from every role below coordinator, and from other campuses", async () => {
    const [worker] = await t.data.workers.list(t.actor("campus_admin"));
    for (const role of ["teacher", "desk", "kiosk"] as Role[]) {
      const actor = t.actor(role);
      await expect(t.data.workers.list(actor)).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.get(actor, worker.id)).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.create(actor, input())).rejects.toMatchObject(forbidden);
      await expect(t.data.files.setWorkerPhoto(actor, worker.id, null)).rejects.toMatchObject(forbidden);
    }
    const lagos = t.actor("campus_admin", "Lagos");
    await expect(t.data.workers.get(lagos, worker.id)).rejects.toMatchObject(notFound);
    await expect(t.data.workers.update(lagos, worker.id, input())).rejects.toMatchObject(notFound);
    await expect(t.data.workers.setStatus(lagos, worker.id, "inactive")).rejects.toMatchObject(notFound);
    await expect(t.data.files.setWorkerPhoto(lagos, worker.id, null)).rejects.toMatchObject(notFound);
  });

  it("give a coordinator only the workers and classes in their own blocks", async () => {
    const admin = t.actor("campus_admin");
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const mine = await t.data.workers.list(one);
    const theirs = await t.data.workers.list(two);
    expect(mine.length + theirs.length).toBe((await t.data.workers.list(admin)).length);
    await expect(t.data.workers.get(one, theirs[0].id)).rejects.toMatchObject(notFound);
    await expect(t.data.workers.create(one, input({ classIds: [two.classIds[0]] }))).rejects.toMatchObject(invalid);
    await expect(t.data.workers.create(one, input())).rejects.toMatchObject(invalid);

    // Serving in both blocks: one coordinator's edit leaves the other block's class alone.
    const id = await t.data.workers.create(admin, input({ classIds: [one.classIds[0], two.classIds[0]] }));
    await t.data.workers.update(one, id, input({ classIds: [one.classIds[1]] }));
    const after = await t.data.workers.get(admin, id);
    expect(after.classes.map((item) => item.id).sort()).toEqual([one.classIds[1], two.classIds[0]].sort());
  });

  it("let only admins link an account, once, from the same campus", async () => {
    const admin = t.actor("campus_admin");
    const desk = t.actor("desk");
    const coordinator = t.actor("coordinator");
    const id = await t.data.workers.create(admin, input({ staffId: desk.staffId }));
    expect((await t.data.workers.accountOptions(admin, null)).map((item) => item.id)).not.toContain(desk.staffId);
    expect((await t.data.workers.accountOptions(admin, id)).map((item) => item.id)).toContain(desk.staffId);
    await expect(t.data.workers.create(admin, input({ staffId: desk.staffId }))).rejects.toMatchObject(invalid);
    await expect(t.data.workers.create(admin, input({ staffId: t.actor("desk", "Lagos").staffId }))).rejects.toMatchObject(invalid);
    await expect(t.data.workers.accountOptions(coordinator, null)).rejects.toMatchObject(forbidden);
    await expect(
      t.data.workers.create(coordinator, input({ classIds: [coordinator.classIds[0]], staffId: null })),
    ).rejects.toMatchObject(forbidden);
  });

  it("check the birthday, with the year optional", () => {
    const values = { ...input(), email: "", birthDay: "29", birthMonth: "2", birthYear: "" };
    expect(workerSchema.safeParse(values).success).toBe(true);
    expect(workerSchema.safeParse({ ...values, birthYear: "1999" }).success).toBe(false);
    expect(workerSchema.safeParse({ ...values, birthMonth: "" }).success).toBe(false);
    expect(workerSchema.safeParse({ ...values, birthDay: "31", birthMonth: "4" }).success).toBe(false);
    expect(workerSchema.safeParse({ ...values, birthDay: "", birthMonth: "" }).success).toBe(true);
  });
});

describe("own attendance", () => {
  it("is all a teacher can see", async () => {
    const teacher = t.actor("teacher");
    const mine = await t.data.workers.mine(teacher);
    const { workers, worker_attendance } = await t.rows();
    const me = workers.find((item) => item.staffId === teacher.staffId)!;
    expect(mine!.entries).toHaveLength(worker_attendance.filter((item) => item.workerId === me.id).length);
    expect(await t.data.workers.mine(t.actor("desk"))).toBeNull();
  });
});

describe("worker attendance", () => {
  it("saves one record for each worker, with the campus time as arrival time", async () => {
    const serviceId = await openService();
    const admin = t.actor("campus_admin");
    const { rows } = await t.data.workerAttendance.register(admin, serviceId);
    expect(rows).toHaveLength(25);
    const { workerId } = rows[0];
    const saved = await Promise.all([1, 2, 3].map(() => t.data.workerAttendance.mark(admin, serviceId, workerId, { status: "present" })));
    // 10:00 in London is 11:00 in Lagos.
    expect(saved).toEqual(Array(3).fill({ status: "present", arrivalTime: "11:00" }));
    expect((await t.rows()).worker_attendance.filter((item) => item.serviceId === serviceId)).toHaveLength(1);

    expect(await t.data.workerAttendance.mark(admin, serviceId, workerId, { status: "late", arrivalTime: "17:20" })).toEqual({
      status: "late",
      arrivalTime: "17:20",
    });
    expect(await t.data.workerAttendance.mark(admin, serviceId, workerId, { status: "excused" })).toEqual({ status: "excused", arrivalTime: null });
    expect(await t.data.workerAttendance.mark(admin, serviceId, workerId, null)).toBeNull();
    expect((await t.data.workerAttendance.register(admin, serviceId)).rows[0].status).toBeNull();
  });

  it("is refused for teachers, other campuses and other blocks", async () => {
    const serviceId = await openService();
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const { rows } = await t.data.workerAttendance.register(two, serviceId);
    const mark = (actor = one, workerId = rows[0].workerId) => t.data.workerAttendance.mark(actor, serviceId, workerId, { status: "present" });
    await expect(mark()).rejects.toMatchObject(notFound);
    await expect(mark(t.actor("campus_admin", "Lagos"))).rejects.toMatchObject(notFound);
    await expect(mark(t.actor("teacher"))).rejects.toMatchObject(forbidden);
    await expect(t.data.workerAttendance.register(t.actor("teacher"), serviceId)).rejects.toMatchObject(forbidden);
    const [lagosWorker] = await t.data.workers.list(t.actor("campus_admin", "Lagos"));
    await expect(mark(t.actor("church_admin", "Ilorin"), lagosWorker.id)).rejects.toMatchObject(notFound);
  });

  it("closes with the service: unmarked workers become absent, and changes need a reason", async () => {
    const serviceId = await openService();
    const admin = t.actor("campus_admin");
    const { rows } = await t.data.workerAttendance.register(admin, serviceId);
    await t.data.workerAttendance.mark(admin, serviceId, rows[0].workerId, { status: "present" });
    await t.data.workers.setStatus(admin, rows[1].workerId, "inactive");
    await expect(t.data.workerAttendance.correct(admin, serviceId, rows[0].workerId, "late", "Test")).rejects.toMatchObject(conflict);
    await t.data.services.close(admin, serviceId);

    const closed = await t.data.workerAttendance.register(admin, serviceId);
    expect(countWorkers(closed.rows.map((row) => row.status))).toMatchObject({ served: 1, absent: 23, notMarked: 0 });
    await expect(t.data.workerAttendance.mark(admin, serviceId, rows[0].workerId, null)).rejects.toMatchObject(conflict);
    await t.data.workerAttendance.correct(admin, serviceId, rows[2].workerId, "excused", "Travelling");
    const log = (await t.rows()).audit_logs.at(-1)!;
    expect(log).toMatchObject({ action: "attendance.corrected", detail: "Worker: absent to excused. Reason: Travelling" });
  });

  it("keeps the block of the day when a worker moves", async () => {
    const admin = t.actor("campus_admin");
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const [service] = await t.data.services.list(admin);
    const before = await t.data.workerAttendance.register(one, service.id);
    const worker = await t.data.workers.get(admin, before.rows[0].workerId);
    await t.data.workers.update(admin, worker.id, input({ classIds: [two.classIds[0]] }));
    const after = await t.data.workerAttendance.register(one, service.id);
    expect(after.rows).toHaveLength(before.rows.length - 1);
    expect(after.others).toHaveLength(1);
  });

  it("counts late as served, and leaves excused services out of the percentage", () => {
    expect(workerPercentage(["present", "late", "absent", "excused"])).toBe(67);
    expect(workerPercentage(["excused"])).toBeNull();
    expect(countWorkers(["present", "late", null])).toEqual({ served: 2, present: 1, late: 1, absent: 0, excused: 0, notMarked: 1 });
  });
});
