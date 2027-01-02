# Project memory

## Status

- Phase 1, setup: done
- Phase 2, mock data, demo login, roles and campus setup: done
- Phase 3, children and families: done
- Phase 4, services and child attendance: done
- Phase 5, sign in and sign out: done
- Phase 6, workers: done
- Phase 7, birthdays and announcements: done
- Phase 8, sermon series plan: done
- Phase 9, dashboard, reports, campus and overall service reports: done
- Phase 10, final check: done
- Phase 11, connect Supabase: in progress. The app now runs on Supabase only, and all demo data and the demo sign-in were removed on request on 23 December 2026. The user runs the SQL by hand. What is left is at the top of `SUPABASE-PLAN.md`

- After phase 10, on request: duties per service, schedule with PDF, class reports with PDF, a new look, and new roles: done

## Decisions

- **Roles, set by the church on 23 December 2026.** `src/lib/permissions.ts` is the only place that says who may do what.
  - Head admin: every campus. Stored as `church_admin`.
  - Campus admin: everything in one campus.
  - HOD of Atrium: the same as the campus admin. They differ only in accounts.
  - Worker: sees everything in their campus, and does the work of the day. Cannot open or close services, change the schedule, add staff or workers, or make announcements.
  - Kiosk: the sign-in screen only.
- **Accounts by level:** people add and change accounts below their own level only (`outranks`). The HOD manages workers and kiosks. A campus admin also manages the HOD. Only a head admin manages campus admins.
- **This replaced the limits per class and per block.** Before, a worker saw one class at one service. Now every worker in a campus can open every child's record there, care notes included. Each opening of care notes is still logged.
- **Nobody belongs to a class.** The schedule of each service (`service_posts`, `service_duties`) says who serves where. It decides who is expected, whose announcements someone gets and what shows under "Your duties". It gives no extra access.
- **Schedule:** a row is a class or joined classes, a door manager, reception, or another job. The first person leads. One person can hold several rows, but never a class and reception at the same service. Each class sits in one row. Changes are written to the audit log without names.
- **Waiting for the server:** give `Button` its `loading` prop; it shows a spinner and cannot be pressed again. When several buttons share one action, `running` from `useAction` says which was pressed.
- **Two receptions:** a new schedule has "Reception 1" and "Reception 2". When the service before had only the old "Reception" row, the next one gets both. Rows a campus renamed or removed are left alone. Services opened before this change keep their one row until someone edits it.
- **Adding people to a row:** "Add people" opens a list to search and tick, and adds everyone ticked in one save, or nobody (`schedules.addPeople`). The first one ticked leads an empty row. People whose other duty clashes (class and reception) are shown but cannot be ticked.
- **One schedule for several services:** "Use for other services" on the change schedule page copies the rows, people, team, dress code and note to any open services, all or none (`schedules.copyTo`). Afterwards each schedule is its own. It replaces what was there. The resumption time goes only to services with the same start time. Someone already marked present cannot be dropped this way.
- **Class reports** follow the church's paper form, one for each class at each service. Children's names come from the register each time and are never saved in the report. Each PDF download is written to the audit log. Campus and overall reports still hold numbers only.
- **PDFs that can change** (schedule, class report) are sent with `no-store`, so nobody opens an old one.
- **Look:** taken from a picture the church sent on 23 December 2026: grey frame, white rounded panel, line under the title, pill filters, status chips and tables with "View" and "Download". The orange and the fonts stayed. Use `RecordTable` for a list of records, `FilterSelect` for a filter, and `TextField`'s `action` for a button beside a box.

