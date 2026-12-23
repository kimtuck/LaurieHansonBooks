# Setting up the back office (stage 4)

| | |
|---|---|
| **For** | The owner, switching on the back office on the test site |
| **Date** | 2026-12-23 |
| **Time needed** | About 45 minutes |
| **Related** | [Stage 3 setup](STAGE_3_SETUP.md), [implementation plan](IMPLEMENTATION_PLAN.md) (stage 4), [technical design](TECHNICAL_DESIGN.md) (§6, §12), `site/.env.example` |

The back office is written and tested on a computer. This guide connects it to the test site:
1. Load the new tables into the test database.
2. Check two Supabase sign-in settings.
3. Give Netlify one more key.
4. Put the code on the `Design` branch.
5. Add Laurie (and any helpers) as staff.
6. Sign in and take a practice order from alert to shipped.
7. Check that a refund made in PayPal reaches the order.
8. Check that a price change shows on the site.

As before, nothing here touches real money or real customers, and keys and passwords go only into your password manager and Netlify: never into a chat, an email or the repository.

## 1. Load the new tables into test

Stage 4 adds one migration, `20261223000100_back_office.sql`: the history of changes to each order (`audit_log`), refunds, and the database functions the back office uses.

From the repository's **`site`** folder (`cd C:\projects\LaurieHansonBooks\site`), with **lhb-test** linked (check with `npx supabase@latest projects list`):

```powershell
npx supabase@latest db push --dry-run
```

You should see only `20261223000100_back_office.sql`. If live is linked, or other files are listed, stop. Otherwise:

```powershell
npx supabase@latest db push
npx supabase@latest migration list
```

Eight migrations should show in both columns. In the dashboard (**Table Editor**), `audit_log` and `refunds` are new, neither is "Unrestricted", and **Advisors → Security Advisor** shows no errors.

As before: if it says *"Remote migration versions not found"*, you're in the wrong folder. Don't run the `migration repair` it suggests.

## 2. Supabase sign-in settings

In the lhb-test dashboard, **Authentication**:

1. **Sign In / Providers** (sometimes **Providers → Email**): turn **off** "Allow new users to sign up". Staff are added only by the script in §5, so nobody can create their own account. Leave the Email provider itself on: that is how staff sign in with a password.
2. **Multi-Factor** (or **Auth → MFA**): check that **Authenticator app (TOTP)** is enabled. It is on by default. Leave phone (SMS) off. The site doesn't ask for a code at the moment (see the note in §6), but leaving this on means it can be turned back on with one setting.

Nothing else is needed: the back office sends no sign-in emails, so the Supabase email limit doesn't matter here.

## 3. One more key in Netlify

The back office signs staff in with Supabase's **publishable** key (the public one, `sb_publishable_…`). It is safe in a browser by design, but the site uses it only on the server.

1. Supabase dashboard, lhb-test, **Project Settings → API Keys**. Copy the **publishable** key.
2. Netlify, the `lauriehansonbookssite` project, **Project configuration → Environment variables**. Add `NUXT_SUPABASE_PUBLISHABLE_KEY` with that value, for the **Deploy previews** and **Branch deploys** contexts (the test ones). Leave Production for later (§9).

Without it, the back office says *"The back office isn't set up yet"*, and the rest of the site carries on.

## 4. Put the code on `Design`

Once the stage 4 branch is merged into `Design`, Netlify rebuilds the test site. Wait for the deploy to show **Published**.

## 5. Add staff

Staff are added from your computer with a small script. It needs the **test** project's address and **secret** key in `site/.env` (the same two lines used for local work; see `.env.example`):

```
NUXT_SUPABASE_URL=https://<test project ref>.supabase.co
NUXT_SUPABASE_SECRET_KEY=sb_secret_...
```

Then, from `site`:

```powershell
node --env-file=.env scripts/staff.ts add <Laurie's email> "Laurie" --owner
```

It prints a password **once**. Put it straight into your password manager, and pass it to Laurie in person or by phone, never by email. The name ("Laurie") is what order histories show.

To add a helper who can sign, pack and ship but not change prices:

```powershell
node --env-file=.env scripts/staff.ts add <their email> "<their name>"
```

