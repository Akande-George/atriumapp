import { beforeEach, describe, expect, it } from "vitest";
import type { LessonInput, SeriesInput } from "@/data/contracts";
import type { Actor, Id, Role } from "@/types";
import { createTestData, forbidden, notFound, type TestData } from "./helpers";

let t: TestData;
let classIds: Id[];
const conflict = { code: "conflict" };
const invalid = { code: "invalid" };
const PDF = new TextEncoder().encode("%PDF-1.7 made-up file");

beforeEach(async () => {
  t = await createTestData();
  classIds = (await t.data.classes.list()).map((item) => item.id);
});

const input = (changes: Partial<SeriesInput> = {}): SeriesInput => ({
  title: "Test series",
  season: null,
  theme: null,
  description: null,
  startDate: "2027-03-07",
  endDate: "2027-03-28",
  classIds,
  ...changes,
});
const lesson = (date: string, changes: Partial<LessonInput> = {}) => ({
  topic: `Lesson ${date}`,
  biblePassage: null,
  memoryVerse: null,
  aim: null,
  activity: null,
  materials: null,
  classId: null,
  date,
  ...changes,
});
/** Four Sundays, starting on 7 March. */
async function plan(actor: Actor, changes: Partial<SeriesInput> = {}) {
  const seriesId = await t.data.series.create(actor, input(changes));
  const ids: Id[] = [];
  for (const date of ["2027-03-07", "2027-03-14", "2027-03-21", "2027-03-28"]) ids.push(await t.data.lessons.create(actor, seriesId, lesson(date)));
  return { seriesId, ids };
}
const dates = async (actor: Actor, seriesId: Id) => (await t.data.series.get(actor, seriesId)).lessons.map((item) => item.date.slice(5));

describe("a shared series", () => {
  it("is seen by every campus, and each keeps its own dates, teacher and status", async () => {
    const { seriesId, ids } = await plan(t.actor("church_admin", null));
    const [ilorin, lagos] = [t.actor("campus_admin"), t.actor("campus_admin", "Lagos")];
    const [worker] = await t.data.workers.list(ilorin);
    await t.data.lessons.setTeacher(ilorin, ids[0], worker.id);
    await t.data.lessons.setTaught(ilorin, ids[0], true);
    expect(await t.data.lessons.move(ilorin, ids[1], "2027-03-21", true)).toBe(3);

    expect(await dates(ilorin, seriesId)).toEqual(["03-07", "03-21", "03-28", "04-04"]);
    expect(await dates(lagos, seriesId)).toEqual(["03-07", "03-14", "03-21", "03-28"]);
    expect(await t.data.lessons.get(ilorin, ids[0])).toMatchObject({ status: "taught", teacherName: worker.fullName });
    expect(await t.data.lessons.get(ilorin, ids[1])).toMatchObject({ status: "moved" });
    expect(await t.data.lessons.get(lagos, ids[0])).toMatchObject({ status: "planned", teacherName: null, canEdit: false, canSchedule: true });
  });

  it("can be changed only by a church admin", async () => {
    const { seriesId, ids } = await plan(t.actor("church_admin", null));
    const admin = t.actor("campus_admin");
    await expect(t.data.series.update(admin, seriesId, input())).rejects.toMatchObject(forbidden);
    await expect(t.data.series.archive(admin, seriesId)).rejects.toMatchObject(forbidden);
    await expect(t.data.lessons.update(admin, ids[0], lesson("2027-03-07"))).rejects.toMatchObject(forbidden);
    await expect(t.data.lessons.create(admin, seriesId, lesson("2027-03-07"))).rejects.toMatchObject(forbidden);
    await expect(t.data.files.addLessonFile(admin, ids[0], "notes.pdf", PDF)).rejects.toMatchObject(forbidden);
    await expect(t.data.series.share(admin, seriesId)).rejects.toMatchObject(forbidden);
  });

  it("can start as one campus's series, which keeps its own plan", async () => {
    const admin = t.actor("campus_admin");
    const { seriesId, ids } = await plan(admin);
    await t.data.lessons.move(admin, ids[3], "2027-03-29", false);
    const lagos = t.actor("campus_admin", "Lagos");
    await expect(t.data.series.get(lagos, seriesId)).rejects.toMatchObject(notFound);
    await t.data.series.share(t.actor("church_admin", "Ilorin"), seriesId);
    expect(await dates(lagos, seriesId)).toEqual(["03-07", "03-14", "03-21", "03-28"]);
    expect(await dates(admin, seriesId)).toEqual(["03-07", "03-14", "03-21", "03-29"]);
  });
});

