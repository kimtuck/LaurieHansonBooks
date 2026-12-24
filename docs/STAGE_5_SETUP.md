# Launching the new site (stage 5)

| | |
|---|---|
| **For** | The owner, taking the new site live |
| **Date** | 2026-12-24 |
| **Time needed** | About half a day for the steps, spread over a few days because of the waiting in §1 and §7 |
| **Related** | [Stage 3 setup](STAGE_3_SETUP.md) (PayPal, Resend), [Stage 4 setup](STAGE_4_SETUP.md) (back office), [Supabase setup](SUPABASE_SETUP.md), [implementation plan](IMPLEMENTATION_PLAN.md) (stage 5), [runbook](RUNBOOK.md), [owner's guide](OWNER_GUIDE.md) |

Everything up to now has run on the **test** site and the **test** database. Launch moves the real domain to the new site, with the real database, real PayPal and real emails. The order matters, so follow the sections in turn:

1. Things that **block launch** and must be settled first.
2. Prepare the **live database**.
3. Give Netlify the **live values**, with the site still hidden.
4. **Real payments** on the hidden site (LCH-01).
5. Laurie's **mock order** and sign-off (LCH-02, LCH-05).
6. **Go live**: the switch, then the domain.
7. **After launch**: search engines, alerts, backups, the daily check.
8. **Rolling back**, if it goes wrong.

**Old orders and customers are not imported** (the owner's decision, 2026-12-24). The new site starts with no orders. The old site's orders stay where they are, in Firebase, as a record.

As before, keys and passwords go only into your password manager and Netlify: never into a chat, an email or the repository. Commands run from the repository's **`site`** folder unless said otherwise.

## 1. Settle these first

Nothing else in this guide takes real money until these are done. Start the ones that involve other people now.

| Blocks launch | What | Who |
|---|---|---|
| **Sales tax** (CMP-01) | The accountant's rates, or "no tax" confirmed on purpose. The live site refuses payments until one of these is set. I enter the rates in a migration | Accountant, then me |
| **Order emails reaching real inboxes** | An order confirmation to a company address showed *Delivered* in Resend but never arrived. Fix and test this: see the TODO in the [plan](IMPLEMENTATION_PLAN.md) stage 5. Buyers on Gmail and personal accounts are fine | You, with the recipient's IT |
| **Policies approved** | Privacy, returns and shipping wording (stage 2) | Laurie |
| **Content checklist signed off** (LCH-02) | The pages and wording in PRD §17 | Laurie |
| **PayPal live app** | An app under **Live** in the PayPal developer dashboard (not Sandbox), with its client ID and secret. Ask for **Expanded Checkout** if Apple Pay and Google Pay are wanted (CHK-07); approval can take days | You |

## 2. The live database

The live project is **lhb-live**. Check which project you're linked to **before every `db push`**: pushing to the wrong one is the easiest mistake here.

```powershell
npx supabase@latest link --project-ref <live project ref>
npx supabase@latest projects list
npx supabase@latest db push --dry-run
```

`projects list` marks the linked project (●): it must be the live one. The dry run lists every migration the live project hasn't got, which is **all eight**, ending with `20261223000100_back_office.sql`. If that's not what you see, stop. Otherwise:

```powershell
npx supabase@latest db push
npx supabase@latest migration list
```

Eight migrations should show in both columns. Then link back to **test**, so a slip later can't touch live.

In the live project's dashboard:
- **Authentication → Sign In / Providers:** sign-ups turned off.
- **Table Editor:** no table says "Unrestricted". **Advisors → Security Advisor:** no errors.

Then add Laurie as staff on **live** (test and live keep separate staff lists and passwords). Put the **live** address and secret key into `site/.env` for this one command, then delete the key line:

```powershell
node --env-file=.env scripts/staff.ts add <Laurie's email> "Laurie" --owner
```

Put the printed password in the password manager and give it to Laurie in person or by phone.

## 3. Netlify's live values

In the new project's **Production** context (Project configuration → Environment variables). Stage 3 §4 explains how to enter each.

| Variable | Live value |
|---|---|
| `NUXT_SUPABASE_URL`, `NUXT_SUPABASE_SECRET_KEY`, `NUXT_SUPABASE_PUBLISHABLE_KEY` | the **live** project's |
| `NUXT_PAYPAL_MODE` | `live` |
| `NUXT_PAYPAL_CLIENT_ID`, `NUXT_PUBLIC_PAYPAL_CLIENT_ID`, `NUXT_PAYPAL_SECRET` | the **live** app's |
| `NUXT_PAYPAL_WEBHOOK_ID` | the ID of the live webhook (below) |
| `NUXT_RESEND_API_KEY` | a new key named `netlify-live`, sending only from `mail.lauriehansonbooks.com` |
| `NUXT_EMAIL_FROM` | `Laurie Hanson Books <orders@mail.lauriehansonbooks.com>` |
| `NUXT_EMAIL_REPLY_TO`, `NUXT_OWNER_EMAIL` | the inbox you read |
| `NUXT_ORDER_TOKEN_KEY`, `NUXT_INTERNAL_SECRET` | **new** random strings, different from test (stage 3 §3) |
| `NUXT_STATEMENT_NAME` | what a charge is called on a card statement |
| `NUXT_PUBLIC_SITE_URL` | `https://lauriehansonbooks.com` |
| `NUXT_MAILERLITE_API_KEY`, `NUXT_MAILERLITE_GROUPS` | the real list's, if signups should reach it |
| `NUXT_STAFF_MFA` | leave empty (off), as Laurie asked |

**The live PayPal webhook.** In the developer dashboard, with the toggle on **Live**: the app → **Webhooks → Add webhook**, with the address `https://lauriehansonbooks.com/api/paypal/webhook` and the event types `PAYMENT.CAPTURE.*`. Copy its ID into `NUXT_PAYPAL_WEBHOOK_ID`. The address works once the domain has moved (§6), so until then PayPal's tests of it fail: that's expected. For the real payments in §4, also add a second webhook to the site's `netlify.app` address, and delete it afterwards.

**Leave the site hidden for now.** `netlify.toml` keeps `NUXT_SITE_ENV = "test"` and `NUXT_PUBLIC_SITE_INDEXABLE = "false"` on every context. That is what makes the §4 orders **test orders**: the server marks every order and visit as a test unless the site says it is live, so they stay out of the reports.

Merge `Design` into `release` **through a pull request** (the branch rule requires it), and wait for the deploy. That puts the finished stage 4 and 5 code on the production site, still on its `netlify.app` address, still hidden from search engines.

Check, on that address:
- the pages load, and `/robots.txt` closes the whole site;
- `/admin` takes you to the sign-in page, and Laurie's live password works;
- `/api/internal/reconcile` is being called every 15 minutes: Netlify → **Logs → Functions → check-payments**.

## 4. Real payments (LCH-01)

This is the one place real money is used before launch. Use **small amounts** and refund each. With the site still marked as test, none of it reaches the reports.

Do each of these on the production `netlify.app` address, with a real card or PayPal balance that **isn't** the account receiving the money (PayPal blocks paying yourself):

1. One copy of the lowest-priced book, paid with **PayPal**.
2. One copy paid with a **credit or debit card** (PayPal's card form).
3. If enabled, **Venmo**, **Apple Pay** and **Google Pay**, one each.
4. One order of **several copies with different dedications**, and one with the **pre-order** book.

For each one, check:
- the order page you're sent to (and the link in the confirmation email) shows the right books, dedications and total, and a total that matches PayPal's activity page;
- the buyer's confirmation, and **your** new-order alert, both arrive;
- in the back office, the order is in **To sign** (or **Pre-orders** for the pre-order), and a **Mark shipped** sends the shipping email;
- the **webhook** shows as delivered in the PayPal dashboard (Webhooks → the app → Recent deliveries).

Then, in PayPal, **refund each payment in full** (**Activity** → the payment → **Issue refund**). Within a minute the order in the back office shows **Refunded**, and the buyer gets the refund email.

Finally delete the `netlify.app` webhook you added in §3. In the back office, check **Reports** shows none of these orders (they're test orders).

## 5. Laurie's mock order and sign-off (LCH-02, LCH-05)

1. Ask Laurie to place one order on the hidden production site as a buyer, with a dedication, paying a small real amount with her own card (you refund it afterwards).
2. She handles it herself from alert to shipped, using the [owner's guide](OWNER_GUIDE.md), while you watch without helping. Note every place she hesitates and tell me: those become fixes or guide changes.
3. She reads the content checklist (PRD §17) on the live pages and says in writing, even a one-line email, that she approves going live.

## 6. Go live

Only when §1 to §5 are done.

### The switch

Edit `site/netlify.toml`, in the `[context.production.environment]` block only:

```toml
NUXT_SITE_ENV = "live"
NUXT_PUBLIC_SITE_INDEXABLE = "true"
```

Open a pull request with that change into `Design`, then merge `Design` into `release` through a pull request. (The deploy previews and branch deploys stay on `test` and hidden.) After the deploy, `/robots.txt` allows search engines and lists the sitemap, and `/sitemap.xml` lists the pages.

### The domain

Do this at a quiet time of day. The old site stays deployable the whole time (LCH-04).

1. In the **new** Netlify project: **Domain management → Add a domain**, `lauriehansonbooks.com`. Make `lauriehansonbooks.com` the primary and let `www.lauriehansonbooks.com` redirect to it (SEO-03). Netlify tells you the DNS records to set.
2. **Write down the current DNS records first** (a screenshot is enough): that is how you go back.
3. At the place that holds the domain's DNS, change the website's records as Netlify says (usually an `A` record or `ALIAS` for the bare domain, and a `CNAME` for `www`). **Don't touch** the records for email or Resend (`mail.` subdomain, `MX`, `TXT`, `DKIM`, `SPF`, `DMARC`).
4. Wait until Netlify shows the domain as verified and has issued its certificate (**HTTPS**), which can take from minutes to an hour. Visit `https://lauriehansonbooks.com` and `https://www.lauriehansonbooks.com`: both show the new site.
5. In the **old** Netlify project (or wherever the old site is hosted), **remove** the domain so the two don't fight over it. Leave the project itself alone.
6. In the PayPal developer dashboard, check the live webhook (§3) now has the delivery succeeding: **Webhooks → Recent deliveries**. Use **Send test** if there are none yet.

### Check it

Right after the move:

- The old addresses still work: `/GoodGirlKarma`, `/TreasuresGift`, `/Purchase`, `/goodgirlkarma`, `/TreasuresGift/` all go to the right new page (LCH-03).
- The pages, the cart, the contact form and the back office all work on the real domain.
- Place **one real order** for the lowest price, as a customer, and carry it through to shipped; refund it afterwards if you like. It now **counts as a real order** and appears in **Reports → funnel** (the "done when" test for stage 5).
- Send yourself a message through the contact form and check the owner address receives it.

## 7. After launch

**Search engines (SEO-11)**
1. [Google Search Console](https://search.google.com/search-console): **Add property → Domain**, `lauriehansonbooks.com`. Verify it with the DNS TXT record Google gives you (add it at the DNS provider, beside the others). Then **Sitemaps → Add** `sitemap.xml`.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters): **Import from Google Search Console**, then submit the same sitemap.
3. For 90 days, now and then, look at **Pages** and **Not found (404)** in Search Console. An old address that shows up there needs a redirect: tell me and I add it.

**Alerts and checks**
- **The daily check** (`ops/workflows/daily-check.yml`, in the [operations repository](../ops/README.md)): add the `LIVE_SITE_URL` secret (`https://lauriehansonbooks.com`) and `LIVE_DB_URL`, then run it once by hand (Actions → Daily check of the live site → Run workflow). It opens the main pages, confirms the site is open to search engines, and confirms a test visit is saved. A failure emails you.
- **Backups:** with `LIVE_DB_URL` set, run the **backup** workflow once by hand and confirm that it restores its copy in the scratch project and passes its check. Nightly copies then include the live orders.
- **Netlify:** **Project configuration → Notifications → Add notification → Deploy failed** (email). Check **Usage & billing** weekly in the first month, and switch to the $9 plan if the credits run low.
- **Resend:** the **Emails** tab now and then. A bounced or failed buyer email is something you may need to follow up by hand.
- **PayPal:** **Webhooks → Recent deliveries** shows failures; PayPal also emails if a webhook keeps failing.
- **Orders that need attention:** the dashboard counts them. These are payments that didn't match the order, or that PayPal has held for a week. You also get an email.

**First week:** look at the dashboard every day: orders to sign, anything under **Needs attention**, and the funnel. Check the 15-minute check is still running in Netlify's function logs.

**Retire the old site (MIG-06).** Only after real orders have gone through the new site from payment to shipping, and you are sure the old site isn't needed:
1. Take a final encrypted copy of the Firestore orders (your stage 0 backup, MIG-01) and store it with the backups. Old orders are not imported, so this copy is the only record of them.
2. Turn off the old Firebase project's public access, and then disable it. In the Google Cloud console, **Firestore → Rules** set `allow read, write: if false;` first, and only delete the project after a few months.
3. Delete the old Netlify or Azure deployment of the old site, and remove the old keys and tokens from the accounts that held them.

## 8. Rolling back

The old site is kept deployable, so going back takes minutes (LCH-04):

1. **DNS:** put the records you wrote down in §6 step 2 back at the DNS provider, and add the domain back to the old project.
2. Wait for DNS to settle. Customers see the old site again.
3. **Orders already taken on the new site are not lost.** They are in the live database and PayPal. Watch the back office and PayPal for them and ship them as usual. Tell me, and I'll work out how to bring the old site's new orders across.
4. Don't change `NUXT_PAYPAL_MODE` on the live site to stop payments: that breaks orders already in progress. Move the domain back (step 1) instead.

The most common reason to roll back is something wrong with payments or emails. Check PayPal and Resend first; a problem there is usually a key or webhook, quicker to fix than a rollback.

## 9. Checklist

- [ ] §1 Sales tax settled
- [ ] §1 Order emails reach a company inbox
- [ ] §1 Policies and content checklist approved by Laurie
- [ ] §1 PayPal live app (and Expanded Checkout, if wanted) ready
- [ ] §2 Live database loaded (8 migrations); sign-ups off; Laurie added as owner
- [ ] §3 Netlify live values entered; live webhook created
- [ ] §3 Stage 4 and 5 code on `release`, site still hidden
- [ ] §4 Real payments with each method, each refunded; reports show none
- [ ] §5 Laurie's mock order done without help; her approval received
- [ ] §6 Switch to live and indexable merged
- [ ] §6 Domain moved; HTTPS and `www` work; old addresses redirect
- [ ] §6 One real order goes from payment to shipped, and appears in the funnel report
- [ ] §7 Search Console and Bing verified; sitemap submitted
- [ ] §7 Daily check and live backup run once by hand and pass; Netlify failure emails on
- [ ] §7 Old site retired after the checks