Other commands, for later:
- `node --env-file=.env scripts/staff.ts list`: who has access, and whether they have set up an authenticator (only used if the code step is turned back on).
- `reset-password <email>`: a new password, printed once.
- `reset-authenticator <email>`: for a lost or replaced phone. Their next sign-in sets up a new one.
- `remove <email>`: takes away access. Order histories keep their name.

When you are done, **delete the secret key line from `site/.env`** if you don't normally keep it there.

## 6. Sign in and handle a practice order

Sign-in asks only for the email and password: the 6-digit code from an authenticator app is turned off, at Laurie's request. To turn it back on, add `NUXT_STAFF_MFA` = `true` in Netlify for the contexts you want, and redeploy. Everyone is then asked to set up an authenticator app at their next sign-in. With the code off, the password is the only protection, so make it the long generated one from §5 and keep it in the password manager.

1. Open `https://design--lauriehansonbookssite.netlify.app/admin`. You are sent to the sign-in page.
2. Sign in with the email and password from §5.
3. You land on the **Dashboard**. Signing in also marks this browser as "ours", so your own visits are left out of the live site's reports.
4. Make a practice purchase on the test site, as in stage 3 §6, with a dedication. Wait for the new-order alert email.
5. In the back office, **Orders → To sign**: the order is there. Open it. Try **Change dedication**, then put it back. The change shows in **History** with your name.
6. **Signing sheet**: the copy is listed with its dedication written large. **Print** it if you like. Tick the copy and press **Mark 1 signed**.
7. **Orders → Ready to mail**: tick the order, then **Packing slips**. The slip has the address and dedication and no prices. **Addresses (spreadsheet)** downloads the same addresses for labels.
8. Back on **Ready to mail**, tick the order, **Mark shipped…**, choose USPS, type any tracking number, **Mark shipped**. The buyer gets a "your books are on the way" email, and their order page now says Shipped, with a tracking link.

This is the "done when" test for stage 4: Laurie should be able to do steps 4 to 8 on her own. Ask her to try it while you watch, without helping, and note anything that confused her.

## 7. A refund made in PayPal

Refunds are still made in PayPal; the site notices and records them.

1. Sign in to the **sandbox business** account at `https://www.sandbox.paypal.com` (the seller's sandbox account from stage 3 §3).
2. **Activity**: open the practice payment, **Issue refund**, and refund part of it, for example $1.00.
3. Within a minute, the order in the back office shows **Partly refunded**, its history says "PayPal: Refunded $1.00 in PayPal", and the buyer gets a refund email.

If nothing changes after a few minutes, check the webhook in the PayPal developer dashboard includes `PAYMENT.CAPTURE.REFUNDED` (the `PAYMENT.CAPTURE.*` setting from stage 3 covers it). Missed notifications are also retried by the 15-minute check.

## 8. A price change

Only the owner sees **Prices**.

1. **Prices**: change one book's price by a dollar and **Save**. It says *"Saved. The site shows it now."*
2. Open that book's page on the test site in a private window: the new price shows. Checkout always charges the saved price, even if a page were still showing the old one.
3. Put the price back.

Unusual changes (free, above the list price, more than double or less than half) ask you to check before **Save anyway**.

If it says the pages "may take up to an hour", Netlify didn't confirm clearing its cache. Tell the developer; checkout is still right.

## 9. Later, before launch: the live site

With the stage 5 launch steps:
- `db push` to the live project (link it first, then link back to test).
- The same two Supabase settings (§2) on the live project.
- `NUXT_SUPABASE_PUBLISHABLE_KEY` in Netlify's **Production** context, with the **live** project's publishable key.
- Add Laurie with `scripts/staff.ts` using the **live** address and secret key. Test and live have separate staff lists and passwords.

## 10. Checklist

- [ ] §1 Migration pushed to test; 8 migrations listed
- [ ] §2 Sign-ups off; authenticator app enabled
- [ ] §3 `NUXT_SUPABASE_PUBLISHABLE_KEY` in Netlify's test contexts
- [ ] §4 Stage 4 on `Design`, deploy published
- [ ] §5 Laurie added as owner; password in the password manager
- [ ] §6 Practice order taken from alert to shipped; shipping email received
- [ ] §7 Part refund in the sandbox shows on the order; refund email received
- [ ] §8 Price change shows on the book page; price put back
