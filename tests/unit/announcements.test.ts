import { beforeEach, describe, expect, it } from "vitest";
import type { AnnouncementInput } from "@/data/contracts";
import type { Actor, Role } from "@/types";
import { createTestData, forbidden, notFound, TODAY, type TestData } from "./helpers";

let t: TestData;
const invalid = { code: "invalid" };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

beforeEach(async () => {
  t = await createTestData();
  await t.store.write(null, (tx) => {
    for (const row of [...tx.rows.announcements]) tx.remove("announcements", row.id);
  });
});

const input = (changes: Partial<AnnouncementInput> = {}): AnnouncementInput => ({
  title: "Test notice",
  message: "Made-up words",
  audience: "workers",
  blockId: null,
  classId: null,
  campusIds: [],
  publishOn: TODAY,
  expiresOn: null,
  pinned: false,
  isDraft: false,
  ...changes,
});
const save = (actor: Actor, changes: Partial<AnnouncementInput> = {}) => t.data.announcements.save(actor, null, input(changes));
const titles = async (actor: Actor) => (await t.data.announcements.forMe(actor)).map((item) => item.title);
const publicTitles = async (slug: string) => (await t.data.announcements.publicNotices(slug)).notices.map((item) => item.title);
const workerId = async (actor: Actor) => (await t.rows()).workers.find((item) => item.staffId === actor.staffId)!.id;

describe("who sees an announcement", () => {
  it("follows the audience: leaders see everything, a worker what is for all workers or for where they serve", async () => {
    const admin = t.actor("campus_admin");
    const [one, two] = [t.block(0), t.block(1)];
    await save(admin, { title: "Everyone" });
    await save(admin, { title: "Block one", audience: "block", blockId: one.id });
    await save(admin, { title: "Class", audience: "class", classId: one.classIds[0] });
    await save(admin, { title: "Parents", audience: "parents" });
    for (const leader of [admin, t.actor("hod"), t.actor("church_admin", "Ilorin")]) {
      expect((await titles(leader)).sort()).toEqual(["Block one", "Class", "Everyone"]);
    }
    const [first, second, third] = [0, 1, 2].map((index) => t.actor("worker", "Ilorin", index));
    const serviceId = await t.data.services.create(admin, { name: "Midweek", date: TODAY, startTime: "17:00" });
    await t.schedule(admin, serviceId, { classId: one.classIds[0] }, [await workerId(first)]);
    await t.schedule(admin, serviceId, { classId: two.classIds[0] }, [await workerId(second)]);
    expect((await titles(first)).sort()).toEqual(["Block one", "Class", "Everyone"]);
    expect(await titles(second)).toEqual(["Everyone"]);
    expect(await titles(third)).toEqual(["Everyone"]);
    expect(await titles(t.actor("campus_admin", "Lagos"))).toEqual([]);
    await expect(t.data.announcements.forMe(t.actor("kiosk"))).rejects.toMatchObject(forbidden);
  });

  it("follows the dates and the draft state", async () => {
    const admin = t.actor("campus_admin");
    await save(admin, { title: "Draft", isDraft: true });
    await save(admin, { title: "Later", publishOn: "2027-03-11" });
    await save(admin, { title: "Over", publishOn: "2027-03-01", expiresOn: "2027-03-09" });
    await save(admin, { title: "Last day", publishOn: "2027-03-01", expiresOn: TODAY });
    expect(await titles(admin)).toEqual(["Last day"]);
    const states = Object.fromEntries((await t.data.announcements.list(admin)).map((item) => [item.title, item.status]));
    expect(states).toEqual({ Draft: "draft", Later: "scheduled", Over: "expired", "Last day": "published" });
    t.clock.set(new Date("2027-03-11T08:00:00Z"));
    expect(await titles(admin)).toEqual(["Later"]);
  });

  it("remembers what each person has read, once", async () => {
    const admin = t.actor("campus_admin");
    const worker = t.actor("worker");
    const id = await save(admin);
    await Promise.all([1, 2].map(() => t.data.announcements.markRead(worker, id)));
    expect((await t.rows()).announcement_reads).toHaveLength(1);
    expect((await t.data.announcements.forMe(worker))[0].isRead).toBe(true);
    expect((await t.data.announcements.forMe(admin))[0].isRead).toBe(false);
    await expect(t.data.announcements.markRead(t.actor("worker", "Lagos"), id)).rejects.toMatchObject(notFound);
  });
});

