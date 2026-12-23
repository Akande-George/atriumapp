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
  ...changes,
});
const openService = () => t.data.services.create(t.actor("campus_admin"), { name: "Midweek service", date: TODAY, startTime: "17:00" });
/** Five people in a class of the first coordinator's block and three in the second's. */
async function openWithPeople() {
  const serviceId = await openService();
  const admin = t.actor("campus_admin");
  const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
  const ids = (await t.data.workers.list(admin)).filter((item) => item.status === "active").map((item) => item.id);
  await t.schedule(admin, serviceId, { classId: one.classIds[0] }, ids.slice(0, 5));
  await t.schedule(admin, serviceId, { classId: two.classIds[0] }, ids.slice(5, 8));
  return { serviceId, admin, one, two, ids };
}

describe("worker profiles", () => {
  it("can exist without a sign-in account", async () => {
    const admin = t.actor("campus_admin");
    const id = await t.data.workers.create(admin, input());
    const worker = await t.data.workers.get(admin, id);
    expect(worker).toMatchObject({ staffId: null, status: "active", phone: "+2348000000999", percentage: null });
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

  it("open to a coordinator only for people who have served in their blocks, in a job with no block, or nowhere yet", async () => {
    const admin = t.actor("campus_admin");
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const { worker_attendance, blocks } = await t.rows();
    const blockIdsOf = (id: string) => new Set(worker_attendance.filter((item) => item.workerId === id && ["present", "late"].includes(item.status)).map((item) => item.blockId));
    const everyone = await t.data.workers.list(admin);
    const mine = new Set((await t.data.workers.list(one)).map((item) => item.id));
    for (const { id } of everyone) expect(mine.has(id)).toBe(blockIdsOf(id).size === 0 || blockIdsOf(id).has(one.blockIds[0]) || blockIdsOf(id).has(null));
    const theirs = everyone.find((item) => !mine.has(item.id))!;
    expect(blocks.length).toBeGreaterThan(1);
    await expect(t.data.workers.get(one, theirs.id)).rejects.toMatchObject(notFound);
    await expect(t.data.workers.update(one, theirs.id, input())).rejects.toMatchObject(notFound);
    await expect(t.data.files.setWorkerPhoto(one, theirs.id, null)).rejects.toMatchObject(notFound);

    // Once someone serves in both blocks, each coordinator sees only their own part of the history.
    const created = await t.data.workers.create(one, input());
    await expect(t.data.workers.get(two, created)).resolves.toBeTruthy();
    const serviceId = await openService();
    await t.schedule(one, serviceId, { classId: one.classIds[0] }, [theirs.id]);
    // A coordinator cannot open someone's details by putting them on the schedule, marking them, or leaving them absent.
    const stillRefused = async () => {
      await expect(t.data.workers.get(one, theirs.id)).rejects.toMatchObject(notFound);
      await expect(t.data.workers.update(one, theirs.id, input())).rejects.toMatchObject(notFound);
      await expect(t.data.files.setWorkerPhoto(one, theirs.id, null)).rejects.toMatchObject(notFound);
      expect((await t.data.workers.list(one)).map((item) => item.id)).not.toContain(theirs.id);
    };
    await stillRefused();
    await t.data.workerAttendance.mark(one, serviceId, theirs.id, { status: "present" });
    await stillRefused();
    await t.data.workerAttendance.mark(one, serviceId, theirs.id, null);
    await t.data.services.close(admin, serviceId);
    await stillRefused();
    await t.data.workerAttendance.correct(admin, serviceId, theirs.id, "present", "Was there");
    expect((await t.data.workers.get(one, theirs.id)).history.entries.map((entry) => entry.serviceId)).toEqual([serviceId]);
    expect((await t.data.workers.get(admin, theirs.id)).history.entries.length).toBeGreaterThan(1);
  });

  it("are turned off only by an admin, and it is recorded", async () => {
    const admin = t.actor("campus_admin");
    const [worker] = await t.data.workers.list(t.actor("coordinator"));
    await expect(t.data.workers.setStatus(t.actor("coordinator"), worker.id, "inactive")).rejects.toMatchObject(forbidden);
    await t.data.workers.setStatus(admin, worker.id, "inactive");
    expect((await t.rows()).audit_logs.at(-1)).toMatchObject({ action: "staff.updated", entityId: worker.id, detail: "Worker changed from active to inactive" });
  });

  it("let only admins link an account, once, from the same campus", async () => {
    const admin = t.actor("campus_admin");
    const coordinator = t.actor("coordinator");
    const staffId = await t.data.staff.invite(admin, { fullName: "Testname Account", email: "account@example.com", role: "worker", blockIds: [] });
    const id = await t.data.workers.create(admin, input({ staffId }));
    expect((await t.data.workers.accountOptions(admin, null)).map((item) => item.id)).not.toContain(staffId);
    expect((await t.data.workers.accountOptions(admin, id)).map((item) => item.id)).toContain(staffId);
    await expect(t.data.workers.create(admin, input({ staffId }))).rejects.toMatchObject(invalid);
    await expect(t.data.workers.create(admin, input({ staffId: t.actor("desk", "Lagos").staffId }))).rejects.toMatchObject(invalid);
    await expect(t.data.workers.accountOptions(coordinator, null)).rejects.toMatchObject(forbidden);
    await expect(t.data.workers.create(coordinator, input({ staffId: null }))).rejects.toMatchObject(forbidden);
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
    expect(mine!.entries.length).toBeGreaterThan(0);
    expect(await t.data.workers.mine(t.actor("coordinator"))).toBeNull();
  });
});

describe("worker attendance", () => {
  it("saves one record for each worker, with the campus time as arrival time", async () => {
    const { serviceId, admin, ids } = await openWithPeople();
    const { rows } = await t.data.workerAttendance.register(admin, serviceId);
    // Only people on the schedule are expected.
    expect(rows.map((row) => row.workerId).sort()).toEqual(ids.slice(0, 8).sort());
    await expect(t.data.workerAttendance.mark(admin, serviceId, ids[9], { status: "present" })).rejects.toMatchObject(invalid);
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
    const { serviceId, one, two } = await openWithPeople();
    const { rows } = await t.data.workerAttendance.register(two, serviceId);
    expect(rows).toHaveLength(3);
    const mark = (actor = one, workerId = rows[0].workerId) => t.data.workerAttendance.mark(actor, serviceId, workerId, { status: "present" });
    await expect(mark()).rejects.toMatchObject(notFound);
    await expect(mark(t.actor("campus_admin", "Lagos"))).rejects.toMatchObject(notFound);
    await expect(mark(t.actor("teacher"))).rejects.toMatchObject(forbidden);
    await expect(t.data.workerAttendance.register(t.actor("teacher"), serviceId)).rejects.toMatchObject(forbidden);
    const [lagosWorker] = await t.data.workers.list(t.actor("campus_admin", "Lagos"));
    await expect(mark(t.actor("church_admin", "Ilorin"), lagosWorker.id)).rejects.toMatchObject(notFound);
  });

  it("closes with the service: unmarked workers become absent, and changes need a reason", async () => {
    const { serviceId, admin } = await openWithPeople();
    const { rows } = await t.data.workerAttendance.register(admin, serviceId);
    await t.data.workerAttendance.mark(admin, serviceId, rows[0].workerId, { status: "present" });
    await t.data.workers.setStatus(admin, rows[1].workerId, "inactive");
    await expect(t.data.workerAttendance.correct(admin, serviceId, rows[0].workerId, "late", "Test")).rejects.toMatchObject(conflict);
    await t.data.services.close(admin, serviceId);

    const closed = await t.data.workerAttendance.register(admin, serviceId);
    expect(countWorkers(closed.rows.map((row) => row.status))).toMatchObject({ served: 1, absent: 6, notMarked: 0 });
    await expect(t.data.workerAttendance.mark(admin, serviceId, rows[0].workerId, null)).rejects.toMatchObject(conflict);
    await t.data.workerAttendance.correct(admin, serviceId, rows[2].workerId, "excused", "Travelling");
    const log = (await t.rows()).audit_logs.at(-1)!;
    expect(log).toMatchObject({ action: "attendance.corrected", detail: "Worker: absent to excused. Reason: Travelling" });
  });

  it("keeps the block of the day when a worker serves elsewhere the next time", async () => {
    const { serviceId, admin, one, two, ids } = await openWithPeople();
    await t.data.services.close(admin, serviceId);
    const later = await t.data.services.create(admin, { name: "Evening service", date: TODAY, startTime: "19:00" });
    await t.schedule(admin, later, { classId: two.classIds[0] }, [ids[0]]);
    const idsFor = async (actor: typeof one, id: string) => (await t.data.workerAttendance.register(actor, id)).rows.map((row) => row.workerId);
    expect(await idsFor(one, serviceId)).toContain(ids[0]);
    expect(await idsFor(two, serviceId)).not.toContain(ids[0]);
    expect(await idsFor(one, later)).not.toContain(ids[0]);
    expect(await idsFor(two, later)).toContain(ids[0]);
  });

  it("counts late as served, and leaves excused services out of the percentage", () => {
    expect(workerPercentage(["present", "late", "absent", "excused"])).toBe(67);
    expect(workerPercentage(["excused"])).toBeNull();
    expect(countWorkers(["present", "late", null])).toEqual({ served: 2, present: 1, late: 1, absent: 0, excused: 0, notMarked: 1 });
  });
});
