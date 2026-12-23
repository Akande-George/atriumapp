# Plan for phase 11: connect Supabase

Phase 11 has started. **Done:** the tables and access rules (`supabase/migrations`), the first details (`supabase/setup/first-details.sql`) and a test of the access table (`tests/unit/supabase-access.test.ts`). **Not done:** the database functions, the repositories in `src/data/supabase`, sign-in and file storage. The app still uses demo data.

The SQL is run by hand in Supabase's SQL editor. If the Supabase command line is used on that project later, mark the files as already run first, with `supabase migration repair`.

Stricter than the table below: nobody changes attendance, check-ins, worker attendance, a service's status or a report's numbers directly, only through functions. Workers register children through a function too, because adding a pickup person directly would let them add themselves. PINs have their own table, `family_pins`, that nobody can read. The database writes the audit log for children, families, staff, campuses and classes.

Run the files in `supabase/migrations` in the order of their names. The second one, `match_app_rules`, makes the database keep these app rules too: workers see an announcement only on its days and when it is for them, names on reports and consents come from the sign-in, a closed service and its schedule cannot change, and a service's date is fixed once its register has started.

Supabase changes often, so read its [changelog](https://supabase.com/changelog) again on the day. This plan was checked against its documentation in December 2026.

## What stays the same

Pages, components and server actions do not change. They call the repositories in `src/data/contracts`. Phase 11 adds a second version of each in `src/data/supabase`, and `src/data/index.ts` chooses it. The unit tests, including `tests/unit/campus-isolation.test.ts`, then run against both versions.

## What you need to prepare

1. **A Supabase account and two projects:** one for testing, one for real use. The real one should be on a paid plan, because the free plan has no automatic daily backups. Check the price first.
2. **A region.** One project holds all campuses, so Manchester's and Nigeria's records sit in one place. London (`eu-west-2`) is a sensible first choice. Get advice first, using `docs/DATA-PROTECTION.md`.
3. **A hosting account** for the Next.js app, and the web address you want.
4. **An email sending service** (SMTP) for staff invitations and password resets.
5. **The first head admin's** name and email address.
6. **Real campus details:** addresses, blocks and which class sits in which block.
7. **Answers to the questions** in `docs/DATA-PROTECTION.md`. Do this before any real child is entered.

## Tables

Names and columns follow `src/types/index.ts`. Unique and link rules follow `src/data/mock/tables.ts`. Every table has `id` (uuid), `created_at`, `updated_at` and `created_by`.

| Group | Tables | Campus |
| --- | --- | --- |
| Organisation | `campuses`, `campus_settings`, `blocks`, `campus_class_blocks` | Yes |
| Class list | `classes` | Shared by all |
| Staff | `staff_profiles` (linked to `auth.users`) | Yes, empty for head admins |
| Families | `families`, `guardians`, `authorised_pickups`, `children`, `child_care_notes`, `child_class_history`, `consents` | Yes |
| Services | `services`, `child_attendance`, `check_ins`, `pickup_codes` | Yes |
| Workers | `workers`, `worker_attendance` | Yes |
| Schedule | `service_schedules`, `service_posts`, `service_duties` | Yes |
| Announcements | `announcements`, `announcement_reads` | Empty when church-wide |
| Lessons | `series`, `series_classes`, `lessons`, `lesson_files`, `campus_lessons` | Empty when shared |
| Reports | `service_reports`, `overall_reports`, `class_reports` | Overall reports sit above campuses |
| Files and safety | `stored_files`, `audit_logs`, `rate_limits` | Yes, where it applies |

Details to get right:

- **Links stay inside one campus.** Give parent tables a unique `(id, campus_id)` and make child tables link on both. Then a child in one campus cannot be linked to a service in another. Past attendance is the exception: `child_attendance` and `check_ins` link to the service on both columns, but to the child on `id` only, because a family can move campus.
- **`announcements.campusIds`** becomes a small link table, `announcement_campuses`, so the links are checked.
- **`service_posts.classIds`** becomes a link table, `service_post_classes`, unique on `(service_id, class_id)`, because a class sits in one row of a schedule.
- **Limits in the database:** allowed values for every status and role, attendance dates that are real, and no overlap in the 10 class ages.
- **Fixed copies:** `service_reports.numbers` and `overall_reports.numbers` are `jsonb`. A trigger refuses any change to a submitted row.
- **Indexes** on every link, and on `(campus_id, date)` for services, `(service_id, child_id)` for attendance and `phone` for guardians.

## Access rules

The stored roles are `church_admin` (shown as "Head admin"), `campus_admin`, `hod`, `worker` and `kiosk`. A duty on the schedule gives no extra access.

Turn on row level security for every table. The rules below repeat what `src/lib/permissions.ts` and `src/data/mock/access.ts` do now. The server code keeps its own checks as well.

| Table | Head admin | Campus admin and HOD | Worker | Kiosk |
| --- | --- | --- | --- | --- |
| `campuses` | All | Read own | Read own | Read own |
| `blocks`, `campus_class_blocks`, `campus_settings` | All | Own campus | Read, own campus | None |
| `classes` | All | Read | Read | None |
| `staff_profiles` | All | Read own campus. Change only accounts below their own level | Own row | None |
| `children`, `child_class_history`, `consents` | All | Own campus | Read and add, own campus | None |
| `families`, `guardians`, `authorised_pickups` | All | Own campus | Read and add, own campus | None |
| `child_care_notes` | Function only | Function only | Function only | None |
| `services` | All | Own campus | Read, own campus | None |
| `child_attendance`, `check_ins` | All | Own campus | Read own campus, change through functions while the service is open | None |
| `pickup_codes`, `rate_limits` | None | None | None | None |
| `workers`, `worker_attendance` | All | Own campus | Read, own campus | None |
| `service_schedules`, `service_posts`, `service_duties` | All | Own campus | Read, own campus | None |
| `class_reports` | All | Own campus | Read and write, own campus | None |
| `stored_files` | Follows the record that uses the file | Same | Same | None |
| `announcements` | All | Own campus | Read those meant for them | None |
| `series`, `lessons`, `campus_lessons` | All | Own campus, read shared | Read, own campus and shared | None |
| `service_reports` | All | Own campus | Read submitted ones, own campus | None |
| `overall_reports` | All | None | None | None |
| `audit_logs` | Read | None | None | None |

"None" for codes, limits and care notes means no direct access. They are reached only through the functions below.

On the birthday page, workers see no worker phone numbers or ages. Row rules cannot hide single columns, so a function returns that list.

How to write the rules:

- Read the role and campus from `staff_profiles`, not from the sign-in token. A token can be up to an hour old, so someone turned off would keep access. Never use `user_metadata`, because people can change their own.
- Put helper functions such as `current_campus()` and `current_role_level()` in a private schema that the API cannot reach. Give each a fixed `search_path`.
- Wrap them as `(select private.current_campus())` in rules, so they run once for each query and not once for each row.
- A rule on `staff_profiles` must compare levels, both for the account as it is and as it will be. Otherwise an HOD could raise someone to campus admin.
- Every update rule needs both `using` and `with check`. Without the second, a row could be moved to another campus.
- Give no table access to `anon`. The parents' page uses one function that returns published notices only.
- Views need `security_invoker = true`, or they skip these rules.
- `audit_logs` allows no update or delete for anyone, enforced by a trigger as well.

## Database functions

Each of these changes several tables, so it must fully work or fully fail. The mock store does this now with one queued change. Each function checks the caller itself, and only the roles that need it may run it.

- Signing in a family, asking for pickup, releasing a child, manual release
- Checking a family PIN and pickup code, with the same limits as `src/data/mock/kiosk.ts`
- Worker birthdays, with only the fields each role may see
- Marking and correcting attendance, closing a service
- Reading care notes and the "do not release to" note, which writes to the audit log in the same step
- Registering and importing children, moving classes, permanent delete, moving a family to another campus
- Moving and copying lessons, sharing a series
- Submitting a service report, finishing an overall report

A wrong PIN must be returned as an answer, not raised as an error. An error would undo the count of wrong tries.

## Sign-in

- Staff use email and password through Supabase Auth. Turn public sign-up off. Accounts come only from an invitation.
- A `proxy.ts` file refreshes the session, as Supabase's guide for Next.js describes. Send its cache headers too, so a shared cache can never hold someone's session.
- The head admin's chosen campus stays in its own signed, http-only cookie. The server checks it on each request.
- Each kiosk gets its own account with the `kiosk` role.
- Parents who scan the QR code get no Supabase account. `src/data/mock/visits.ts` moves over as it is, with its own server-only secret, and every change still goes through our server.
- Turn on two-step sign-in for head admins, campus admins and HODs.
- Remove the demo login. Its code must not run when Supabase is on.

## Keys

- Use the new `sb_publishable_` and `sb_secret_` keys. The older `anon` and `service_role` keys are being retired in early 2027.
- This app talks to Supabase from the server only, so no key needs a `NEXT_PUBLIC_` name.
- The secret key skips all access rules. Use it only for sending invitations, and nowhere else.

## Files

- One private storage bucket. Keep `/files/[id]`, which checks permission and then sends the file. Do not make public links.
- Keep the checks on type and size in the app, and set the same limits on the bucket.
- Database backups do not include stored files. Plan a separate copy.

## Steps

1. You ask for phase 11 and share the prepared items. Keys go in `.env.local`, never in chat or in git.
2. Check the installed versions and read the current Supabase guides for Next.js.
3. Write the tables, rules and functions as migration files, and run them on a local copy.
4. Write a test for every row of the access table above, signing in as each role in two campuses.
5. Build the repositories in `src/data/supabase`, one at a time, running the existing unit tests against each.
6. Add Supabase sign-in, invitations and password reset behind the `AuthProvider` interface.
7. Move files to storage behind the `FileStorage` interface.
8. Run Supabase's security and speed advisors, and fix what they find.
9. Run all tests with the test project, then try each role by hand.
10. Practise restoring a backup, for both the database and the files.
11. Set up the real project with the campuses, class list and first head admin only. No demo data goes in.
12. Try one campus for two or three Sundays, with a paper register beside it, before adding the others.

Steps that cost money, deploy the app or touch real records wait for your clear yes.
