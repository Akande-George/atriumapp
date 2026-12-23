import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createPostgres, fill } from "./postgres";
import { buildSeed } from "./seed";
import { NOW, PREPARED } from "./prepared";

/** Runs once before the rule tests, so each test file opens a ready database and does not build its own. */
export default async function prepare() {
  const db = await createPostgres();
  await fill(db, buildSeed(NOW));
  const file = await db.dumpDataDir("none");
  await db.close();
  await mkdir(path.dirname(PREPARED), { recursive: true });
  await writeFile(PREPARED, Buffer.from(await file.arrayBuffer()));
}
