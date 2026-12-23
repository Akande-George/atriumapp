# Setting up Atrium

**Do not enter real children's details. The app runs on made-up demo data and is not ready for real records.**

## Run the app

1. Install Node.js 22.22 or later.
2. Open a terminal in this folder.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open http://localhost:3000 in your browser.

## Sign in to the demo

1. Open http://localhost:3000. The login page appears.
2. Pick a campus, then a role. No password is needed.
3. For the church admin, leave the campus on "All campuses".
4. To change role, choose "Sign out" and pick another. On a phone, it is under "More".
5. To put the starting data back, run `npm run mock:reset`.

## Demo family PINs

These are made up and only exist in the demo data.

| Campus | Phone | PIN |
| --- | --- | --- |
| Ilorin, Lagos | 0800 000 0001 | 1200 |
| Ilorin, Lagos | 0800 000 0002 | 1237 |
| Ilorin, Lagos | 0800 000 0003 | 1274 |
| Manchester | 07700 900001 | 1200 |
| Manchester | 07700 900002 | 1237 |
| Manchester | 07700 900003 | 1274 |

## Import children from a file

1. Sign in as a coordinator or admin and open "Children", then "Import".
2. Choose "Download empty file" and fill in one row for each child. Use made-up details only.
3. Choose the file. Atrium lists any rows with a problem, and nothing is saved yet.
4. Choose "Import" to save the rows that are ready.

## Run the production build with demo data

Demo login refuses to run in production unless you allow it.

1. Run `npm run build`.
2. Run `ALLOW_DEMO_MODE=true SESSION_SECRET=<at least 32 random characters> npm run start`.

## Check that everything works

1. Run `npm run lint`.
2. Run `npm run typecheck`.
3. Run `npm test`.
4. Run `npm run build`.
5. Run `npm run test:e2e`. This needs Google Chrome installed.
