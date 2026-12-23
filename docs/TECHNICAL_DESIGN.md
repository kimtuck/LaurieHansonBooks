# Technical Design

| | |
|---|---|
| **Status** | Reviewed by an architect; stage 1 built (code in `site/`) |
| **Date** | 2026-12-20 |
| **For** | Whoever builds the site |
| **Related** | [Implementation plan](IMPLEMENTATION_PLAN.md) (order of work), [analytics](ANALYTICS.md), [PRD](PRD.md) (requirements), [Supabase setup](SUPABASE_SETUP.md) (for the owner) |

How the pieces fit together, and the decisions a developer would otherwise have to guess. Items marked *Confirm* rest on documentation or code reading and must be checked once, early in stage 1.

## 1. Environments and releases

| | Local | Test | Live |
|---|---|---|---|
| **Site** | `npm run dev` | Netlify previews, plus the `Design` branch address | Netlify, `release` branch |
| **Database** | Supabase running locally (needs Docker Desktop with WSL2) | Supabase test project | Supabase live project |
| **PayPal** | Sandbox, or a fake in automated tests | Sandbox | Sandbox until the launch tests (LCH-01), then live |
| **Email** | Printed to the console | Sent only to our own addresses | Real |

- **The new site is a second Netlify project**, with base folder `site/`. The existing project keeps serving the old site from `master` and isn't touched. At launch the domain moves to the new project; moving it back is the rollback.
- **Branches:** work on a branch, open a pull request into `Design`, and check the preview. Publish by merging `Design` into `release` **through a pull request**; a branch rule on `release` refuses direct pushes. Each publish costs credits, so group changes.
- Set `Design` as a branch deploy, so it has its own fixed address (`design--<site>.netlify.app`) and pull requests into it get previews. PayPal's sandbox notifications are sent to that fixed address, because preview addresses change. Checked 2026-12-21 in Netlify's pricing: deploy previews and branch deploys use no credits, but **each production deploy uses 15 of the Free plan's 300 a month**. So work is collected on `Design` and merged to `release` in batches, not after every change.
- Until launch, the new project's live address is hidden from search engines (an `X-Robots-Tag: noindex` header and a closed `robots.txt`, until `NUXT_PUBLIC_SITE_INDEXABLE=true`) and can't take real payments. `NUXT_SITE_ENV` stays `test` on every Netlify context until launch, so all events are marked as test.
- Both Netlify projects probably share one monthly allowance, so avoid needless merges to `master`.
- **Regions:** create both Supabase projects in **us-east-2 (Ohio)**, next to Netlify's default server region. *Confirm the Netlify region on the account first.* A database's region can't be changed later without moving it.
- **Windows:** add `.gitattributes` so `*.sql` and `*.sh` files keep Unix line endings. If Docker misbehaves, point `site/.env` at the test project for a while.

**Keys** live in Netlify's settings and in a local `site/.env` that is never committed. `site/.env.example` lists the names without values. Nuxt exposes only `runtimeConfig.public` to the browser. Only the PayPal client ID and the site address belong there; staff sign-in also runs on the server (§6), so no Supabase key reaches the browser.

**Netlify-only features** (cache purge, cache tags, scheduled functions) do nothing during `npm run dev`. Each sits behind a small function, for example `cache.purge(tags)`, which only logs on a developer's machine.

## 2. Data access

**The browser never talks to the database.** It calls our Nuxt server routes, which check the request and use Supabase's secret key through `supabase-js`. Row-level security is switched on for every table with **no public rules**, so a leaked public key reveals nothing.

**Steps that must happen together run inside the database.** Each `supabase-js` call is its own transaction, so anything that must succeed or fail as a whole is a Postgres function called with `supabase.rpc()`:

| Function | What it does in one transaction |
|---|---|
| `create_pending_order` | Reprices the cart from `editions`, takes the next order number from a sequence, saves the order and its items |
| `record_capture` | Locks the order, checks amount and currency against the stored total, saves the payment once per capture ID, marks the order paid only if it was pending, creates shipments and adds the emails to `email_outbox`. Reports whether this call made the change |
| `insert_events` | Saves a batch of analytics events |

