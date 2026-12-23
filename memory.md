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
- Next: phase 11, connect Supabase. Do not start until asked. The plan is in `SUPABASE-PLAN.md`

- After phase 10, on request: duties per service, schedule with PDF, class reports with PDF, and a new look: done

## Decisions

- **Nobody belongs to a class.** Accounts are "Worker", "Coordinator" and so on. A worker becomes a teacher or reception only through the schedule of one service (`service_posts`, `service_duties`), worked out in `resolveActor` on every request. The roles `teacher` and `desk` exist only in the session, never in stored accounts.
- **When a duty gives access:** from the day of the service until it closes, and at most the day after. Someone with two open duties chooses one (`DutySwitcher`), and the choice is kept in the session and checked each time.
- **Schedule:** a row is a class or joined classes, a door manager, reception, or another job. The first person leads. One person can hold several rows, but never a class and reception at the same service. Each class sits in one row. Changes are written to the audit log without names.
- **One schedule for several services:** "Use for other services" on the change schedule page copies the rows, people, team, dress code and note to any open services, all or none (`schedules.copyTo`). Afterwards each schedule is its own. It replaces what was there, but a coordinator's copy touches only the rows they may change, never reception. The resumption time goes only to services with the same start time. Someone already marked present cannot be dropped this way.
- **Class reports** follow the church's paper form, one for each class at each service. Children's names come from the register each time and are never saved in the report. Each PDF download is written to the audit log. Campus and overall reports still hold numbers only.
- **PDFs that can change** (schedule, class report) are sent with `no-store`, so nobody opens an old one.
- **Demo data saved before schedules** still opens (`upgrade.ts`), but its past services have no duties. `npm run mock:reset` gives a full history.
- **Look:** taken from a picture the church sent on 23 December 2026: grey frame, white rounded panel, line under the title, pill filters, status chips and tables with "View" and "Download". The orange and the fonts stayed. Use `RecordTable` for a list of records, `FilterSelect` for a filter, and `TextField`'s `action` for a button beside a box.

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
- **Uploaded files:** an extra table, `stored_files`, lets `/files/[id]` check permission on every request. The bytes sit behind the `FileStorage` interface, in `.data/uploads` for now. Photos are made smaller in the browser first, which also removes hidden details such as location.
- **Searching children** happens in the browser, so names and phone numbers never go in an address. Export sends the ids shown, and the server checks each one again.
- **`runAction`** reloads the page data after a change. Pass `changesPage: false` for lookups.
- **Page titles** never contain a child's name, because titles are kept in browser history.
- **Register:** `src/hooks/use-register.ts` keeps each tap on screen until the server has it, resends failed taps when the connection returns, and loads other people's marks every 20 seconds. Totals are counted in the browser from the same rows with `src/lib/attendance.ts`.
- **Marking present** also signs the child in (`check_ins`), so every present child needs a recorded pickup. Undo removes both.
- **Pickup** has one way out, `pickups.release`. Phase 5 adds codes to it.
- **WhatsApp links** need the parent's number in the link, because that is how WhatsApp opens a chat. The ready-made message never holds a child's name.
- **Kiosk data:** `KioskChild` in `src/data/contracts/kiosk.ts` is everything a kiosk may know: first name, class and sign-in state. A test checks the exact fields.
- **Wrong tries** are saved, not thrown, inside `kiosk.ts`, because a thrown error undoes the change and would lose the count. Unknown phone numbers lock in the same way as real ones, so the error never shows which numbers exist.
- **Limits per device** use an extra table, `rate_limits`, with hashed keys. The device is the kiosk's own sign-in (`deviceId`). Limits are 60 phone and PIN checks (about 30 families) and 10 wrong codes in 5 minutes. Wrong codes are also counted for the campus (40), because a new kiosk session gets a new `deviceId`.
- **Pickup codes** stay attached. Undoing a sign-in keeps the code open, so marking the child again cannot skip it, and only a coordinator or admin can undo one.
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
- **Family PIN guessing:** 5 wrong tries lock for 10 minutes. 15 in a day lock that phone number until the next day, or until a coordinator or admin sets a new PIN. PINs such as 0000 and 1234 are refused.
- **Report downloads** use `download`, which writes to the audit log. Service names and lesson topics are checked for children's names when a report is submitted.
- **Campus names** that would share one parents' page address are refused.
- **No logo picture for now:** the orange arch was removed on request on 23 December 2026, from the app and the PDFs. The name "Atrium" stays. To add a logo later, change `Logo.tsx` and `PdfPage.tsx`.
- **Light mode** is the starting look for everyone, on request, whatever the device is set to. Staff can still switch to dark with the button beside their name, and that browser remembers it.
- **Login panel** is black with orange words, on request.
- **Several services a day:** some campuses hold more than one service on a Sunday. Each service keeps its own register and report. Anything about one person (percentage, follow-ups, child, worker and absentee reports) goes by day with `oneADay` in `src/lib/attendance.ts`, so coming to one service counts for that day. An absence waits until every service of the day is closed. Never assume one service a day.
- **Dialogs** all use `FormDialog`, which gives focus back to the button that opened it. Without that, keyboard users lost their place.
- **Slow internet:** at 400 kbit/s with a 400 ms delay and nothing saved, the register's names show in 2.8 seconds and the whole page is 415 KB.
- **Browser tests** need the computer awake. With the lid closed, tests time out for no real reason.