describe("a campus's own series", () => {
  it("cannot be read or changed from another campus", async () => {
    const { seriesId, ids } = await plan(t.actor("campus_admin"));
    const lagos = t.actor("campus_admin", "Lagos");
    const attempts = [
      t.data.series.get(lagos, seriesId),
      t.data.series.update(lagos, seriesId, input()),
      t.data.series.duplicate(lagos, seriesId, { title: "Copy", startDate: "2027-04-04" }),
      t.data.series.archive(lagos, seriesId),
      t.data.lessons.get(lagos, ids[0]),
      t.data.lessons.move(lagos, ids[0], "2027-03-08", false),
      t.data.lessons.setTaught(lagos, ids[0], true),
      t.data.files.addLessonFile(lagos, ids[0], "notes.pdf", PDF),
    ];
    for (const attempt of attempts) await expect(attempt).rejects.toMatchObject(notFound);
    const [lagosWorker] = await t.data.workers.list(lagos);
    await expect(t.data.lessons.setTeacher(t.actor("campus_admin"), ids[0], lagosWorker.id)).rejects.toMatchObject(invalid);
  });

  it("is read-only for every worker, whatever their class, and closed to the kiosk", async () => {
    const teacher = t.actor("teacher");
    const { seriesId, ids } = await plan(t.actor("campus_admin"));
    const other = await t.data.series.create(t.actor("campus_admin"), input({ classIds: classIds.filter((id) => !teacher.classIds.includes(id)) }));
    await expect(t.data.series.get(teacher, seriesId)).resolves.toMatchObject({ canEdit: false });
    // Nobody belongs to a class, so a worker can prepare any lesson.
    await expect(t.data.series.get(teacher, other)).resolves.toMatchObject({ canEdit: false });
    await expect(t.data.series.create(teacher, input())).rejects.toMatchObject(forbidden);
    await expect(t.data.lessons.setTaught(teacher, ids[0], true)).rejects.toMatchObject(forbidden);
    for (const role of ["worker", "desk"] as Role[]) {
      await expect(t.data.lessons.list(t.actor(role), "2027-03-01", "2027-03-31")).resolves.not.toEqual([]);
      await expect(t.data.series.create(t.actor(role), input())).rejects.toMatchObject(forbidden);
    }
    await expect(t.data.lessons.list(t.actor("kiosk"), "2027-03-01", "2027-03-31")).rejects.toMatchObject(forbidden);
  });

  it("limits a coordinator to classes in their own blocks", async () => {
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    await expect(t.data.series.create(one, input())).rejects.toMatchObject(invalid);
    const { seriesId } = await plan(one, { classIds: one.classIds });
    await expect(t.data.series.get(two, seriesId)).rejects.toMatchObject(notFound);
    const whole = await plan(t.actor("campus_admin"));
    await expect(t.data.series.update(one, whole.seriesId, input({ classIds: one.classIds }))).rejects.toMatchObject(forbidden);
  });
});

describe("lessons", () => {
  it("can differ by class in the same week: a coordinator sees their own blocks, a worker sees every class", async () => {
    const admin = t.actor("campus_admin");
    const [one, two] = [t.actor("coordinator", "Ilorin", 0), t.actor("coordinator", "Ilorin", 1)];
    const seriesId = await t.data.series.create(admin, input());
    await t.data.lessons.create(admin, seriesId, lesson("2027-03-14", { topic: "Mine", classId: one.classIds[0] }));
    const hidden = await t.data.lessons.create(admin, seriesId, lesson("2027-03-14", { topic: "Theirs", classId: two.classIds[0] }));
    const topics = async (actor: Actor) =>
      (await t.data.lessons.list(actor, "2027-03-14", "2027-03-14")).filter((item) => item.seriesId === seriesId).map((item) => item.topic);
    expect(await topics(one)).toEqual(["Mine"]);
    expect((await topics(t.actor("worker"))).sort()).toEqual(["Mine", "Theirs"]);
    await expect(t.data.lessons.get(one, hidden)).rejects.toMatchObject(notFound);
  });

  it("moves only the same class's later lessons, and never taught ones", async () => {
    const admin = t.actor("campus_admin");
    const seriesId = await t.data.series.create(admin, input());
    const [a, b] = classIds;
    const first = await t.data.lessons.create(admin, seriesId, lesson("2027-03-01", { classId: a }));
    const taught = await t.data.lessons.create(admin, seriesId, lesson("2027-03-08", { classId: a }));
    await t.data.lessons.create(admin, seriesId, lesson("2027-03-15", { classId: a }));
    await t.data.lessons.create(admin, seriesId, lesson("2027-03-16", { classId: b }));
    await t.data.lessons.setTaught(admin, taught, true);
    expect(await t.data.lessons.move(admin, first, "2027-03-03", true)).toBe(2);
    expect(await dates(admin, seriesId)).toEqual(["03-03", "03-08", "03-16", "03-17"]);
    await expect(t.data.lessons.move(admin, taught, "2027-03-09", false)).rejects.toMatchObject(conflict);
  });

  it("cannot be marked taught before its day", async () => {
    const admin = t.actor("campus_admin");
    const { ids } = await plan(admin);
    await expect(t.data.lessons.setTaught(admin, ids[1], true)).rejects.toMatchObject(invalid);
  });
});

