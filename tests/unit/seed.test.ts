import { beforeAll, describe, expect, it } from "vitest";
import { buildSeed } from "../support/seed";
import type { Rows } from "@/data/server/tables";
import { addDays, ageOn } from "@/lib/dates";
import { createTestData, TODAY } from "./helpers";

let rows: Rows;
beforeAll(async () => {
  rows = await (await createTestData()).rows();
});

const campusId = (name: string) => rows.campuses.find((item) => item.name.startsWith(name))?.id;
const inCampus = <Row extends { campusId: string | null }>(list: Row[], name: string) =>
  list.filter((item) => item.campusId === campusId(name));
const classOf = (id: string) => rows.classes.find((item) => item.id === id)!;

describe("starting data", () => {
  it.each([
    ["Ilorin", 2, 60, 35, 25, 12],
    ["Lagos", 1, 25, 15, 10, 6],
    ["Manchester", 1, 25, 15, 10, 6],
  ])("%s has the planned size", (name, blocks, children, families, workers, services) => {
    expect(inCampus(rows.blocks, name)).toHaveLength(blocks);
    expect(inCampus(rows.children, name).length).toBeGreaterThanOrEqual(children);
    expect(inCampus(rows.families, name)).toHaveLength(families);
    expect(inCampus(rows.workers, name)).toHaveLength(workers);
    expect(inCampus(rows.services, name)).toHaveLength(services);
    expect(new Set(inCampus(rows.children, name).map((child) => child.classId)).size).toBe(10);
  });

  it("leaves the other five campuses waiting for setup", () => {
    expect(rows.campuses).toHaveLength(8);
    expect(rows.campuses.filter((item) => !item.setupComplete)).toHaveLength(5);
  });

  it("always includes the special cases in every set-up campus", () => {
    for (const name of ["Ilorin", "Lagos", "Manchester"]) {
      const children = inCampus(rows.children, name);
      const older = children.filter((child) => ageOn(child.dateOfBirth, TODAY) >= classOf(child.classId).upToAge);
      expect(children.some((child) => child.dateOfBirth.slice(5) === TODAY.slice(5))).toBe(true);
      expect(children.some((child) => child.dateOfBirth.slice(5) === addDays(TODAY, 3).slice(5))).toBe(true);
      expect(older.filter((child) => ageOn(child.dateOfBirth, TODAY) < 16)).toHaveLength(2);
      expect(older.filter((child) => ageOn(child.dateOfBirth, TODAY) >= 16)).toHaveLength(1);
      expect(inCampus(rows.child_care_notes, name).some((note) => note.allergies)).toBe(true);
      expect(inCampus(rows.child_care_notes, name).some((note) => !note.emergencyContactName)).toBe(true);
      const siblings = children.filter((child) => child.familyId === children[0].familyId);
      expect(new Set(siblings.map((child) => child.classId)).size).toBeGreaterThan(1);
      const lastThree = inCampus(rows.services, name).slice(-3).map((service) => service.id);
      const absentThree = children.filter((child) =>
        lastThree.every((serviceId) =>
          rows.child_attendance.some((item) => item.serviceId === serviceId && item.childId === child.id && item.status === "absent"),
        ),
      );
      expect(absentThree).toHaveLength(2);
    }
  });

  it("never stores a PIN in plain text or an age", () => {
    expect(rows.families.every((family) => (family.pinHash ?? "").length > 40)).toBe(true);
    expect(rows.children.every((child) => !("age" in child))).toBe(true);
  });

  it.each(["2028-02-29", "2027-01-01", "2026-12-31", "2027-03-14", "2027-03-15"])("can be built on %s", (day) => {
    expect(() => buildSeed(new Date(`${day}T10:00:00.000Z`))).not.toThrow();
  });
});
