# Setting up checkout (stage 3)

| | |
|---|---|
| **For** | The owner, switching on the cart, checkout and emails on the test site |
| **Date** | 2026-12-22 |
| **Time needed** | About two hours, plus up to a day waiting for the email domain to be verified |
| **Related** | [Supabase setup](SUPABASE_SETUP.md), [implementation plan](IMPLEMENTATION_PLAN.md) (stage 3), [technical design](TECHNICAL_DESIGN.md) (§5), `site/.env.example` |

The code for stage 3 is written and tested on a computer. This guide connects it to the real services, on the **test** site only:
1. Load the new tables into the test database.
2. Set up the email service (Resend).
3. Set up a PayPal sandbox app. The sandbox is PayPal's practice copy, where no real money moves.
4. Give Netlify the keys.
5. Put the code on the `Design` branch.
6. Make a practice purchase.

The live site comes later, near launch (§8). Nothing in §1 to §7 touches real money or real customers.

Each step says what to click or type, and what you should see. Screens change from time to time: if a button has a slightly different name, look for the nearest match. If something doesn't match at all, stop and ask before guessing.

## 0. Before you start

You need:
- The Supabase command line, signed in, as in [Supabase setup](SUPABASE_SETUP.md) §6 and §7.
- The test project's ref and database password, from your password manager.
- Access to Netlify (the new site, `lauriehansonbookssite`), PayPal's developer dashboard, and wherever the domain's DNS is managed.
- A password manager entry ready for the new secrets below.

**The same rules as before:** never paste a key, secret or password into a chat, an email, an issue or a file in the repository. They go only into your password manager and Netlify.

## 1. Load the new tables into test

Stage 3 adds three migrations:
- `20261222000100_inquiries.sql`: messages from the contact form.
- `20261222000200_orders.sql`: orders, copies, shipments, payments, PayPal notifications, the email outbox and tax rates.
- `20261222000300_order_review_fixes.sql`: changes from the code review.

Run these from the repository's **`site`** folder (`cd C:\projects\LaurieHansonBooks\site`), not from the repository's top folder. The migrations live in `site/supabase/migrations`. From anywhere else the command line finds none, and says *"Remote migration versions not found in local migrations directory"*. If you see that, **don't run the `migration repair` command it suggests**: just change folder and try again.

In PowerShell:

```powershell
npx supabase@latest projects list
```

The linked project is marked (●). If it isn't **lhb-test**, link it first:

```powershell
npx supabase@latest link --project-ref <test project ref>
```

Then:

```powershell
npx supabase@latest db push --dry-run
```

You should see the three files above. If stage 2 was never pushed to test, it lists stage 2's two files first (`20261221000100_book_pages.sql`, `20261221000200_signups.sql`); that's fine too. If live is linked, or any other files are listed, stop. Otherwise:

```powershell
npx supabase@latest db push
npx supabase@latest migration list
```

Answer `Y` to confirm. All seven migrations should show in both the **Local** and **Remote** columns.

**Check in the dashboard** (lhb-test, **Table Editor**):
- New tables: `email_outbox`, `inquiries`, `order_items`, `orders`, `payments`, `shipments`, `tax_rates`, `webhook_events`. All are empty.
- None is marked "Unrestricted".
- **Advisors → Security Advisor** shows no errors.

Don't push to live yet; see §8.

## 2. Email: Resend

Resend sends the order confirmation, your new-order alert, the "needs checking" alert and contact-form messages. Without it, the site still works, but the emails are only written to Netlify's log.

### Create the account and the sending domain

1. Sign up at resend.com, and turn on two-step sign-in.
2. **Domains → Add domain.** Use a sub-domain just for sending, such as `mail.lauriehansonbooks.com`. That keeps the main domain's email reputation separate.
3. Resend lists some DNS records (MX, TXT for SPF, TXT for DKIM). Add each one exactly as shown at your DNS provider.
4. Back in Resend, press **Verify**. It can take from minutes to a day. Carry on with §3 meanwhile, and come back.

### Create a key

**API Keys → Create API key.** Name it `netlify-test`, with **Sending access** for that domain only. Copy it into your password manager straight away: Resend shows it once.

### Decide the addresses

| Setting | What it is | Example |
|---|---|---|
| From | Who the emails come from. Must be on the verified domain | `Laurie Hanson Books <orders@mail.lauriehansonbooks.com>` |
| Reply-to | Where buyers' replies go. A mailbox someone reads | Laurie's usual address |
| Owner | Receives new-order alerts and contact messages | Laurie's usual address, or a shared one |

## 3. PayPal sandbox

### The app