describe("dates that are too far away", () => {
  it("are refused, and nothing is changed", async () => {
    const admin = t.actor("campus_admin");
    const { seriesId, ids } = await plan(admin);
    await expect(t.data.lessons.move(admin, ids[0], "2099-12-20", true)).rejects.toMatchObject(invalid);
    await expect(t.data.series.duplicate(admin, seriesId, { title: "Far", startDate: "2099-12-20" })).rejects.toMatchObject(invalid);
    expect(await dates(admin, seriesId)).toEqual(["03-07", "03-14", "03-21", "03-28"]);
  });
});

describe("a duplicate", () => {
  it("copies lessons and files with new dates, and nothing taught", async () => {
    const admin = t.actor("campus_admin");
    const { seriesId, ids } = await plan(admin);
    await t.data.files.addLessonFile(admin, ids[0], "notes.pdf", PDF);
    await t.data.lessons.setTaught(admin, ids[0], true);
    const copyId = await t.data.series.duplicate(admin, seriesId, { title: "Again", startDate: "2027-06-06" });
    expect(await dates(admin, copyId)).toEqual(["06-06", "06-13", "06-20", "06-27"]);
    const [first] = (await t.data.series.get(admin, copyId)).lessons;
    const copied = await t.data.lessons.get(admin, first.id);
    expect(copied).toMatchObject({ status: "planned", files: [{ name: "notes.pdf" }] });

    // Removing the file from one lesson leaves it in the other.
    const fileId = copied.files[0].id;
    await t.data.files.removeLessonFile(admin, ids[0], fileId);
    await expect(t.data.files.open(admin, fileId)).resolves.toMatchObject({ contentType: "application/pdf", name: "notes.pdf" });
    await t.data.files.removeLessonFile(admin, first.id, fileId);
    await expect(t.data.files.open(admin, fileId)).rejects.toMatchObject(notFound);
    await expect(t.storage.get(fileId)).rejects.toBeTruthy();
  });
});

describe("lesson files", () => {
  it("open only for people who can see the lesson", async () => {
    const admin = t.actor("campus_admin");
    const teacher = t.actor("teacher");
    const { ids } = await plan(admin, { classIds: teacher.classIds });
    await t.data.files.addLessonFile(admin, ids[0], "notes.pdf", PDF);
    const [{ id }] = (await t.data.lessons.get(admin, ids[0])).files;
    await expect(t.data.files.open(teacher, id)).resolves.toBeTruthy();
    for (const actor of [t.actor("campus_admin", "Lagos"), t.actor("kiosk")]) {
      await expect(t.data.files.open(actor, id)).rejects.toMatchObject(notFound);
    }
  });

  it("are checked by what is inside, not by name, and by size", async () => {
    const admin = t.actor("campus_admin");
    const { ids } = await plan(admin);
    const web = new TextEncoder().encode("<script>alert(1)</script>");
    await expect(t.data.files.addLessonFile(admin, ids[0], "notes.pdf", web)).rejects.toMatchObject(invalid);
    // A picture must not be handed out later under another kind of name.
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
    await expect(t.data.files.addLessonFile(admin, ids[0], "picture.html", png)).rejects.toMatchObject(invalid);
    await expect(t.data.files.addLessonFile(admin, ids[0], "picture.png", png)).resolves.toBeUndefined();
    const large = new Uint8Array(4_000_001);
    large.set(PDF);
    await expect(t.data.files.addLessonFile(admin, ids[0], "notes.pdf", large)).rejects.toMatchObject(invalid);
  });
});
