import "server-only";
import { randomUUID } from "node:crypto";
import { AppError, forbiddenError, notFoundError } from "@/lib/errors";
import type { Id, RecordBase } from "@/types";
import { currentPlace, type Place } from "./place";
import { fromDatabase, toDatabase } from "./columns";
import type { Rows, TableName, Tables } from "./tables";

type NewRow<Name extends TableName> = Omit<Tables[Name], keyof RecordBase> & Partial<RecordBase>;
type Fields = Record<string, unknown>;
export type Change = { kind: "insert" | "update" | "delete"; table: TableName; id: Id; fields?: Fields };
/** For each table, the number of the last change we have. */
export type Known = Partial<Record<TableName, number>>;
type Answer = { changed: Fields[]; gone: Id[]; last: number };

/** The two database functions in `supabase/migrations`. They check the person and the campus again. */
export type Database = {
  load(place: Place, known: Known): Promise<Partial<Record<TableName, Answer>>>;
  /** False when something we relied on has changed since we looked. Nothing is saved then. */
  save(place: Place, known: Known, changes: Change[]): Promise<boolean>;
};

/** An error the database gave, with its own code. */
export class DatabaseError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DatabaseError";
  }
}

/** One change to the data. It is worked out on a copy, then saved in one step. */
export class Transaction {
  readonly changes: Change[] = [];

  constructor(
    readonly rows: Rows,
    private readonly actorId: Id | null,
    readonly now: Date = new Date(),
    private readonly isLoaded: (table: TableName) => boolean = () => true,
  ) {}

  find<Name extends TableName>(table: Name, id: Id): Tables[Name] {
    const row = this.rows[table].find((item) => item.id === id);
    if (!row) throw notFoundError();
    return row as Tables[Name];
  }

  insert<Name extends TableName>(table: Name, values: NewRow<Name>): Tables[Name] {
    const stamp = this.now.toISOString();
    const row = { id: randomUUID(), createdAt: stamp, updatedAt: stamp, createdBy: this.actorId, ...values } as unknown as Tables[Name];
    // Adding to a table nobody has looked at, such as the audit log, does not need its other rows.
    if (this.isLoaded(table)) (this.rows[table] as Tables[Name][]).push(row);
    this.changes.push({ kind: "insert", table, id: row.id, fields: { ...row } });
    return row;
  }

  update<Name extends TableName>(table: Name, id: Id, changes: Partial<Omit<Tables[Name], keyof RecordBase>>): Tables[Name] {
    const row = this.find(table, id);
    const fields = { ...changes, updatedAt: this.now.toISOString() };
    const added = this.changes.find((item) => item.kind === "insert" && item.id === id);
    if (added) Object.assign(added.fields!, fields);
    else this.changes.push({ kind: "update", table, id, fields });
    return Object.assign(row, fields);
  }

  remove(table: TableName, id: Id): void {
    this.find(table, id);
    const rows = this.rows[table] as RecordBase[];
    rows.splice(rows.findIndex((row) => row.id === id), 1);
    this.changes.push({ kind: "delete", table, id });
  }
}

type Row = Tables[TableName];
type TableState = { version: number; entries: Map<Id, { entry: number; row: Row }>; rows: Row[] };
const EMPTY: TableState = { version: 0, entries: new Map(), rows: [] };

/** Never changes the old state, so a request that is still reading it is not disturbed. */
function merge(table: TableName, state: TableState, { changed, gone, last: version }: Answer): TableState {
  if (version === state.version) return state;
  const entries = new Map(state.entries);
  for (const id of gone) entries.delete(id);
  for (const item of changed) {
    entries.set(item.id as Id, { entry: item.entry_no as number, row: fromDatabase(table, item) as unknown as Row });
  }
  // In the order they were added.
  const rows = [...entries.values()].sort((a, b) => a.entry - b.entry).map((item) => item.row);
  return { version, entries, rows };
}

/** Thrown when the code looks at a table that is not loaded yet. We then load it and start again. */
class NotLoaded extends Error {
  constructor(readonly table: TableName) {
    super("Table not loaded");
  }
}

/** Small tables that most pages need, fetched together the first time. */
const USUAL: TableName[] = ["campuses", "blocks", "classes", "campus_class_blocks", "services", "service_posts", "service_duties", "workers"];
/** Which tables each piece of code looked at before, so next time they are all fetched at once. */
const wantedBefore = new Map<string, Set<TableName>>();
/** Not kept in memory between requests. */
const NEVER_KEPT = new Set<TableName>(["child_care_notes"]);
const MAX_TRIES = 12;

function explain(error: unknown): unknown {
  if (!(error instanceof DatabaseError)) return error;
  if (error.code === "23505") return new AppError("conflict", "That record already exists.");
  if (error.code === "23503") {
    return error.message.includes("update or delete")
      ? new AppError("conflict", "Other records still use this one.")
      : new AppError("invalid", "A linked record is missing.");
  }
  if (["23502", "23514", "23P01", "22P02"].includes(error.code)) return new AppError("invalid", "Check the details and try again.");
  if (error.code === "42501") return forbiddenError();
  return error;
}

