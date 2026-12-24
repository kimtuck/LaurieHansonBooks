# Implementation Plan

| | |
|---|---|
| **Status** | Tools (§3) and postponed items (§5) approved by the owner 2026-12-20 |
| **Date** | 2026-12-20 |
| **Related** | [PRD](PRD.md), [technical design](TECHNICAL_DESIGN.md) (how to build it), [analytics](ANALYTICS.md), [Amazon topics](AMAZON.md) |

The PRD says **what** to build. This plan says in what order, with which tools, and how we know each stage is done. IDs such as CHK-11 refer to the PRD.

## 1. What drives the order

- ***Cara Nose It All* is expected in March 2027.** Pre-orders are only worth something before then, so working checkout comes before the fuller back office and marketing tools.
- **The sales funnel must be measured from the first day.** Analytics is built into each stage, not added at the end.
- **No paid order may be lost.** The server, not the buyer's browser, records payment.
- **Launch with the least that lets Laurie sell and ship.** Everything else follows.

## 2. Where we are

- **Done:** PRD, front page design, and the front page built in `site/`.
- **Not built:** every other page, cart, checkout, database, back office, email and analytics. Links from the front page lead nowhere yet.
- **Live site:** still the old one, and unchanged.

## 3. Tools

Approved by the owner 2026-12-20, with the goal of **running on free plans wherever possible**.

| Need | Choice | Free plan | What to watch |
|---|---|---|---|
| Website and back office | **Nuxt**, one app in `site/` | Open source | |
| Hosting | **Netlify** | 300 credits a month | **The site goes offline until the next month if credits run out.** See below |
| Database, staff login, e-book files | **Supabase** | 2 projects, 500 MB of data and 1 GB of files each | Pauses after a week without use; don't count on backups |
| Payments | **PayPal** | No monthly fee expected; a fee on each sale | See "Payment options" |
| Order emails | **Resend** | 3,000 a month, 100 a day | Extra emails are refused, not delayed |
| Newsletter | **MailerLite** | 250 subscribers, 2,500 emails a month | Sending stops above 250 subscribers; then about $12 a month |
| Error alerts | **Sentry** | 1 user | Only one person can sign in |
| Analytics | **Our own event log** | Uses the Supabase database | See [ANALYTICS.md](ANALYTICS.md) |

Limits were looked up on 2026-12-20, partly from third-party sites. Confirm each one when signing up.

**Living within the free plans**

- **Netlify:** each release to the live site costs 15 credits and each GB of traffic costs 20, with small charges for requests and server time. Six releases and 2,000 visits would use very roughly half the allowance. So we test on preview addresses, group changes into fewer releases, keep images small, and check usage weekly. Move to the next plan ($9 a month) for busy periods such as the *Cara* launch and the holidays, when being offline would cost sales. If the existing account is on an older plan, its limits may differ.
- **Supabase pausing:** a small daily job uses both databases, from stage 1, which should keep them awake. An alert warns us if one pauses.
- **Supabase backups:** we make our own encrypted copy every night and store it privately, never in this public repository. A restore is tested before launch (NFR-21).
- **Two projects** is exactly enough for one test and one live database.

The first paid upgrade to consider is Supabase ($25 a month) once orders are regular, for automatic backups and no pausing.

**Payment options**

One PayPal account can offer **PayPal, Venmo, credit and debit cards, Apple Pay and Google Pay**. The last two need PayPal's "Expanded Checkout", which requires an application, so apply during stage 1. If it isn't approved in time, launch with PayPal, Venmo and PayPal's standard card option.

Approximate fees, which matter at these prices:

| Sale | PayPal or Venmo (3.49% + $0.49) | Card, Apple Pay or Google Pay (2.89% + $0.29) |
|---|---|---|
| One $5 book + $4 shipping | $0.80 | $0.55 |
| *Cara* pre-order, $15.95 + $4 shipping | $1.19 | $0.87 |
| E-book at $1.99 | $0.56 (28% of the sale) | $0.35 (17%) |

A second provider such as Stripe isn't needed at launch. It would add another account and more to reconcile for options PayPal already covers.

**One change to what exists:** the front page is currently built as fixed files. Prices must change everywhere as soon as Laurie edits them (BO-31), so pages will instead be produced by the server and cached, then refreshed when a book changes. Search engines still get complete pages.

**Ground rules**

