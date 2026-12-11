# Roomiz backend (prototype)

The site can save real sign-ups to a real database. It uses **[Supabase](https://supabase.com)**, a hosted Postgres database with logins built in. The site stays on GitHub Pages and talks to Supabase directly, so there is no server for you to run.

Until you fill in `config.js`, the site stays a browser-only demo and nothing is sent anywhere.

## What gets saved

| Table | Filled by | Who can read it |
|---|---|---|
| `signups` | **Early access** form: name, email, school, move-in term, consent | Staff only |
| `profiles` | Questionnaire answers (no name or email) | Staff only |
| `intro_requests` | **Request intro** clicks | Staff only |
| `package_interest` | **Preview package interest** confirmations | Staff only |
| `outside_candidates` | Staff, from `staff.html` (Found elsewhere) | Staff only |
| `outside_interest` | Staff (students can't add these yet) | Staff only |
| `staff` | You, in the SQL editor | Staff only |

The browser gets a random visitor id, so one person's sign-up, questionnaire and requests can be grouped. Visitors can **only add** rows. They can't read, change or delete anything, not even their own rows. The database enforces this with row-level security, so it holds even though the website's code is public.

## Set it up (about 15 minutes)

1. **Create a project.** Sign up at [supabase.com](https://supabase.com) (the free plan is enough) and create a new project. Pick a region near California (for example *West US*) and save the database password somewhere safe.
2. **Create the tables.** In the dashboard, open **SQL Editor → New query**, paste all of `backend/schema.sql` and click **Run**. Running it again later is safe.
3. **Connect the site.** Open **Project Settings → API Keys** (on older dashboards: **Settings → API**) and copy:
   - the **Project URL**, like `https://abcdxyz.supabase.co`;
   - the **publishable** key (`sb_publishable_…`), or the legacy **anon public** key.

   Paste both into `config.js`:
   ```js
   window.ROOMIZ_BACKEND = {
     url: "https://abcdxyz.supabase.co",
     anonKey: "sb_publishable_..."
   };
   ```
   This key is meant to be public. **Never** put the `secret` or `service_role` key in this repository: it skips every security rule.
4. **Add yourself as staff.**
   - Go to **Authentication → Users → Add user → Create new user**. Enter your email and a strong password, and tick **Auto Confirm User**.
   - Back in the **SQL Editor**, run:
     ```sql
     insert into public.staff (user_id)
     select id from auth.users where email = 'you@example.com';
     ```
   - Repeat for each teammate who needs access.
5. **Stop strangers from creating accounts.** Under **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**. Staff accounts are added by hand in step 4. Without a `staff` row, an account sees nothing anyway, but there's no reason to allow sign-ups.
6. **Publish.** Commit and push `config.js`. After GitHub Pages updates:
   - The **Early access** box on the site says *"Your details are sent securely to the Roomiz team."*
   - Submissions show up on **`staff.html`** (*Staff sign-in* link in the footer) and in Supabase under **Table Editor**.

To go back to demo mode, empty the two values in `config.js`.

## Try it

1. Open the live site and fill in **Early access**.
2. Open `/staff.html`, sign in and check that the sign-up is listed. Change its status.
3. Open the site in a private window and fill in the questionnaire, then click **Request intro**. Both show up in the staff tabs.

## Before taking real customers

This is a working prototype, not a finished product. Before advertising it:

- **Privacy notice.** Write a short privacy page saying what you collect, why, how long you keep it, and how to ask for deletion. Link it next to the consent checkbox. Delete records when asked: open the row in **Table Editor** and delete it.
- **Keep the project awake.** Free Supabase projects pause after about a week with no activity. Check the dashboard before launch, or upgrade to a paid plan for always-on hosting and daily backups.
- **Spam.** Anyone can submit the form. The database rejects bad data (lengths, email format, consent required), but it doesn't limit volume. If spam shows up, add a CAPTCHA (for example Cloudflare Turnstile) checked in a Supabase Edge Function.
- **Who has access.** Only add people who need it to `staff`. Remove someone with `delete from public.staff where user_id = '…';`.
- **Payments.** Not included. When you charge, use a hosted checkout (Stripe Checkout or Payment Links) and record only the payment status here.

## What's still demo-only

These parts still run only in the browser:
- matching against the fictional candidates;
- the move-in planner;
- the student-facing *I'm interested* button on outside candidates;
- automatic matches when a candidate joins;
- notifications.

Moving them to the database needs:
- **student logins** (Supabase Auth with school email), so each student can see their own data;
- a **cleaned-up public view** of outside candidates: first name and lifestyle only, never the handle or link;
- **real messages** (email through a provider such as Resend or Postmark) in place of the notification list.

The tables above leave room for that.
