import { beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@/types";
import { createTestData, forbidden, TODAY, type TestData } from "./helpers";

let t: TestData;
beforeEach(async () => {
  t = await createTestData();
});

describe("birthdays", () => {
  it("lists children and workers whose day is today, with the age they turn", async () => {
    const today = await t.data.birthdays.list(t.actor("campus_admin"), TODAY, TODAY);
    expect(today.map((item) => item.kind).sort()).toEqual(["child", "worker"]);
    expect(today.find((item) => item.kind === "child")).toMatchObject({ date: TODAY, turning: 9, place: "Young Disciples 2" });
    expect(today.find((item) => item.kind === "worker")).toMatchObject({ date: TODAY, turning: null });
  });

  it("keeps 29 February on the 28th when there is no 29th, and works across new year", async () => {
    const admin = t.actor("campus_admin");
    const [child, other] = await t.data.children.list(admin);
    await t.store.write(null, (tx) => {
      tx.update("children", child.id, { dateOfBirth: "2020-02-29" });
      tx.update("children", other.id, { dateOfBirth: "2020-01-01" });
    });
    const has = async (from: string, to: string, id: string) => (await t.data.birthdays.list(admin, from, to)).find((item) => item.id === id);
    expect(await has("2027-02-22", "2027-02-28", child.id)).toMatchObject({ date: "2027-02-28", turning: 7 });
    expect(await has("2028-02-28", "2028-02-28", child.id)).toBeUndefined();
    expect(await has("2028-02-29", "2028-02-29", child.id)).toMatchObject({ turning: 8 });
    expect(await has("2027-12-28", "2028-01-03", other.id)).toMatchObject({ date: "2028-01-01", turning: 8 });
  });

  it("does not list a baby's day of birth as a birthday", async () => {
    const admin = t.actor("campus_admin");
    const [child] = await t.data.children.list(admin);
    await t.store.write(null, (tx) => void tx.update("children", child.id, { dateOfBirth: "2027-03-01" }));
    const list = await t.data.birthdays.list(admin, "2027-03-01", "2027-03-31");
    expect(list.map((item) => item.id)).not.toContain(child.id);
  });

  it("shows a teacher only their own class, and no worker ages or phone numbers", async () => {
    const teacher = t.actor("teacher");
    const [colleague] = (await t.rows()).workers.filter((item) => item.campusId === teacher.campusId && item.birthDay);
    await t.store.write(null, (tx) => void tx.update("workers", colleague.id, { birthYear: 1990 }));
    const forAdmin = await t.data.birthdays.list(t.actor("campus_admin"), "2027-01-01", "2027-12-31");
    expect(forAdmin.find((item) => item.id === colleague.id)?.turning).toBe(37);
    const year = await t.data.birthdays.list(teacher, "2027-01-01", "2027-12-31");
    const mine = new Set((await t.data.children.list(teacher)).map((child) => child.id));
    const children = year.filter((item) => item.kind === "child");
    expect(children.length).toBeGreaterThan(0);
    expect(children.every((item) => mine.has(item.id))).toBe(true);
    expect(year.filter((item) => item.kind === "worker").every((item) => item.contact === null && item.turning === null)).toBe(true);
  });

  it("stays inside the campus, and is closed to the kiosk", async () => {
    const lagos = await t.data.birthdays.list(t.actor("campus_admin", "Lagos"), "2027-01-01", "2027-12-31");
    const { children, workers } = await t.rows();
    const lagosId = t.campus("Lagos").id;
    expect(lagos.every((item) => [...children, ...workers].find((row) => row.id === item.id)?.campusId === lagosId)).toBe(true);
    await expect(t.data.birthdays.list(t.actor("kiosk" as Role), TODAY, TODAY)).rejects.toMatchObject(forbidden);
  });
});