- **Versions:** Next.js 16.5, React 19, Tailwind 4, shadcn/ui with Radix (`radix-nova` style), Vitest 5. TypeScript stays on 5.x because the lint tools do not support 7 yet.
- **Install warnings:** three ESLint plugins inside `eslint-config-next` do not list ESLint 10 as supported. npm warns about it, but linting works.
- **Control sizes:** shadcn's defaults are 32px high. They were raised to 44px or more in `src/components/ui`, with an extra `kiosk` button size.
- **Colours:** text pairs were calculated at 5.3:1 or better in light mode and 6.1:1 in dark mode.
- **Import rules:** ESLint blocks upward atomic imports and any data import inside components.
- **Browser tests:** Playwright uses the installed Google Chrome. Three workers each have their own app server (ports 3100 to 3102) and stand-in for Supabase (3200 to 3202), and fresh data is put back before every test. Import `test` from `tests/e2e/helpers.ts`.
- **Session check:** `getActor` in `src/features/session.ts` waits for a real request first. Without that, a build without the Supabase settings saved "not signed in" into every staff page.
- **Data layer:** every repository method takes the signed-in person and checks role and campus itself. Pages and actions check again.
- **Store (`src/data/server/store.ts`):** the repositories still work on plain lists of records. The store keeps those lists for each campus, asks the database for changes before every answer, and saves a change in one step. If someone else changed the same tables first, the change is worked out again, up to 12 times. So a `store.write` callback must do nothing outside its transaction.
- **Three database functions, not one for each job.** The rules stay in one tested place, in TypeScript. The cost is that the server uses the secret key for everything. The database checks the person and campus again. See `SUPABASE-PLAN.md`.
- **Every record has `change_no` and `entry_no`** in the database, set by a trigger. They say what changed since the last look, and the order records were added.
- **A child who moved campus** is still counted in the old campus's registers and reports. The database gives the old campus only an id, a class and a gender for them.
- **Audit log:** the server loads only the last 7 days, because it only checks who opened a pickup warning. All of it stays in the database.
- **Sign-in:** Supabase checks the password, then the app keeps its own cookie. `SESSION_SECRET` is optional: without it, the cookie key comes from the Supabase secret key.
- **Password links:** Resend emails them (`src/data/server/email.ts`, added on request), using plain `fetch`. The admin always sees the link too, in case the email fails or is not set up. Kiosks are not emailed. The address in the email comes from `APP_URL`, never from the request. Only the person's name and email and the sender's name go to Resend. The secret is after `#`, which browsers never send, so it stays out of logs. A new link cancels earlier ones and signs that person out. A link can never change the password of a login that belongs to another account.
- **"Forgot your password?"** (added on request) gives one answer whether or not the address has an account, and sends the email after the answer. It does not sign the person out, because anyone can ask. Limits an hour: 3 for one address, 20 for one device or network, and 60 real emails in all. After 1,000 requests in an hour, made-up ones are no longer written down, but real accounts are still served. The device limit trusts the header that Vercel sets, or else the last `x-forwarded-for` entry, so a host other than Vercel must put a proxy in front. Made-up addresses do not count towards the 60, so nobody can use it up for others. These links work for 1 hour.
- **Supabase SMTP is not used by Atrium.** All emails come from the app through Resend.
- **Tests** run on a real Postgres in memory (PGlite) with the real SQL files. `tests/support/seed.ts` holds the made-up people. Browser tests talk to `tests/support/fake-supabase.ts`, which imitates only Supabase's web addresses, so they can never reach the real project.
- **Choosing a campus** always goes to the home page, because the open page may show a record from the other campus.
- **Uploaded files:** an extra table, `stored_files`, lets `/files/[id]` check permission on every request. The bytes sit behind the `FileStorage` interface, in one private Supabase bucket. Photos are made smaller in the browser first, which also removes hidden details such as location.
- **Searching children** happens in the browser, so names and phone numbers never go in an address. Export sends the ids shown, and the server checks each one again.
- **`runAction`** reloads the page data after a change. Pass `changesPage: false` for lookups.
- **Page titles** never contain a child's name, because titles are kept in browser history.
- **Register:** `src/hooks/use-register.ts` keeps each tap on screen until the server has it, resends taps that never arrived when the connection returns, again 2 seconds later, and then every 20 seconds, and loads other people's marks every 20 seconds. Totals are counted in the browser from the same rows with `src/lib/attendance.ts`.
- **Marking present** also signs the child in (`check_ins`), so every present child needs a recorded pickup. Undo removes both.
- **Pickup** has one way out, `pickups.release`. Phase 5 adds codes to it.
- **WhatsApp links** need the parent's number in the link, because that is how WhatsApp opens a chat. The ready-made message never holds a child's name.
- **Kiosk data:** `KioskChild` in `src/data/contracts/kiosk.ts` is everything a kiosk may know: first name, class and sign-in state. A test checks the exact fields.
- **Who can use the family PIN at the kiosk:** the parents, and the people who may collect, each with their own phone number. The family page lists the numbers that work. Someone taken off the list may still know the PIN and a parent's number, so the app asks staff to set a new PIN. A worker still releases children only to people on the list.
- **QR code at the kiosk:** the kiosk's first screen shows a QR code. A parent scans it with their own phone and gets the kiosk screens at `/scan`. The scan gives the phone the access of that kiosk (`visits.ts`), in cookies with their own keys that are sent to `/scan` only, so it is never a staff session. The code changes every 30 seconds and works for 2 minutes; a scan lasts 20 minutes. The PIN is still needed, and only a worker signs a child out.
- **A parent's phone remembers** the phone number (in the browser) and, for 12 hours, the pickup code it was given. After a new scan it can ask for pickup without typing the code. It never learns a code that was given somewhere else. Phones share limits of 60 wrong sign-in tries and 20 wrong pickup codes in 5 minutes, counted apart from the kiosk, so they cannot stop it.
- **Trying the QR code while developing:** when the kiosk is open at `localhost`, the code uses this computer's Wi-Fi address (`local-network.ts`), and `next.config.ts` allows it. The QR drawing uses the small `uqr` package.
- **Wrong tries** are saved, not thrown, inside `kiosk.ts`, because a thrown error undoes the change and would lose the count. Unknown phone numbers lock in the same way as real ones, so the error never shows which numbers exist.
- **Limits per device** use an extra table, `rate_limits`, with hashed keys. The device is the kiosk's own sign-in (`deviceId`). Limits are 60 phone and PIN checks (about 30 families) and 10 wrong codes in 5 minutes. Wrong codes are also counted for the campus (40), because a new kiosk session gets a new `deviceId`.
- **Pickup codes** stay attached. Undoing a sign-in keeps the code open, so marking the child again cannot skip it, and only the HOD or an admin can undo one.
- **"Do not release to" notes:** the server refuses a release until that worker has opened the current note. It checks this in the audit log.
- **Announcements** are one row each. A church-wide one has no `campusId` and lists its campuses in `campusIds` (empty means all). Draft, scheduled, published and expired are worked out from the dates, not stored.
- **Public notices:** `/notices/[campus]` uses the campus name in the address, for example `/notices/lagos-maryland`. Renaming a campus changes its address. Only published announcements for parents are returned, and a picture stops working when its announcement is no longer shown.
- **Lessons:** `lessons` holds the words and the first date. `campus_lessons` holds each campus's own date, teacher and status, and is created only when a campus changes something. Sharing a campus's series sets `campusId` to null, and that campus keeps its plan.
- **Lesson files** are checked by their first bytes and their name, are always downloaded and never shown in the page, and can be 4 MB. A duplicated series uses the same stored files, which are deleted when the last lesson lets go of them.
- **Announcement pictures** follow the same rules as the words. A colleague sees a worker's birthday but not their age.
- **Service reports:** `service_reports` has one row per version. A draft shows live numbers. Submitting saves the numbers and words as a fixed copy in the row. `overall_reports` works the same way, with a copy of every included campus report inside it.
- **No children's details in reports:** the saved numbers hold no names or ids. The app also refuses remarks that hold a phone number or a child's full name. It cannot spot a first name alone or a care note, so the reminder beside the boxes still matters.
- **PDF fonts** are complete files in `assets/fonts` (open licence, kept beside them). `fonts.ts` works around a fault in `@react-pdf/renderer` 4.9.2 that put Yoruba tone marks beside their letters. In large headings (Anton SC) a mark on a capital letter still sits too low.
- **PDF footer** is placed from the top of the page and before the content. Any other way, it showed on the last page only.
- **Dates** outside 1900 to 2099 are refused everywhere, so moving lessons cannot make a date the app cannot read.
- **Security headers** are set in `next.config.ts`. Scripts may come from this site only. Inline scripts are allowed, because blocking them needs a new code on every request, which would stop Next.js saving ready-made pages. Reconsider this in phase 11.
- **Campus isolation:** `tests/unit/campus-isolation.test.ts` calls every repository method as each Lagos role with Ilorin's ids. A new method without an entry there fails the type check.
- **Security review in phase 10** found nothing critical and no way to another campus's records. Its six smaller findings were fixed, each with a test except the greeting in the worker's WhatsApp link.
- **Family PIN guessing:** 5 wrong tries lock for 10 minutes. 15 in a day lock that phone number, and the family whichever of its numbers was used, until the next day, or until the HOD or an admin sets a new PIN. PINs such as 0000 and 1234 are refused.
- **A parent can set the first family PIN** (`kiosk.setFirstPin`, `FirstPinPanel`) at the kiosk or on their phone, with their own number and the pickup code from the desk. The code shows that a worker has met the family. It must be from a service that is open today, with a child still signed in. It never replaces a PIN. Wrong tries share the pickup code limits, with 10 a day for each phone number on top (then staff set the PIN). After 60 wrong codes in a campus in a day, from any screen and collecting included, first PINs are off there until the next day. Collecting is not affected. Also, a wrong number and a wrong code give one answer. It is in the audit log as "family.updated". No migration was needed.
- **The kiosk shows only the QR code** (`ScanCard`), asked for on 27 December 2026 after the first round of testing. It is never taller than the screen. Everything else happens on the parent's phone (`/scan`, `PhoneHome`, `PhoneChildren`) or at the desk.
- **Phone number to sign in:** the parent types a number, sees the children and signs them in. The user chose this knowing that anyone who scanned the code and knows a number sees the first names. The number may be a parent's or that of someone on the pickup list.
- **The PIN has no screens now.** The user said "for now", so the repository methods and their tests are kept (`findChildren`, `signIn`, `setFirstPin`, `families.setPin`). Notes about PINs describe those methods. Pickup codes came back on 30 December 2026: see "Whoever signs in must collect".
- **Limits on numbers:** 60 uses for one phone in 5 minutes. For all phones in a campus, 150 unknown numbers in 5 minutes and 1000 a day, and 400 registrations a day. They are high because on a first Sunday almost every family is new.
- **Signing out several children** (`pickups.releaseMany`): tick children on the pickup page. Each family needs its own collector, warnings and check. All are signed out, or none.
- **Already gone home** (`pickups.signOutGoneHome`): the HOD and admins can sign out any chosen children in one step, with a reason and a tick that they have left. "Not recorded" is kept as the collector and each child goes in the audit log. It also clears children who were signed in with an old pickup code, who show "Waiting for the family". "Select all" follows the search and covers every page.
- **Registering on the phone** (`kiosk.registerFamily`, `FamilyRegisterForm`): a new number gets a form for up to 8 children. Only a mother or father can add up to 5 people who may collect (the user's choice). A guardian cannot, and the server action drops any that are sent. Someone the parent sent gives the parent's name and number, and cannot add others. The children are saved, and then signed in as a second step, so it works on arrival and at pickup. No migration was needed.
- **Whoever signs in must collect** (the user's choice, "strict", 30 December 2026). Every sign-in on a phone or at the desk makes a new 4-digit code, kept in `pickup_codes` with the name, number and relationship of the person who brought the children. `pickups.release` takes only that person: `collectorId` must be null, the code must have been entered and the worker must tick that they checked. Anyone else, the other parent included, needs a leader's manual release. A phone number alone no longer collects; `receiveByPhone` was removed.
- **Someone the parent sent** ("Bringing someone else's children?", `PhoneSentForm`): the parent's number, then their own name and number. They are not added to the pickup list. They cannot get a code for a child a teacher has already marked.
- **Where a code can be entered:** on the phone that was given it (one tap), typed on any phone after a scan, or typed by a worker under "Pickup" (`pickups.enterCode`). It is shown again only to the same device within 2 minutes, never to another phone that knows the number.
- **Marked by a teacher only:** there is no signer and no code, so the worker still chooses from the family's list. The parent can still sign that child in on the phone and get a code.
- **Before this goes live** run `20261230100000_pickup_code_for_each_person.sql`. Without it, signing in fails.
- **First-timer link:** "First time here? Register your child" sits under the number field on `/scan`, asked for on 30 December 2026. Since 2 January 2027 it asks for the phone number first (`PhoneNumberForm`). A known number shows the children, a new one opens the form. It shows only while a service can take sign-ins.
- **Registration link for parents** (`/register/[campus]`, `RegisterHome`, `link-actions.ts`, asked for on 2 January 2027): public, and open on any day, with or without a service. Staff copy it from "Link for parents" on the Children page. The campus comes from the address, as on the notices page, and is looked up on the server (`visits.getLinkVisitor`). The person then acts as that campus's kiosk account, so the campus needs an active one. Renaming a campus changes its link. Anyone can type a number there, so it answers with first letters only. Its limits are counted apart from the phones at the door.
- **A child the other parent registered:** the same name and birthday is not saved twice. The parent confirms and gives the number of a parent who is in that family (the user's choice), on the link and at the door. They become a parent of the whole family, "not checked" until a pickup. 5 wrong numbers a day close that family to joining, and only the desk can help. So does a "do not release to" note, a child who is not active, or someone who is not a parent or guardian. The same name with another birthday is asked to check the date.
- **Limits on registering:** a known number can add children to its family, but never other people who may collect. Joining a family adds only the parent who joins. A number in two families cannot add a new child, because we cannot tell which family it belongs to.
- **Registered before the first visit:** a child counts as joined on the day of registering. So one who first comes more than 6 days later is not a first-timer, and is counted absent before that.
- **"Not checked by a worker yet"** (`isUnchecked`) shows beside a person whose record was made by a kiosk account, until a worker has released a child to them. It shows beside everyone for a child who was added there, until that child's first release, because a known family could add a child who is not theirs. The worker must tick that they checked, and `pickups.release` refuses without it. The same number may be on the pickup lists of several families, for example a grandparent's, so that is not refused.
- **Report downloads** use `download`, which writes to the audit log. Service names and lesson topics are checked for children's names when a report is submitted.
- **Campus names** that would share one parents' page address are refused.
- **No logo picture for now:** the orange arch was removed on request on 23 December 2026, from the app and the PDFs. The name "Atrium" stays. To add a logo later, change `Logo.tsx` and `PdfPage.tsx`.
- **Light mode** is the starting look for everyone, on request, whatever the device is set to. Staff can still switch to dark with the button beside their name, and that browser remembers it.
- **Login panel** is black with orange words, on request.
- **Several services a day:** some campuses hold more than one service on a Sunday. Each service keeps its own register and report. Anything about one person (percentage, follow-ups, child, worker and absentee reports) goes by day with `oneADay` in `src/lib/attendance.ts`, so coming to one service counts for that day. An absence waits until every service of the day is closed. Never assume one service a day.
- **Dialogs** all use `FormDialog`, which gives focus back to the button that opened it. Without that, keyboard users lost their place.
- **Slow internet:** at 400 kbit/s with a 400 ms delay and nothing saved, the register's names show in 2.8 seconds and the whole page is 415 KB.
- **Browser tests** need the computer awake. With the lid closed, tests time out for no real reason.

- **20 at a time:** every list of records shows at most 20, with "Previous" and "Next". Use `PagedItems` for a plain list and `usePages` with `Pager` where a component filters its own list. The number is `PAGE_SIZE` in `src/hooks/use-pages.ts`. A new search or filter goes back to page 1, and so does the pickup list when another family arrives. Printed reports, the paper register, PDFs and CSV files still hold everything. "Select all" on the class moves page takes every page, and its label says how many.

## Assumptions

- "See everything else" was read as reading, plus the jobs of the day. So a worker can also mark children, sign families in, register first-timers, set a family's first PIN, confirm a pickup and write class reports.
- A worker cannot edit or delete saved children, import or export, correct a closed register, release a child without the code, change lessons, change worker records, write service reports, or open staff accounts and settings. The church did not name these. They were kept with leaders as the safer choice.
- A worker sees a service report after it is submitted, not the draft.
- Workers see each other's phone numbers and attendance, because they can see everything in their campus.
- A new service starts with the rows of the one before it and nobody in them.
- Only people on the schedule are expected, so only they are marked absent when a service closes.
- Someone whose attendance is marked cannot be taken off the schedule until the mark is cleared.
- Anyone who works in the campus can write a class report, at any time.
- **Class report link for workers** (`/class-report/[token]`, `class-report-links.ts`, `ClassReportLinkHome`, asked for on 2 January 2027): "Link for workers" on a service's "Class reports" page. It is signed for one service and stops 7 days after it. No sign-in: the worker gives the phone number on the Workers list (the user's choice), sees their duties from the schedule, and their class is chosen already. Someone who is not on the schedule is told so and can still choose a class. It shows counts, never children's names or a saved report, and it cannot change a report that is there. Nothing records which link was used; the report holds the worker's name.
- Weeks run Monday to Sunday in the campus timezone.
- The class list editor changes names and ages. It cannot add or remove classes, because all history points to these 10.
- Head admin accounts cannot be made in the app.
- "Password link" for someone who forgot their password sends the same email as an invitation.
- Removed blocks are archived, so past records can still name them.
- The "do not release to" note is kept with each child's care notes.
- The audit log is written but has no viewing screen, because none was listed.
- A child cannot be saved without data consent. A photo needs photo consent, and refusing it later deletes the photo.
- Opening care notes or the edit page is written to the audit log.
- Workers can set a family's first PIN. Only the HOD and admins can replace one.
- Only a parent on the family's list can set the first PIN by themselves. Someone who may only collect cannot, though the PIN works for them afterwards. The parent types the PIN twice, because only staff can replace it.
- A child kept in a class on purpose after a birthday stays off the move-up list.
- The export leaves out care notes.
- The children table shows the parent's phone number under "Contact", as a link to call. Phones show rows without it; the number is on the child's page.
- Permanent delete also removes the child's attendance, sign-ins, consents and history, and the family if it was the last child.
- A family can move only to a campus that is set up, and not while a child is signed in.
- **Deleting a service** (`services.deletePermanently`, bottom of the service page, HOD and admins, asked for on 30 December 2026) removes its register, sign-ins, pickup codes, worker attendance, schedule, class reports and service reports, submitted ones too. Children, workers, lessons and saved overall reports stay. It is refused while a child is signed in. The audit log keeps the date and time only. A service with a submitted report needs `20261230110000_delete_a_service.sql`.
- **Deleting a worker** (bin on the "Workers" list, for people who may add them) also deletes their attendance, duties and photo, and empties the teacher of their lessons. Past totals can change. Their sign-in account stays. "Make inactive" is for someone who only stopped serving.
- **Link for workers to fill in their details** (`/worker-details/[token]`, `worker-links.ts`, `WorkerDetailsHome`, asked for on 2 January 2027): "Link for workers" on the Workers page. Signed for one campus, 30 days, no sign-in. They find themselves by name, because most phone numbers on the list were made up, and the details are saved straight away (both the user's choice; checking by a leader first was offered). It works once for each worker (`detailsFilledAt`), then only a leader can change them. Names are suggested, but no other detail is shown. A name that is not on the list is added as a new worker. The list can be filtered by who has filled it in. **Run `20270102120000_workers_fill_in_details.sql` before this goes live.** Until then the button does not show.
- Workers can be imported from a CSV file too, by the people who may add them. Same name and phone in the campus counts as already there, whether active or not. A shared phone alone is only noted. An import makes no sign-in accounts. Both imports use `ImportFile` and `features/import-file.ts`.
- An import takes up to 500 rows. Rows with the same phone number become one family. Rows with a problem are listed and left out.
- A first-timer is a child who joined within 6 days of the service and has never been present before. An import without a "Date joined" counts as joining today.
- Attendance percentage is days present out of days present plus absent. Excused days are left out, and do not break or add to a run of absences.
- The absent number for one service still includes people who came to the other service that day.
- A worker cannot undo a sign-in made at the kiosk or at the "Sign-in" screen. The HOD or an admin can, until pickup starts.
- A closed service cannot be opened again, only corrected.
- An old register counts children who have since moved to another campus, without their names.
- One code covers the whole family for a service. A brother or sister who arrives later uses the same code, which is not shown again.
- A code can be shown again only within 2 minutes, in case the reply was lost. After that it counts as a lost code.
- A kiosk signs children in only for a service open today. If several are open, the parent chooses.
- With several services open, the parent chooses one. A child who is still signed in to one service is received before being signed in to the next.
- Parents' notices show on the phone after "Receive children", not on the kiosk, because it shows only the code.
- A manual release can be to someone who is not on the list. The name is saved with the sign-in, and only the reason goes in the audit log.
- "Close kiosk" signs the kiosk out, which leads to the sign-in page.
- Anyone with an account marks worker attendance while the service is open, their own too (workers since 2 January 2027, on request). Only the HOD and admins correct it after closing, and link sign-in accounts.
- **Worker attendance lists every active worker** of the campus, asked for on 2 January 2027, those on the schedule first. Closing a service marks only people on the schedule absent. Someone else counts only if they were marked, and cannot be added once the service is closed.
- A worker with rows in two blocks at one service is counted once, in the block of their class.
- Closing a service marks unmarked workers on its schedule absent, as it does for children. Late counts as served in totals and percentages.
- Marking a worker present or late saves the time now, in the campus timezone. It can be changed while the service is open.
- The HOD and admins write and edit all announcements of their campus. A worker sees one for a class or block once they are on an open schedule there.
- A block audience is offered only for one campus, because blocks differ between campuses.
- Workers see every birthday in the campus. The birthday page shows no worker phone numbers or ages to them.
- The ready-made birthday message holds no name, because the words travel in a WhatsApp link. The sender can add one.
- The campus home page is a grid of `SectionCard`s, two across from 1280px. An empty card uses `EmptyNote`, with a button only for people who may take that step.
- Motion is plain CSS in `globals.css`: `page-enter` for a new page or step, `late-enter` for loading shapes, `pop` for a new tick or number. Keep it at 260ms or less, and never hold up a tap. "Reduce motion" turns it off.
- Password boxes use `PasswordField`, which starts hidden and has a "Show password" button. Family PINs have none, because the kiosk is in a public place.
- **"Atrium Leaders"** is what the app calls everyone with an account, on request. It replaced "Staff" in everything people read. The address `/staff` and the names in the code did not change.
- Parent announcements do not appear on the staff dashboard. They appear on the parent's phone after "Receive children", and on the parents' page. There is no separate choice for sign-out only.
- A head admin on "All campuses" makes shared series. With one campus chosen, they make a series for that campus and can share it later.
- The HOD and campus admins can edit every series of their campus. In a shared one, they set only dates, teachers and taught status.
- A lesson cannot be marked taught before its day, and a taught lesson must be set back to planned before it is moved.
- Moving a lesson for one class shifts only that class's later lessons.
- PDFs are built with a PDF library on the server, so the text is selectable. Only submitted reports have a PDF.
- Reports count closed services only. Someone marked excused is not counted as absent.
- The overall report lists every active campus, also those not set up. A campus with some services submitted is included, and the missing ones are named as not counted.
- "Change from previous period" compares with the same number of days just before, and says how many campuses that covered.
- Different children in an overall report are counted from the attendance when the report is made, for submitted services only.
- Report file names end in `-v2` and so on for a revised version, and include the service name when a campus had two services that day. An overall report for dates that are not a full week has both dates in its name.
- The all-campuses home page shows closed services in the last 7 days, whether or not a report was submitted. Each campus is a card that opens it. The table that compares them is on "Reports".

- Someone at a kiosk who types many wrong pickup codes can stop code entry at that campus for 5 minutes. Staff can still release children by hand.

## How to test by hand

Use a test project, never the real one. There are no ready-made records, so first follow `SETUP.md`: sign in as head admin, set up Ilorin and Lagos, invite one person for each role, and add a few made-up families and workers.

1. Run `npm run dev` and open http://localhost:3000/dev/components
2. Try the page at 360px, 768px and 1280px wide
3. Tap "Present", then "Undo". Tap "Try again" on the failed row
4. Run `npm run dev`, open http://localhost:3000 and sign in with your email as head admin
5. Pick Uyo in the campus menu, open "Blocks", choose "Two blocks" and finish setup
6. Sign in as an Ilorin worker and type `/staff` in the address bar. You should see the no-access page
7. Sign in as Ilorin campus admin, open "Children" and search for the phone number of a family you made. Their children appear
8. Choose "Register first-timer" and use that phone number. You should be offered the existing family
9. Open "Review" on the blue banner, choose "Select all" and move the children up
10. Open a child, choose "Show care notes", then "Edit details"
11. Open "Services", choose "Open a service" and mark a few children present. Then turn off your Wi-Fi, mark one more, and turn it back on. The failed mark is sent by itself
12. Choose "Close service". It refuses until each pickup is recorded under "Pickup"
13. On the closed service, choose "Correct" beside a child and give a reason
14. Open a service, sign out, and sign in as Kiosk. It shows only the QR code. Scan it with a phone on the same Wi-Fi, type the phone number of a family you made and sign in the children
15. Scan again. The phone shows the pickup code: choose "Receive children". Sign in as campus admin and open the service. A banner says who is waiting. Under "Pickup", tick two children and sign them out together
16. As a worker, open "Sign-in" to sign in a family without the kiosk
17. Open "Workers" and add one. Put them on the schedule of an open service. Then choose "Worker attendance", mark someone late and change the arrival time
18. Sign in as a worker and open "My attendance"
19. Open "Birthdays", choose "Send wishes", change the words and open WhatsApp
20. Open "Announcements" and publish one for parents with a picture. Look at "Parents' page" and the phone after "Receive children"
21. As head admin on "All campuses", publish one for two campuses
22. Open "Lessons", try the list and calendar, open a lesson, add a file and move it with the later ones
23. As head admin on "All campuses", make a series. Then sign in at another campus and set a teacher
24. Open "Reports", choose a class and dates, then "Export CSV" and "Print"
25. As Manchester campus admin, open "Reports" and the newest service's report. Write remarks, submit it, download the PDF, then choose "Correct this report"
26. As head admin on "All campuses", open "Reports", then "Overall report". Start it for last week, finish it and choose "Share"

27. (Removed with the PIN screens)
    - After scanning, type a number nobody has. Add two children and someone who may collect, sign them in, then receive them. As a worker, open "Pickup": the people show "Not checked by a worker yet"
28. Open a register and mark a child using only the Tab and Enter keys

29. As campus admin, open a service, choose "Schedule", then "Change schedule". Choose "Add people" on Masterpiece 1, search, tick two workers and add them together. Put another at reception. Fill in the team and dress code, then "Download PDF"
30. Sign in as the first worker. "Your duties" shows Masterpiece 1. Mark children, open "Class reports", write one and download it
31. Sign in as a worker who has no duty. They see every child, worker, report and register too. There is no "Open a service", "Close service", "Change schedule", "Add worker", "Announcements" or "Atrium Leaders"
32. Sign in as HOD of Atrium. The menu matches the campus admin's. Under "Atrium Leaders", only workers and the kiosk can be changed

33. Add two more services for coming days. On the first one's "Change schedule" page, choose "Use for other services", tick both and copy
34. Under "Atrium Leaders", make a "Password link" and open it in a private window. Choose a password. Open the link again: it no longer works
35. Turn that account off while it is signed in. Its next page is the sign-in page

37. Open "Children", choose "Link for parents", copy it and open it in a private window. Register a child. Open it again with another number and enter the same child: confirm with the first number. On the child's page, both parents are listed

38. Open a service, choose "Class reports", then "Link for workers". Open the link in a private window and type the phone number of someone on the schedule. Their class is chosen. Write the report and see it under "Class reports"

39. Open "Workers", choose "Link for workers" and open it in a private window. Type part of a worker's name, choose it and fill in the details. The worker's page shows them, and the same name cannot be filled in again

To try the QR code: open a service for today, sign in as Kiosk on the computer, and scan the code with a phone on the same Wi-Fi.
36. Import workers: open "Workers", then "Import". Download the empty file, fill in a few made-up rows (one with a bad phone), choose it, check that the bad row is listed, then import. Choose the same file again: everyone is "already in this campus".

## Open points

- Should the absent number for one service leave out children who came to the other service that day? It includes them for now.

- Nobody has tested the app with a real screen reader, on a real Android phone or on a real weak connection. The checks were automatic, or simulated in Chrome.

- The dev server showed one hydration warning on the preview page during the first cold start. It did not come back in 24 further loads, so the cause is unknown. Browser tests now fail on any console or page error.
