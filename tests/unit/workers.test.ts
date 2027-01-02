import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkerInput } from "@/data/contracts";
import { readBirthday } from "@/features/workers/import";
import { workerSchema } from "@/features/workers/schemas";
import { countWorkers, workerPercentage } from "@/lib/attendance";
import type { Actor, Id, Role } from "@/types";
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
/** Five people in a class of the first block and three in the second. */
async function openWithPeople() {
  const serviceId = await openService();
  const admin = t.actor("campus_admin");
  const [one, two] = [t.block(0), t.block(1)];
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

  it("can be imported together, and nothing is saved if one fails", async () => {
    const admin = t.actor("campus_admin");
    const before = (await t.data.workers.list(admin)).length;
    expect(await t.data.workers.createMany(admin, [input({ fullName: "One Sampleworker" }), input({ fullName: "Two Sampleworker" })])).toBe(2);
    await expect(t.data.workers.createMany(admin, [input({ fullName: "Three Sampleworker" }), input({ phone: "12" })])).rejects.toMatchObject(invalid);
    expect(await t.data.workers.list(admin)).toHaveLength(before + 2);
  });

  it("can be deleted with their duties and attendance, while everyone else and their account stay", async () => {
    const { serviceId, admin, one, ids } = await openWithPeople();
    const [id, other] = ids;
    await t.data.workerAttendance.mark(admin, serviceId, id, { status: "present" });
    await t.data.workerAttendance.mark(admin, serviceId, other, { status: "present" });
    const { teacherWorkerId, id: planId } = (await t.rows()).campus_lessons.find((item) => item.campusId === admin.campusId) ?? { teacherWorkerId: null, id: null };
    const before = await t.rows();
    await t.data.workers.deletePermanently(admin, id);

    const after = await t.rows();
    expect(after.workers).toHaveLength(before.workers.length - 1);
    expect(after.staff_profiles).toHaveLength(before.staff_profiles.length);
    for (const table of ["worker_attendance", "service_duties"] as const) {
      expect(after[table].some((item) => item.workerId === id)).toBe(false);
      expect(after[table]).toHaveLength(before[table].filter((item) => item.workerId !== id).length);
    }
    expect(after.campus_lessons.some((item) => item.teacherWorkerId === id)).toBe(false);
    if (planId && teacherWorkerId !== id) expect(after.campus_lessons.find((item) => item.id === planId)?.teacherWorkerId).toBe(teacherWorkerId);
    expect(after.audit_logs.at(-1)).toMatchObject({ action: "staff.updated", entityId: id, detail: "Worker permanently deleted" });
    await expect(t.data.workers.get(admin, id)).rejects.toMatchObject(notFound);
    const row = (await t.data.schedules.get(admin, serviceId)).rows.find((item) => item.classIds.includes(one.classIds[0]))!;
    expect(row.people[0].workerId).toBe(other);
    await t.data.services.close(admin, serviceId);
  });

  it("reads birthdays the way people and Excel write them", () => {
    const march = { birthDay: "31", birthMonth: "3", birthYear: "" };
    for (const text of ["31/3", "31 March", "31-Mar", "31 mar"]) expect(readBirthday(text)).toEqual(march);
    expect(readBirthday("31/3/1990")).toEqual({ ...march, birthYear: "1990" });
    expect(readBirthday("1990-3-31")).toEqual({ ...march, birthYear: "1990" });
    expect(readBirthday("")).toEqual({ birthDay: "", birthMonth: "", birthYear: "" });
    for (const text of ["March", "31 Foo", "soon"]) expect(readBirthday(text)).toBeNull();
  });

  it("can be read by workers, changed only by leaders, and are hidden from other campuses and the kiosk", async () => {
    const admin = t.actor("campus_admin");
    const everyone = await t.data.workers.list(admin);
    const [{ id }] = everyone;
    const worker = t.actor("worker");
    expect(await t.data.workers.list(worker)).toEqual(everyone);
    expect(await t.data.workers.get(worker, id)).toEqual(await t.data.workers.get(admin, id));
    for (const role of ["worker", "kiosk"] as Role[]) {
      const actor = t.actor(role);
      await expect(t.data.workers.create(actor, input())).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.createMany(actor, [input()])).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.update(actor, id, input())).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.setStatus(actor, id, "inactive")).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.deletePermanently(actor, id)).rejects.toMatchObject(forbidden);
      await expect(t.data.workers.accountOptions(actor, null)).rejects.toMatchObject(forbidden);
      await expect(t.data.files.setWorkerPhoto(actor, id, null)).rejects.toMatchObject(forbidden);
    }
    await expect(t.data.workers.list(t.actor("kiosk"))).rejects.toMatchObject(forbidden);
    await expect(t.data.workers.get(t.actor("kiosk"), id)).rejects.toMatchObject(forbidden);
    const lagos = t.actor("campus_admin", "Lagos");
    await expect(t.data.workers.get(t.actor("worker", "Lagos"), id)).rejects.toMatchObject(notFound);
    await expect(t.data.workers.get(lagos, id)).rejects.toMatchObject(notFound);
    await expect(t.data.workers.update(lagos, id, input())).rejects.toMatchObject(notFound);
    await expect(t.data.workers.setStatus(lagos, id, "inactive")).rejects.toMatchObject(notFound);
    await expect(t.data.workers.deletePermanently(lagos, id)).rejects.toMatchObject(notFound);
    await expect(t.data.files.setWorkerPhoto(lagos, id, null)).rejects.toMatchObject(notFound);
  });

  it("are turned off by the HOD or an admin, and it is recorded", async () => {
    const [worker] = await t.data.workers.list(t.actor("hod"));
    await t.data.workers.setStatus(t.actor("hod"), worker.id, "inactive");
    expect((await t.rows()).audit_logs.at(-1)).toMatchObject({ action: "staff.updated", entityId: worker.id, detail: "Worker changed from active to inactive" });
  });

  it("link to an account, once, from the same campus", async () => {
    const admin = t.actor("campus_admin");
    const staffId = await t.data.staff.invite(admin, { fullName: "Testname Account", email: "account@example.com", role: "worker" });
    const id = await t.data.workers.create(admin, input({ staffId }));
    expect((await t.data.workers.accountOptions(admin, null)).map((item) => item.id)).not.toContain(staffId);
    expect((await t.data.workers.accountOptions(admin, id)).map((item) => item.id)).toContain(staffId);
    await expect(t.data.workers.create(admin, input({ staffId }))).rejects.toMatchObject(invalid);
    await expect(t.data.workers.create(admin, input({ staffId: t.actor("worker", "Lagos").staffId }))).rejects.toMatchObject(invalid);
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
  it("is found through the linked account", async () => {
    const worker = t.actor("worker");
    const mine = await t.data.workers.mine(worker);
    const { workers, worker_attendance } = await t.rows();
    const me = workers.find((item) => item.staffId === worker.staffId)!;
    expect(mine!.entries).toHaveLength(worker_attendance.filter((item) => item.workerId === me.id).length);
    expect(mine!.entries.length).toBeGreaterThan(0);
    expect(await t.data.workers.mine(t.actor("hod"))).toBeNull();
  });
});

