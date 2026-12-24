# Technical runbook

| | |
|---|---|
| **For** | Whoever maintains the site (NFR-27) |
| **Date** | 2026-12-24 |
| **Related** | [Technical design](TECHNICAL_DESIGN.md) (why it is built this way), [launch steps](STAGE_5_SETUP.md), [Supabase setup](SUPABASE_SETUP.md), [analytics](ANALYTICS.md), [operations repository](../ops/README.md), [owner's guide](OWNER_GUIDE.md) |

How to run, check and repair the live site. The design document explains why; this one explains what to do. Customer data is private: never paste real names, addresses or keys into an issue, a chat or the repository.

## 1. The parts

| Part | What it does | Where |
|---|---|---|
| **Site** | Nuxt app in `site/`: pages, checkout, back office (`/admin`), and the server routes under `server/` | Netlify project 2 (`release` branch → live; `Design` branch → test) |
| **Database** | Supabase Postgres: catalog, orders, payments, emails waiting to go out, events, staff, audit log | Projects **lhb-test** and **lhb-live** |
| **PayPal** | Takes the payment; tells the site by webhook (`/api/paypal/webhook`) and when the site asks | Sandbox for test, Live for production |
| **Resend** | Sends every email, from `mail.lauriehansonbooks.com` | The owner's Resend account |
| **MailerLite** | Newsletter list. Signups are saved first, then added | Optional |
| **Scheduled function** | `netlify/functions/check-payments.mts`, every 15 minutes, calls `/api/internal/reconcile` | Netlify, live deploys only |
| **Operations repository** | Private GitHub repository: nightly encrypted backups, keep-awake, daily check of the live site | Templates in `ops/` |
| **Old site** | The Vue and Firebase site at the repository root. Stays deployable until retired (MIG-06) | Old Netlify/Azure project |

**Rules that hold everywhere:** the browser never writes to the database (it has no key that can); the server records payments and orders; money is whole cents; the secret key stays on the server.

## 2. Environments

| | Local | Test | Live |
|---|---|---|---|
| Branch | any | `Design` | `release` |
| `NUXT_SITE_ENV` | `local` | `test` | `live` |
| Database | memory store, or a local Supabase | lhb-test | lhb-live |
| PayPal | `fake` (`npm run dev`) | sandbox | live |

`NUXT_SITE_ENV` is set in `site/netlify.toml` (it is built in, not read at run time). Anything but `live` marks every order and visit as **test**, so reports leave them out. All settings are listed in `site/.env.example` with what each is for. **Never change `NUXT_ORDER_TOKEN_KEY`**: it would break every status link already emailed. Every other key can be replaced (§8).

## 3. Working on the code

From `site/`:

| Command | What |
|---|---|
| `npm run dev` | The site on your machine, with a memory store and a fake PayPal |
| `npm test` | Unit and database tests (the database tests run the real migrations in-process) |
| `npm run typecheck` | Types for the app and the tests |
| `npm run test:e2e` | Builds the site and runs the browser tests (Playwright) |
| `npm run test:lockdown` | Checks a running Supabase refuses the public key everything (needs the keys in `.env`) |
| `npm run storybook` | Every component in isolation. **A new or changed component gets a story** (`app/stories/`) |

**Releasing:** a branch → a pull request into `Design` (a preview deploys) → merge `Design` into `release` **by pull request**. Each production deploy costs 15 of the Free plan's 300 monthly credits, so batch changes. **Migrations go to live first**, with `db push` linked to lhb-live (check `npx supabase@latest projects list` for the ● first), and only then the code that needs them. Migrations only add; never edit one that has been pushed.

## 4. Watching it

- **Daily check** (operations repository): the main pages answer, the site is open to search engines, and a test visit reaches the database. A failure emails the owner.
- **Netlify:** **Logs → Functions** shows the Nuxt server's logs and `check-payments` (every 15 minutes, and what it did: `payments`, `notifications`, `emails`, `signups`). **Usage & billing** shows credits.
- **PayPal developer dashboard:** **Webhooks → Recent deliveries**: any failures.
- **Resend:** the **Emails** tab: every send, with its status.
- **Back office dashboard:** the count of orders needing attention.

Log lines to search for: `[email] … not sent`, `[contact] not saved`, `[events] not saved`, `[purge]`, `[check-payments]`.

## 5. When something is wrong

Run SQL in the Supabase dashboard (**SQL Editor**) on the right project. These only read.

### An order seems to be missing

1. Find it: `select number, email, payment_status, test, created_at, paid_at, failure_reason from orders where email = '<their email>' order by created_at desc;`
2. **`pending`** for more than a few minutes: the buyer approved but the site hasn't recorded the capture. The 15-minute check settles it with PayPal. If it stays pending, find the payment in PayPal; if PayPal took the money, run the check by hand (below) and read its output.
3. **Not there, but PayPal has the payment:** look for the webhook: `select id, type, received_at, processed_at, attempts, last_error from webhook_events order by received_at desc limit 20;`. A row with `processed_at` empty is retried every 15 minutes, up to the attempt limit; `last_error` says why.
4. **`needs_review`:** the captured amount didn't match the order, or PayPal held it for a week. The owner was emailed. Check the payment in PayPal. Don't ship until it is understood.

**Run the 15-minute check by hand:**

```powershell
curl.exe -X POST https://lauriehansonbooks.com/api/internal/reconcile -H "x-internal-secret: <NUXT_INTERNAL_SECRET>"
```

It answers with counts of what it settled, replayed, sent and added.

### An email didn't arrive

1. Is it in the queue? `select id, template, recipient, status, attempts, last_error, sent_at, resend_id from email_outbox order by created_at desc limit 20;`
2. `sent` with a `resend_id`: Resend accepted it; look the ID up in Resend's **Emails** tab. *Delivered* but not in the inbox is the receiving side's filtering (spam, or a company mail gateway): see the plan's open item on corporate inboxes.
3. `pending` with attempts below 5: it will be retried every 15 minutes.
4. `failed`: read `last_error` (a `4xx` such as an invalid address or an unverified sending domain won't fix itself). After fixing the cause, queue it again: `update email_outbox set status = 'pending', attempts = 0, last_error = null where id = '<id>';` and run the check by hand.
5. No row at all: the email was never queued. For a contact message, look in `inquiries`; for an order, the order may not be `paid`.
6. Everything printed to the console instead of sent means `NUXT_RESEND_API_KEY` is empty in that context.

### Checkout fails

Read Netlify's function logs around the time. Common causes: PayPal keys or mode mismatched with the project (a live key with `NUXT_PAYPAL_MODE=sandbox`); a catalog price changed between page and payment (the buyer sees the new total first, which is intended); the live site refusing payment until sales tax is set (`tax_rates`, and `settings.no_tax_confirmed`). The refund and capture flows are in the design §5.

### The site is down, or pages are stale

- **Down:** Netlify's status page, then the deploy list (a failed deploy keeps the last good one live). Roll back from **Deploys → a previous deploy → Publish deploy**.
- **Credits used up:** the whole site goes offline. Upgrade to the $9 plan; the quick fix is agreed (design §7).
- **Stale price on a page:** checkout always charges the saved price. Pages refresh when a price is saved (`[purge]` logs show if that failed); otherwise they are at most a day old. If needed, clear Netlify's cache from its caching settings, or trigger a new deploy.
- **The database is paused** (a free project unused for a week): **Restore project** in Supabase. While it is down the site serves its built-in catalog snapshot, but can't take orders. The keep-awake job exists to prevent this.

### Staff access

From `site/`, with the project's address and secret key in `.env` (then delete the key line):

```powershell
node --env-file=.env scripts/staff.ts list
node --env-file=.env scripts/staff.ts add <email> "<name>" [--owner]
node --env-file=.env scripts/staff.ts reset-password <email>
node --env-file=.env scripts/staff.ts reset-authenticator <email>
node --env-file=.env scripts/staff.ts remove <email>
```

Test and live have separate staff. Passwords are printed once: pass them on in person or by phone. The authenticator code step is off (`NUXT_STAFF_MFA` empty) at the owner's request.

## 6. Data

**Backups:** nightly in the operations repository: each database is copied, **restored into a scratch project and checked**, then encrypted with the owner's key. Copies are kept 30 days, plus one a month for a year. To open one, see `ops/README.md` ("The backup key"). **The key is only in the owner's password manager**: without it the backups are unreadable. Test a restore by hand before launch, and again twice a year.

**Restoring after a bad change:** don't restore over live. Restore the backup into a scratch project, copy the affected rows back with SQL, and note it. Orders and payments are never deleted by the site; `audit_log` records every staff change.

**Retention:** events are reduced after 25 months by the 15-minute check. Customer data stays as long as the business needs the orders: no customer-facing deletion tool exists, so a request to delete data is done by hand in SQL, keeping what tax records require.

**Analytics:** how events are collected, marked as test and counted is in [ANALYTICS.md](ANALYTICS.md). Staff browsers are marked as "ours" when they sign in; `?lhb-device=ours` does it by hand.

## 7. Migrations

`site/supabase/migrations/` holds every change to the database, in order. Add a new file; never edit an old one. New functions the server calls are for the server only: revoke from `public, anon, authenticated`, grant to `service_role`, and add the function to the list in `tests/supabase/lockdown.test.ts`. `npm test` applies all of them to a fresh in-process database and tests the functions; run `db push --dry-run` against the target project before pushing.

## 8. Changing keys

| Key | How |
|---|---|
| PayPal secret | New secret in the app (Live); update `NUXT_PAYPAL_SECRET` in Netlify; redeploy |
| Resend key | Create a new key (sending only, one domain); update `NUXT_RESEND_API_KEY`; redeploy; delete the old key |
| Supabase secret key | Create a new secret API key in Supabase; update Netlify and the operations repository secrets; delete the old one |
| `NUXT_INTERNAL_SECRET` | One variable, read by the site and the scheduled function; change it, redeploy |
| `NUXT_ORDER_TOKEN_KEY` | **Never.** Links already emailed would stop working |
| A staff password | `scripts/staff.ts reset-password` |

If a secret may have leaked, replace it at once, then look for use of the old one in the provider's logs.

## 9. Open items to remember

- The reply and spam filtering of order emails at some company inboxes (see the plan).
- Netlify's rate limit on the forms and checkout (stage 2 note).
- The retired old site's Firebase project, until MIG-06 is done.
