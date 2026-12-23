import { beforeEach, describe, expect, it } from "vitest";
import type { NewChildInput } from "@/data/contracts";
import type { Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
beforeEach(async () => {
  t = await createTestData();
});

const noCare = {
  allergies: null,
  medicalNotes: null,
  specialNeeds: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
  doNotReleaseTo: null,
};
const newChild = (changes: Partial<NewChildInput> = {}): NewChildInput => ({
  firstName: "Zuri",
  lastName: "Samplechild",
  otherName: null,
  preferredName: null,
  gender: null,
  dateOfBirth: "2025-03-10",
  homeAddress: null,
  school: null,
  dateJoined: TODAY,
  classId: null,
  classReason: null,
  care: noCare,
  family: { parentName: "Robin Samplechild", relationship: "Parent", phone: "0800 555 0001" },
  photoConsent: null,
  consentGivenBy: "Robin Samplechild",
  ...changes,
});
const childrenIn = async (campusName: string) => {
  const campusId = t.campus(campusName).id;
  return (await t.rows()).children.filter((child) => child.campusId === campusId);
};
const classNamed = async (name: string) => {
  const found = (await t.rows()).classes.find((item) => item.name === name);
  if (!found) throw new Error(`No class called ${name}`);
  return found;
};
const details = ({ firstName, lastName, otherName, preferredName, gender, dateOfBirth, homeAddress, school, dateJoined }: NewChildInput) => ({
  firstName, lastName, otherName, preferredName, gender, dateOfBirth, homeAddress, school, dateJoined,
});

describe("who can see children", () => {
  it("keeps every campus role inside its own campus, even with a real id", async () => {
    const [other] = await childrenIn("Lagos");
    for (const role of ["campus_admin", "coordinator", "teacher", "desk"] as Role[]) {
      const actor = t.actor(role);
      const seen = await t.data.children.list(actor);
      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen.map((child) => child.campusId))).toEqual(new Set([actor.campusId]));
      await expect(t.data.children.get(actor, other.id)).rejects.toMatchObject(notFound);
      await expect(t.data.children.viewCareNotes(actor, other.id)).rejects.toMatchObject(notFound);
    }
  });

  it("does not let another campus change a child", async () => {
    const [other] = await childrenIn("Lagos");
    const admin = t.actor("campus_admin");
    const input = newChild();
    await expect(t.data.children.update(admin, other.id, details(input), noCare)).rejects.toMatchObject(notFound);
    await expect(t.data.children.setStatus(admin, other.id, "inactive")).rejects.toMatchObject(notFound);
    await expect(t.data.children.changeClass(admin, other.id, other.classId, "x")).rejects.toMatchObject(notFound);
    await expect(t.data.children.confirmMoves(admin, [other.id])).rejects.toMatchObject(notFound);
    await expect(t.data.children.deletePermanently(admin, other.id, "x")).rejects.toMatchObject(notFound);
    await expect(t.data.children.recordConsent(admin, other.id, { kind: "photo", granted: true, givenBy: "x" })).rejects.toMatchObject(notFound);
    expect(await t.data.children.exportRows(admin, [other.id])).toHaveLength(1);
  });

  it("shows a teacher only their own class", async () => {
    const teacher = t.actor("teacher");
    const seen = await t.data.children.list(teacher);
    expect(new Set(seen.map((child) => child.classId))).toEqual(new Set(teacher.classIds));
    const outside = (await childrenIn("Ilorin")).find((child) => !teacher.classIds.includes(child.classId));
    await expect(t.data.children.get(teacher, outside!.id)).rejects.toMatchObject(notFound);
    for (const { id } of seen) {
      for (const sibling of (await t.data.children.get(teacher, id)).siblings) {
        expect(seen.map((child) => child.id)).toContain(sibling.id);
      }
    }
  });

  it("shows a coordinator only their own blocks", async () => {
    const coordinator = t.actor("coordinator");
    const seen = await t.data.children.list(coordinator);
    expect(new Set(seen.map((child) => child.blockId))).toEqual(new Set(coordinator.blockIds));
  });

  it("gives the kiosk nothing", async () => {
    const [child] = await childrenIn("Ilorin");
    await expect(t.data.children.list(t.actor("kiosk"))).rejects.toMatchObject(forbidden);
    await expect(t.data.children.get(t.actor("kiosk"), child.id)).rejects.toMatchObject(forbidden);
  });

  it("shows a church admin on all campuses everyone", async () => {
    const seen = await t.data.children.list(t.actor("church_admin", null));
    expect(new Set(seen.map((child) => child.campusName)).size).toBe(3);
  });

  it.each(["teacher", "desk"] as Role[])("a %s cannot edit, export, move or delete", async (role) => {
    const actor = t.actor(role);
    const [{ id }] = await t.data.children.list(actor);
    await expect(t.data.children.update(actor, id, details(newChild()), noCare)).rejects.toMatchObject(forbidden);
    await expect(t.data.children.exportRows(actor, [id])).rejects.toMatchObject(forbidden);
    await expect(t.data.children.confirmMoves(actor, [id])).rejects.toMatchObject(forbidden);
    await expect(t.data.children.deletePermanently(actor, id, "x")).rejects.toMatchObject(forbidden);
  });
});