1. Sign in at developer.paypal.com with the business PayPal account.
2. Make sure the **Sandbox** switch at the top is on.
3. **Apps & Credentials → Create App.** Name it `Laurie Hanson Books test`, type **Merchant**.
4. Copy the **Client ID** and the **Secret** into your password manager.

### The webhook (PayPal's notifications)

This is how the site hears about a payment even if the buyer closes the page.

1. Open the app, scroll to **Sandbox webhooks → Add webhook**.
2. Webhook URL: `https://design--lauriehansonbookssite.netlify.app/api/paypal/webhook`
3. Choose these events:
   - Checkout order approved (`CHECKOUT.ORDER.APPROVED`)
   - Checkout order voided (`CHECKOUT.ORDER.VOIDED`)
   - Every **Payment capture** event (`PAYMENT.CAPTURE.COMPLETED`, `DECLINED`, `DENIED`, `PENDING`, `REFUNDED`, `REVERSED`)
4. Save, then copy the **Webhook ID** shown next to it. It isn't secret, but keep it with the others.

### A practice buyer

**Testing Tools → Sandbox Accounts.** PayPal makes a **Personal** account for you. Open it (the "…" menu, **View/edit account**) and note its email and password. You'll pay with it in §6. It holds pretend money only.

## 4. Give Netlify the keys

### Make two random strings

In PowerShell, run this twice, and save each result in your password manager:

```powershell
node -e "console.log(crypto.randomBytes(32).toString('base64url'))"
```

- The first is the **order-link key**. It signs the private link to each order page. **Never change it once orders exist:** every link already emailed would stop working.
- The second is the **internal secret**. It lets the 15-minute payment check call the site.

Live gets its own pair later. Never reuse test's.

### Enter the variables

