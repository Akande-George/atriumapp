# Plan for phase 11: connect Supabase

Nothing here has been done. Phase 11 starts only when you ask. Supabase changes often, so read its [changelog](https://supabase.com/changelog) again on the day. This plan was checked against its documentation in December 2026.

## What stays the same

Pages, components and server actions do not change. They call the repositories in `src/data/contracts`. Phase 11 adds a second version of each in `src/data/supabase`, and `src/data/index.ts` chooses it. The unit tests, including `tests/unit/campus-isolation.test.ts`, then run against both versions.

## What you need to prepare

1. **A Supabase account and two projects:** one for testing, one for real use. The real one should be on a paid plan, because the free plan has no automatic daily backups. Check the price first.
2. **A region.** One project holds all campuses, so Manchester's and Nigeria's records sit in one place. London (`eu-west-2`) is a sensible first choice. Get advice first, using `docs/DATA-PROTECTION.md`.
3. **A hosting account** for the Next.js app, and the web address you want.
4. **An email sending service** (SMTP) for staff invitations and password resets.
5. **The first church admin's** name and email address.
6. **Real campus details:** addresses, blocks and which class sits in which block.
7. **Answers to the questions** in `docs/DATA-PROTECTION.md`. Do this before any real child is entered.

## Tables

Names and columns follow `src/types/index.ts`. Unique and link rules follow `src/data/mock/tables.ts`. Every table has `id` (uuid), `created_at`, `updated_at` and `created_by`.

| Group | Tables | Campus |
| --- | --- | --- |
| Organisation | `campuses`, `campus_settings`, `blocks`, `campus_class_blocks` | Yes |
| Class list | `classes` | Shared by all |
| Staff | `staff_profiles` (linked to `auth.users`), `staff_assignments` | Yes, empty for church admins |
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
- **`staff_assignments`** links coordinators to blocks only. Workers have no fixed class.
- **Limits in the database:** allowed values for every status and role, attendance dates that are real, and no overlap in the 10 class ages.
- **Fixed copies:** `service_reports.numbers` and `overall_reports.numbers` are `jsonb`. A trigger refuses any change to a submitted row.
- **Indexes** on every link, and on `(campus_id, date)` for services, `(service_id, child_id)` for attendance and `phone` for guardians.

## Access rules

"Teacher" and "Desk" below are not stored roles. They mean a worker with a class or reception duty at an open service, today or yesterday. Everything they read is also limited to that one service.

Turn on row level security for every table. The rules below repeat what `src/lib/permissions.ts` and `src/data/mock/access.ts` do now. The server code keeps its own checks as well.

| Table | Church admin | Campus admin | Coordinator | Teacher | Desk | Kiosk |
| --- | --- | --- | --- | --- | --- | --- |
| `campuses` | All | Read own | Read own | Read own | Read own | Read own |
| `blocks`, `campus_class_blocks`, `campus_settings` | All | Own campus | Read | Read | Read | None |
| `classes` | All | Read | Read | Read | Read | None |
| `staff_profiles`, `staff_assignments` | All | Own campus, not admins | Own row | Own row | Own row | None |
| `children`, `child_class_history`, `consents` | All | Own campus | Own blocks | Read own classes | Read and add, own campus | None |
| `families`, `guardians`, `authorised_pickups` | All | Own campus | Through children in own blocks | Read through own classes | Own campus | None |
| `child_care_notes` | Function only | Function only | Function only | Function only | Function only | None |
| `services` | All | Own campus | Own campus | Read | Read | None |
| `child_attendance`, `check_ins` | All | Own campus | Own blocks | Own classes | Through functions | None |
| `pickup_codes`, `rate_limits` | None | None | None | None | None | None |
| `workers` | All | Own campus | People who were present or late at a closed service in own blocks or a job with no block, or who have served nowhere yet. Never from the schedule alone. Names only for the rest. Cannot change status | Own row | Own row | None |
| `worker_attendance` | All | Own campus | Own blocks and jobs with no block | Own rows | Own rows | None |
| `service_schedules`, `service_posts`, `service_duties` | All | Own campus | Read, change own blocks and jobs with no block, never reception | Read, own campus | Read, own campus | None |
| `class_reports` | All | Own campus | Own blocks | Own class at own service | None | None |
| `stored_files` | Follows the record that uses the file | Same | Same | Same | Same | None |
| `announcements` | All | Own campus | Own ones | Read those meant for them | Read those meant for them | None |
| `series`, `lessons`, `campus_lessons` | All | Own campus, read shared | Own blocks, read shared | Read, own campus | Read, own campus | None |
| `service_reports` | All | Own campus | Read, write drafts | None | None | None |
| `overall_reports` | All | None | None | None | None | None |
| `audit_logs` | Read | None | None | None | None | None |

"None" for codes, limits and care notes means no direct access. They are reached only through the functions below.

A worker with no duty reads only the schedule, lessons, announcements and their own rows.

All staff can see worker birthdays and photos, without phone numbers or ages. Row rules cannot hide single columns, so a function returns those fields only.

How to write the rules:

- Read the role and campus from `staff_profiles`, not from the sign-in token. A token can be up to an hour old, so someone turned off would keep access. Never use `user_metadata`, because people can change their own.
- Put helper functions such as `current_campus()` and `covers_class(uuid)` in a private schema that the API cannot reach. Give each a fixed `search_path`.
- Wrap them as `(select private.current_campus())` in rules, so they run once for each query and not once for each row.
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
- The church admin's chosen campus stays in its own signed, http-only cookie. The server checks it on each request.
- Each kiosk gets its own account with the `kiosk` role.
- Turn on two-step sign-in for church and campus admins.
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
11. Set up the real project with the campuses, class list and first church admin only. No demo data goes in.
12. Try one campus for two or three Sundays, with a paper register beside it, before adding the others.

Steps that cost money, deploy the app or touch real records wait for your clear yes.