Keep these functions few and test them directly. Every function in the public schema is reachable through Supabase's own web address, so each one runs with the caller's rights (`SECURITY INVOKER`). **Every migration that creates a function revokes `execute` from `public`, `anon` and `authenticated` itself.** Postgres lets everyone run new functions by default, and that can't be undone for one schema only (found by the database tests in stage 1). A test fails if any function in `public` can be run with the public key.

Don't connect with a direct Postgres driver: the connection pooler's limits, serverless connection handling and Supabase's IPv6-only direct address aren't worth it at this size.

**Types:** in stage 1 the few row shapes are written by hand in `shared/catalog.ts` and `server/utils/events.ts`, and checked against a real Supabase by the lock-down test. Generated types (`supabase gen types`) are adopted in stage 3, when the data model grows. CI already produces them on every run, for comparison.

**Database changes** are SQL migration files in `site/supabase/migrations`, applied with the Supabase command-line tool. Never edit tables by hand in the dashboard.

- **Changes only add.** A column is added, the code moves over, and only in a later release is the old column removed. A release then works with the database before and after its migration.
- **Migrations go live before the code:** run `supabase db push` against the live project, from a checklist, **before** merging into `release`.
- The automated tests rebuild the database from the migrations on every pull request (`supabase db reset`), so they always replay cleanly.

## 3. Pages and caching

Nitro's Netlify preset turns the `routeRules` below into Netlify cache headers. Remove `nitro.prerender.routes: ['/']` from `nuxt.config.ts` when switching to these rules; otherwise the front page stays a fixed file that no purge can refresh.

| Pages | Rule | How they're produced |
|---|---|---|
| `/`, `/books/**`, content pages | `isr: 86400` | By the server, then kept in Netlify's cache |
| `/cart` | `isr: 86400` | The same page for everyone. Its contents are drawn in the browser, inside `<ClientOnly>` |
| `/checkout`, `/order/**` | `ssr: false`, `no-store` | In the browser; never cached |
| `/admin/**` | `ssr: false`, `no-store`, `noindex` | In the browser; never cached |
| `/api/**` | `no-store` | Never cached |