## Assumptions

- The mock store runs in one server process. That is fine for a demo, not for real use.
- A door manager or helper sees no child's record, because the job does not need one.
- Every worker can see the schedule (names of workers only) and all the campus's lessons, so they can prepare for any class.
- Coordinators see the details of workers who have served in their blocks, in jobs with no block, or nowhere yet, and only that part of the attendance. Only being present or late at a closed service counts, because coordinators write the schedule themselves. A coordinator who records false attendance and closes the service could still get in; that leaves a record. They can put any worker's name on the schedule.
- Coordinators plan the classes and doors of their own blocks, and jobs with no block. Only admins plan reception, because it opens every family in the campus. Only admins make a worker inactive.
- A new service starts with the rows of the one before it and nobody in them.
- Only people on the schedule are expected, so only they are marked absent when a service closes.
- Someone whose attendance is marked cannot be taken off the schedule until the mark is cleared.
- The people in a class write its report before the service closes. Coordinators and admins can write it at any time.
- A coordinator's access follows their assigned blocks.
- Weeks run Monday to Sunday in the campus timezone.
- The class list editor changes names and ages. It cannot add or remove classes, because all history points to these 10.
- Campus admins cannot invite campus admins. Church admin accounts cannot be made in the app.
- An invitation sends no email in the demo. "Accept invitation" in the staff list stands in for the person accepting it.
- Removed blocks are archived, so past records can still name them.
- The "do not release to" note is kept with each child's care notes.
- The audit log is written but has no viewing screen, because none was listed.
- A child cannot be saved without data consent. A photo needs photo consent, and refusing it later deletes the photo.
- Desk staff can open only the "do not release to" note, not the other care notes. Opening care notes or the edit page is written to the audit log.
- Desk staff can set a family's first PIN. Only coordinators and admins can replace one.
- A coordinator can find, open or join a family only through a child in their own blocks. The duplicate warning says "another block" without naming anyone. The desk or an admin adds a brother or sister in that case.
- A child kept in a class on purpose after a birthday stays off the move-up list.
- The export leaves out care notes.
- Permanent delete also removes the child's attendance, sign-ins, consents and history, and the family if it was the last child.
- A family can move only to a campus that is set up, and not while a child is signed in.
- An import takes up to 500 rows. Rows with the same phone number become one family. Rows with a problem are listed and left out.
- A first-timer is a child who joined within 6 days of the service and has never been present before. An import without a "Date joined" counts as joining today.
- Attendance percentage is days present out of days present plus absent. Excused days are left out, and do not break or add to a run of absences.
- The absent number for one service still includes people who came to the other service that day.
- A teacher cannot undo a sign-in made by a parent or the desk. A coordinator or admin can, until pickup starts.
- Closing a service covers the whole campus, including when a coordinator of one block does it. A closed service cannot be opened again, only corrected.
- Someone looking at an old register sees totals for children who have since moved class or campus, but not their names.
- Desk staff do not see the register. They use the "Sign-in" screen.
- One code covers the whole family for a service. A brother or sister who arrives later uses the same code, which is not shown again.
- A code can be shown again only within 2 minutes, in case the reply was lost. After that it counts as a lost code.
- A kiosk signs children in only for a service open today. If several are open, the parent chooses.
- Kiosk entry screens clear themselves after 60 seconds without a touch.
- A manual release can be to someone who is not on the list. The name is saved with the sign-in, and only the reason goes in the audit log.
- "Close kiosk" signs the kiosk out. In the demo that leads back to the demo login.
- Coordinators see and mark attendance for people serving in their blocks and in jobs with no block. Only admins link a sign-in account.
- A worker with rows in two blocks at one service is counted once, in the block of their class.
- Closing a service marks unmarked workers absent, as it does for children. Late counts as served in totals and percentages.
- Marking a worker present or late saves the time now, in the campus timezone. It can be changed while the service is open.
- All staff in a campus can see worker photos.
- Coordinators can write to all workers, parents, or their own blocks and classes. They edit only their own announcements. Campus admins edit all in their campus.
- A block audience is offered only for one campus, because blocks differ between campuses.
- Teachers see birthdays for their own class and for all workers, but no worker phone numbers.
- The ready-made birthday message holds no name, because the words travel in a WhatsApp link. The sender can add one.
- Parent announcements do not appear on the staff dashboard. They appear on the kiosk and the parents' page.
- A church admin on "All campuses" makes shared series. With one campus chosen, they make a series for that campus and can share it later.
- A coordinator can edit a series only when every class in it is in their blocks. They can set dates, teachers and taught status for any lesson they can see.
- A lesson cannot be marked taught before its day, and a taught lesson must be set back to planned before it is moved.
- Moving a lesson for one class shifts only that class's later lessons.
- PDFs are built with a PDF library on the server, so the text is selectable. Only submitted reports have a PDF.
- Reports count closed services only. Someone marked excused is not counted as absent.
- A coordinator sees only their own blocks under "Reports". In a service report they see the whole campus's numbers, because the report is about the whole campus.
- The overall report lists every active campus, also those not set up. A campus with some services submitted is included, and the missing ones are named as not counted.
- "Change from previous period" compares with the same number of days just before, and says how many campuses that covered.
- Different children in an overall report are counted from the attendance when the report is made, for submitted services only.
- Report file names end in `-v2` and so on for a revised version, and include the service name when a campus had two services that day. An overall report for dates that are not a full week has both dates in its name.
- The all-campuses home page shows closed services in the last 7 days, whether or not a report was submitted.