describe("worker attendance", () => {
  it("lists every active worker, and leaves out of the absent those who were not on the schedule", async () => {
    const { serviceId, admin, ids } = await openWithPeople();
    const { rows } = await t.data.workerAttendance.register(admin, serviceId);
    const active = (await t.data.workers.list(admin)).filter((item) => item.status === "active").map((item) => item.id);
    expect(rows.map((row) => row.workerId).sort()).toEqual(active.sort());
    // People on the schedule come first.
    expect(rows.slice(0, 8).map((row) => row.workerId).sort()).toEqual(ids.slice(0, 8).sort());
    const extra = rows.filter((row) => row.place === null);
    expect(extra.length).toBeGreaterThan(2);
    const mark = (workerId: Id) => t.data.workerAttendance.mark(admin, serviceId, workerId, { status: "present" });
    await mark(extra[0].workerId);
    await t.data.workers.setStatus(admin, extra[1].workerId, "inactive");
    await expect(mark(extra[1].workerId)).rejects.toMatchObject(invalid);
    await t.data.services.close(admin, serviceId);
    const closed = (await t.data.workerAttendance.register(admin, serviceId)).rows;
    expect(closed.map((row) => row.workerId).sort()).toEqual([...ids.slice(0, 8), extra[0].workerId].sort());
    expect(countWorkers(closed.map((row) => row.status))).toMatchObject({ served: 1, absent: 8 });
  });

  it("saves one record for each worker, with the campus time as arrival time", async () => {
    const { serviceId, admin } = await openWithPeople();
    const { rows } = await t.data.workerAttendance.register(admin, serviceId);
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

  it("is read and marked by workers and leaders, corrected only by leaders, and never from another campus", async () => {
    const { serviceId, admin } = await openWithPeople();
    const register = await t.data.workerAttendance.register(admin, serviceId);
    const { workerId } = register.rows[0];
    const mark = (actor: Actor, id = workerId) => t.data.workerAttendance.mark(actor, serviceId, id, { status: "present" });
    expect(await t.data.workerAttendance.register(t.actor("worker"), serviceId)).toEqual(register);
    await expect(mark(t.actor("worker"))).resolves.toMatchObject({ status: "present" });
    await expect(mark(t.actor("worker", "Lagos"))).rejects.toMatchObject(notFound);
    await expect(mark(t.actor("kiosk"))).rejects.toMatchObject(forbidden);
    await expect(t.data.workerAttendance.correct(t.actor("worker"), serviceId, workerId, "late", "Test")).rejects.toMatchObject(forbidden);
    await expect(t.data.workerAttendance.register(t.actor("kiosk"), serviceId)).rejects.toMatchObject(forbidden);
    await expect(mark(t.actor("campus_admin", "Lagos"))).rejects.toMatchObject(notFound);
    const [lagosWorker] = await t.data.workers.list(t.actor("campus_admin", "Lagos"));
    await expect(mark(t.actor("church_admin", "Ilorin"), lagosWorker.id)).rejects.toMatchObject(notFound);
    await expect(mark(t.actor("hod"))).resolves.toMatchObject({ status: "present" });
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
    await t.data.services.close(admin, later);
    const blockAt = async (id: string) => (await t.rows()).worker_attendance.find((item) => item.serviceId === id && item.workerId === ids[0])?.blockId;
    expect(await blockAt(serviceId)).toBe(one.id);
    expect(await blockAt(later)).toBe(two.id);
  });

  it("counts late as served, and leaves excused services out of the percentage", () => {
    expect(workerPercentage(["present", "late", "absent", "excused"])).toBe(67);
    expect(workerPercentage(["excused"])).toBeNull();
    expect(countWorkers(["present", "late", null])).toEqual({ served: 2, present: 1, late: 1, absent: 0, excused: 0, notMarked: 1 });
  });
});

describe("the link for workers to fill in their details", () => {
  const links = () => t.data.workerLinks;
  const own = input({ fullName: "Adebayo Exampleson", phone: "0800 555 0071", birthDay: 4, birthMonth: 5 });
  let admin: Actor;
  let token: string;
  let workerId: Id;
  const send = (id: Id | null, more = {}, client: string | null = null) => links().submit(token, { workerId: id, worker: { ...own, ...more } }, client);
  const saved = async (id: Id) => (await t.rows()).workers.find((item) => item.id === id)!;

  beforeEach(async () => {
    for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"]) vi.stubEnv(name, "not-used-in-this-test");
    admin = t.actor("campus_admin");
    workerId = await t.data.workers.create(admin, input({ fullName: "Adebayo Exampleson", email: "old@example.com" }));
    token = (await links().create(admin))!;
  });

  it("suggests names only, from one campus, and never the details we hold", async () => {
    const away = t.actor("campus_admin", "Lagos");
    await t.data.workers.create(away, input({ fullName: "Adebayo Elsewhere" }));
    expect(await links().findNames(token, "adebay", null)).toEqual([{ id: workerId, name: "Adebayo Exampleson", isFilled: false }]);
    expect(await links().findNames(token, "ad", null)).toEqual([]);
    await t.data.workers.setStatus(admin, workerId, "inactive");
    expect(await links().findNames(token, "adebay", null)).toEqual([]);
    await expect(send(workerId)).rejects.toMatchObject(invalid);
  });

  it("fills in the same worker once, and nobody can replace it", async () => {
    const { serviceId } = await openWithPeople();
    await t.data.workerAttendance.mark(admin, serviceId, workerId, { status: "present" });
    const count = (await t.rows()).workers.length;
    const account = t.actor("hod").staffId;
    await send(workerId, { staffId: account, status: "inactive", email: null });
    await send(workerId);
    expect(await saved(workerId)).toMatchObject({ phone: "+2348005550071", birthDay: 4, staffId: null, status: "active", email: "old@example.com" });
    expect((await saved(workerId)).detailsFilledAt).not.toBeNull();
    await expect(send(workerId, { phone: "0800 555 0072" })).rejects.toMatchObject(conflict);
    expect((await saved(workerId)).phone).toBe("+2348005550071");
    const rows = await t.rows();
    expect(rows.workers).toHaveLength(count);
    expect(rows.worker_attendance.filter((item) => item.workerId === workerId)).toHaveLength(1);
    expect((await links().findNames(token, "adebay", null))[0].isFilled).toBe(true);
    expect((await t.data.workers.get(admin, workerId)).hasFilledDetails).toBe(true);
  });

  it("adds someone who is not on the list, but not a name that is", async () => {
    await expect(send(null, { fullName: "exampleson  ADEBAYO" })).rejects.toMatchObject(conflict);
    await send(null, { fullName: "Newly Exampleperson" });
    await send(null, { fullName: "Newly Exampleperson" });
    const added = (await t.rows()).workers.filter((item) => item.fullName === "Newly Exampleperson");
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ campusId: admin.campusId, staffId: null, status: "active" });
    await expect(send(workerId, { dateJoined: "2030-01-01" })).rejects.toMatchObject(invalid);
    await expect(send(workerId, { phone: "12" })).rejects.toMatchObject(invalid);
  });

  it("opens one campus for 30 days, and only leaders can make it", async () => {
    const [campusId, lastDay, signature] = token.split(".");
    const away = t.campus("Lagos").id;
    for (const changed of [`${away}.${lastDay}.${signature}`, `${campusId}.2099-01-01.${signature}`, `${token}.x`, campusId, ""]) {
      expect(await links().open(changed)).toBeNull();
    }
    const [lagosWorker] = await t.data.workers.list(t.actor("campus_admin", "Lagos"));
    await expect(send(lagosWorker.id)).rejects.toMatchObject(invalid);
    await expect(links().create(t.actor("worker"))).rejects.toMatchObject(forbidden);
    t.clock.set(new Date(`${lastDay}T12:00:00.000Z`));
    expect(await links().open(token)).not.toBeNull();
    t.clock.set(new Date(new Date(`${lastDay}T12:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000));
    expect(await links().open(token)).toBeNull();
    await expect(send(workerId)).rejects.toMatchObject(notFound);
  });
});