In Netlify, open the new site, then **Site configuration → Environment variables**. For each one: **Add a variable**, choose **Different value for each deploy context**, and fill in **Branch deploys** (that's `Design`) and **Deploy previews** with the test values. **Leave Production empty for now** (§8). Tick **Contains secret values** where the table says so.

| Variable | Value | Secret |
|---|---|---|
| `NUXT_PAYPAL_MODE` | `sandbox` | |
| `NUXT_PAYPAL_CLIENT_ID` | the sandbox app's Client ID | |
| `NUXT_PUBLIC_PAYPAL_CLIENT_ID` | the same Client ID again. The browser needs it to draw PayPal's buttons | |
| `NUXT_PAYPAL_SECRET` | the sandbox app's Secret | ✔ |
| `NUXT_PAYPAL_WEBHOOK_ID` | the Webhook ID from §3 | |
| `NUXT_ORDER_TOKEN_KEY` | the first random string | ✔ |
| `NUXT_INTERNAL_SECRET` | the second random string | ✔ |
| `NUXT_RESEND_API_KEY` | the Resend key | ✔ |
| `NUXT_EMAIL_FROM` | the From address, with the name | |
| `NUXT_EMAIL_REPLY_TO` | the reply-to address | |
| `NUXT_OWNER_EMAIL` | the owner's address | |
| `NUXT_PUBLIC_SITE_URL` | `https://design--lauriehansonbookssite.netlify.app`. If it's already there, leave it. The emails' order links are built from it; without it they use whichever address the request came to | |

Leave `NUXT_STATEMENT_NAME` out until PayPal shows the business's name on bank statements (PayPal: **Account Settings → Business information**). Then set it to the name exactly as it appears, such as `PAYPAL *LAURIEHANSON`. The receipt then tells buyers what to look for.

Don't add `NUXT_SITE_ENV` or `NUXT_PUBLIC_SITE_INDEXABLE`: `site/netlify.toml` already sets them.

**Why Deploy previews too:** pull requests get their own preview address. With the keys there, checkout works on those previews too, against the same sandbox and test database. Their notifications still go to the `Design` address, so a purchase on a pull request preview is recorded by the 15-minute check rather than straight away. That's expected.

## 5. Put the code on `Design`

The stage 3 work is on the `stage-3` branch. Merge it into `Design` the usual way (a pull request, or ask me to). Netlify builds and deploys it in a few minutes. If you changed variables after the last deploy, also press **Deploys → Trigger deploy**, because variables apply only to new deploys.

Then open `https://design--lauriehansonbookssite.netlify.app` and check:
- Book pages have a working **Add to cart** button, and the header shows **Cart**.
- `/checkout` with a book in the cart shows PayPal's yellow buttons. If there are no buttons, or it says payment isn't available, the site can't read the PayPal variables: re-check §4, then redeploy. Netlify's function log names the one that's missing.
- Nothing says "Ordering is briefly unavailable".

## 6. A practice purchase

1. On the `Design` address, add two books to the cart: one with a dedication, and *Cara Nose It All* (a pre-order).
2. Check out. Use **your own** email, so you receive the buyer's confirmation, and any Minnesota address.
3. Check the total: books, shipping ($3 plus $1 a book) and no tax. Test has no tax rates; that's right for now.
4. Press **PayPal**, sign in with the sandbox **Personal** account from §3, and pay.
5. You should land on **Your order is in**, with the order number and two shipments: one to sign now, and *Cara* waiting for release.

Within a minute or two:
- [ ] Your inbox: **the order confirmation**, with a link back to the order page. Open the link.
- [ ] The owner's inbox: **New order LHB-…**, with the dedication and address.
- [ ] Supabase (lhb-test), **Table Editor**: one row in `orders` with `payment_status` = `paid`, one in `payments`, two in `shipments`, and two `sent` rows in `email_outbox`.
- [ ] PayPal sandbox (sandbox.paypal.com, as the business account): the payment is there.
- [ ] developer.paypal.com → the app → **Webhooks events**: the notifications show as delivered (a green tick, response 200).

Also try:
- **The contact form** (`/contact`): send a message, and check the owner receives it.
- **Closing the page straight after paying:** pay, and close the tab the moment PayPal's window shuts. The order should still turn up as paid, and both emails should still arrive, from PayPal's notification. Allow a minute.

If something doesn't arrive, look in Netlify: **Logs → Functions**, and search for `[email]`, `[checkout]` or `[webhook]`. Send me the lines (they hold no secrets), or tell me what you see.

## 7. The 15-minute check on test

On the live site, Netlify runs `check-payments` every 15 minutes. It records payments that slipped through, retries emails and sends waiting newsletter signups. **Netlify runs scheduled functions only on the production deploy**, so it doesn't run on `Design`. To try it by hand:

```powershell
curl.exe -X POST -H "x-internal-secret: <test internal secret>" https://design--lauriehansonbookssite.netlify.app/api/internal/reconcile
```

You should get a short answer like `{"payments":{},"notifications":{},"emails":0,"signups":0}` (`notifications` arrived with stage 4). A `404` means the secret doesn't match what Netlify holds: the site answers "not found" on purpose, so it gives nothing away.

## 8. Later, before launch: the live site

Not now. These go with launch (stage 5), and I'll go through them with you then. Listed here so nothing is a surprise:

1. **Sales tax** (CMP-01). The live site takes no payment until the accountant's rates are entered (I add them in a migration), or until "no tax" is confirmed on purpose. Ask the accountant now: it can take a while.
2. **PayPal live:** an app under **Live** in the developer dashboard, its webhook pointing at the real address, and Expanded Checkout approved if we want Apple Pay and Google Pay (CHK-07).
3. **Push the migrations to live** with `db push`, linked to **lhb-live**. This must happen before the code reaches `release`.
4. **Netlify Production values:** the live PayPal keys with `NUXT_PAYPAL_MODE=live`, a **new** order-link key and internal secret, a Resend key named `netlify-live`, and the real site address.
5. **Switch the site to live** in `netlify.toml` (`NUXT_SITE_ENV=live`, `NUXT_PUBLIC_SITE_INDEXABLE=true`), and only then merge into `release`.
6. **Real purchases** of low value with each payment method, then refunds (LCH-01).

Stage 3 stays off `release` until then. The `release` site uses the **live** database, and practice orders don't belong there.

## 9. Still open from earlier stages

These don't block checkout on test, but they're still on the list:
- The branch rule on `release` requiring the two "Site checks" jobs (stage 1, step 3).
- The operations repository from `ops/`, which keeps the databases awake and makes nightly backups (stage 1, step 4). Until then, a test project unused for a week is paused; **Restore project** in Supabase brings it back.
- Laurie's review of the stage 2 wording (About, Shipping and returns, Privacy).
- A rate limit on the forms and checkout. I still have to write the Netlify rule for it.

## 10. Checklist

- [ ] Three new migrations pushed to **test** only; the new tables show, and Security Advisor shows no errors
- [ ] Resend domain verified, and a `netlify-test` sending key saved
- [ ] PayPal sandbox app created; webhook to the `Design` address with the events in §3; practice buyer noted
- [ ] Two random strings made and saved
- [ ] Netlify variables entered for Branch deploys and Deploy previews; Production left empty
- [ ] `stage-3` merged into `Design` and deployed; PayPal's real (sandbox) buttons show
- [ ] Practice purchase: order page, both emails, rows in Supabase, payment in the sandbox, notifications delivered
- [ ] Contact form message received
- [ ] Reconcile called by hand and answered

**Then tell me** the checklist is done, and anything that looked different from this guide. **Not** the keys, secrets or passwords.
