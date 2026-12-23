import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** Runs the real SQL files in a small Postgres, with stand-ins for the parts Supabase provides. */
const folder = "supabase/migrations";
const migrations = readdirSync(folder)
  .sort()
  .map((name) => readFileSync(`${folder}/${name}`, "utf8"));
const firstDetails = readFileSync("supabase/setup/first-details.sql", "utf8");
const filledIn = firstDetails.replace("CHANGE-email@example.com", "Head@example.com").replace("CHANGE Full Name", "Sample Head");

const id = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, "0")}`;
const PEOPLE = {
  head: { number: 1, role: "church_admin", campus: null },
  admin: { number: 2, role: "campus_admin", campus: "Ilorin" },
  hod: { number: 3, role: "hod", campus: "Ilorin" },
  worker: { number: 4, role: "worker", campus: "Ilorin" },
  kiosk: { number: 5, role: "kiosk", campus: "Ilorin" },
  otherAdmin: { number: 6, role: "campus_admin", campus: "Manchester" },
} as const;
type Person = keyof typeof PEOPLE;
const everyone = Object.keys(PEOPLE) as Person[];

let db: PGlite;
let campus: Record<string, string>;
let classId: string;

/** Runs SQL as someone signed in, or as a stranger, and undoes it. */
async function as(person: Person | "stranger", sql: string): Promise<Record<string, unknown>[]> {
  let rows: Record<string, unknown>[] = [];
  await db.transaction(async (tx) => {
    const sub = person === "stranger" ? "" : id(PEOPLE[person].number);
    await tx.exec(`set local role ${person === "stranger" ? "anon" : "authenticated"}; set local app.uid = '${sub}';`);
    rows = (await tx.query<Record<string, unknown>>(sql)).rows;
    await tx.rollback();
  });
  return rows;
}
const refused = (person: Person | "stranger", sql: string) =>
  expect(as(person, sql), `${person}: ${sql}`).rejects.toThrow(/permission denied|row-level security/);
/** Rows another campus owns are invisible, so changing them changes nothing. */
const changesNothing = async (person: Person, sql: string) => expect(await as(person, `${sql} returning id`), `${person}: ${sql}`).toEqual([]);

beforeAll(async () => {
  db = new PGlite();
  // Supabase can open new tables to these roles by default, so the file must close them itself.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth, public to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  for (const sql of migrations) await db.exec(sql);
  await db.exec(`insert into auth.users values ('${id(1)}', 'Head@example.com')`);
  await db.exec(filledIn);
  const { rows } = await db.query<{ id: string; name: string }>("select id, name from public.campuses");
  campus = Object.fromEntries(rows.map((row) => [row.name, row.id]));
  classId = (await db.query<{ id: string }>("select id from public.classes where position = 1")).rows[0].id;
  for (const { number, role, campus: place } of Object.values(PEOPLE).slice(1)) {
    await db.exec(`insert into auth.users values ('${id(number)}', 'p${number}@example.com');
      insert into public.staff_profiles (id, user_id, campus_id, full_name, email, role, status)
      values ('${id(number)}', '${id(number)}', '${campus[place!]}', 'Sample ${number}', 'p${number}@example.com', '${role}', 'active');`);
  }
  for (const [name, base] of [["Ilorin", 100], ["Manchester", 200]] as const) {
    const c = campus[name];
    await db.exec(`
      insert into public.blocks (id, campus_id, name, position) values ('${id(base)}', '${c}', 'Block', 1);
      insert into public.families (id, campus_id, name) values ('${id(base + 1)}', '${c}', 'Samplewood');
      insert into public.family_pins (campus_id, family_id, pin_hash) values ('${c}', '${id(base + 1)}', 'x');
      insert into public.guardians (id, campus_id, family_id, full_name, relationship, phone) values ('${id(base + 2)}', '${c}', '${id(base + 1)}', 'Sample Parent', 'Parent', '+2348000000001');
      insert into public.authorised_pickups (campus_id, family_id, full_name, relationship, phone) values ('${c}', '${id(base + 1)}', 'Sample Aunt', 'Aunt', '+2348000000101');
      insert into public.children (id, campus_id, family_id, first_name, last_name, date_of_birth, class_id, date_joined, status) values ('${id(base + 3)}', '${c}', '${id(base + 1)}', 'Testname', 'Samplewood', '2025-06-01', '${classId}', '2026-01-04', 'active');
      insert into public.child_care_notes (campus_id, child_id, allergies) values ('${c}', '${id(base + 3)}', 'Made up');
      insert into public.services (id, campus_id, date, name, start_time) values ('${id(base + 4)}', '${c}', '2026-12-20', 'First service', '08:00');
      insert into public.child_attendance (campus_id, service_id, child_id, class_id, block_id, status, is_first_timer, source) values ('${c}', '${id(base + 4)}', '${id(base + 3)}', '${classId}', '${id(base)}', 'present', false, 'register');
      insert into public.pickup_codes (id, campus_id, service_id, family_id, code, status) values ('${id(base + 5)}', '${c}', '${id(base + 4)}', '${id(base + 1)}', '1234', 'open');
      insert into public.check_ins (campus_id, service_id, child_id, family_id, pickup_code_id, signed_in_at) values ('${c}', '${id(base + 4)}', '${id(base + 3)}', '${id(base + 1)}', '${id(base + 5)}', now());
      insert into public.workers (id, campus_id, full_name, phone, role_title, date_joined, status) values ('${id(base + 6)}', '${c}', 'Sample Worker', '+2348000000201', 'Teacher', '2026-01-04', 'active');
      insert into public.service_posts (id, campus_id, service_id, kind, position) values ('${id(base + 9)}', '${c}', '${id(base + 4)}', 'class', 1);
      insert into public.service_reports (id, campus_id, service_id, prepared_by_name) values ('${id(base + 7)}', '${c}', '${id(base + 4)}', 'Sample');
      insert into public.announcements (id, campus_id, title, message, audience, publish_on, is_draft) values ('${id(base + 8)}', '${c}', 'News', 'Text', 'workers', '2026-01-01', false);
    `);
  }
}, 60_000);
afterAll(() => db.close());

describe("the SQL files", () => {
  it("lock every table", async () => {
    const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows).toEqual([]);
  });

  it("give the campuses, classes and first head admin, and can be run twice", async () => {
    await db.exec(filledIn);
    const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n;
    expect([await count("campuses"), await count("classes")]).toEqual([8, 10]);
  });

  it("say what to do when the login is missing", async () => {
    await expect(db.exec(firstDetails)).rejects.toThrow(/No login has that email yet/);
  });
});

describe("reading", () => {
  const CAMPUS_TABLES = ["families", "guardians", "authorised_pickups", "children", "services", "child_attendance", "check_ins", "workers", "blocks", "announcements"];

  it.each(CAMPUS_TABLES)("%s: staff see their own campus only, head admins see all, a kiosk sees nothing", async (table) => {
    const seen = async (person: Person) => (await as(person, `select distinct campus_id from public.${table}`)).map((row) => row.campus_id);
    for (const person of ["admin", "hod", "worker"] as const) expect(await seen(person), person).toEqual([campus.Ilorin]);
    expect(await seen("otherAdmin")).toEqual([campus.Manchester]);
    expect((await seen("head")).sort()).toEqual([campus.Ilorin, campus.Manchester].sort());
    expect(await seen("kiosk")).toEqual([]);
  });

  it("nobody can read PINs, pickup codes, care notes or counts of tries", async () => {
    for (const table of ["family_pins", "pickup_codes", "child_care_notes", "rate_limits"]) {
      for (const person of everyone) await refused(person, `select * from public.${table}`);
    }
  });

  it("someone who is not signed in can read nothing", async () => {
    const { rows } = await db.query<{ relname: string }>("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'");
    for (const { relname } of rows) await refused("stranger", `select * from public.${relname}`);
  });

  it("only head admins see the audit log, and workers see no draft report", async () => {
    expect((await as("head", "select id from public.audit_logs")).length).toBeGreaterThan(0);
    for (const person of ["admin", "hod", "worker", "kiosk"] as const) expect(await as(person, "select id from public.audit_logs")).toEqual([]);
    expect(await as("worker", "select id from public.service_reports")).toEqual([]);
    expect(await as("hod", "select id from public.service_reports")).toHaveLength(1);
  });

  it("stops at once when an account or its campus is turned off", async () => {
    for (const off of [`update public.staff_profiles set status = 'inactive' where id = '${id(4)}'`, `update public.campuses set active = false where name = 'Ilorin'`]) {
      await db.transaction(async (tx) => {
        await tx.exec(off);
        await tx.exec(`set local role authenticated; set local app.uid = '${id(4)}';`);
        expect((await tx.query("select id from public.children")).rows).toEqual([]);
        await tx.rollback();
      });
    }
  });
});

describe("changing", () => {
  it("works in the person's own campus, and never in another", async () => {
    const edit = (base: number) => `update public.children set school = 'Changed' where id = '${id(base + 3)}'`;
    for (const person of ["head", "admin", "hod"] as const) expect(await as(person, `${edit(100)} returning id`)).toHaveLength(1);
    await changesNothing("otherAdmin", edit(100));
    await changesNothing("admin", edit(200));
    await refused("admin", `insert into public.families (campus_id, name) values ('${campus.Manchester}', 'Wrong')`);
    await refused("admin", `update public.children set campus_id = '${campus.Manchester}' where id = '${id(103)}'`);
  });

  it("is not open to workers for people, services or schedules, or to kiosks for anything", async () => {
    await changesNothing("worker", `update public.children set school = 'x' where id = '${id(103)}'`);
    const pickup = `insert into public.authorised_pickups (campus_id, family_id, full_name, relationship, phone) values ('${campus.Ilorin}', '${id(101)}', 'Stranger', 'None', '+2348000000999')`;
    const service = `insert into public.services (campus_id, date, name, start_time) values ('${campus.Ilorin}', '2026-12-27', 'New', '09:00')`;
    const worker = `insert into public.workers (campus_id, full_name, phone, role_title, date_joined, status) values ('${campus.Ilorin}', 'New', '+2348000000998', 'Teacher', '2026-01-04', 'active')`;
    const duty = `insert into public.service_duties (campus_id, service_id, post_id, worker_id, position) values ('${campus.Ilorin}', '${id(104)}', '${id(109)}', '${id(106)}', 1)`;
    for (const sql of [pickup, service, worker, duty]) {
      await as("hod", sql);
      for (const person of ["worker", "kiosk"] as const) await refused(person, sql);
    }
    const report = `insert into public.class_reports (campus_id, service_id, class_id) values ('${campus.Ilorin}', '${id(104)}', '${classId}')`;
    await as("worker", report);
    await refused("kiosk", report);
  });

  it("attendance, sign-outs, closing and report numbers cannot be changed directly, even by a head admin", async () => {
    for (const person of ["head", "admin", "worker"] as const) {
      await refused(person, "update public.child_attendance set status = 'absent'");
      await refused(person, "update public.check_ins set signed_out_at = now()");
      await refused(person, "update public.services set status = 'closed'");
      await refused(person, "update public.service_reports set status = 'submitted', numbers = '{}'");
      await refused(person, "delete from public.children");
      await refused(person, "delete from public.audit_logs");
    }
  });

  it("people change only accounts below their own level, and never their own", async () => {
    const setRole = (number: number, role: string) => `update public.staff_profiles set role = '${role}' where id = '${id(number)}'`;
    expect(await as("admin", `${setRole(4, "hod")} returning id`)).toHaveLength(1);
    await refused("admin", setRole(4, "campus_admin"));
    await refused("hod", setRole(4, "hod"));
    await changesNothing("hod", setRole(2, "worker"));
    await changesNothing("admin", setRole(2, "hod"));
    await changesNothing("worker", setRole(4, "hod"));
    await refused("admin", `update public.staff_profiles set user_id = null where id = '${id(4)}'`);
  });

  it("is logged without names, with who did it, and the log and submitted reports are fixed", async () => {
    await db.transaction(async (tx) => {
      await tx.exec(`set local role authenticated; set local app.uid = '${id(2)}'; update public.children set school = 'Secretname' where id = '${id(103)}'; reset role;`);
      const { rows } = await tx.query("select actor_name, actor_role, action, entity_id, detail from public.audit_logs where action = 'child.updated'");
      expect(rows).toEqual([{ actor_name: "Sample 2", actor_role: "campus_admin", action: "child.updated", entity_id: id(103), detail: "children update" }]);
      await tx.rollback();
    });
    const fixed = (sql: string) => expect(db.transaction((tx) => tx.exec(sql))).rejects.toThrow(/cannot be changed/);
    await fixed("update public.audit_logs set detail = 'x'");
    await fixed("truncate public.audit_logs");
    await fixed(`update public.service_reports set status = 'submitted', numbers = '{}' where id = '${id(107)}'; update public.service_reports set remarks = 'x' where id = '${id(107)}';`);
  });

  it("links never cross campuses, and a family moves with its records", async () => {
    await expect(
      db.exec(`insert into public.service_duties (campus_id, service_id, post_id, worker_id, position) values ('${campus.Ilorin}', '${id(104)}', '${id(109)}', '${id(206)}', 1)`),
    ).rejects.toThrow(/foreign key/);
    await db.transaction(async (tx) => {
      await tx.exec(`update public.families set campus_id = '${campus.Manchester}' where id = '${id(101)}'`);
      const campusOf = async (table: string, where: string) => (await tx.query<{ campus_id: string }>(`select campus_id from public.${table} where ${where}`)).rows[0].campus_id;
      for (const [table, where] of [["children", `id = '${id(103)}'`], ["guardians", `id = '${id(102)}'`], ["child_care_notes", `child_id = '${id(103)}'`], ["family_pins", `family_id = '${id(101)}'`]]) {
        expect(await campusOf(table, where), table).toBe(campus.Manchester);
      }
      expect(await campusOf("child_attendance", `child_id = '${id(103)}'`)).toBe(campus.Ilorin);
      await tx.rollback();
    });
  });
});

describe("rules shared with the app", () => {
  /** Prepares records with full access, then looks as someone signed in. Everything is undone. */
  async function after(setup: string, person: Person, sql: string): Promise<Record<string, unknown>[]> {
    let rows: Record<string, unknown>[] = [];
    await db.transaction(async (tx) => {
      await tx.exec(setup);
      await tx.exec(`set local role authenticated; set local app.uid = '${id(PEOPLE[person].number)}';`);
      rows = (await tx.query<Record<string, unknown>>(sql)).rows;
      await tx.rollback();
    });
    return rows;
  }
  const change = (values: string) => `update public.announcements set ${values} where id = '${id(108)}';`;
  const list = `select id from public.announcements where id = '${id(108)}'`;
  const closed = `update public.services set status = 'closed' where id = '${id(104)}';`;
  /** Puts the sample worker in the first class, in the campus's block. */
  const withDuty = () => `
    update public.workers set staff_id = '${id(4)}' where id = '${id(106)}';
    insert into public.campus_class_blocks (campus_id, class_id, block_id) values ('${campus.Ilorin}', '${classId}', '${id(100)}');
    insert into public.service_post_classes (campus_id, service_id, post_id, class_id) values ('${campus.Ilorin}', '${id(104)}', '${id(109)}', '${classId}');
    insert into public.service_duties (campus_id, service_id, post_id, worker_id, position) values ('${campus.Ilorin}', '${id(104)}', '${id(109)}', '${id(106)}', 1);`;

  it("workers see an announcement only on its days, and leaders always do", async () => {
    for (const values of ["is_draft = true", "archived = true", "publish_on = current_date + 2", "expires_on = current_date - 2", "audience = 'parents'"]) {
      expect(await after(change(values), "worker", list), values).toEqual([]);
      expect(await after(change(values), "hod", list), values).toHaveLength(1);
    }
    expect(await after(change("expires_on = current_date + 2"), "worker", list)).toHaveLength(1);
  });

  it("an announcement for a class or block needs a duty there at an open service", async () => {
    const forClass = change(`audience = 'class', class_id = '${classId}'`);
    const forBlock = change(`audience = 'block', block_id = '${id(100)}'`);
    for (const words of [forClass, forBlock]) {
      expect(await after(words, "worker", list)).toEqual([]);
      expect(await after(words + withDuty(), "worker", list)).toHaveLength(1);
      expect(await after(words + withDuty() + closed, "worker", list)).toEqual([]);
    }
    const otherClass = change("audience = 'class', class_id = (select id from public.classes where position = 2)");
    expect(await after(otherClass + withDuty(), "worker", list)).toEqual([]);
  });

  it("church-wide announcements reach the chosen campuses only", async () => {
    const wide = change("campus_id = null");
    const manchester = `${wide} insert into public.announcement_campuses (announcement_id, campus_id) values ('${id(108)}', '${campus.Manchester}');`;
    for (const person of ["worker", "admin", "otherAdmin"] as const) expect(await after(wide, person, list), person).toHaveLength(1);
    for (const person of ["worker", "admin"] as const) expect(await after(manchester, person, list), person).toEqual([]);
    expect(await after(manchester, "otherAdmin", list)).toHaveLength(1);
    expect(await after(wide, "kiosk", list)).toEqual([]);
  });

  it("the name on a record always comes from the sign-in", async () => {
    const at = `'${campus.Ilorin}', '${id(104)}', '${classId}'`;
    await refused("worker", `insert into public.class_reports (campus_id, service_id, class_id, saved_by_name) values (${at}, 'Someone else')`);
    await refused("admin", "update public.class_reports set saved_by_name = 'Someone else'");
    await refused("admin", "update public.service_reports set prepared_by_name = 'Someone else'");
    await refused("head", "update public.overall_reports set prepared_by_name = 'Someone else'");
    const consent = (column: string, value: string) =>
      `insert into public.consents (campus_id, child_id, kind, granted, given_by, recorded_on${column}) values ('${campus.Ilorin}', '${id(103)}', 'photo', true, 'Sample Parent', '2026-12-20'${value})`;
    await refused("hod", consent(", recorded_by_name", ", 'Someone else'"));
    expect(await as("hod", `${consent("", "")} returning recorded_by_name as name`)).toEqual([{ name: "Sample 3" }]);
    const report = `insert into public.class_reports (campus_id, service_id, class_id) values (${at}) returning saved_by_name as name`;
    expect(await as("worker", report)).toEqual([{ name: "Sample 4" }]);
    const saved = `insert into public.class_reports (campus_id, service_id, class_id, saved_by_name) values (${at}, 'First writer');`;
    expect(await after(saved, "worker", "update public.class_reports set lesson = 'x' returning saved_by_name as name")).toEqual([{ name: "Sample 4" }]);
  });

  it("a closed service and its schedule stay as they were, even for a head admin", async () => {
    const changes = [
      `update public.services set name = 'x' where id = '${id(104)}' returning id`,
      `update public.service_posts set name = 'x' where service_id = '${id(104)}' returning id`,
      `delete from public.service_duties where service_id = '${id(104)}' returning id`,
    ];
    const post = `insert into public.service_posts (campus_id, service_id, kind, position) values ('${campus.Ilorin}', '${id(104)}', 'door', 2) returning id`;
    for (const person of ["head", "admin"] as const) {
      for (const sql of changes) {
        expect(await after(withDuty(), person, sql), sql).toHaveLength(1);
        expect(await after(withDuty() + closed, person, sql), sql).toEqual([]);
      }
      expect(await as(person, post)).toHaveLength(1);
      await expect(after(closed, person, post)).rejects.toThrow(/row-level security/);
    }
  });

  it("a report starts after closing, and the date is fixed once the register has started", async () => {
    const report = `insert into public.service_reports (campus_id, service_id, version) values ('${campus.Ilorin}', '${id(104)}', 2) returning prepared_by_name as name`;
    await refused("admin", report);
    expect(await after(closed, "admin", report)).toEqual([{ name: "Sample 2" }]);
    await expect(as("admin", `update public.services set date = '2026-12-21' where id = '${id(104)}'`)).rejects.toThrow(/register has been started/);
  });
});
