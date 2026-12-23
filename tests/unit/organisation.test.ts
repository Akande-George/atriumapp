import { beforeEach, describe, expect, it } from "vitest";
import { resolveActor } from "@/data/server/identity";
import { can, PERMISSIONS, type Permission } from "@/lib/permissions";
import { ROLES, type Role } from "@/types";
import { createTestData, forbidden, notFound, type TestData } from "./helpers";

let t: TestData;
beforeEach(async () => {
  t = await createTestData();
});

const NOT_HEAD: Role[] = ["campus_admin", "hod", "worker", "kiosk"];
const NOT_LEADER: Role[] = ["worker", "kiosk"];
const campusInput = { name: "New place", address: "2 Example Road", timezone: "Africa/Lagos", phoneCountryCode: "+234", logoText: "CLC New" };

describe("campuses", () => {
  it.each(NOT_HEAD)("a %s cannot add, edit or turn off a campus", async (role) => {
    const actor = t.actor(role);
    const { id } = t.campus("Ilorin");
    await expect(t.data.campuses.create(actor, campusInput)).rejects.toMatchObject(forbidden);
    await expect(t.data.campuses.update(actor, id, campusInput)).rejects.toMatchObject(forbidden);
    await expect(t.data.campuses.setActive(actor, id, false)).rejects.toMatchObject(forbidden);
  });

  it("shows head admins every campus and everyone else only their own", async () => {
    expect(await t.data.campuses.list(t.actor("church_admin", null))).toHaveLength(8);
    const own = await t.data.campuses.list(t.actor("campus_admin"));
    expect(own.map((campus) => campus.name)).toEqual(["Ilorin"]);
    await expect(t.data.campuses.get(t.actor("campus_admin"), t.campus("Lagos").id)).rejects.toMatchObject(notFound);
  });

  it("refuses a name that would share another campus's page for parents", async () => {
    const church = t.actor("church_admin", null);
    await expect(t.data.campuses.create(church, { ...campusInput, name: "Lagos  Maryland" })).rejects.toMatchObject({ code: "conflict" });
    await expect(t.data.campuses.update(church, t.campus("Uyo").id, { ...campusInput, name: "ILORIN!" })).rejects.toMatchObject({ code: "conflict" });
    await expect(t.data.campuses.update(church, t.campus("Uyo").id, { ...campusInput, name: "Uyo" })).resolves.toBeTruthy();
  });

  it("signs staff out when their campus is turned off", async () => {
    const worker = t.actor("worker");
    await t.data.campuses.setActive(t.actor("church_admin", null), t.campus("Ilorin").id, false);
    expect(resolveActor(await t.rows(), worker.staffId)).toBeNull();
  });

  it("asks a head admin on all campuses to choose one before campus-only work", async () => {
    await expect(t.data.setup.getLayout(t.actor("church_admin", null))).rejects.toMatchObject({ code: "campus_required" });
  });
});

describe("the session's campus", () => {
  it("is ignored for anyone who is not a head admin", async () => {
    const worker = t.actor("worker");
    const forged = resolveActor(await t.rows(), worker.staffId, { campusId: t.campus("Lagos").id });
    expect(forged?.campusId).toBe(t.campus("Ilorin").id);
  });
});