- **Tags and purge:** each cached page sets `Netlify-Cache-Tag` (`books`, or the book's own address) while it is being produced, so that both the HTML and the matching `_payload.json` carry it. Page changes inside the site load `_payload.json`, never an uncached `/api/books`. Saving a price, shipping charge or availability calls `purgeCache({ tags })` from `@netlify/functions` after the database save. A failed purge is reported to Sentry but doesn't undo the save. *Confirm the purge needs no separate token (stage 4, when the first save exists).* Checked in stage 1: the HTML and `_payload.json` carry the same tag and cache header.
- **Backstop:** if a purge ever fails, a page is at most a day old. Checkout always reprices, so an old price is never charged.
- **The database is slow or paused while the cache is empty.** This happens after every release and every purge. The catalog loader waits at most about 3 seconds for Supabase. If that fails, it draws the page from a copy of the catalog built into the release, says that ordering is briefly unavailable, and asks Netlify to keep that page for only 60 seconds.
- **Errors are never cached:** every error response sets `Netlify-CDN-Cache-Control: no-store` (`server/plugins/headers.ts`), so the question of whether Netlify would keep a 500 never arises. Our headers override the preset's; a test calls the built Netlify function to check this.
- **Tagged links:** Netlify treats each different web address ending as a different page, so every tagged or ad-click link would skip the cache. Cached pages send `Netlify-Vary: query=_lhb`: only that never-used parameter counts, so every other one is ignored. Netlify's documentation disagrees on the default, and this works either way. The browser reads the tags, then removes them from the address bar. Because one copy serves every link, the server drops the query before producing a cached page; otherwise the first visitor's tags would be written into the page and appear in the next visitor's address bar. *Confirmed on the `Design` deploy, 2026-12-21: a tagged link is served from the cache.*
- **Cookies never on cached pages.** Staff sign-in cookies are set only by `/api/admin/*` routes.

## 4. Data model

Rules for every table: money is **whole cents** (`1595`, not `15.95`); times are stored in UTC; reports use Minnesota time (`America/Chicago`); IDs are random UUIDs.

| Table | Key columns | Stage |
|---|---|---|
| `books` | slug, title, age from/to, stage label, blurb, award, illustrator, page count, sort order, SEO text, expected release | 1 |
| `editions` | book, format (`hardcover`, `softcover`, `ebook`; *Cara*'s print format is still unknown, so `softcover` for now), ISBN, availability (`available`, `preorder`, `coming_soon`, `retired`; books are printed on demand, so there is no stock), price, pre-order price, list price | 1 |
| `shipping_rule` | base, per book | 1 |
| `settings` | copies per order, dedication length, the deliberate "no tax" switch | 1 |
| `events` | See §7 | 1 |
| `staff` | Supabase user, name, role | 1 |
| `retail_links` | edition, seller, address | 2 |
| `signups` | email, book, page, source, MailerLite status | 2 |
| `inquiries` | type, contact, message | 2 |
| `orders` | number from a sequence (readable, e.g. `LH-1042`), **hash** of the secret token for the status link, **payment status**, contact, address, book total, shipping, tax, total, PayPal order ID, visit ID, sources, test flag, old ID for imports | 3 |
| `order_items` | order, edition, **one row per copy**, price paid, dedication, shipment, included-with item (for free e-books) | 3 |
| `shipments` | order, **fulfilment status**, carrier, tracking, shipped date | 3 |
| `payments` | order, PayPal capture ID (unique), amount, currency, fee, status, refunds | 3 |
| `webhook_events` | PayPal event ID (unique), type, received, processed | 3 |
| `email_outbox` | order, template, recipient, status, attempts, Resend ID | 3 |
| `tax_rates` | place, rate, whether it covers books, shipping or e-books. Entered by a developer through a migration; no editing screen | 3 |
| `audit_log` | who, what, when | 4 |
| `downloads` | order item, token, expiry, uses | 6 |

**Two separate statuses** replace the PRD's single line:

- **Payment:** `pending` → `paid` → `partly_refunded` / `refunded`; or `failed`. "Abandoned" isn't stored. A checkout is abandoned when a visit logged `begin_checkout` and has no paid order 24 hours later, whether or not an order was created. The order supplies the value where one exists.
- **Fulfilment, per shipment:** `waiting_for_release` → `to_sign` → `ready` → `shipped`; or `on_hold` / `cancelled`. Pre-orders start at `waiting_for_release`, which keeps them off the "ship now" list.

The **test flag** on an order is set by the server, from the environment or a staff action, never from anything the browser sends (SEC-08).

Artwork, colors and testimonials stay in code, keyed by the book's slug, because the book editor is postponed.

## 5. Cart, checkout and payment

**Cart:** kept in the browser's local storage as editions, quantities and dedications, plus the price last shown for each. That price is for display only and is never charged. The server prices the cart whenever it's shown, and checkout points out any price that changed since (CHK-16).

**Limits:** 10 copies per order, then an invitation to ask about bulk orders; 150 characters per dedication. Both are in `settings`, so they can be changed without a release. *Confirmed by the owner.*

**Pre-order and available books together:** a pre-order is bought like any other book. One order, one shipping charge worked out by the usual rule for all the copies, all paid at purchase. The order has two shipments, one now and one at release; the second costs postage but isn't charged separately. *Confirmed by the owner.*

**Tax:** one server function reads `tax_rates`. The rate is zero in test. The live site refuses to take payment until the accountant's rates are entered or the "no tax" setting is chosen on purpose.

**Dedications** are escaped wherever they appear: pages, emails, the signing sheet and the packing slip (SEC-06).

### PayPal

PayPal sits behind a small server module (`createOrder`, `capture`, `getOrder`, `verifyWebhook`) that calls PayPal's REST API with plain `fetch`, not the PayPal server SDK. The automated tests swap in a fake.

- The PayPal order carries our order's UUID in `custom_id` and the readable number in `invoice_id`. Notifications are matched to orders by `custom_id`, never by anything the browser sends.
- Creating a PayPal order sends a `PayPal-Request-Id` (the order's UUID), so a repeat returns the same PayPal order. Capturing sends none: after a declined card the buyer tries another on the same PayPal order, and a repeated request ID would replay the decline. A repeated capture of a paid order answers `ORDER_ALREADY_CAPTURED`, which means "look up the order and record it".
- A repeat of an order's ID gets its status link back only when it brings the same email as the first request. Anyone else gets `start_again`, and the checkout page starts a new attempt; it also starts afresh after an hour, or when an order was given up on (voided, say).
- A payment that doesn't match its order, or that PayPal is still holding after a week, sets the order to `needs_review`: nothing is queued to sign or ship, and the owner gets an `owner_payment_review` email. The buyer sees "Payment being checked".
- Webhook signatures are checked by sending PayPal the notification's body exactly as it arrived. Refunds and reversals are saved but left unprocessed (with a note) until stage 4 acts on them, so they can be replayed then.
- The order sends `amount.breakdown` (books, shipping, tax) and `items[]` that add up exactly, or PayPal refuses it.

**Payment sequence**

1. The checkout page sends the cart, visit ID and source to our server. The server checks and prices it, and logs `begin_checkout`.
2. The buyer enters their details and chooses how to pay. **The server** saves a `pending` order (`create_pending_order`), creates the PayPal order for its own total, and logs `payment_started`.
3. The buyer approves the payment in PayPal, Venmo, the card form or a wallet.
4. The browser tells our server. **The server** asks PayPal to capture the money.
5. If the capture is `COMPLETED`, `record_capture` marks the order paid, creates its shipments and queues the emails, all in **one database transaction**. A capture that is `PENDING` (held for review) isn't paid yet; the order waits for `PAYMENT.CAPTURE.COMPLETED`.
6. The browser shows the confirmation page, or "payment being checked" for a pending capture.

**When something goes wrong**

| Case | What happens |
|---|---|
| Buyer closes the page after approving | PayPal's `CHECKOUT.ORDER.APPROVED` notification makes the server capture |
| Page closes after capture | `PAYMENT.CAPTURE.COMPLETED` marks the order paid |
| Capture held for review | `PAYMENT.CAPTURE.PENDING` leaves it pending; `COMPLETED` or `DENIED` settles it |
| Buyer never finishes | `CHECKOUT.ORDER.VOIDED`, or the scheduled check, marks the order `failed` |
| Notification arrives twice, or both routes run together | Request IDs, unique event and capture IDs, and `record_capture`'s "only if pending" make it happen once |
| A notification never arrives | The scheduled check looks up recent pending orders at PayPal |
| Amount or currency doesn't match the stored total | Not marked paid; the maintainer is alerted |
| Payment refused or refunded in PayPal | `DENIED`, `REFUNDED` and `REVERSED` notifications update the order |

**Notifications:** read the raw body, then verify the signature with PayPal's `verify-webhook-signature`, using that environment's webhook ID, before anything else. Save the event (ignoring duplicates), then process it **if it isn't marked processed yet**, so a crash halfway is finished on PayPal's retry. Reply with an error when processing fails, so PayPal tries again (for about 3 days). A developer-only way to skip verification may exist locally, and a test proves it can't be switched on in live (SEC-08).

**Emails:** sent straight after the order is saved, and retried by the scheduled job. Each uses a Resend idempotency key such as `order-<UUID>-confirmation`, so the browser route and a notification can't both send it. *Confirm the header name.* **Resend account (decided 2026-12-21):** the owner's existing Resend account, which also serves another project. The site's domain is added there with its own sending subdomain, and test and live each get a sending-only key limited to that domain. The free plan's limits (100 emails a day, 3,000 a month) are shared by **every** domain in the account: the other project, test and live. Move to Pro if order emails come near them.

**Order-status links (built in stage 3):** the secret in `/order/<secret>` is an HMAC of the order's ID with `NUXT_ORDER_TOKEN_KEY`, so an email sent later (by a notification or the scheduled check) can still carry the link. Only its SHA-256 hash is stored in `orders.token_hash`, so the database alone can't produce a link. Changing the key breaks links already sent.

**Built in stage 3, for reference:** pricing rules are in `shared/pricing.ts` and repeated in `create_pending_order`; a database test checks they agree, including tax rounding (rates are stored in millionths, so the sums are exact). The order's ID is made by the checkout page for each attempt, so pressing Pay twice makes one order. PayPal is in `server/utils/paypal.ts`; `server/utils/payments.ts` turns captures and notifications into records. A stand-in PayPal (`NUXT_PAYPAL_MODE=fake`) runs the browser tests; the server refuses it on Netlify and on live (SEC-08). The browser tests read what was saved from `/api/internal/memory`, which answers only with the memory store, itself refused on Netlify.

**Pre-orders:** capturing the money when the order is placed is right, since an authorization lasts at most 29 days. PayPal may hold funds for a new seller until tracking is added, so marking a parcel shipped with a USPS, UPS or FedEx tracking number also sends it to PayPal (`sendTrackingToPayPal`, best effort, with `notify_payer: false`, since our own shipping email tells the buyer).

## 6. Staff sign-in

Supabase Auth with an authenticator app, run entirely **on the server** with `@supabase/ssr` (not the `@nuxtjs/supabase` module). Built in stage 4 (`server/utils/staff-auth.ts`, `server/middleware/admin.ts`).

- Server routes handle sign-in, setting up the authenticator, the code check and sign-out (`/api/admin/auth/*`). The session is in `httpOnly`, `SameSite=Lax` cookies (`Secure` over HTTPS), set only by those routes. They use the project's **publishable** key (`NUXT_SUPABASE_PUBLISHABLE_KEY`), never the secret one, so a sign-in can only ever act as that person.
- Server middleware on `/admin/**` and `/api/admin/**` checks the verified token (`auth.getClaims()`), requires the second factor (`aal2`) when that is turned on, and looks the person up in `staff`. Each admin route checks again (`requireStaff`), and price changes require the `owner` role. Hiding a button is never the protection.
- Every admin request that changes something checks the `Origin` header (SEC-06), before anything else.
- **The code step is off for now, at Laurie's request**: the password alone signs in. It is a runtime setting (`staffMfa`, `NUXT_STAFF_MFA=true` turns it on) and all of the code for it stays in place and tested; the browser tests turn it on with a cookie that only the memory store's stand-in sign-in honours. With it off, a stolen password is enough to get in, so staff passwords are long generated ones.
- An authenticator can be set up only by someone signed in with their password who has none yet; replacing one is done by the developer (`scripts/staff.ts reset-authenticator`), so a stolen password alone can never swap it.
- Back-office pages are drawn in the browser (`ssr: false`), are never cached, and are sent with `X-Robots-Tag: noindex`.
- Public registration is off. Staff are added, given passwords, and removed with `scripts/staff.ts`, run by the developer with the secret key. The back office sends no sign-in emails, so the Supabase mailer's limit doesn't matter.
- **Stand-in:** alongside the memory store (browser tests, a developer's machine), a fake sign-in with three fixed people and the code `123456` replaces Supabase Auth (`FAKE_STAFF` in `server/utils/admin.ts`). It can't run on Netlify, because the memory store can't.

## 7. Event log

Columns: ID, time, name, schema version, visit ID, page, book, edition, pre-order flag, quantity, value in cents, destination, device type, source / medium / campaign, first source / medium / campaign, test flag, and a small `props` field for extras that a new event may need, so it doesn't require a migration.

- **Visit ID:** a random UUID made in the browser. The 30-minute rule is one small, tested function, because every past number depends on it.
- **Sending:** the browser collects a page's events for a second and sends them in one request (`fetch` with `keepalive`). When the page is hidden or closed, it sends them at once with `sendBeacon`, as plain text, the one type every browser accepts for beacons.
- A book page logs both `page_view` and `book_view`. Reloads log again. That is fine, because **reports count distinct visits**. Only an event resent with the same ID is dropped.
- Log the first page load and every in-site page change, once each.
- Source, medium and campaign are separate columns. Without tags, source is the referring website and medium is `referral` or `search`.
- **Protecting the allowance:** running out of Netlify credits takes the whole site offline, so abuse of `/api/events` matters more than its normal volume. The route refuses requests from other sites (`Origin`, `Sec-Fetch-Site`), bodies over about 8 KB, and anything that fails a schema check (valibot or zod). It skips bots using the `isbot` package. A Netlify usage alert warns early; moving to the $9 plan is the agreed quick fix. Checked 2026-12-21: the Free plan allows two code-based rate-limit rules per project, set in a function's own `config` (not in `netlify.toml`). Nuxt's server is one function, so the rule for this route is added in stage 2 and tested on a preview. Netlify emails at 50%, 75% and 100% of the month's credits; whether the Free plan gets those emails is unconfirmed, so the owner checks **Usage & billing** now and then. Nothing about the IP address is saved.
- **Our own devices:** opening any page with `?lhb-device=ours` sets a browser flag that marks events as test; `?lhb-device=reset` clears it. Signing in to the back office sets it too.
- **Opt-out:** a switch on the privacy page sets a browser flag that stops collection.
- **Signups:** `signup` is logged when the form is sent. Confirmed totals come from MailerLite, and the report shows both.

## 8. Scheduled jobs

| Job | When | Where |
|---|---|---|
| Keep both databases awake | Daily, from when the operations repository exists (after stage 2, by the owner's choice). Until then a paused project is restored by hand in the Supabase dashboard; the site serves its built-in catalog meanwhile | Private operations repository |
| Encrypted database backup | Nightly, from stage 1 for test and from launch for live | Same |
| Check pending payments, retry emails, add waiting signups to MailerLite (fewer than 5 attempts), reduce events older than 25 months | Every 15 minutes | Netlify scheduled function |
| Test visit, to confirm events are saved | Daily, from launch | Operations repository |

**Netlify job:** `site/netlify/functions/check-payments.mts` (`schedule: '*/15 * * * *'`), because Nitro's own scheduled tasks don't run on Netlify. It calls the internal route `/api/internal/reconcile` with a secret header, so the logic stays in the Nuxt app. Netlify runs scheduled functions only on the live site; in test the same route is triggered by hand or by a test. This keeps the live site's internal secret out of GitHub. It runs about 2,900 times a month; count that in the credit budget.

**Operations repository:** a separate, private GitHub repository. **The owner creates it and enters its database connection details as repository secrets; the developer writes its workflows.** Any failed run emails the owner. Private repositories get 2,000 free Actions minutes a month, which is plenty. *Confirm that GitHub's 60-day pause on scheduled workflows doesn't apply to it.*

- **Backups:** GitHub's machines have no IPv6, so the backup uses Supabase's **session pooler** connection, or `supabase db dump`. The `pg_dump` version matches the server's. A backup includes roles, structure and data, and the `auth` schema, which holds staff accounts. It is encrypted before saving, and copies are kept for 30 days plus one a month for a year. Only the owner holds the key, in a password manager. The e-book files aren't included, since Laurie keeps the originals.
- **Restore test:** load a backup into a scratch local Supabase and run a check query.

## 9. Testing

| What | How |
|---|---|
| Calculations and server code | Vitest |
| Migrations, data rules, the database functions, lock-down by role | Vitest against **PGlite** (Postgres in WebAssembly) with the real migrations, so no Docker is needed. It recreates the parts of a new Supabase project the migrations rely on |
| Cache headers as Netlify will send them | Vitest builds with the Netlify preset and calls the generated function |
| Journeys through the site | Playwright, against a `nuxt build` using the Node server preset, with the in-memory store (and the fake PayPal from stage 3). A second server with an unreachable database checks the fallback |
| PayPal notifications | Recorded sandbox notifications replayed against the local database: approved, completed, pending, duplicate and out of order |
| Database lock-down | Against a real local Supabase in CI: with the public key, every table returns nothing or is refused, and every database function is refused. The same test can be pointed at the test or live project |
| After each preview deploy | A short check that HTML and `_payload.json` carry `Netlify-Cache-Tag`, a second request comes from the cache (`Cache-Status`), and `/api` and `/admin` are `no-store` |
| Before each release | One real sandbox purchase, by hand; too unreliable to automate |

GitHub Actions runs the automated tests (`.github/workflows/site-checks.yml`), with a local Supabase, on every pull request. A branch rule stops merging into `release` when they fail, and Netlify publishes only that branch, so failing code can't go live.

## 10. Hard to change after stage 1

Settle these in stage 1:
- Supabase region (§1).
- Page addresses: `/books/<slug>`, without a trailing slash. Redirects from the old site and the analytics `page` value both depend on them.
- Event columns, with `schema_version` and `props` (§7).
- The 30-minute visit rule (§7).
- The `settings` and `staff` tables, and the order-number sequence (§4).

**Smaller points:**
- Keep the server bundle small, with no PayPal SDK.
- Sentry through `@sentry/nuxt`. Source maps are uploaded only when building `release`.

## 11. Owner decisions

None open. **Settled 2026-12-20:**
- Books are printed on demand, so there is no stock to track and a book can't sell out.
- The repository stays public, so the branch rule on `release` is free. Nothing secret is kept in it.
- A pre-order is charged like any other book: one shipping charge at purchase (§5).
- 10 copies and 150 characters are the right limits; they're settings (§5).
- No early signup page; signups wait for the new site.

## 12. Back office

Built in stage 4. Pages in `site/app/pages/admin/`, routes in `site/server/api/admin/`, shared shapes and checks in `site/shared/admin.ts`.

- **Every change goes through one database function** (`admin_*` in `20261223000100_back_office.sql`), which checks the move is allowed, makes it, and writes a line to `audit_log` in the same transaction: who, what, and the value before. Lines written together keep their order (`clock_timestamp()`). The order page shows them as its history. Notes are audit lines too.
- **Shipments** move `to_sign → ready → shipped`, with `on_hold`, `cancelled` and early release as side moves (`SHIPMENT_MOVES`; the database checks them again). Only paid or partly refunded orders move. Marking shipped queues the buyer's email (`shipment-<id>-shipped`, so it is sent once) and sends tracking to PayPal (§5).
- **Corrections:** an address until everything has shipped; a dedication until its copy has shipped. Tax isn't recalculated.
- **Refunds** are made in PayPal. `PAYMENT.CAPTURE.REFUNDED` goes to `record_refund`, which saves the refund once, sets the order to refunded or partly refunded, cancels unshipped parcels on a full refund, and queues the buyer's email. Notifications that were saved but not finished are replayed by the 15-minute check (`replayWebhooks`, up to 10 tries).
- **Prices and shipping** (owner only): unusual changes (free, above the list price, more than double, less than half) reply `409` with warnings until sent again with `confirm`. Putting a pre-order on sale releases the parcels waiting only for that book. After saving, Netlify's cache is purged by tag (`purgeCache` from `@netlify/functions`, which needs no token inside a Netlify function); if the purge fails, pages catch up within the hour, and checkout always reprices from the database.
- **Reports** (`admin_report`, mirrored in `shared/reports.ts` and checked against it in the database tests): counts visits, not events; a visit counts for every step before the furthest it reached; paid comes from orders, not browser events. An abandoned checkout is a visit that began checkout and had no paid order 24 hours later. Days are Minnesota days. On live, test orders and test events (our devices) are left out; on test sites they are included, and the screen says so. Rates on fewer than 100 visits are marked as too few to judge.
- **Packing slips** never show prices. The address spreadsheet guards against spreadsheet formulas.

