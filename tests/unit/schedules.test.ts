import { beforeEach, describe, expect, it } from "vitest";
import { resolveActor } from "@/data/server/identity";
import { joinClassNames } from "@/lib/class-names";
import type { Actor, Id, Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

const conflict = { code: "conflict" };
const invalid = { code: "invalid" };
const noDetails = { team: null, arrivalTime: null, dressCode: null, note: null };

let t: TestData;
let admin: Actor;
let serviceId: Id;
/** A worker with an account, and one of the campus's other workers. */
let me: { staffId: Id; workerId: Id };
let other: Id;
let classes: { id: Id; name: string }[];

const open = (startTime = "17:00", date = TODAY) => t.data.services.create(admin, { name: `Service at ${startTime}`, date, startTime });
const worker = async () => resolveActor(await t.rows(), me.staffId)!;
const rowsOf = async (id = serviceId) => (await t.data.schedules.get(admin, id)).rows;
const rowOf = async (classId: Id) => (await rowsOf()).find((row) => row.classIds.includes(classId))!;

beforeEach(async () => {
  t = await createTestData();
  admin = t.actor("campus_admin");
  const { staffId } = t.actor("worker");
  const { workers } = await t.rows();
  me = { staffId, workerId: workers.find((item) => item.staffId === staffId)!.id };
  other = workers.find((item) => item.campusId === admin.campusId && item.staffId === null && item.status === "active")!.id;
  serviceId = await open();
  classes = (await t.data.schedules.plan(admin, serviceId)).classes;
});

describe("a duty", () => {
  it("changes nothing about what a worker can open", async () => {
    const before = await worker();
    await expect(t.data.children.list(before)).resolves.not.toEqual([]);
    await expect(t.data.attendance.register(before, serviceId)).resolves.toBeTruthy();
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    expect(await worker()).toEqual(before);
  });

  it("is listed for the worker, with those of today marked", async () => {
    const tomorrow = await open("09:00", "2027-03-11");
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    await t.schedule(admin, tomorrow, { kind: "reception" }, [me.workerId]);
    const mine = async () => (await t.data.schedules.mine(await worker()))!.map(({ serviceId: id, isToday }) => ({ id, isToday }));
    expect(await mine()).toEqual([{ id: serviceId, isToday: true }, { id: tomorrow, isToday: false }]);
    // Midnight in Lagos is 23:00 the day before in London.
    t.clock.set(new Date("2027-03-10T23:30:00.000Z"));
    expect(await mine()).toEqual([{ id: serviceId, isToday: false }, { id: tomorrow, isToday: true }]);
    await t.data.workers.setStatus(admin, me.workerId, "inactive");
    expect(await mine()).toEqual([]);
  });
});

describe("planning a schedule", () => {
  it("gives every class one row, and starts the next service with the same rows and nobody in them", async () => {
    const covered = (await rowsOf()).flatMap((row) => row.classIds);
    expect([...covered].sort()).toEqual(classes.map((item) => item.id).sort());
    await t.data.schedules.savePost(admin, serviceId, null, { kind: "other", name: "Restroom 2", classIds: [], blockId: null });
    await t.schedule(admin, serviceId, { kind: "door" }, [me.workerId]);
    const next = await rowsOf(await open("19:00"));
    expect(next.map((row) => row.name)).toEqual((await rowsOf()).map((row) => row.name));
    expect(next.flatMap((row) => row.people)).toEqual([]);
  });

  it("is for leaders only, and everyone who works in the campus can read it", async () => {
    const { postId } = await rowOf(classes[0].id);
    for (const role of ["worker", "kiosk"] as Role[]) {
      const actor = t.actor(role);
      await expect(t.data.schedules.plan(actor, serviceId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.addPeople(actor, postId, [me.workerId])).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.removePerson(actor, postId, me.workerId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.makeLead(actor, postId, me.workerId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.removePost(actor, postId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.saveDetails(actor, serviceId, noDetails)).rejects.toMatchObject(forbidden);
      const input = { kind: "other" as const, name: "Extra", classIds: [], blockId: null };
      await expect(t.data.schedules.savePost(actor, serviceId, null, input)).rejects.toMatchObject(forbidden);
      if (role === "kiosk") await expect(t.data.schedules.get(actor, serviceId)).rejects.toMatchObject(forbidden);
      else await expect(t.data.schedules.get(actor, serviceId)).resolves.toBeTruthy();
      await expect(t.data.schedules.copyTo(actor, serviceId, [serviceId])).rejects.toMatchObject(forbidden);
    }
  });

  it("lets the HOD plan every row, the reception included", async () => {
    const hod = t.actor("hod");
    await t.schedule(hod, serviceId, { classId: t.block(1).classIds[0] }, [me.workerId]);
    await t.schedule(hod, serviceId, { kind: "reception" }, [other]);
    expect((await t.data.schedules.plan(hod, serviceId)).classes).toEqual(classes);
    const second = await open("19:00");
    expect(await t.data.schedules.copyTo(hod, serviceId, [second])).toEqual([]);
    expect((await rowsOf(second)).flatMap((row) => row.people)).toHaveLength(2);
  });

  it("lets one person hold several rows, but not a class and the reception together", async () => {
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    await t.schedule(admin, serviceId, { kind: "door" }, [me.workerId]);
    await expect(t.schedule(admin, serviceId, { kind: "reception" }, [me.workerId])).rejects.toMatchObject(invalid);
    await t.schedule(admin, serviceId, { kind: "reception" }, [other]);
    await expect(t.schedule(admin, serviceId, { classId: classes[0].id }, [other])).rejects.toMatchObject(invalid);
    const { workers } = await t.data.schedules.plan(admin, serviceId);
    expect(workers.find((item) => item.workerId === me.workerId)?.place).toContain(classes[0].name);
    expect(workers.find((item) => item.workerId === me.workerId)?.place).toContain("door manager");
  });

  it("takes several people at once, in order, or nobody when one of them cannot serve there", async () => {
    const { workers } = await t.data.schedules.plan(admin, serviceId);
    const [third, fourth] = workers.map((item) => item.workerId).filter((id) => id !== me.workerId && id !== other);
    const people = async () => (await rowOf(classes[0].id)).people.map((item) => item.workerId);
    const { postId } = await rowOf(classes[0].id);
    await t.schedule(admin, serviceId, { kind: "reception" }, [fourth]);
    await expect(t.data.schedules.addPeople(admin, postId, [me.workerId, fourth])).rejects.toMatchObject(invalid);
    expect(await people()).toEqual([]);
    await t.data.schedules.addPeople(admin, postId, [other, me.workerId]);
    await t.data.schedules.addPeople(admin, postId, [me.workerId, third]);
    expect(await people()).toEqual([other, me.workerId, third]);
  });

  it("starts with two receptions, and splits a single old one, but keeps what a campus chose itself", async () => {
    const receptionsOf = async (id: Id) => (await rowsOf(id)).filter((row) => row.kind === "reception");
    const names = async (id: Id) => (await receptionsOf(id)).map((row) => row.name);
    const rename = (id: Id, postId: Id, name: string) => t.data.schedules.savePost(admin, id, postId, { kind: "reception", name, classIds: [], blockId: null });
    const [first, second] = await receptionsOf(serviceId);
    expect([first.name, second.name]).toEqual(["Reception 1", "Reception 2"]);

    await t.data.schedules.removePost(admin, second.postId);
    await rename(serviceId, first.postId, "Reception");
    const next = await open("18:00");
    expect(await names(next)).toEqual(["Reception 1", "Reception 2"]);

    const [one, two] = await receptionsOf(next);
    await t.data.schedules.removePost(admin, two.postId);
    expect(await names(await open("19:00"))).toEqual(["Reception 1"]);
    const last = (await receptionsOf(await open("20:00")))[0];
    expect(last.name).toBe(one.name);
  });

  it("keeps the first person as lead until another is chosen", async () => {
    const postId = await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId, other, other]);
    const people = async () => (await rowOf(classes[0].id)).people.map((item) => item.workerId);
    expect(await people()).toEqual([me.workerId, other]);
    await t.data.schedules.makeLead(admin, postId, other);
    expect(await people()).toEqual([other, me.workerId]);
    await t.data.schedules.removePerson(admin, postId, other);
    expect(await people()).toEqual([me.workerId]);
    await expect(t.data.schedules.makeLead(admin, postId, other)).rejects.toMatchObject(notFound);
  });

  it("moves a class between rows, with its people when its old row is empty", async () => {
    const [first, second] = classes;
    await t.schedule(admin, serviceId, { classId: first.id }, [me.workerId]);
    await t.schedule(admin, serviceId, { classId: second.id }, [other]);
    const { postId } = await rowOf(first.id);
    const save = (id: Id | null, classIds: Id[]) => t.data.schedules.savePost(admin, serviceId, id, { kind: "class", name: "", classIds, blockId: null });
    await save(postId, [first.id, second.id]);
    const joined = await rowOf(second.id);
    expect(joined).toMatchObject({ postId, name: joinClassNames([first.name, second.name]) });
    expect(joined.people.map((item) => item.workerId)).toEqual([me.workerId, other]);
    // Every class still has exactly one row.
    expect((await rowsOf()).flatMap((row) => row.classIds)).toHaveLength(classes.length);
    await save(null, [second.id]);
    expect((await rowOf(second.id)).people).toEqual([]);
    expect((await rowOf(first.id)).classIds).toEqual([first.id]);
  });

  it("does not change once the service is closed, or for someone already marked", async () => {
    const postId = await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    await t.data.workerAttendance.mark(admin, serviceId, me.workerId, { status: "present" });
    await expect(t.data.schedules.removePerson(admin, postId, me.workerId)).rejects.toMatchObject(conflict);
    await t.data.services.close(admin, serviceId);
    await expect(t.data.schedules.addPeople(admin, postId, [other])).rejects.toMatchObject(conflict);
    await expect(t.data.schedules.removePost(admin, postId)).rejects.toMatchObject(conflict);
    await expect(t.data.schedules.saveDetails(admin, serviceId, noDetails)).rejects.toMatchObject(conflict);
  });

  it("is written to the audit log without anyone's name", async () => {
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    const { audit_logs, workers } = await t.rows();
    expect(audit_logs.at(-1)).toMatchObject({ action: "staff.updated", entityId: me.staffId, detail: `Duty on ${TODAY}, 17:00: none to ${classes[0].name}` });
    expect(audit_logs.at(-1)!.detail).not.toContain(workers.find((item) => item.id === me.workerId)!.fullName);
  });
});

describe("one schedule for several services", () => {
  const placesAt = async (id: Id) =>
    (await rowsOf(id)).filter((row) => row.people.length > 0).map((row) => [row.name, ...row.people.map((item) => item.workerId)]);

  it("copies rows, people, leads and details in one step, replacing what was there", async () => {
    const [second, nextWeek] = [await open("19:00"), await open("17:00", "2027-03-17")];
    const [first, joined] = classes;
    const { postId } = await rowOf(first.id);
    await t.data.schedules.savePost(admin, serviceId, postId, { kind: "class", name: "", classIds: [first.id, joined.id], blockId: null });
    await t.data.schedules.addPeople(admin, postId, [me.workerId]);
    await t.data.schedules.addPeople(admin, postId, [other]);
    await t.data.schedules.makeLead(admin, postId, other);
    await t.data.schedules.saveDetails(admin, serviceId, { team: "Team C", arrivalTime: "15:00", dressCode: "White", note: null });
    await t.data.schedules.saveDetails(admin, second, { team: null, arrivalTime: "18:00", dressCode: null, note: "Bring keys" });
    await t.schedule(admin, second, { kind: "door" }, [me.workerId]);

    expect(await t.data.schedules.copyTo(admin, serviceId, [second, nextWeek, second])).toEqual([]);
    for (const id of [second, nextWeek]) {
      expect(await placesAt(id)).toEqual(await placesAt(serviceId));
      expect((await rowsOf(id)).map((row) => row.name)).toEqual((await rowsOf()).map((row) => row.name));
    }
    // Another start time means another arrival time, and nothing is cleared by an empty box.
    expect((await t.data.schedules.get(admin, second)).details).toEqual({ team: "Team C", arrivalTime: "18:00", dressCode: "White", note: "Bring keys" });
    expect((await t.data.schedules.get(admin, nextWeek)).details).toMatchObject({ team: "Team C", arrivalTime: "15:00" });

    // Copying again changes nothing, so it adds nothing to the audit log.
    const { length } = (await t.rows()).audit_logs;
    await t.data.schedules.copyTo(admin, serviceId, [second, nextWeek]);
    expect((await t.rows()).audit_logs).toHaveLength(length);
    // Each schedule is its own afterwards.
    await t.data.schedules.removePerson(admin, postId, other);
    expect((await placesAt(second))[0]).toContain(other);
  });

  it("changes nothing at all when one of the services cannot take it", async () => {
    const [second, third, closed] = [await open("19:00"), await open("21:00"), await open("08:00")];
    await t.data.services.close(admin, closed);
    const nobody = t.data.schedules.copyTo(admin, serviceId, [second]);
    await expect(nobody).rejects.toMatchObject(invalid);
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    await t.schedule(admin, third, { classId: classes[0].id }, [other]);
    await t.data.workerAttendance.mark(admin, third, other, { status: "present" });
    await expect(t.data.schedules.copyTo(admin, serviceId, [second, closed])).rejects.toMatchObject(conflict);
    await expect(t.data.schedules.copyTo(admin, serviceId, [second, third])).rejects.toMatchObject(conflict);
    await expect(t.data.schedules.copyTo(admin, serviceId, [second, serviceId])).rejects.toMatchObject(invalid);
    expect(await placesAt(second)).toEqual([]);
    expect((await placesAt(third))[0]).toContain(other);
  });

  it("leaves out someone who had not joined yet, and says so", async () => {
    const input = { fullName: "Newly Joined", phone: "0803 555 0199", email: null, birthDay: null, birthMonth: null, birthYear: null, roleTitle: "Teacher", staffId: null };
    const late = await t.data.workers.create(admin, { ...input, dateJoined: TODAY });
    const yesterday = await open("17:00", "2027-03-09");
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [late, me.workerId]);
    expect(await t.data.schedules.copyTo(admin, serviceId, [yesterday])).toEqual([{ workerName: "Newly Joined", serviceId: yesterday }]);
    expect((await placesAt(yesterday))[0].slice(1)).toEqual([me.workerId]);
  });
});

describe("names of joined classes", () => {
  it("are shortened when they differ only by number", () => {
    expect(joinClassNames(["Sparkling Stars 1"])).toBe("Sparkling Stars 1");
    expect(joinClassNames(["Sparkling Stars 1", "Sparkling Stars 2", "Sparkling Stars 3"])).toBe("Sparkling Stars 1, 2 and 3");
    expect(joinClassNames(["Sparkling Stars 3", "Masterpiece 1", "Masterpiece 2"])).toBe("Sparkling Stars 3, Masterpiece 1 and 2");
    expect(joinClassNames(["Garden", "Garden"])).toBe("Garden, Garden");
    expect(joinClassNames([])).toBe("");
  });
});
