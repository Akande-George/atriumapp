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
- Take the campus from the session, never from the browser. A church admin's chosen campus is checked on the server.
- A record in another campus is "not found", so its existence is not revealed.
- Atomic imports only go downward: ui, atoms, molecules, organisms, templates, then route files in `src/app`.
- One component per file, PascalCase, typed props. Look for an existing component first.
- Nobody belongs to a class. What a worker can open comes from the schedule of one service, and ends when it closes.
- Class reports may name children, for that class's workers and leaders only. All other reports hold numbers only.
- Never assume one service a day. Some campuses hold several on a Sunday.
- Never assume two blocks, or the names "Atrium 1" and "Atrium 2".
- Never put children's names, phone numbers or PINs in URLs, logs or analytics.
- Made-up data only, in mocks and in tests.
- Near-black text on orange. Touch targets at least 44px. Sentence case.
- Do not install Supabase, push or deploy until asked.