- A coordinator can move a child they can see into a class outside their blocks. After that, they no longer see the child.
- Desk staff can open a child's full record except the care notes, and see parents' phone numbers on birthdays.
- Someone at a kiosk who types many wrong pickup codes can stop code entry at that campus for 5 minutes. Staff can still release children by hand.

## How to test by hand

1. Run `npm run dev` and open http://localhost:3000/dev/components
2. Try the page at 360px, 768px and 1280px wide
3. Tap "Present", then "Undo". Tap "Try again" on the failed row
4. Run `npm run dev`, open http://localhost:3000 and sign in as church admin
5. Pick Uyo in the campus menu, open "Blocks", choose "Two blocks" and finish setup
6. Sign in as an Ilorin worker and type `/staff` in the address bar. You should see the no-access page
7. Sign in as Ilorin campus admin, open "Children" and search for `0800 000 0001`. Two children appear
8. Choose "Register first-timer" and use that phone number. You should be offered the existing family
9. Open "Review" on the blue banner, choose "Select all" and move the children up
10. Open a child, choose "Show care notes", then "Edit details"
11. Open "Services", choose "Open a service" and mark a few children present. Then turn off your Wi-Fi, mark one more, and turn it back on. The failed mark is sent by itself
12. Choose "Close service". It refuses until each pickup is recorded under "Pickup"
13. On the closed service, choose "Correct" beside a child and give a reason
14. Open a service, sign out, and sign in as Kiosk. Use a phone and PIN from `SETUP.md`, sign in both children and note the code
15. Choose "Collect children" and enter the code. Sign in as campus admin and open the service. A banner says who is waiting
16. As a worker placed at reception, open "Sign-in" to sign in a family without the kiosk
17. Open "Workers" and add one. Put them on the schedule of an open service. Then choose "Worker attendance", mark someone late and change the arrival time
18. Sign in as a worker and open "My attendance"
19. Open "Birthdays", choose "Send wishes", change the words and open WhatsApp
20. Open "Announcements" and publish one for parents with a picture. Look at "Parents' page" and the kiosk
21. As church admin on "All campuses", publish one for two campuses
22. Open "Lessons", try the list and calendar, open a lesson, add a file and move it with the later ones
23. As church admin on "All campuses", make a series. Then sign in at another campus and set a teacher
24. Open "Reports", choose a class and dates, then "Export CSV" and "Print"
25. As Manchester campus admin, open "Reports" and the newest service's report. Write remarks, submit it, download the PDF, then choose "Correct this report"
26. As church admin on "All campuses", open "Reports", then "Overall report". Start it for last week, finish it and choose "Share"

27. At the kiosk, enter a wrong PIN 5 times. It locks for 10 minutes
28. Open a register and mark a child using only the Tab and Enter keys

29. As campus admin, open a service, choose "Schedule", then "Change schedule". Put "Ilorin Worker 1" in Masterpiece 1 and "Ilorin Worker 2" at reception. Fill in the team and dress code, then "Download PDF"
30. Sign in as Worker 1. Only Masterpiece 1 shows. Mark children, open "Class reports", write one and download it
31. Sign in as Worker 3, who has no duty. There is no register and there are no children
32. Close the service, then sign in as Worker 1 again. The class is no longer open to them

33. Add two more services for coming days. On the first one's "Change schedule" page, choose "Use for other services", tick both and copy

## Open points

- Should the absent number for one service leave out children who came to the other service that day? It includes them for now.

- Nobody has tested the app with a real screen reader, on a real Android phone or on a real weak connection. The checks were automatic, or simulated in Chrome.

- The dev server showed one hydration warning on the preview page during the first cold start. It did not come back in 24 further loads, so the cause is unknown. Browser tests now fail on any console or page error.
