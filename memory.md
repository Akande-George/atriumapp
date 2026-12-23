# Project memory

## Status

- Phase 1, setup: done
- Next: phase 2, mock data and demo login

## Decisions

- **Versions:** Next.js 16.5, React 19, Tailwind 4, shadcn/ui with Radix (`radix-nova` style), Vitest 5. TypeScript stays on 5.x because the lint tools do not support 7 yet.
- **Install warnings:** three ESLint plugins inside `eslint-config-next` do not list ESLint 10 as supported. npm warns about it, but linting works.
- **Control sizes:** shadcn's defaults are 32px high. They were raised to 44px or more in `src/components/ui`, with an extra `kiosk` button size.
- **Colours:** text pairs were calculated at 5.3:1 or better in light mode and 6.1:1 in dark mode.
- **Import rules:** ESLint blocks upward atomic imports and any data import inside components.
- **Browser tests:** Playwright uses the installed Google Chrome, on port 3100, with its own data folder `.data-e2e`.

## Assumptions

- The mock store runs in one server process. That is fine for a demo, not for real use.
- A teacher's access follows their assigned classes. A coordinator's access follows their assigned blocks.
- Weeks run Monday to Sunday in the campus timezone.
- PDFs are built with a PDF library on the server, so the text is selectable.

## How to test by hand

1. Run `npm run dev` and open http://localhost:3000/dev/components
2. Try the page at 360px, 768px and 1280px wide
3. Tap "Present", then "Undo". Tap "Try again" on the failed row

## Open points

- The dev server showed one hydration warning on the preview page during the first cold start. It did not come back in 24 further loads, so the cause is unknown. Browser tests now fail on any console or page error.
