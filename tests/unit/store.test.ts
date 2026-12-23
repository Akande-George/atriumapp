import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { inPlace } from "@/data/server/place";
import { DataStore, type Change, type Known } from "@/data/server/store";
import type { Actor, Id } from "@/types";
import { callAsServer, databaseFor } from "../support/postgres";
import { createTestData, type TestData } from "./helpers";

const campus = (name: string) => ({
  name,
  address: "1 Example Road",
  timezone: "Africa/Lagos",
  phoneCountryCode: "+234",
  logoText: name,
  active: true,
  setupComplete: false,
});

let t: TestData;
/** A second server on the same database, with nothing kept yet. */
let other: DataStore;
beforeEach(async () => {
  t = await createTestData();
  other = new DataStore(databaseFor(t.db), t.store.now);
});
const names = (store: DataStore) => store.read((rows) => rows.campuses.map((item) => item.name));

describe("the store", () => {
  it("keeps every change when many arrive together, on several servers", async () => {
    const before = (await names(t.store)).length;
    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        (index % 2 ? t.store : other).write(null, (tx) => {
          // Reads first, so a change worked out from old records would be noticed.
          const position = tx.rows.campuses.length;
          return tx.insert("campuses", campus(`Extra ${position}`));
        }),
      ),
    );
    const after = await names(t.store);
    expect(after).toHaveLength(before + 12);
    expect(new Set(after).size).toBe(before + 12);
  });

  it("sees additions, changes and removals made by another server", async () => {
    await names(t.store);
    const { id } = await other.write(null, (tx) => tx.insert("campuses", campus("Elsewhere")));
    expect(await names(t.store)).toContain("Elsewhere");
    await other.write(null, (tx) => void tx.update("campuses", id, { name: "Renamed" }));
    expect(await names(t.store)).toContain("Renamed");
    await other.write(null, (tx) => tx.remove("campuses", id));
    expect(await names(t.store)).not.toContain("Renamed");
  });

  it("can save again after every record in a table is gone", async () => {
    const add = () => t.store.write(null, (tx) => tx.insert("rate_limits", { key: `k${tx.rows.rate_limits.length}`, count: 1, endsAt: "2027-03-11T00:00:00.000Z" }).id);
    const id = await add();
    await other.write(null, (tx) => tx.remove("rate_limits", id));
    await expect(new DataStore(databaseFor(t.db)).write(null, (tx) => void tx.rows.rate_limits.length)).resolves.toBeUndefined();
    await add();
    expect(await other.read((rows) => rows.rate_limits.length)).toBe(1);
  });

  it("keeps nothing from a change that fails halfway, here or in the database, and carries on afterwards", async () => {
    const before = await names(t.store);
    const stopped = t.store.write(null, (tx) => {
      tx.insert("campuses", campus("Half done"));
      throw new Error("stop");
    });
    await expect(stopped).rejects.toThrow("stop");
    const refused = t.store.write(null, (tx) => {
      tx.insert("campuses", campus("Half saved"));
      tx.insert("campuses", campus(before[0]));
    });
    await expect(refused).rejects.toMatchObject({ code: "conflict" });
    await t.store.write(null, (tx) => tx.insert("campuses", campus("Next")));
    expect(await names(t.store)).toEqual([...before, "Next"]);
  });

  it("sees what the same change added, in a table it had not looked at before", async () => {
    const found = await t.store.write(null, (tx) => {
      const { id } = tx.insert("campuses", campus("Just added"));
      return tx.rows.campuses.some((item) => item.id === id);
    });
    expect(found).toBe(true);
  });

  it("refuses duplicates, missing links and deleting a record still in use", async () => {
    const { campuses, child_attendance, families, children } = await t.rows();
    const copy = { ...child_attendance[0], id: randomUUID() };
    await expect(t.store.write(null, (tx) => tx.insert("child_attendance", copy))).rejects.toMatchObject({ code: "conflict" });
    const orphan = { campusId: campuses[0].id, childId: campuses[0].id, allergies: null, medicalNotes: null, specialNeeds: null, emergencyContactName: null, emergencyContactPhone: null, doNotReleaseTo: null };
    await expect(t.store.write(null, (tx) => tx.insert("child_care_notes", orphan))).rejects.toMatchObject({ code: "invalid" });
    const inUse = families.find((family) => children.some((child) => child.familyId === family.id))!;
    await expect(t.store.write(null, (tx) => tx.remove("families", inUse.id))).rejects.toMatchObject({ code: "conflict" });
  });

  it("hands out copies, so changing a result does not change what is kept", async () => {
    (await t.rows()).campuses[0].name = "Changed";
    expect((await t.rows()).campuses[0].name).not.toBe("Changed");
  });
});