/**
 * The repositories work on plain lists of records. This keeps those lists in step with the database:
 * every request first asks for what has changed, so an answer is never old, and only changes are sent.
 */
export class DataStore {
  private readonly kept = new Map<string, Map<TableName, TableState>>();
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly database: Database,
    /** Tests fix the time, so "today" is always the same. */
    readonly now: () => Date = () => new Date(),
  ) {}

  /** Returns copies, so callers cannot change what is kept. */
  async read<Result>(select: (rows: Rows) => Result): Promise<Result> {
    const { result } = await this.look(currentPlace(), select, (states) => {
      const rows = this.rowsOf(states, (state) => state.rows);
      return structuredClone(select(rows));
    });
    return result;
  }

  /**
   * Works out the change, then saves all of it or none. If someone else changed the same tables in the meantime,
   * it is worked out again from the new records, so `change` must not do anything outside the transaction.
   */
  async write<Result>(actorId: Id | null, change: (tx: Transaction) => Result): Promise<Result> {
    const place = currentPlace();
    const key = place.campusId ?? "all";
    const run = (this.queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(() => this.save(place, actorId, change));
    this.queues.set(key, run);
    return run;
  }

  private async save<Result>(place: Place, actorId: Id | null, change: (tx: Transaction) => Result): Promise<Result> {
    for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
      const { result, states, used } = await this.look(place, change, (loaded) => {
        const drafts = new Map<TableName, Row[]>();
        const looked = new Set<TableName>();
        const rows = this.rowsOf(loaded, (state, table) => {
          looked.add(table);
          // With what this change has already added.
          if (!drafts.has(table)) drafts.set(table, [...structuredClone(state.rows), ...added(table)]);
          return drafts.get(table)!;
        });
        const tx: Transaction = new Transaction(rows, actorId, this.now(), (table) => looked.has(table));
        const added = (table: TableName) =>
          tx.changes.filter((item) => item.kind === "insert" && item.table === table).map((item) => ({ ...item.fields }) as unknown as Row);
        const value = structuredClone(change(tx));
        return { value, changes: tx.changes, looked };
      }).then(({ result: { value, changes, looked }, states: loaded }) => ({ result: { value, changes }, states: loaded, used: looked }));
      if (result.changes.length === 0) return result.value;
      const known: Known = Object.fromEntries([...used].map((table) => [table, states.get(table)!.version]));
      const changes = result.changes.map((item) => ({ ...item, fields: item.fields && toDatabase(item.table, item.fields) }));
      const saved = await this.database.save(place, known, changes).catch((error: unknown) => {
        throw explain(error);
      });
      if (saved) return result.value;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 40 * attempt));
    }
    throw new AppError("conflict", "Many people are saving at once. Try again.");
  }

  private rowsOf(states: Map<TableName, TableState>, pick: (state: TableState, table: TableName) => Row[]): Rows {
    return new Proxy({} as Rows, {
      get(_, name) {
        const table = name as TableName;
        const state = states.get(table);
        if (!state) throw new NotLoaded(table);
        return pick(state, table);
      },
    });
  }

  /** Runs the code, loading tables as it asks for them. All tables come from one moment. */
  private async look<Result>(place: Place, code: (...args: never[]) => unknown, run: (states: Map<TableName, TableState>) => Result) {
    const name = code.toString();
    const wanted = wantedBefore.get(name) ?? new Set<TableName>();
    wantedBefore.set(name, wanted);
    let states = wanted.size > 0 ? await this.sync(place, wanted) : new Map<TableName, TableState>();
    for (;;) {
      try {
        return { result: run(states), states };
      } catch (error) {
        if (!(error instanceof NotLoaded)) throw error;
        if (USUAL.includes(error.table) && !wanted.has(error.table)) for (const table of USUAL) wanted.add(table);
        wanted.add(error.table);
        states = await this.sync(place, wanted);
      }
    }
  }

  private async sync(place: Place, tables: Iterable<TableName>): Promise<Map<TableName, TableState>> {
    const key = place.campusId ?? "all";
    const kept = this.kept.get(key) ?? new Map<TableName, TableState>();
    this.kept.set(key, kept);
    const before = new Map([...tables].map((table) => [table, kept.get(table) ?? EMPTY]));
    const known: Known = Object.fromEntries([...before].map(([table, state]) => [table, state.version]));
    const answers = await this.database.load(place, known).catch((error: unknown) => {
      throw explain(error);
    });
    return new Map(
      [...before].map(([table, state]) => {
        const next = merge(table, state, answers[table]!);
        // Another request may have come back first with something newer.
        if (!NEVER_KEPT.has(table) && next.version > (kept.get(table)?.version ?? 0)) kept.set(table, next);
        return [table, next];
      }),
    );
  }
}
