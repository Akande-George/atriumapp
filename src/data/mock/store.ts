import "server-only";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError, notFoundError } from "@/lib/errors";
import type { Id, RecordBase } from "@/types";
import { RULES, TABLE_NAMES, type Rows, type TableName, type Tables } from "./tables";
import { upgradeSaved } from "./upgrade";

type NewRow<Name extends TableName> = Omit<Tables[Name], keyof RecordBase> & Partial<RecordBase>;

/** One change to the data. Rules are checked on every write, as a database would. */
export class Transaction {
  constructor(
    readonly rows: Rows,
    private readonly actorId: Id | null,
    readonly now: Date = new Date(),
  ) {}

  find<Name extends TableName>(table: Name, id: Id): Tables[Name] {
    const row = this.rows[table].find((item) => item.id === id);
    if (!row) throw notFoundError();
    return row as Tables[Name];
  }

  insert<Name extends TableName>(table: Name, values: NewRow<Name>): Tables[Name] {
    const stamp = this.now.toISOString();
    const row = {
      id: randomUUID(),
      createdAt: stamp,
      updatedAt: stamp,
      createdBy: this.actorId,
      ...values,
    } as unknown as Tables[Name];
    this.check(table, row);
    (this.rows[table] as Tables[Name][]).push(row);
    return row;
  }

  update<Name extends TableName>(
    table: Name,
    id: Id,
    changes: Partial<Omit<Tables[Name], keyof RecordBase>>,
  ): Tables[Name] {
    const row = this.find(table, id);
    const next = { ...row, ...changes, updatedAt: this.now.toISOString() } as Tables[Name];
    this.check(table, next);
    return Object.assign(row, next);
  }

  /** Refuses to delete a row that other rows still point at. */
  remove(table: TableName, id: Id): void {
    this.find(table, id);
    for (const other of TABLE_NAMES) {
      const links = (RULES[other].links ?? {}) as Record<string, TableName>;
      const columns = Object.keys(links).filter((column) => links[column] === table);
      const inUse = (this.rows[other] as unknown as Record<string, unknown>[]).some((row) =>
        columns.some((column) => row[column] === id),
      );
      if (inUse) throw new AppError("conflict", "Other records still use this one.");
    }
    const rows = this.rows[table] as RecordBase[];
    rows.splice(rows.findIndex((row) => row.id === id), 1);
  }

  private check(table: TableName, candidate: RecordBase): void {
    const row = candidate as unknown as Record<string, unknown>;
    const rule = RULES[table] as { unique?: string[][]; links?: Record<string, TableName> };
    for (const [column, target] of Object.entries(rule.links ?? {})) {
      const value = row[column];
      if (value === null) continue;
      if (!(this.rows[target] as RecordBase[]).some((item) => item.id === value)) {
        throw new AppError("invalid", "A linked record is missing.");
      }
    }
    for (const columns of rule.unique ?? []) {
      const clash = (this.rows[table] as unknown as Record<string, unknown>[]).some(
        (item) => item.id !== row.id && columns.every((column) => item[column] === row[column]),
      );
      if (clash) throw new AppError("conflict", "That record already exists.");
    }
  }
}

export class MockStore {
  private loaded: Promise<Rows> | null = null;
  private savedAt = 0;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    /** Null keeps everything in memory, which the unit tests use. */
    private readonly file: string | null,
    private readonly seed: () => Rows | Promise<Rows>,
    /** Tests fix the time, so "today" is always the same. */
    readonly now: () => Date = () => new Date(),
  ) {}

  /** Returns copies, so callers cannot change stored data by accident. */
  async read<Result>(select: (rows: Rows) => Result): Promise<Result> {
    await this.queue.catch(() => undefined);
    return structuredClone(select(await this.load()));
  }

  /** Changes run one at a time. If anything throws, none of the change is kept. */
  async write<Result>(actorId: Id | null, change: (tx: Transaction) => Result | Promise<Result>): Promise<Result> {
    const run = this.queue
      .catch(() => undefined)
      .then(async () => {
        const draft = structuredClone(await this.load());
        const result = await change(new Transaction(draft, actorId, this.now()));
        await this.save(draft);
        this.loaded = Promise.resolve(draft);
        return structuredClone(result);
      });
    this.queue = run;
    return run;
  }

  async reset(): Promise<void> {
    const fresh = await this.seed();
    await this.save(fresh);
    this.loaded = Promise.resolve(fresh);
  }

  /** Requests that arrive together share one load, so the starting data is created only once. */
  private async load(): Promise<Rows> {
    // `npm run mock:reset` replaces the file while the app is running, so pick that up.
    if (this.loaded && this.file) {
      await this.loaded.catch(() => undefined);
      if ((await this.modifiedAt()) !== this.savedAt) this.loaded = null;
    }
    this.loaded ??= this.open().catch((error: unknown) => {
      this.loaded = null;
      throw error;
    });
    return this.loaded;
  }

  private async modifiedAt(): Promise<number> {
    if (!this.file || !existsSync(this.file)) return 0;
    return (await stat(this.file)).mtimeMs;
  }

  private async open(): Promise<Rows> {
    if (this.file && existsSync(this.file)) {
      this.savedAt = await this.modifiedAt();
      const saved = JSON.parse(await readFile(this.file, "utf8")) as Partial<Rows>;
      return upgradeSaved(saved);
    }
    const fresh = await this.seed();
    await this.save(fresh);
    return fresh;
  }

  /** Writes beside the real file and swaps it in, so a crash cannot leave half a file. */
  private async save(rows: Rows): Promise<void> {
    if (!this.file) return;
    await mkdir(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, JSON.stringify(rows), { mode: 0o600 });
    await rename(temporary, this.file);
    this.savedAt = await this.modifiedAt();
  }
}
