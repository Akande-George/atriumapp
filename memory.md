# Project memory

## Status

- Phase 1, setup: done
- Phase 2, mock data, demo login, roles and campus setup: done
- Next: phase 3, children and families

## Decisions

- **Versions:** Next.js 16.5, React 19, Tailwind 4, shadcn/ui with Radix (`radix-nova` style), Vitest 5. TypeScript stays on 5.x because the lint tools do not support 7 yet.
- **Install warnings:** three ESLint plugins inside `eslint-config-next` do not list ESLint 10 as supported. npm warns about it, but linting works.
- **Control sizes:** shadcn's defaults are 32px high. They were raised to 44px or more in `src/components/ui`, with an extra `kiosk` button size.
- **Colours:** text pairs were calculated at 5.3:1 or better in light mode and 6.1:1 in dark mode.
- **Import rules:** ESLint blocks upward atomic imports and any data import inside components.
- **Browser tests:** Playwright uses the installed Google Chrome. Three workers each have their own server (ports 3100 to 3102) and folder in `.data-e2e`, and fresh data is put back before every test. Import `test` from `tests/e2e/helpers.ts`.
- **Session check:** `getActor` in `src/features/session.ts` waits for a real request first. Without that, a build with demo mode off saved "not signed in" into every staff page.
- **Data layer:** every repository method takes the signed-in person and checks role and campus itself. Pages and actions check again.
- **Mock store:** changes are queued, undone if any part fails, and written by swapping the file. It reloads when the file changes, so `npm run mock:reset` works while the app runs.
- **Starting data by phase:** announcements, series and reports get their starting data in phases 7, 8 and 9, when their tables are added.
- **Choosing a campus** always goes to the home page, because the open page may show a record from the other campus.

## Assumptions

- The mock store runs in one server process. That is fine for a demo, not for real use.
- A teacher's access follows their assigned classes. A coordinator's access follows their assigned blocks.
- Weeks run Monday to Sunday in the campus timezone.
- The class list editor changes names and ages. It cannot add or remove classes, because all history points to these 10.
- Campus admins cannot invite campus admins. Church admin accounts cannot be made in the app.
- An invitation sends no email in the demo. "Accept invitation" in the staff list stands in for the person accepting it.
- Removed blocks are archived, so past records can still name them.
- The "do not release to" note is kept with each child's care notes.
- The audit log is written but has no viewing screen, because none was listed.
- PDFs are built with a PDF library on the server, so the text is selectable.

## How to test by hand

1. Run `npm run dev` and open http://localhost:3000/dev/components
2. Try the page at 360px, 768px and 1280px wide
3. Tap "Present", then "Undo". Tap "Try again" on the failed row

4. Run `npm run dev`, open http://localhost:3000 and sign in as church admin
5. Pick Uyo in the campus menu, open "Blocks", choose "Two blocks" and finish setup
6. Sign in as an Ilorin teacher and type `/staff` in the address bar. You should see the no-access page

## Open points

- The dev server showed one hydration warning on the preview page during the first cold start. It did not come back in 24 further loads, so the cause is unknown. Browser tests now fail on any console or page error.