describe("care notes", () => {
  it("are flagged in lists, but only opened through a logged view", async () => {
    const admin = t.actor("campus_admin");
    const flagged = (await t.data.children.list(admin)).filter((child) => child.hasCareAlert);
    expect(flagged).toHaveLength(2);
    expect(JSON.stringify(await t.data.children.get(admin, flagged[0].id))).not.toContain("demo note");
    const notes = await t.data.children.viewCareNotes(admin, flagged[0].id);
    expect(JSON.stringify(notes)).toContain("demo note");
    const log = (await t.rows()).audit_logs.at(-1);
    expect(log).toMatchObject({ action: "care_notes.viewed", entityId: flagged[0].id, createdBy: admin.staffId });
    expect(log?.detail).not.toContain("demo note");
  });

  it("give desk staff only the do not release note", async () => {
    const row = (await t.rows()).child_care_notes.find((item) => item.campusId === t.campus("Ilorin").id && item.doNotReleaseTo);
    const notes = await t.data.children.viewCareNotes(t.actor("desk"), row!.childId);
    expect(notes).toEqual({ ...noCare, doNotReleaseTo: row!.doNotReleaseTo });
  });
});

describe("registering", () => {
  it("suggests the class on the birthday and records consent", async () => {
    const desk = t.actor("desk");
    const result = await t.data.children.create(desk, newChild(), false);
    if (!result.saved) throw new Error("Not saved");
    const child = await t.data.children.get(desk, result.id);
    expect(child).toMatchObject({ className: "Sparkling Stars 2", ageYears: 2, guardianPhone: "+2348005550001" });
    expect(child.missing).toEqual(["Gender", "Home address", "Emergency contact", "Photo consent answer"]);
    expect(child.consents).toEqual([
      { kind: "data", granted: true, givenBy: "Robin Samplechild", recordedOn: TODAY, recordedByName: desk.name },
    ]);
  });

  it("needs a reason to override the class", async () => {
    const admin = t.actor("campus_admin");
    const other = await classNamed("Masterpiece 1");
    await expect(t.data.children.create(admin, newChild({ classId: other.id }), false)).rejects.toMatchObject({ code: "invalid" });
    const result = await t.data.children.create(admin, newChild({ classId: other.id, classReason: "With a cousin" }), false);
    if (!result.saved) throw new Error("Not saved");
    expect(await t.data.children.get(admin, result.id)).toMatchObject({
      className: "Masterpiece 1",
      classOverrideReason: "With a cousin",
      suggestedClass: { name: "Sparkling Stars 2" },
    });
  });

  it("warns about the same child, and about a phone written another way", async () => {
    const desk = t.actor("desk");
    await t.data.children.create(desk, newChild(), false);
    const sameChild = await t.data.children.create(
      desk,
      newChild({ firstName: " zuri ", family: { parentName: "B", relationship: "Aunt", phone: "0800 555 0002" } }),
      false,
    );
    expect(sameChild).toMatchObject({ saved: false, matches: [{ kind: "child" }] });
    const samePhone = await t.data.children.create(
      desk,
      newChild({ firstName: "Kito", family: { parentName: "B", relationship: "Aunt", phone: "+234 800 555 0001" } }),
      false,
    );
    expect(samePhone).toMatchObject({ saved: false, matches: [{ kind: "phone" }] });
    expect((await t.data.children.list(desk)).filter((child) => child.name.endsWith("Samplechild"))).toHaveLength(1);
    if (samePhone.saved) throw new Error("Should have warned");
    const joined = await t.data.children.create(desk, newChild({ firstName: "Kito", family: { familyId: samePhone.matches[0].familyId! } }), false);
    expect(joined.saved).toBe(true);
  });

  it("does not warn about, or join, a family in another campus", async () => {
    const lagosFamily = (await childrenIn("Lagos"))[0].familyId;
    await expect(
      t.data.children.create(t.actor("campus_admin"), newChild({ family: { familyId: lagosFamily } }), false),
    ).rejects.toMatchObject(notFound);
    await t.data.children.create(t.actor("campus_admin", "Lagos"), newChild(), false);
    expect(await t.data.children.create(t.actor("campus_admin"), newChild(), false)).toMatchObject({ saved: true });
  });

  it("refuses future dates, children who are too old and campuses without blocks", async () => {
    const admin = t.actor("campus_admin");
    const invalid = { code: "invalid" };
    await expect(t.data.children.create(admin, newChild({ dateOfBirth: "2027-03-11" }), false)).rejects.toMatchObject(invalid);
    await expect(t.data.children.create(admin, newChild({ dateOfBirth: "2011-03-10" }), false)).rejects.toMatchObject(invalid);
    await expect(t.data.children.create(t.actor("campus_admin", "Uyo"), newChild(), false)).rejects.toMatchObject(invalid);
  });

  it("imports siblings into one family, and saves nothing if one child fails", async () => {
    const admin = t.actor("campus_admin");
    const before = (await t.rows()).children.length;
    await t.data.children.createMany(admin, [newChild(), newChild({ firstName: "Kito" })]);
    const added = (await childrenIn("Ilorin")).filter((child) => child.lastName === "Samplechild");
    expect(new Set(added.map((child) => child.familyId)).size).toBe(1);
    await expect(
      t.data.children.createMany(admin, [newChild({ firstName: "Nia" }), newChild({ firstName: "Old", dateOfBirth: "2000-01-01" })]),
    ).rejects.toMatchObject({ code: "invalid" });
    expect((await t.rows()).children).toHaveLength(before + 2);
  });
});

