import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { toDatabase } from "@/data/server/columns";
import { DatabaseError, type Change, type Database } from "@/data/server/store";
import type { Logins } from "@/data/server/supabase";
import { TABLE_NAMES, type Rows } from "@/data/server/tables";

const folder = "supabase/migrations";

/** The parts that Supabase itself provides. It opens new tables and functions to these roles, so our files must close them. */
const SUPABASE_PARTS = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; grant usage on schema auth, public to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, password text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
`;

/** A small Postgres in memory with the real SQL files run on it, in order. */
export async function createPostgres(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_PARTS);
  for (const name of readdirSync(folder).sort()) await db.exec(readFileSync(`${folder}/${name}`, "utf8"));
  return db;
}

/** Calls a function as the app's server does, with the rights of the secret key and nothing more. */
export async function callAsServer(db: PGlite, name: string, args: Record<string, unknown>): Promise<unknown> {
  const names = Object.keys(args);
  const values = Object.values(args).map((value) => (typeof value === "object" && value !== null ? JSON.stringify(value) : value));
  try {
    return await db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      const list = names.map((item, index) => `${item} => $${index + 1}`).join(", ");
      return (await tx.query<{ answer: unknown }>(`select public.${name}(${list}) as answer`, values)).rows[0].answer;
    });
  } catch (error) {
    const { code, message } = error as { code?: string; message: string };
    throw new DatabaseError(code ?? "unknown", message);
  }
}

export function databaseFor(db: PGlite): Database {
  return {
    load: async ({ staffId, campusId }, known) =>
      (await callAsServer(db, "atrium_load", { staff: staffId, campus: campusId, known })) as Awaited<ReturnType<Database["load"]>>,
    save: async ({ staffId, campusId }, known, changes) =>
      ((await callAsServer(db, "atrium_save", { staff: staffId, campus: campusId, known, changes })) as { saved: boolean }).saved,
  };
}

export function loginsFor(db: PGlite): Logins {
  return {
    async check(email, password) {
      const { rows } = await db.query<{ id: string }>("select id from auth.users where email = $1 and password = $2", [email, password]);
      return rows[0]?.id ?? null;
    },
    find: async (email) => (await callAsServer(db, "atrium_login_id", { address: email })) as string | null,
    async setPassword(id, email, password) {
      const { rows } = id
        ? await db.query<{ id: string }>("update auth.users set password = $2 where id = $1 returning id", [id, password])
        : await db.query<{ id: string }>("insert into auth.users (email, password) values ($1, $2) returning id", [email, password]);
      return rows[0].id;
    },
  };
}

export const TEST_PASSWORD = "sample password";

/** Fills an empty database with made-up records, gives every account a login, and remembers it all for `restore`. */
export async function fill(db: PGlite, rows: Rows): Promise<void> {
  for (const { id, email } of rows.staff_profiles) {
    await db.query("insert into auth.users (id, email, password) values ($1, $2, $3)", [id, email, TEST_PASSWORD]);
  }
  const changes: Change[] = TABLE_NAMES.flatMap((table) =>
    rows[table].map((row) => {
      const fields = table === "staff_profiles" ? { ...row, userId: row.id } : { ...row };
      return { kind: "insert" as const, table, id: row.id, fields: toDatabase(table, fields) };
    }),
  );
  await databaseFor(db).save({ staffId: null, campusId: null }, {}, changes);
  await db.exec(`
    create schema saved;
    create table saved.logins as select * from auth.users;
    do $$ declare name text; begin
      for name in select tablename from pg_tables where schemaname = 'public' loop
        execute format('create table saved.%I as select * from public.%I', name, name);
      end loop;
    end $$;
    create table saved.mark as select nextval('private.change_number') as n;
  `);
}

/** Puts back only what a test changed. A server that keeps records in memory is told about it. */
export async function restore(db: PGlite): Promise<void> {
  await db.exec(`
    begin;
    set local session_replication_role = replica;
    delete from auth.users;
    insert into auth.users select * from saved.logins;
    do $$ declare name text; mark bigint; begin
      select n into mark from saved.mark;
      for name in select tablename from pg_tables where schemaname = 'public' loop
        execute format('insert into private.removed_records (version, table_name, record_id) select nextval(''private.change_number''), %L, t.id from public.%I as t where t.change_no > $1', name, name) using mark;
        execute format('delete from public.%I where change_no > $1', name) using mark;
        execute format('update saved.%I as s set change_no = nextval(''private.change_number'') where not exists (select 1 from public.%I as t where t.id = s.id)', name, name);
        execute format('insert into public.%I select * from saved.%I as s where not exists (select 1 from public.%I as t where t.id = s.id)', name, name, name);
      end loop;
      update saved.mark set n = nextval('private.change_number');
    end $$;
    commit;
  `);
}
