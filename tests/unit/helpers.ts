import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { FileStorage } from "@/data/contracts";
import { createData } from "@/data/server";
import type { Mailer, PasswordEmail } from "@/data/server/email";
import { resolveActor } from "@/data/server/identity";
import { DataStore } from "@/data/server/store";
import { TABLE_NAMES, type Rows } from "@/data/server/tables";
import { notFoundError } from "@/lib/errors";
import type { Actor, Campus, Id, PostKind, Role } from "@/types";
import { databaseFor, loginsFor, restore } from "../support/postgres";
import { NOW, PREPARED } from "../support/prepared";

export { NOW };
export const TODAY = "2027-03-10";

/** One small Postgres for each test file, opened from the copy that `prepare.ts` made. */
let postgres: Promise<PGlite> | undefined;
const open = async () => PGlite.create({ loadDataDir: new Blob([new Uint8Array(await readFile(PREPARED))]) });

function createMemoryStorage(): FileStorage & { size: () => number } {
  const files = new Map<Id, Uint8Array>();
  return {
    put: async (id, bytes) => void files.set(id, bytes),
    async get(id) {
      const bytes = files.get(id);
      if (!bytes) throw notFoundError();
      return bytes;
    },
    remove: async (id) => void files.delete(id),
    size: () => files.size,
  };
}

export type TestData = Awaited<ReturnType<typeof createTestData>>;

/** Fresh made-up data for each test, in a real Postgres with the real SQL files. */
export async function createTestData() {
  let now = NOW;
  const db = await (postgres ??= open());
  await restore(db);
  const store = new DataStore(databaseFor(db), () => now);
  const storage = createMemoryStorage();
  const rows = (): Promise<Rows> => store.read((current) => Object.fromEntries(TABLE_NAMES.map((name) => [name, current[name]])) as unknown as Rows);
  const initial = await rows();

  const campus = (name: string): Campus => {
    const found = initial.campuses.find((item) => item.name.startsWith(name));
    if (!found) throw new Error(`No campus called ${name}`);
    return found;
  };

  /** The nth person with this role in a campus. */
  const actor = (role: Role, campusName: string | null = "Ilorin", index = 0): Actor => {
    const campusId = campusName ? campus(campusName).id : null;
    const staff = initial.staff_profiles.filter(
      (item) => item.role === role && (role === "church_admin" || item.campusId === campusId),
    )[index];
    const found = staff && resolveActor(initial, staff.id, { campusId });
    if (!found) throw new Error(`No ${role} in ${campusName}`);
    return found;
  };

  const classId = (position: number): Id => initial.classes.find((item) => item.position === position)!.id;
  /** The nth block of a campus, with its classes. */
  const block = (index = 0, campusName = "Ilorin"): { id: Id; classIds: Id[] } => {
    const blocks = initial.blocks.filter((item) => item.campusId === campus(campusName).id).sort((a, b) => a.position - b.position);
    const { id } = blocks[index];
    return { id, classIds: initial.campus_class_blocks.filter((item) => item.blockId === id).map((item) => item.classId) };
  };

  const mail = { state: "on" as "on" | "off" | "failing", sent: [] as PasswordEmail[] };
  const mailer: Mailer = {
    isConfigured: () => mail.state !== "off",
    async sendPasswordLink(email) {
      if (mail.state === "failing") throw new Error("Resend refused the email (500).");
      mail.sent.push(email);
    },
  };
  const data = createData(store, storage, loginsFor(db), mailer);

  /** Puts people in the row of a class, or in the first row of another kind, and returns their worker ids. */
  const schedule = async (admin: Actor, serviceId: Id, place: { classId: Id } | { kind: PostKind }, workerIds: Id[]): Promise<Id> => {
    const { rows: posts } = await data.schedules.get(admin, serviceId);
    const post = posts.find((item) => ("classId" in place ? item.classIds.includes(place.classId) : item.kind === place.kind));
    if (!post) throw new Error("No such row");
    for (const workerId of workerIds) await data.schedules.addPeople(admin, post.postId, [workerId]);
    return post.postId;
  };

  return { db, data, store, storage, mail, rows, campus, actor, classId, block, schedule, clock: { set: (time: Date) => void (now = time) } };
}

/** Everyone who runs a campus. They may do the same things, except to accounts at or above their own level. */
export const LEADERS: Role[] = ["church_admin", "campus_admin", "hod"];
export const forbidden = { code: "forbidden" };
export const notFound = { code: "not_found" };