describe("moving up", () => {
  it("lists children who are due, and moves them only when confirmed", async () => {
    const admin = t.actor("campus_admin");
    const { moveUp, graduate } = await t.data.children.listMoves(admin);
    expect(moveUp.map((move) => [move.fromClass, move.toClass])).toEqual([
      ["Sparkling Stars 2", "Sparkling Stars 3"],
      ["Masterpiece 3", "Young Disciples 1"],
    ]);
    expect(graduate).toHaveLength(1);

    const [{ childId }] = moveUp;
    const attendanceBefore = (await t.rows()).child_attendance.filter((item) => item.childId === childId).map((item) => item.classId);
    expect(await t.data.children.confirmMoves(admin, [childId, graduate[0].childId])).toBe(2);
    expect(await t.data.children.confirmMoves(admin, [childId])).toBe(0);

    const moved = await t.data.children.get(admin, childId);
    expect(moved.className).toBe("Sparkling Stars 3");
    expect(moved.classHistory).toMatchObject([
      { className: "Sparkling Stars 3", fromDate: TODAY, toDate: null },
      { className: "Sparkling Stars 2", toDate: TODAY },
    ]);
    const rows = await t.rows();
    expect(rows.child_attendance.filter((item) => item.childId === childId).map((item) => item.classId)).toEqual(attendanceBefore);
    expect((await t.data.children.get(admin, graduate[0].childId)).status).toBe("graduated");
    expect(rows.child_attendance.some((item) => item.childId === graduate[0].childId)).toBe(true);
  });

  it("leaves a child who was kept back on purpose off the list", async () => {
    const admin = t.actor("campus_admin");
    const [{ childId }] = (await t.data.children.listMoves(admin)).moveUp;
    const lower = await classNamed("Sparkling Stars 1");
    await t.data.children.changeClass(admin, childId, lower.id, "Settling in");
    expect((await t.data.children.listMoves(admin)).moveUp.map((move) => move.childId)).not.toContain(childId);
  });
});

describe("removing a record", () => {
  it("needs an admin and the right name, then removes everything about the child", async () => {
    const admin = t.actor("campus_admin");
    const result = await t.data.children.create(admin, newChild({ photoConsent: true }), false);
    if (!result.saved) throw new Error("Not saved");
    await expect(t.data.children.deletePermanently(t.actor("coordinator"), result.id, "Zuri Samplechild")).rejects.toMatchObject(forbidden);
    await expect(t.data.children.deletePermanently(admin, result.id, "Zuri")).rejects.toMatchObject({ code: "invalid" });
    const { familyId } = await t.data.children.get(admin, result.id);
    await t.data.children.deletePermanently(admin, result.id, "zuri samplechild");
    const { audit_logs, ...rest } = await t.rows();
    expect(JSON.stringify(rest)).not.toContain(result.id);
    expect(JSON.stringify(rest)).not.toContain(familyId);
    expect(JSON.stringify(audit_logs)).not.toContain("Samplechild");
  });

  it("keeps the family while a brother or sister is still here", async () => {
    const admin = t.actor("campus_admin");
    const children = await childrenIn("Ilorin");
    const child = children.find((item) => children.some((other) => other.id !== item.id && other.familyId === item.familyId))!;
    await t.data.children.deletePermanently(admin, child.id, `${child.firstName} ${child.lastName}`);
    expect((await t.rows()).families.some((family) => family.id === child.familyId)).toBe(true);
  });
});
