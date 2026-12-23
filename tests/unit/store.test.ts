import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MockStore } from "@/data/mock/store";
import { emptyRows } from "@/data/mock/tables";
import { createTestData } from "./helpers";

const campus = (name: string) => ({
  name,
  address: "1 Example Road",
  timezone: "Africa/Lagos",
  phoneCountryCode: "+234",
  logoText: name,
  active: true,
  setupComplete: false,
});

const folders: string[] = [];
async function fileStore() {
  const folder = await mkdtemp(path.join(tmpdir(), "atrium-test-"));
  folders.push(folder);
  const file = path.join(folder, "db.json");
  return { file, open: () => new MockStore(file, emptyRows) };
}

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true })));
});

describe("mock store", () => {
  it("keeps every change when many arrive together", async () => {
    const { file, open } = await fileStore();
    const store = open();
    await Promise.all(Array.from({ length: 25 }, (_, i) => store.write(null, (tx) => tx.insert("campuses", campus(`C${i}`)))));
    expect(JSON.parse(await readFile(file, "utf8")).campuses).toHaveLength(25);
  });

  it("survives a restart and notices a reset from another process", async () => {
    const { open } = await fileStore();
    const app = open();
    await app.write(null, (tx) => tx.insert("campuses", campus("Kept")));
    expect(await open().read((rows) => rows.campuses.length)).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await open().reset();
    expect(await app.read((rows) => rows.campuses.length)).toBe(0);
  });

  it("keeps nothing from a change that fails halfway, and carries on afterwards", async () => {
    const store = new MockStore(null, emptyRows);
    const failing = store.write(null, (tx) => {
      tx.insert("campuses", campus("Half done"));
      throw new Error("stop");
    });
    await expect(failing).rejects.toThrow("stop");
    await store.write(null, (tx) => tx.insert("campuses", campus("Next")));
    expect(await store.read((rows) => rows.campuses.map((item) => item.name))).toEqual(["Next"]);
  });

  it("refuses duplicates, missing links and deleting a record still in use", async () => {
    const { store, rows } = await createTestData();
    const { campuses, child_attendance, families } = await rows();
    const copy = { ...child_attendance[0], id: "another-id" };
    await expect(store.write(null, (tx) => tx.insert("child_attendance", copy))).rejects.toMatchObject({ code: "conflict" });
    const orphan = { campusId: campuses[0].id, childId: "missing", allergies: null, medicalNotes: null, specialNeeds: null, emergencyContactName: null, emergencyContactPhone: null, doNotReleaseTo: null };
    await expect(store.write(null, (tx) => tx.insert("child_care_notes", orphan))).rejects.toMatchObject({ code: "invalid" });
    await expect(store.write(null, (tx) => tx.remove("families", families[0].id))).rejects.toMatchObject({ code: "conflict" });
  });

  it("hands out copies, so changing a result does not change stored data", async () => {
    const { rows } = await createTestData();
    (await rows()).campuses[0].name = "Changed";
    expect((await rows()).campuses[0].name).not.toBe("Changed");
  });
});