- Prices, shipping and totals are calculated on the server (CHK-11).
- Test and live setups are separate, each with its own database and PayPal account (NFR-24).
- Tests run on every change. A failure blocks release.

## 4. Stages

### Stage 0: Protect what exists
*Handled by the owner, by hand (decided 2026-12-20). Doesn't hold up the other stages.*

- SEC-01, SEC-02 and SEC-09 from the PRD
- Back up the existing orders (MIG-01)
- Netlify serves the live site. Automatic deployment to Azure is switched off in the GitHub workflow, effective once that change reaches `master` (Q18)
- List who holds each account (Q17)

**Done when:** credentials are replaced, access to customer data is verified from outside, and a backup has been opened and checked.

### Stage 1: Foundation

- Test and live environments, secrets, automated tests, preview addresses and nightly backups
- Daily job that keeps both free databases awake
- Owner applies for PayPal Expanded Checkout
- Supabase projects in the region chosen in the [technical design](TECHNICAL_DESIGN.md) §1, and the other choices in its §10 that are hard to change later
- Stage 1 tables (books, editions, shipping rule, settings, staff, events). Later tables arrive with the stage that needs them, but follow the full design agreed now
- Book details move from `books.ts` into the database; pages switch from fixed files to server-produced and cached, with a built-in copy of the catalog for when the database can't be reached
- **Analytics:** event log, `/api/events`, visit ID and source, with page views recorded on the front page

**Done when:** the front page runs from the database on a preview address, and a visit to it appears in the event log.

**Status, 2026-12-21: done.** On `design--lauriehansonbookssite.netlify.app` the front page reads the catalog from the test database, is cached for a day (tagged links share the copy), and a visit was saved in the event log. Still open: the branch rule on `release` (step 3 below). The owner moved the operations repository (step 4) to after stage 2. Until then nothing keeps the databases awake: a project unused for a week is paused, and is restored with **Restore project** in the Supabase dashboard. The site shows its built-in catalog meanwhile, and nothing is lost.

**Status, 2026-12-20:** the code is done and tested locally (types, unit, database, Netlify headers and browser tests). It waits on the owner's setup:
1. Create the second Netlify project (base `site`, production branch `release`, branch deploy `Design`).
2. Create the two Supabase projects in the chosen region, apply the migrations (`supabase db push`), and enter the keys in Netlify. Step by step in [SUPABASE_SETUP.md](SUPABASE_SETUP.md).
3. Turn on the branch rule on `release` that requires the two "Site checks" jobs.
4. Create the operations repository from `ops/`.

Then confirm the *Confirm* items in the technical design on the first preview.

### Stage 2: Book pages and content

- Three book pages, the books list with comparison and "who is this for?" (BK-01 to BK-05, CHO-01 to CHO-03)
- Picture gallery first. The page-turning viewer (BK-07) follows after launch, since the gallery is also its fallback
- Email signup on the front page as well as the *Cara* page (WEB-05)
- *Cara* page: list price, pre-order price, expected date, e-book note and email signup (NEW-02, NEW-03, NEW-06)
- About, signed copies, libraries and schools, contact with notification emails (EM-05), policies with an analytics opt-out, and a real 404 page
- Keyword research before writing titles and descriptions (SEO-13)
- Search basics: titles, descriptions, structured data, sitemap, and redirects from old addresses (SEO-01 to SEO-10)
- **Analytics:** book views, Amazon and library clicks, signups

**Done when:** every link works (buying buttons stayed switched off until stage 3), pages pass the accessibility and speed targets on a phone, and Laurie has approved the wording.

