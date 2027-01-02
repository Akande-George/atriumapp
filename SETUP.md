# Setting up Atrium

**Do not enter real children's details yet.** First finish the list at the end of `docs/DATA-PROTECTION.md`.

Atrium keeps everything in Supabase. There is no demo data and no demo sign-in.

## 1. Prepare Supabase

1. In your Supabase project, open "SQL Editor".
2. Run these files from `supabase/migrations`, one at a time, in this order. Run each one once.
   1. `20261223140322_tables_and_access.sql`
   2. `20261223141550_match_app_rules.sql`
   3. `20261223143536_server_functions.sql`
   4. `20261230100000_pickup_code_for_each_person.sql`
   5. `20261230110000_delete_a_service.sql`
   6. `20270102120000_workers_fill_in_details.sql`
3. Open "Authentication", then "Users". Add a user with your own email and a strong password. Tick the box that confirms the email.
4. Open `supabase/setup/first-details.sql`, put your email and name in the two lines marked "CHANGE", and run it. It adds the campuses, the class list and you as head admin.
5. Under "Authentication", in the sign-in settings, turn off new sign-ups. Only people you add should have an account.

## 2. Fill in the settings

Put these in a file named `.env.local` in this folder. They are under "Project Settings", then "API Keys". Never paste them into a chat or save them in git.

| Name | What it is |
| --- | --- |
| `SUPABASE_URL` | The project's address |
| `SUPABASE_PUBLISHABLE_KEY` | Starts with `sb_publishable_` |
| `SUPABASE_SECRET_KEY` | Starts with `sb_secret_`. Anyone with this key can read everything |

To send invitations by email, also add these three. Without them everything works, but you send each link yourself.

| Name | What it is |
| --- | --- |
| `RESEND_API_KEY` | Starts with `re_`. Make one in Resend with "Sending access" only |
| `EMAIL_FROM` | The sender, for example `Atrium <atrium@your-domain.org>`. The domain must be verified in Resend |
| `APP_URL` | Where the app is, for example `https://atrium.your-domain.org`. Links in emails open here |

In Resend, open "Domains", add a domain the church owns and add the records it shows to that domain's DNS settings. Until it is verified, Resend sends only to your own address. Leave click tracking off, because it would pass the secret links through another address.

Then run `npm run supabase:check`. Every line should say "OK".

Where the app is hosted, add the same names to the hosting account's settings, then deploy again.

## 3. Run the app

1. Install Node.js 22.22 or later.
2. Open a terminal in this folder and run `npm install`.
3. Run `npm run dev` and open http://localhost:3000.
4. Sign in with the email and password you made in Supabase.

## 4. Set up a campus and add people

1. Choose a campus in the menu, open "Blocks" and finish setup.
2. Open "Atrium Leaders" and choose "Invite Atrium Leader". Fill in the name, email and role.
3. They are emailed a link to choose a password. The same link is shown to you, to copy or send on WhatsApp. It works once, for 3 days. For a new one, choose "Password link" beside their name.
4. They open it, choose a password and are signed in.
5. For a kiosk, invite an account with the role "Kiosk" and open its link on the tablet. Kiosks are not emailed.

Someone who forgets their password chooses "Forgot your password?" on the sign-in page and gets a link by email, which works for 1 hour. This is also how a head admin changes theirs. It shows only once email is set up. Kiosks need a new link from "Atrium Leaders".

Supabase's own "Invite user" and "Send password recovery" emails do not work with Atrium, because it has no page for them.

If many people sign in from the church in the same few minutes and some are refused, raise the sign-in limit under "Authentication", then "Rate Limits". Supabase sees all of them as one address, the app's server.

## Import children from a file

1. Sign in as the HOD or an admin and open "Children", then "Import".
2. Choose "Download empty file" and fill in one row for each child.
3. Choose the file. Atrium lists any rows with a problem, and nothing is saved yet.
4. Choose "Import" to save the rows that are ready.

## Check that everything works

The tests use made-up people in a small database of their own. They never touch your Supabase project.

1. Run `npm run lint`.
2. Run `npm run typecheck`.
3. Run `npm test`.
4. Run `npm run build`.
5. Run `npm run test:e2e`. This needs Google Chrome installed.

## Guides

- `docs/WORKER-GUIDE.md`: one page for workers, ready to print
- `docs/DATA-PROTECTION.md`: what to confirm about consent and keeping records before launch
- `SUPABASE-PLAN.md`: how the database is built, and what is left to do