describe("block setup", () => {
  it.each(NOT_LEADER)("a %s cannot change blocks", async (role) => {
    await expect(t.data.setup.addBlock(t.actor(role), "Extra")).rejects.toMatchObject(forbidden);
  });

  it("cannot finish until every class has a block", async () => {
    const admin = t.actor("campus_admin", "Abuja");
    const block = await t.data.setup.addBlock(admin, "Hall");
    const { classes } = await t.data.setup.getLayout(admin);
    for (const item of classes.slice(0, 9)) await t.data.setup.assignClass(admin, item.id, block.id);
    await expect(t.data.setup.finish(admin)).rejects.toMatchObject({ code: "invalid" });
    await t.data.setup.assignClass(admin, classes[9].id, block.id);
    await t.data.setup.finish(admin);
    expect((await t.data.setup.getLayout(admin)).setupComplete).toBe(true);
  });

  it("can switch starting layout before setup is finished, but not after", async () => {
    const admin = t.actor("campus_admin", "Uyo");
    await t.data.setup.applyStartingLayout(admin, "two");
    expect((await t.data.setup.getLayout(admin)).blocks).toHaveLength(2);
    await t.data.setup.applyStartingLayout(admin, "one");
    const layout = await t.data.setup.getLayout(admin);
    expect(layout.blocks).toHaveLength(1);
    expect(layout.classes.every((item) => item.blockId === layout.blocks[0].id)).toBe(true);
    await t.data.setup.finish(admin);
    await expect(t.data.setup.applyStartingLayout(admin, "two")).rejects.toMatchObject({ code: "conflict" });
  });

  it("does not remove a block with classes, and leaves past attendance alone when a class moves", async () => {
    const admin = t.actor("campus_admin");
    const { blocks, classes } = await t.data.setup.getLayout(admin);
    await expect(t.data.setup.removeBlock(admin, blocks[0].id)).rejects.toMatchObject({ code: "conflict" });
    const before = (await t.rows()).child_attendance;
    for (const item of classes) await t.data.setup.assignClass(admin, item.id, blocks[1].id);
    await t.data.setup.removeBlock(admin, blocks[0].id);
    const after = await t.rows();
    expect(after.child_attendance).toEqual(before);
    expect(after.blocks.find((item) => item.id === blocks[0].id)?.archived).toBe(true);
  });

  it("hides another campus's blocks behind not found", async () => {
    const [lagosBlock] = (await t.data.setup.getLayout(t.actor("campus_admin", "Lagos"))).blocks;
    const admin = t.actor("campus_admin");
    await expect(t.data.setup.renameBlock(admin, lagosBlock.id, "Taken")).rejects.toMatchObject(notFound);
    await expect(t.data.setup.removeBlock(admin, lagosBlock.id)).rejects.toMatchObject(notFound);
    const { classes } = await t.data.setup.getLayout(admin);
    await expect(t.data.setup.assignClass(admin, classes[0].id, lagosBlock.id)).rejects.toMatchObject(notFound);
  });
});

describe("class list", () => {
  it("is changed only by a head admin, with no gaps in ages", async () => {
    const list = (await t.data.classes.list()).map(({ id, name, fromAge, upToAge }) => ({ id, name, fromAge, upToAge }));
    await expect(t.data.classes.updateAll(t.actor("campus_admin"), list)).rejects.toMatchObject(forbidden);
    const church = t.actor("church_admin", null);
    const gap = list.map((item, index) => (index === 1 ? { ...item, fromAge: 2.5 } : item));
    await expect(t.data.classes.updateAll(church, gap)).rejects.toMatchObject({ code: "invalid" });
    const swapped = list.map((item, index) => ({ ...item, name: list[index === 0 ? 1 : index === 1 ? 0 : index].name }));
    await t.data.classes.updateAll(church, swapped);
    expect((await t.data.classes.list())[0].name).toBe("Sparkling Stars 2");
  });
});

describe("what a worker may do", () => {
  it("is to see the campus and do the work of the day, never to plan, open, close, add people or announce", () => {
    const allowed = (role: Role) => Object.keys(PERMISSIONS).filter((name) => can({ role }, name as Permission));
    expect(allowed("worker").sort()).toEqual([
      "attendance.mark", "attendance.own", "children.register", "children.view", "classReports.write", "families.search", "followUps.view",
      "lessons.view", "pickup.confirm", "reports.view", "services.view", "signin.assist", "staffArea.view", "workers.view",
    ]);
    // The HOD of Atrium runs the campus as its admin does. Only accounts differ, by level.
    expect(allowed("hod")).toEqual(allowed("campus_admin"));
    expect(allowed("kiosk")).toEqual(["kiosk.use"]);
  });
});

