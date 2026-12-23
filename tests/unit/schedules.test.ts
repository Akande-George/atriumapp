import { beforeEach, describe, expect, it } from "vitest";
import { demoAccounts, resolveActor } from "@/data/mock/identity";
import { upgradeSaved } from "@/data/mock/upgrade";
import type { Rows } from "@/data/mock/tables";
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
const now = async (chosen?: Id) => resolveActor(await t.rows(), me.staffId, t.store.now(), { serviceId: chosen })!;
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

describe("what a duty opens", () => {
  it("is nothing for a worker who is on no schedule", async () => {
    const actor = await now();
    expect(actor).toMatchObject({ role: "worker", classIds: [], dutyServiceId: null });
    await expect(t.data.children.list(actor)).rejects.toMatchObject(forbidden);
    await expect(t.data.services.get(actor, serviceId)).rejects.toMatchObject(forbidden);
    await expect(t.data.classReports.list(actor, serviceId)).rejects.toMatchObject(forbidden);
    // They can still see who serves where, and their own attendance.
    await expect(t.data.schedules.get(actor, serviceId)).resolves.toBeTruthy();
    await expect(t.data.workers.mine(actor)).resolves.toBeTruthy();
  });

  it("is one class at one service, and any class can be given", async () => {
    for (const { id } of [classes[0], classes.at(-1)!]) {
      const postId = await t.schedule(admin, serviceId, { classId: id }, [me.workerId]);
      const actor = await now();
      expect(actor).toMatchObject({ role: "teacher", classIds: [id], dutyServiceId: serviceId });
      const { rows } = await t.data.attendance.register(actor, serviceId);
      expect(rows.length).toBeGreaterThan(0);
      expect(new Set(rows.map((row) => row.classId))).toEqual(new Set([id]));
      await t.data.schedules.removePerson(admin, postId, me.workerId);
    }
    expect((await now()).role).toBe("worker");
  });

  it("is not the same class at another service", async () => {
    const [past] = (await t.data.services.list(admin)).filter((item) => item.status === "closed");
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    const later = await open("19:00");
    const actor = await now();
    for (const id of [past.id, later]) {
      await expect(t.data.attendance.register(actor, id)).rejects.toMatchObject(notFound);
      await expect(t.data.classReports.get(actor, id, classes[0].id)).rejects.toMatchObject(notFound);
    }
  });

  it("is every class of a joined row", async () => {
    const [first, second] = classes;
    const { postId } = await rowOf(first.id);
    await t.data.schedules.savePost(admin, serviceId, postId, { kind: "class", name: "", classIds: [first.id, second.id], blockId: null });
    await t.data.schedules.addPerson(admin, postId, me.workerId);
    expect((await now()).classIds.sort()).toEqual([first.id, second.id].sort());
  });

  it("is the reception for someone placed there, without any register", async () => {
    await t.schedule(admin, serviceId, { kind: "reception" }, [me.workerId]);
    const actor = await now();
    expect(actor).toMatchObject({ role: "desk", classIds: [], dutyServiceId: serviceId });
    expect((await t.data.signIns.openServices(actor)).map((item) => item.id)).toEqual([serviceId]);
    await expect(t.data.attendance.register(actor, serviceId)).rejects.toMatchObject(forbidden);
    await expect(t.data.classReports.list(actor, serviceId)).rejects.toMatchObject(forbidden);
  });

  it("is no child's record for a door manager or helper", async () => {
    await t.schedule(admin, serviceId, { kind: "door" }, [me.workerId]);
    await t.schedule(admin, serviceId, { kind: "other" }, [me.workerId]);
    expect(await now()).toMatchObject({ role: "worker", classIds: [], dutyServiceId: null });
  });

  it("starts on the day, and ends when the service closes or a day later", async () => {
    const tomorrow = await open("09:00", "2027-03-11");
    await t.schedule(admin, tomorrow, { classId: classes[0].id }, [me.workerId]);
    const roleAt = async (time: string) => {
      t.clock.set(new Date(time));
      return (await now()).role;
    };
    expect(await roleAt("2027-03-10T10:00:00.000Z")).toBe("worker");
    // Midnight in Lagos is 23:00 the day before in London.
    expect(await roleAt("2027-03-10T23:30:00.000Z")).toBe("teacher");
    expect(await roleAt("2027-03-12T10:00:00.000Z")).toBe("teacher");
    expect(await roleAt("2027-03-13T10:00:00.000Z")).toBe("worker");
    expect(await roleAt("2027-03-11T12:00:00.000Z")).toBe("teacher");
    await t.data.services.close(admin, tomorrow);
    expect((await now()).role).toBe("worker");
  });

  it("can differ at two services on one day, and only their own can be chosen", async () => {
    const second = await open("19:00");
    const third = await open("21:00");
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    await t.schedule(admin, second, { kind: "reception" }, [me.workerId]);
    expect(await now()).toMatchObject({ role: "teacher", dutyServiceId: serviceId });
    expect(await now(second)).toMatchObject({ role: "desk", classIds: [], dutyServiceId: second });
    // A service they do not serve at is ignored, even if the session asks for it.
    expect(await now(third)).toMatchObject({ role: "teacher", dutyServiceId: serviceId });
    const duties = await t.data.schedules.mine(await now(second));
    expect(duties!.map(({ serviceId: id, opensNow, isCurrent }) => ({ id, opensNow, isCurrent }))).toEqual([
      { id: serviceId, opensNow: true, isCurrent: false },
      { id: second, opensNow: true, isCurrent: true },
    ]);
  });

  it("ends at once for a worker who is made inactive", async () => {
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    await t.data.workers.setStatus(admin, me.workerId, "inactive");
    expect((await now()).role).toBe("worker");
  });

  it("is shown beside the account on the demo sign-in page", async () => {
    const scope = async () => demoAccounts(await t.rows(), t.store.now()).find((item) => item.staffId === me.staffId)!.scope;
    expect(await scope()).toBe("No duty today");
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [me.workerId]);
    expect(await scope()).toBe(`${classes[0].name} (Service at 17:00)`);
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

  it("is for admins and coordinators only, and everyone who works in the campus can read it", async () => {
    const { postId } = await rowOf(classes[0].id);
    for (const role of ["worker", "teacher", "desk", "kiosk"] as Role[]) {
      const actor = t.actor(role);
      await expect(t.data.schedules.plan(actor, serviceId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.addPerson(actor, postId, me.workerId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.removePerson(actor, postId, me.workerId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.makeLead(actor, postId, me.workerId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.removePost(actor, postId)).rejects.toMatchObject(forbidden);
      await expect(t.data.schedules.saveDetails(actor, serviceId, noDetails)).rejects.toMatchObject(forbidden);
      const input = { kind: "other" as const, name: "Extra", classIds: [], blockId: null };
      await expect(t.data.schedules.savePost(actor, serviceId, null, input)).rejects.toMatchObject(forbidden);
      if (role === "kiosk") await expect(t.data.schedules.get(actor, serviceId)).rejects.toMatchObject(forbidden);
      else await expect(t.data.schedules.get(actor, serviceId)).resolves.toBeTruthy();
    }
  });

  it("lets a coordinator place people in their own blocks only", async () => {
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const theirs = (await rowOf(two.classIds[0])).postId;
    await t.data.schedules.addPerson(one, (await rowOf(one.classIds[0])).postId, me.workerId);
    await t.schedule(one, serviceId, { kind: "other" }, [other]);
    // Reception opens every family in the campus, so a coordinator cannot give it to anyone.
    const reception = (await rowsOf()).find((row) => row.kind === "reception")!.postId;
    await expect(t.data.schedules.addPerson(one, reception, other)).rejects.toMatchObject(forbidden);
    await expect(t.data.schedules.removePost(one, reception)).rejects.toMatchObject(forbidden);
    const another = { kind: "reception" as const, name: "Reception 2", classIds: [], blockId: null };
    await expect(t.data.schedules.savePost(one, serviceId, null, another)).rejects.toMatchObject(forbidden);
    expect((await t.data.schedules.plan(one, serviceId)).kinds).not.toContain("reception");
    await expect(t.data.schedules.addPerson(one, theirs, me.workerId)).rejects.toMatchObject(forbidden);
    await expect(t.data.schedules.removePost(one, theirs)).rejects.toMatchObject(forbidden);
    const take = { kind: "class" as const, name: "", classIds: [two.classIds[0]], blockId: null };
    await expect(t.data.schedules.savePost(one, serviceId, null, take)).rejects.toMatchObject(invalid);
    const door = { kind: "door" as const, name: "Door", classIds: [], blockId: two.blockIds[0] };
    await expect(t.data.schedules.savePost(one, serviceId, null, door)).rejects.toMatchObject(invalid);
    const plan = await t.data.schedules.plan(one, serviceId);
    expect(plan.classes.map((item) => item.id).sort()).toEqual([...one.classIds].sort());
    expect(plan.rows.find((row) => row.postId === theirs)?.canChange).toBe(false);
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
    await expect(t.data.schedules.addPerson(admin, postId, other)).rejects.toMatchObject(conflict);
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
    await t.data.schedules.addPerson(admin, postId, me.workerId);
    await t.data.schedules.addPerson(admin, postId, other);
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

  it("copies only a coordinator's own rows, never the reception", async () => {
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const second = await open("19:00");
    const spare = (await t.rows()).workers.filter((item) => item.campusId === admin.campusId && item.status === "active" && ![me.workerId, other].includes(item.id));
    await t.schedule(admin, serviceId, { kind: "reception" }, [spare[0].id]);
    await t.schedule(admin, serviceId, { classId: two.classIds[0] }, [spare[1].id]);
    await t.schedule(one, serviceId, { classId: one.classIds[0] }, [me.workerId, other]);
    await t.schedule(admin, second, { classId: two.classIds[0] }, [spare[2].id]);
    await t.schedule(admin, second, { kind: "reception" }, [other]);

    const skipped = await t.data.schedules.copyTo(one, serviceId, [second]);
    expect(skipped).toMatchObject([{ serviceId: second, reason: "reception" }]);
    const rows = await rowsOf(second);
    const at = (test: (row: (typeof rows)[number]) => boolean) => rows.filter(test).flatMap((row) => row.people.map((item) => item.workerId));
    expect(at((row) => row.classIds.includes(one.classIds[0]))).toEqual([me.workerId]);
    expect(at((row) => row.classIds.includes(two.classIds[0]))).toEqual([spare[2].id]);
    expect(at((row) => row.kind === "reception")).toEqual([other]);
    expect(rows.flatMap((row) => row.classIds)).toHaveLength(classes.length);
    for (const role of ["worker", "teacher", "desk", "kiosk"] as Role[]) {
      await expect(t.data.schedules.copyTo(t.actor(role), serviceId, [second])).rejects.toMatchObject(forbidden);
    }
  });

  it("leaves out someone who had not joined yet, and says so", async () => {
    const input = { fullName: "Newly Joined", phone: "0803 555 0199", email: null, birthDay: null, birthMonth: null, birthYear: null, roleTitle: "Teacher", staffId: null };
    const late = await t.data.workers.create(admin, { ...input, dateJoined: TODAY });
    const yesterday = await open("17:00", "2027-03-09");
    await t.schedule(admin, serviceId, { classId: classes[0].id }, [late, me.workerId]);
    expect(await t.data.schedules.copyTo(admin, serviceId, [yesterday])).toEqual([{ workerName: "Newly Joined", serviceId: yesterday, reason: "inactive" }]);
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

describe("demo data saved before schedules", () => {
  it("still opens, with teachers and the desk as workers and no fixed classes", async () => {
    const old = structuredClone(await t.rows()) as Partial<Rows>;
    delete old.service_posts;
    delete old.service_duties;
    delete old.service_schedules;
    delete old.class_reports;
    const staff = old.staff_profiles!.find((item) => item.id === me.staffId)!;
    Object.assign(staff, { role: "teacher" });
    old.staff_assignments!.push({ ...old.staff_assignments![0], staffId: me.staffId, blockId: null, classId: classes[0].id } as never);
    const rows = upgradeSaved(old);
    expect(rows).toMatchObject({ service_posts: [], service_duties: [], service_schedules: [], class_reports: [] });
    expect(rows.children).toHaveLength(old.children!.length);
    expect(resolveActor(rows, me.staffId, t.store.now())).toMatchObject({ role: "worker", classIds: [] });
    expect(rows.staff_assignments.some((item) => item.staffId === me.staffId)).toBe(false);
  });
});