**Status, 2026-12-22: built, waiting for Laurie's review.** Book pages, the books list, signups, and now About, Signed copies, Libraries and schools (with the bulk and visit form), Contact (saved, then emailed to the owner), Shipping and returns (with terms of sale), Privacy (with the switch that turns off visit counting), a 404 page with helpful links, `sitemap.xml`, permanent redirects from the old addresses (any capitalisation, with or without a trailing slash) and structured data (`Book`/`Offer`, `BreadcrumbList`, `Person`, `Organization`). Still open:
- Laurie approves the wording, especially the About facts and the shipping, returns and privacy pages (the returns wording follows Q21's default: new date emailed, refund offered).
- Keyword research (SEO-13), photos of real inscriptions for Signed copies (PG-02), share images (SEO-08), library catalog links (Q2).
- Accessibility and speed checks on a phone, on the `Design` preview.

### Stage 3: Cart, checkout and pre-orders

- Cart with a dedication for each copy, and an order limit (CHK-01, CHK-03, CHK-10)
- Checkout with shipping, tax, PayPal, Venmo and cards (CHK-02, CHK-05, CHK-06, CHK-13, CHK-14, CHK-16), plus Apple Pay and Google Pay if PayPal approves them (CHK-07)
- The server records payment from PayPal's notification, even if the buyer closes the page (CHK-12)
- Pre-orders: paid when ordered, the expected date shown before payment, and kept apart from orders to ship now
- Order confirmation email, owner alert and order status page (EM-01, EM-04, POST-01, POST-02)
- **Analytics:** add to cart, begin checkout, start payment, payment failures, and visit ID and source saved with each order

**Done when:** automated tests cover prices, shipping, tax and a full purchase; closing the browser straight after paying still produces an order; and each funnel step is recorded exactly once.

**Status, 2026-12-22: code done and tested locally; waits on the owner's setup.** Cart with a dedication and live preview for each copy, the copy limit with a bulk-order invitation, one-screen checkout, PayPal's buttons (PayPal, Venmo, cards), capture recorded by the server from the browser, from PayPal's notifications or from the 15-minute check, pre-orders on their own shipment, confirmation and owner emails through the outbox, and the order page behind a secret link. Tested: prices, shipping and tax in the server and the database agree; a full purchase; a declined card; a notification arriving when the buyer closed the page, and twice; `begin_checkout` and `payment_started` once each per visit. The browser tests use a stand-in for PayPal that the server refuses on Netlify and on live.

Owner's setup, in this order (step by step in [STAGE_3_SETUP.md](STAGE_3_SETUP.md)):
1. Apply the migrations to test: `supabase db push` (adds `inquiries` and the order tables).
2. PayPal developer dashboard, sandbox: create a REST app. Add a webhook to `https://design--<site>.netlify.app/api/paypal/webhook` with the events `CHECKOUT.ORDER.APPROVED`, `CHECKOUT.ORDER.VOIDED` and `PAYMENT.CAPTURE.*`.
3. In Netlify (test contexts): `NUXT_PAYPAL_MODE=sandbox`, `NUXT_PAYPAL_CLIENT_ID` and `NUXT_PUBLIC_PAYPAL_CLIENT_ID` (the same value), `NUXT_PAYPAL_SECRET`, `NUXT_PAYPAL_WEBHOOK_ID`, `NUXT_ORDER_TOKEN_KEY` and `NUXT_INTERNAL_SECRET` (long random strings, different for test and live, never changed), `NUXT_OWNER_EMAIL`, and for Resend `NUXT_RESEND_API_KEY`, `NUXT_EMAIL_FROM`, `NUXT_EMAIL_REPLY_TO`. `NUXT_STATEMENT_NAME` once PayPal shows the name on statements. `site/.env.example` explains each.
4. One sandbox purchase by hand on the `Design` address, with a sandbox buyer account, and a check that both emails arrive.

Still open: Apple Pay and Google Pay (CHK-07) wait for PayPal's approval; sales tax rates (CMP-01) block taking money on live until entered or "no tax" is set; refunds made in PayPal are kept as notifications and applied to orders in stage 4 (done); generated database types (technical design §2) weren't adopted, as the hand-written shapes are still few and tested.

### Stage 4: The back office needed for launch

- Staff sign-in with MFA (BO-01); built, then turned off at Laurie's request (`NUXT_STAFF_MFA=true` turns it back on)
- Orders: list, detail, signing sheet, packing slip, mark as shipped, shipping email (BO-10 to BO-13, BO-15, BO-17, EM-02)
- Refunds made in PayPal are reflected on the order, and the customer is emailed (EM-03)
- Edit prices, the pre-order price and shipping charges (BO-31, BO-33). No stock tracking: books are printed on demand
- **Analytics:** sales funnel report with the number of abandoned checkouts, dashboard summary, top pages, Amazon and library clicks, and exclusion of staff and test activity (RPT-04, RPT-08, RPT-09, BO-04, BO-45)

**Done when:** Laurie handles a practice order from email alert to shipped without help, and the funnel report matches a scripted set of test visits and orders.

**Status, 2026-12-24: done.** The owner confirmed nothing is left in stage 4. (Earlier note, 2026-12-23: code done and tested locally; waits on the owner's setup and Laurie's practice run.) Staff sign-in with an authenticator app (built, and turned off for now at Laurie's request); dashboard with the work waiting and the last 30 days; orders by tab (to sign, ready to mail, pre-orders, needs attention, shipped, unpaid, refunded) with search and filters; the order page with its history, notes, and corrections to the address and dedications; a printable signing sheet; packing slips without prices and an address spreadsheet; marking parcels signed and shipped, one at a time or together, with the buyer's shipping email and the tracking number sent to PayPal; refunds made in PayPal recorded with the buyer's email; prices, pre-order prices and shipping with "are you sure?" for unusual changes and a cache purge; reports with the funnel, abandoned checkouts, top pages, Amazon and library clicks and payment failures. Tested: each back-office change in the database and the memory store; the report in SQL against the TypeScript version; in the browser, sign-in (wrong password, wrong code, first-time set-up, non-staff), refusals without a sign-in or from another site, a practice order from alert to shipped, a refund, a price change, and the funnel against scripted visits and a real checkout.

Owner's setup (step by step in [STAGE_4_SETUP.md](STAGE_4_SETUP.md)): push the migration to test; turn off sign-ups and check the authenticator option in Supabase Auth; add `NUXT_SUPABASE_PUBLISHABLE_KEY` to Netlify's test contexts; add Laurie with `scripts/staff.ts`; then Laurie's practice order, a sandbox refund and a price change on `Design`.

Still open: the Netlify cache purge and `scripts/staff.ts` are tested only on a computer, not yet against Netlify and the test project; the funnel check on real data waits for the practice run.

### Stage 5: Launch

- Real low-value purchases and refunds with each payment method (LCH-01)
- **TODO, blocks launch: fix and test email from Resend to corporate mail.** On 2026-12-23 a test order's confirmation to `robert.hanson@solutiondesign.com` showed **Delivered** in Resend but never reached the inbox (a copy to a Gmail address arrives fine; the Bcc to the owner is fine). Already tried without effect: checking Junk, the sender's SPF and DKIM, and a DMARC record (`p=none`) on the domain. Next: ask the recipient's IT for a mail trace using the Resend message ID and ask for `mail.lauriehansonbooks.com` to be allowed; test other corporate and consumer providers (Outlook.com, Yahoo, iCloud) and mail-tester.com; if it still fails, consider a dedicated sending domain with warm-up, or a different sending setup. Done when order, shipping and refund emails reach a corporate inbox and an Outlook.com inbox.
- ~~Old orders imported and checked against PayPal (MIG-02 to MIG-05)~~ **Dropped by the owner, 2026-12-24:** no old orders or customers are imported. The stage 0 backup (MIG-01) is the only record of them
- Short owner's guide and technical runbook (NFR-27)
- Search Console, error alerts and the daily analytics check switched on
- Domain moved to the new Netlify project, with the old one kept ready to restore (LCH-04). The old database is retired once real orders have gone through the new site (MIG-06)
- Remaining LCH items, with final approval from Laurie

**Done when:** a real order has gone from payment to shipping on the new site, and it appears in the funnel report.

**Status, 2026-12-24: the code and the writing are done; the launch itself waits on the owner and on the blockers below.** Step by step in [STAGE_5_SETUP.md](STAGE_5_SETUP.md). Built and tested:
- **Owner's guide and technical runbook (NFR-27):** [OWNER_GUIDE.md](OWNER_GUIDE.md) and [RUNBOOK.md](RUNBOOK.md). The developer's contact line in the guide is still blank.
- **Daily check of the live site:** `ops/workflows/daily-check.yml` for the operations repository: the main pages answer, the site is open to search engines, and a test visit is saved.
- Already in the site from earlier stages: the redirect map (SEO-04), `sitemap.xml` and `robots.txt` (SEO-05), and the switch from hidden to live in `netlify.toml`.

Still for the owner (each is a section of the setup guide): the blockers in §1 of that guide (sales tax, order emails reaching company inboxes, Laurie's approvals, the PayPal live app); the live database; Netlify's live values; real low-value payments (LCH-01); Laurie's mock order (LCH-05); the switch and the domain move; Search Console and Bing; the operations repository's live secrets; and retiring the old site once real orders have gone through.

### Stage 6: *Cara Nose It All* release
*Tied to the release date, expected March 2027.*

- Secure e-book downloads in EPUB and PDF (NEW-07, NEW-08)
- E-book sold on its own, and included with print copies. Pre-order buyers receive their links
- Final cover and text; book switched from pre-order to available
- Pre-orders signed and shipped; launch email sent to the signup list (NEW-04)
- Amazon link added, once the listing exists

**Done when:** every pre-order has shipped with its e-book link sent, and both editions can be bought.

### Stage 7: Grow

Chosen in order of what the funnel shows. Candidates:

- Detailed reports for sources, books and individual abandoned checkouts
- The postponed items in §5
- Newsletter automations: review request, cross-sell, abandoned checkout (MKT-02 to MKT-06)
- Promotions (BO-32)
- News and articles for search (PG-07, SEO-17)

## 5. "Must have" items postponed until after launch

Approved by the owner 2026-12-20. The PRD marks these as must-haves. Postponing them lets pre-orders open sooner. Each has a workable substitute until it's built.

| Item | What it is | Until then |
|---|---|---|
| **Page-turning viewer** (CHO-04, BK-07 to BK-10) | Book pages that turn like a real open book | A simple picture gallery of the same pages |
| **Manual order entry** (BO-14) | Adding sales from fairs, cash or checks to the system | Keep a list; enter them later |
| **Book editor** (BO-30, NEW-01) | Adding a book or changing its text and pictures without a developer | A developer makes the change. Laurie can still edit prices and shipping herself |
| **Customer records** (BO-40) | A page for each customer with their order history | Search the orders by name or email |
| **Detailed sales reports** (RPT-01) | Sales by period, book and channel | The dashboard shows orders and revenue |
| **Spreadsheet export** (RPT-02) | Downloading orders for bookkeeping | A developer exports them on request |
| **Sales tax report** (RPT-03) | Tax collected by period and state | Tax is still charged and saved with every order; a developer runs the totals when a return is due |
| **Late-order alert** (part of BO-19) | A warning when an order hasn't shipped in time | The order list shows the oldest first. New-order alerts are included at launch |

The **Morris Animal Foundation** page and mention (WEB-03, PG-03) also wait, because the wording isn't approved yet (Q14).

Every other must-have is due by launch, or by the *Cara* release for e-book items.

## 6. What depends on what

```
Stage 0  (independent)
Stage 1 → Stage 2 → Stage 3 → Stage 4 → Stage 5 → Stage 7
                                            ↓
                                  Stage 6 (also needs the finished book)
```

**If time runs short before March:** open pre-orders first, and leave e-book downloads until the release, since nobody can download before then. Don't cut server-recorded payments, analytics collection or the shipping basics.

## 7. Decisions and content needed

| Needed by | What | From | If undecided |
|---|---|---|---|
| Stage 1 | Netlify, Supabase and PayPal sandbox set up, with keys entered by the owner | Owner | Blocks the parts of stage 1 that need them |
| Stage 2 | *Good Girl, Karma* cover, interior pages, About text and photos | Laurie | Stand-in cover stays; interior pages limited to what we have |
| Stage 2 | Newsletter service (Q4) | Laurie | MailerLite |
| Stage 2 | Library catalog links (Q2) and Amazon links | Laurie | Hidden until supplied (CH-05) |
| Stage 3 | Shipping fee | Owner | Today's $3 plus $1 per book |
| Stage 3 | What happens if the March date slips (Q21) | Owner | New date emailed, refund offered |
| Stage 3 | Sales tax, including on e-books (CMP-01) | Accountant | **Blocks launch** |
| Stage 5 | Privacy, returns and shipping policies approved | Laurie | Blocks launch |
| Stage 5 | Order emails reaching corporate inboxes (Resend says delivered; see the Stage 5 TODO) | Owner, with the recipient's IT | **Blocks launch** |
| Stage 6 | Final e-book files, cover and price (Q24) | Laurie | $1.99 placeholder price |

## 8. Main risks

| Risk | How the plan handles it |
|---|---|
| Pre-orders open too late to matter | Checkout comes before other features; the rest is deferred to stage 7 |
| The release date slips after people have paid | Expected date shown before payment; offering a refund is proposed but not yet decided (Q21) |
| A paid order goes missing | Server records payment; monthly comparison with PayPal |
| Few visitors, so the funnel says little | Show counts, avoid early conclusions, and promote alongside the build |
| A free plan runs out and the site goes offline | Weekly usage check, a usage alert, few releases, a guarded event address, and a paid month for busy periods |
| Too much to maintain | One app and few services; features added only when the funnel supports them |

## 9. Next step

Stage 1. The owner handles stage 0 separately.