describe("the public page", () => {
  it("shows only published announcements for parents, with no other fields", async () => {
    const admin = t.actor("campus_admin");
    await save(admin, { title: "For parents", audience: "parents" });
    await save(admin, { title: "Pinned", audience: "parents", publishOn: "2027-03-01", pinned: true });
    await save(admin, { title: "Draft", audience: "parents", isDraft: true });
    await save(admin, { title: "For workers" });
    const page = await t.data.announcements.publicNotices("ilorin");
    expect(page.notices.map((item) => item.title)).toEqual(["Pinned", "For parents"]);
    expect(Object.keys(page).sort()).toEqual(["campusName", "logoText", "notices"]);
    expect(Object.keys(page.notices[0]).sort()).toEqual(["id", "imageFileId", "message", "pinned", "publishOn", "title"]);
    expect(await publicTitles("lagos-maryland")).toEqual([]);
    await expect(t.data.announcements.publicNotices("nowhere")).rejects.toMatchObject(notFound);
  });

  it("gives out a picture only while its announcement is shown there", async () => {
    const admin = t.actor("campus_admin");
    const id = await save(admin, { audience: "parents" });
    await t.data.files.setAnnouncementImage(admin, id, PNG);
    const [notice] = (await t.data.announcements.publicNotices("ilorin")).notices;
    const fileId = notice.imageFileId!;
    await expect(t.data.announcements.publicImage("ilorin", fileId)).resolves.toMatchObject({ contentType: "image/png" });
    await expect(t.data.announcements.publicImage("lagos-maryland", fileId)).rejects.toMatchObject(notFound);
    await t.data.announcements.save(admin, id, input({ audience: "workers" }));
    await expect(t.data.announcements.publicImage("ilorin", fileId)).rejects.toMatchObject(notFound);
  });
});

describe("a picture for workers", () => {
  it("opens only for people who can read the announcement", async () => {
    const admin = t.actor("campus_admin");
    const [onDuty, offDuty] = [t.actor("worker"), t.actor("worker", "Ilorin", 1)];
    const serviceId = await t.data.services.create(admin, { name: "Midweek", date: TODAY, startTime: "17:00" });
    await t.schedule(admin, serviceId, { classId: t.classId(2) }, [await workerId(onDuty)]);
    const isFor = { audience: "class", classId: t.classId(2) } as const;
    const id = await save(admin, isFor);
    await t.data.files.setAnnouncementImage(admin, id, PNG);
    const fileId = (await t.data.announcements.get(admin, id)).imageFileId!;
    await expect(t.data.files.open(onDuty, fileId)).resolves.toMatchObject({ contentType: "image/png" });
    for (const actor of [offDuty, t.actor("campus_admin", "Lagos"), t.actor("kiosk")]) {
      await expect(t.data.files.open(actor, fileId)).rejects.toMatchObject(notFound);
    }
    for (const changes of [{ isDraft: true }, { publishOn: "2027-03-11" }, { publishOn: "2027-03-01", expiresOn: "2027-03-09" }]) {
      await t.data.announcements.save(admin, id, input({ ...isFor, ...changes }));
      await expect(t.data.files.open(onDuty, fileId)).rejects.toMatchObject(notFound);
      await expect(t.data.files.open(admin, fileId)).resolves.toBeTruthy();
    }
    await t.data.announcements.archive(admin, id);
    await expect(t.data.files.open(admin, fileId)).rejects.toMatchObject(notFound);
  });
});

describe("who can write one", () => {
  it("is leaders only, in their own campus", async () => {
    for (const role of ["worker", "kiosk"] as Role[]) {
      await expect(save(t.actor(role))).rejects.toMatchObject(forbidden);
      await expect(t.data.announcements.list(t.actor(role))).rejects.toMatchObject(forbidden);
    }
    const id = await save(t.actor("campus_admin"));
    const lagos = t.actor("campus_admin", "Lagos");
    await expect(t.data.announcements.get(lagos, id)).rejects.toMatchObject(notFound);
    await expect(t.data.announcements.save(lagos, id, input())).rejects.toMatchObject(notFound);
    await expect(t.data.announcements.archive(lagos, id)).rejects.toMatchObject(notFound);
    await expect(t.data.files.setAnnouncementImage(lagos, id, PNG)).rejects.toMatchObject(notFound);
    const lagosBlock = (await t.rows()).blocks.find((block) => block.campusId === lagos.campusId)!;
    await expect(save(t.actor("campus_admin"), { audience: "block", blockId: lagosBlock.id })).rejects.toMatchObject(invalid);
  });

  it("lets the HOD write for any block or class, and change what an admin wrote", async () => {
    const hod = t.actor("hod");
    await save(hod, { audience: "block", blockId: t.block(1).id });
    await save(hod, { audience: "class", classId: t.block(0).classIds[0] });
    const id = await save(t.actor("campus_admin"));
    await expect(t.data.announcements.save(hod, id, input({ title: "Changed" }))).resolves.toBeTruthy();
    await expect(t.data.announcements.archive(hod, id)).resolves.toBeUndefined();
    expect(await t.data.announcements.list(hod)).toHaveLength(2);
  });

  it("lets only head admins write for several campuses", async () => {
    const church = t.actor("church_admin", null);
    const lagos = t.campus("Lagos").id;
    const some = await save(church, { title: "Some", audience: "parents", campusIds: [lagos] });
    await save(church, { title: "All", audience: "parents" });
    expect(await publicTitles("lagos-maryland")).toHaveLength(2);
    expect(await publicTitles("ilorin")).toEqual(["All"]);
    const admin = t.actor("campus_admin", "Lagos");
    expect((await t.data.announcements.list(admin)).every((item) => !item.canEdit)).toBe(true);
    await expect(t.data.announcements.save(admin, some, input())).rejects.toMatchObject(notFound);
    await expect(save(church, { audience: "block", blockId: t.block().id })).rejects.toMatchObject(invalid);
    // A campus admin cannot reach other campuses by sending their ids.
    await save(admin, { title: "Lagos only", audience: "parents", campusIds: [t.campus("Ilorin").id] });
    expect(await publicTitles("ilorin")).toEqual(["All"]);
  });
});
