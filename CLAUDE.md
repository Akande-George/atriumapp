@AGENTS.md

# Atrium

Children's church app for Citizens of Light Church. One app, many campuses. Read `memory.md` before starting: it holds decisions, assumptions and what comes next.

## Commands

- `npm run dev`: run locally
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (needs a build first)

All of these must pass before a phase ends. Never skip, delete or weaken a test to get there.

## Rules

- Next.js here is newer than most training data. Read `node_modules/next/dist/docs/` before using an API.
- Server Components by default. Changes go through Server Actions that validate with Zod and check permission every time.
- Pages and server actions use repositories from `@/data`. Components never import data. ESLint enforces this.
- `src/data/server` holds the repositories. A `store.write` callback can run more than once, so it must do nothing outside its transaction.
- Take the campus from the session, never from the browser. A head admin's chosen campus is checked on the server. Only the public pages (`/notices`, `/register`, `/class-report`, `/worker-details`) take it from the address.
- A record in another campus is "not found", so its existence is not revealed.
- Atomic imports only go downward: ui, atoms, molecules, organisms, templates, then route files in `src/app`.
- One component per file, PascalCase, typed props. Look for an existing component first.
- Roles: head admin (`church_admin`, all campuses), campus admin, HOD of Atrium (`hod`), worker, kiosk. Only `src/lib/permissions.ts` says what each may do.
- Workers see everything in their campus. They cannot open or close services, change the schedule, add people or make announcements.
- Nobody belongs to a class. The schedule says who serves where; it gives no extra access.
- Class reports may name children, for people who work in that campus only. All other reports hold numbers only.
- Never assume one service a day. Some campuses hold several on a Sunday.
- Never assume two blocks, or the names "Atrium 1" and "Atrium 2".
- Never put children's names, phone numbers or PINs in URLs, logs or analytics.
- Made-up data only in tests. The app itself holds none: no demo accounts, seed or sample records in `src`.
- Near-black text on orange. Touch targets at least 44px. Sentence case.
- Phase 11 has started, so Supabase may be used. The user runs SQL by hand. A new change to the database is a new file in `supabase/migrations`, never an edit to one that was run. Do not push or deploy until asked.