describe("staff", () => {
  const invite = (role: Role) => ({ fullName: "Testname Invite", email: "new.person@example.com", role });

  it.each(NOT_LEADER)("a %s cannot see or invite staff", async (role) => {
    await expect(t.data.staff.list(t.actor(role))).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.invite(t.actor(role), invite("worker"))).rejects.toMatchObject(forbidden);
  });

  it("lists only the admin's own campus", async () => {
    const list = await t.data.staff.list(t.actor("campus_admin"));
    expect(new Set(list.map((item) => item.campusName))).toEqual(new Set(["Ilorin"]));
  });

  it("lets people invite only below their own level", async () => {
    const may: [Role, Role[]][] = [
      ["church_admin", ["campus_admin", "hod", "worker", "kiosk"]],
      ["campus_admin", ["hod", "worker", "kiosk"]],
      ["hod", ["worker", "kiosk"]],
    ];
    for (const [role, allowed] of may) {
      const actor = t.actor(role);
      for (const invited of ROLES) {
        const attempt = t.data.staff.invite(actor, { ...invite(invited), email: `${role}.${invited}@example.com` });
        if (allowed.includes(invited)) await expect(attempt).resolves.toBeTruthy();
        else await expect(attempt).rejects.toMatchObject(forbidden);
      }
    }
  });

  it("keeps an invited person out until they accept", async () => {
    const admin = t.actor("campus_admin");
    const id = await t.data.staff.invite(admin, invite("worker"));
    const rows = await t.rows();
    expect(rows.staff_profiles.find((item) => item.id === id)).toMatchObject({ status: "invited", campusId: admin.campusId });
    expect(resolveActor(rows, id)).toBeNull();
    expect(rows.audit_logs.at(-1)?.action).toBe("staff.invited");
  });

  it("lets nobody change an account at or above their level, their own included, or raise anyone to it", async () => {
    const [admin, hod, worker] = [t.actor("campus_admin"), t.actor("hod"), t.actor("worker")];
    for (const target of [admin, hod]) {
      await expect(t.data.staff.updateRole(hod, target.staffId, "worker")).rejects.toMatchObject(forbidden);
      await expect(t.data.staff.setStatus(hod, target.staffId, "inactive")).rejects.toMatchObject(forbidden);
    }
    await expect(t.data.staff.updateRole(hod, worker.staffId, "hod")).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.updateRole(hod, worker.staffId, "campus_admin")).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.updateRole(admin, worker.staffId, "campus_admin")).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.updateRole(admin, worker.staffId, "hod")).resolves.toBeUndefined();
    const canEdit = Object.fromEntries((await t.data.staff.list(hod)).map((item) => [item.id, item.canEdit]));
    expect(canEdit).toMatchObject({ [admin.staffId]: false, [hod.staffId]: false, [worker.staffId]: false, [t.actor("worker", "Ilorin", 1).staffId]: true });
  });

  it("lets a head admin invite a campus admin to the chosen campus", async () => {
    const id = await t.data.staff.invite(t.actor("church_admin", "Lagos"), invite("campus_admin"));
    expect((await t.rows()).staff_profiles.find((item) => item.id === id)?.campusId).toBe(t.campus("Lagos").id);
  });

  it("cannot change another campus's staff", async () => {
    const lagos = t.actor("worker", "Lagos");
    for (const actor of [t.actor("campus_admin"), t.actor("hod")]) {
      await expect(t.data.staff.setStatus(actor, lagos.staffId, "inactive")).rejects.toMatchObject(notFound);
      await expect(t.data.staff.updateRole(actor, lagos.staffId, "kiosk")).rejects.toMatchObject(notFound);
    }
  });

  it("logs role changes, applies them at once, and protects your own account", async () => {
    const admin = t.actor("campus_admin");
    const worker = t.actor("worker");
    await t.data.staff.updateRole(admin, worker.staffId, "kiosk");
    const rows = await t.rows();
    expect(resolveActor(rows, worker.staffId)).toMatchObject({ role: "kiosk" });
    expect(rows.audit_logs.at(-1)).toMatchObject({ action: "staff.updated", detail: "Role changed from Worker to Kiosk" });
    await expect(t.data.staff.setStatus(admin, admin.staffId, "inactive")).rejects.toMatchObject(forbidden);
  });
});
