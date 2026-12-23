# Plan for phase 11: connect Supabase

Phase 11 has started. **Done:** tables and access rules, the functions the app's server uses, the repositories, staff sign-in, password links, kiosk accounts and file storage. The demo data and demo sign-in are gone. **Not done:** two-step sign-in for leaders, Supabase's own security and speed advisors, practising a backup, real campus details, and the answers in `docs/DATA-PROTECTION.md`.

## How the app uses the database

This differs from the first plan below, which wanted one database function for each job.

- The repositories in `src/data/server` still hold every rule and permission check, tested as before. Under them, `store.ts` loads a campus's records, keeps them in memory, and asks only for what changed before every answer.
- The server calls three functions: `atrium_load`, `atrium_save` and `atrium_login_id`. Only the secret key may call them. The first two check again that the person's account is on and that the campus is theirs. `atrium_save` saves all of a change or none, and refuses when someone else changed the same tables in the meantime. The app then works it out again.
- **The trade-off:** the secret key is used for all reads and changes, not only for invitations. The server enforces who may do what, and the database enforces the campus a second time. The row rules below protect against any other way in, because the app never gives a browser a Supabase key or token.
- **Growth:** a new server process loads a campus's whole attendance history once. That is small now. After some years of records, measure it, and load older years only when a report asks.

The SQL is run by hand in Supabase's SQL editor. If the Supabase command line is used on that project later, mark the files as already run first, with `supabase migration repair`.

Stricter than the table below: nobody changes attendance, check-ins, worker attendance, a service's status or a report's numbers directly, only through functions. Workers register children through a function too, because adding a pickup person directly would let them add themselves. PINs have their own table, `family_pins`, that nobody can read. The database writes the audit log for children, families, staff, campuses and classes.

Run the files in `supabase/migrations` in the order of their names. The second one, `match_app_rules`, makes the database keep these app rules too: workers see an announcement only on its days and when it is for them, names on reports and consents come from the sign-in, a closed service and its schedule cannot change, and a service's date is fixed once its register has started.

Supabase changes often, so read its [changelog](https://supabase.com/changelog) again on the day. This plan was checked against its documentation in December 2026.

## What you need to prepare

1. **A Supabase account and two projects:** one for testing, one for real use. The real one should be on a paid plan, because the free plan has no automatic daily backups. Check the price first.
2. **A region.** One project holds all campuses, so Manchester's and Nigeria's records sit in one place. London (`eu-west-2`) is a sensible first choice. Get advice first, using `docs/DATA-PROTECTION.md`.
3. **A hosting account** for the Next.js app, and the web address you want.
4. **An email sending service** (SMTP), only if you want Atrium to email invitations. For now an admin sends each person a link.
5. **The first head admin's** name and email address.
6. **Real campus details:** addresses, blocks and which class sits in which block.
7. **Answers to the questions** in `docs/DATA-PROTECTION.md`. Do this before any real child is entered.

## Tables

Names and columns follow `src/types/index.ts`. Every table has `id` (uuid), `created_at`, `updated_at` and `created_by`.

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

Turn on row level security for every table. The rules below repeat what `src/lib/permissions.ts` and `src/data/server/access.ts` do now. The server code keeps its own checks as well.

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

## Sign-in

- Supabase checks the email and password. The app then keeps its own signed, http-only cookie for 12 hours, and closes the Supabase session at once. No Supabase token reaches a browser.
- The cookie belongs to the account as it is. A new role, a new password or turning the account off ends it on the next request.
- 10 wrong tries for one email stop sign-in for that address for 15 minutes.
- Turn public sign-up off. Accounts come only from "Staff" in the app. A password link works once, for 3 days, and only someone above that account can make one.
- The head admin's chosen campus is in the same cookie. The server checks it on each request.
- Each kiosk has its own account with the `kiosk` role. Parents who scan the QR code get no account (`src/data/server/visits.ts`).
- Still to do: two-step sign-in for head admins, campus admins and HODs.

## Keys

- Use the new `sb_publishable_` and `sb_secret_` keys. The older `anon` and `service_role` keys are being retired in early 2027.
- This app talks to Supabase from the server only, so no key needs a `NEXT_PUBLIC_` name.
- The secret key skips all access rules. It is read in one file, `src/data/server/supabase.ts`, and used to sign the app's own cookies. A new secret key signs everyone out.

## Files

- One private storage bucket. Keep `/files/[id]`, which checks permission and then sends the file. Do not make public links.
- Keep the checks on type and size in the app, and set the same limits on the bucket.
- Database backups do not include stored files. Plan a separate copy.

## Steps left

1. Run Supabase's security and speed advisors, and fix what they find.
2. Try each role by hand in the test project.
3. Add two-step sign-in for leaders.
4. Practise restoring a backup, for both the database and the files.
5. Set up the real project with the campuses, class list and first head admin only.
6. Try one campus for two or three Sundays, with a paper register beside it, before adding the others.

Steps that cost money, deploy the app or touch real records wait for your clear yes.
