import { beforeEach, describe, expect, it } from "vitest";
import { resolveActor } from "@/data/mock/identity";
import type { AccountRole, Role } from "@/types";
import { createTestData, forbidden, notFound, NOW, type TestData } from "./helpers";

let t: TestData;
beforeEach(async () => {
  t = await createTestData();
});

const NOT_CHURCH: Role[] = ["campus_admin", "coordinator", "teacher", "desk", "kiosk"];
const NOT_ADMIN: Role[] = ["coordinator", "teacher", "desk", "kiosk"];
const campusInput = { name: "New place", address: "2 Example Road", timezone: "Africa/Lagos", phoneCountryCode: "+234", logoText: "CLC New" };

describe("campuses", () => {
  it.each(NOT_CHURCH)("a %s cannot add, edit or turn off a campus", async (role) => {
    const actor = t.actor(role);
    const { id } = t.campus("Ilorin");
    await expect(t.data.campuses.create(actor, campusInput)).rejects.toMatchObject(forbidden);
    await expect(t.data.campuses.update(actor, id, campusInput)).rejects.toMatchObject(forbidden);
    await expect(t.data.campuses.setActive(actor, id, false)).rejects.toMatchObject(forbidden);
  });

  it("shows church admins every campus and everyone else only their own", async () => {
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
    const teacher = t.actor("teacher");
    await t.data.campuses.setActive(t.actor("church_admin", null), t.campus("Ilorin").id, false);
    expect(resolveActor(await t.rows(), teacher.staffId, NOW)).toBeNull();
  });

  it("asks a church admin on all campuses to choose one before campus-only work", async () => {
    await expect(t.data.setup.getLayout(t.actor("church_admin", null))).rejects.toMatchObject({ code: "campus_required" });
  });
});

describe("the session's campus", () => {
  it("is ignored for anyone who is not a church admin", async () => {
    const teacher = t.actor("teacher");
    const forged = resolveActor(await t.rows(), teacher.staffId, NOW, { campusId: t.campus("Lagos").id });
    expect(forged?.campusId).toBe(t.campus("Ilorin").id);
  });
});

describe("block setup", () => {
  it.each(NOT_ADMIN)("a %s cannot change blocks", async (role) => {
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

  it("records whose access ended when a block is removed", async () => {
    const admin = t.actor("campus_admin");
    const { blocks, classes } = await t.data.setup.getLayout(admin);
    const affected = (await t.rows()).staff_assignments.filter((item) => item.blockId === blocks[0].id).map((item) => item.staffId);
    expect(affected.length).toBeGreaterThan(0);
    for (const item of classes) await t.data.setup.assignClass(admin, item.id, blocks[1].id);
    await t.data.setup.removeBlock(admin, blocks[0].id);
    const logged = (await t.rows()).audit_logs.filter((item) => item.action === "staff.updated").map((item) => item.entityId);
    expect(logged).toEqual(expect.arrayContaining(affected));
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
  it("is changed only by a church admin, with no gaps in ages", async () => {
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

describe("staff", () => {
  const invite = (role: AccountRole, extra = {}) => ({ fullName: "Testname Invite", email: "new.person@example.com", role, blockIds: [], ...extra });

  it.each(NOT_ADMIN)("a %s cannot see or invite staff", async (role) => {
    await expect(t.data.staff.list(t.actor(role))).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.invite(t.actor(role), invite("worker"))).rejects.toMatchObject(forbidden);
  });

  it("lists only the admin's own campus", async () => {
    const list = await t.data.staff.list(t.actor("campus_admin"));
    expect(new Set(list.map((item) => item.campusName))).toEqual(new Set(["Ilorin"]));
  });

  it("lets a campus admin invite staff but not another campus admin or a church admin", async () => {
    const admin = t.actor("campus_admin");
    await expect(t.data.staff.invite(admin, invite("campus_admin"))).rejects.toMatchObject(forbidden);
    await expect(t.data.staff.invite(admin, invite("church_admin"))).rejects.toMatchObject(forbidden);
    const id = await t.data.staff.invite(admin, invite("worker"));
    const rows = await t.rows();
    expect(rows.staff_profiles.find((item) => item.id === id)).toMatchObject({ status: "invited", campusId: admin.campusId });
    expect(resolveActor(rows, id, NOW)).toBeNull();
    expect(rows.audit_logs.at(-1)?.action).toBe("staff.invited");
  });

  it("lets a church admin invite a campus admin to the chosen campus", async () => {
    const id = await t.data.staff.invite(t.actor("church_admin", "Lagos"), invite("campus_admin"));
    expect((await t.rows()).staff_profiles.find((item) => item.id === id)?.campusId).toBe(t.campus("Lagos").id);
  });

  it("cannot give access to another campus's block, or change another campus's staff", async () => {
    const admin = t.actor("campus_admin");
    const lagos = t.actor("coordinator", "Lagos");
    await expect(t.data.staff.invite(admin, invite("coordinator", { blockIds: lagos.blockIds }))).rejects.toMatchObject(notFound);
    await expect(t.data.staff.setStatus(admin, lagos.staffId, "inactive")).rejects.toMatchObject(notFound);
    await expect(t.data.staff.updateAccess(admin, lagos.staffId, invite("worker"))).rejects.toMatchObject(notFound);
  });

  it("logs role changes, applies them at once, and protects your own account", async () => {
    const admin = t.actor("campus_admin");
    const teacher = t.actor("teacher");
    await t.data.staff.updateAccess(admin, teacher.staffId, { role: "kiosk", blockIds: [] });
    const rows = await t.rows();
    expect(resolveActor(rows, teacher.staffId, NOW)).toMatchObject({ role: "kiosk", classIds: [] });
    expect(rows.audit_logs.at(-1)).toMatchObject({ action: "staff.updated", detail: "Role changed from worker to kiosk" });
    await expect(t.data.staff.setStatus(admin, admin.staffId, "inactive")).rejects.toMatchObject(forbidden);
  });
});