describe("the database's own check on the person and campus", () => {
  const load = (staff: Id | null, campusId: Id | null, known: Known = { children: 0 }) => callAsServer(t.db, "atrium_load", { staff, campus: campusId, known });
  const save = (actor: Actor, changes: Change[], campusId = actor.campusId) =>
    callAsServer(t.db, "atrium_save", { staff: actor.staffId, campus: campusId, known: {}, changes });
  const refused = { code: "42501" };

  it("loads only the person's campus, and nothing once their account is off", async () => {
    const worker = t.actor("worker");
    const answer = (await load(worker.staffId, worker.campusId)) as { children: { changed: { campus_id: Id }[] } };
    expect(new Set(answer.children.changed.map((item) => item.campus_id))).toEqual(new Set([worker.campusId]));
    await expect(load(worker.staffId, t.campus("Lagos").id)).rejects.toMatchObject(refused);
    await expect(load(worker.staffId, null)).rejects.toMatchObject(refused);
    await t.data.staff.setStatus(t.actor("campus_admin"), worker.staffId, "inactive");
    await expect(load(worker.staffId, worker.campusId)).rejects.toMatchObject(refused);
  });

  it("saves nothing in another campus, whatever the app's code asks for", async () => {
    const admin = t.actor("campus_admin");
    const { children, classes } = await t.rows();
    const lagos = t.campus("Lagos").id;
    const foreign = children.find((item) => item.campusId === lagos)!;
    const own = children.find((item) => item.campusId === admin.campusId)!;
    const changes: Change[] = [
      { kind: "update", table: "children", id: foreign.id, fields: { school: "x" } },
      { kind: "delete", table: "children", id: foreign.id },
      { kind: "update", table: "children", id: own.id, fields: { campus_id: lagos } },
      { kind: "insert", table: "blocks", id: own.id, fields: { id: own.id, campus_id: lagos, name: "x", position: 9 } },
      { kind: "insert", table: "announcements", id: own.id, fields: { id: own.id, title: "x" } },
      { kind: "update", table: "campuses", id: lagos, fields: { active: false } },
      { kind: "update", table: "classes", id: classes[0].id, fields: { name: "x" } },
    ];
    for (const change of changes) await expect(save(admin, [change]), JSON.stringify(change)).rejects.toMatchObject(refused);
    await expect(save(admin, [changes[0]], lagos)).rejects.toMatchObject(refused);
  });

  it("shows the old campus nothing but an id, a class and a gender for a child who moved away", async () => {
    const admin = t.actor("campus_admin");
    const { children, child_attendance } = await t.rows();
    const child = children.find((item) => item.campusId === admin.campusId && child_attendance.some((row) => row.childId === item.id))!;
    await t.data.families.transfer(t.actor("church_admin", "Ilorin"), child.familyId, t.campus("Lagos").id);
    const answer = (await load(admin.staffId, admin.campusId)) as { children: { changed: Record<string, unknown>[] } };
    const seen = answer.children.changed.find((item) => item.id === child.id)!;
    expect(seen).toMatchObject({ gender: child.gender, first_name: "", last_name: "", preferred_name: null, date_of_birth: null, home_address: null, school: null });
    expect(JSON.stringify(seen)).not.toContain(child.lastName);

    // The new campus can still delete the child for good, with the attendance the old campus holds.
    const lagos = t.actor("campus_admin", "Lagos");
    await t.data.children.deletePermanently(lagos, child.id, [child.preferredName || child.firstName, child.lastName].join(" "));
    const after = await t.rows();
    expect(after.children.some((item) => item.id === child.id)).toBe(false);
    expect(after.child_attendance.some((item) => item.childId === child.id)).toBe(false);
  });

  it("answers only to the server's own key", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const call of ["atrium_load(null, null, '{}')", "atrium_save(null, null, '{}', '[]')", "atrium_login_id('x')"]) {
        const attempt = t.db.transaction(async (tx) => {
          await tx.exec(`set local role ${role}`);
          await tx.query(`select public.${call}`);
        });
        await expect(attempt, `${role} ${call}`).rejects.toThrow(/permission denied/);
      }
    }
  });

  it("remembers the campus of whoever is asking, one request at a time", async () => {
    const list = inPlace({ children: (actor: Actor) => actor && t.store.read((rows) => rows.children.map((item) => item.campusId)) });
    const [ilorin, lagos] = await Promise.all([list.children(t.actor("worker")), list.children(t.actor("worker", "Lagos"))]);
    expect(new Set(ilorin)).toEqual(new Set([t.campus("Ilorin").id]));
    expect(new Set(lagos)).toEqual(new Set([t.campus("Lagos").id]));
  });
});
