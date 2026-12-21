# Setting up Supabase

| | |
|---|---|
| **For** | The owner, setting up Supabase for the first time |
| **Date** | 2026-12-21 |
| **Time needed** | About an hour, most of it the first project |
| **Related** | [Technical design](TECHNICAL_DESIGN.md) (§1, §2, §8), [implementation plan](IMPLEMENTATION_PLAN.md) (stage 1), [operations templates](../ops/README.md) |

This guide walks you through:
1. Creating Supabase's two projects.
2. Loading our tables into them.
3. Giving their keys to Netlify.

You don't need to know databases. Each step says what to click or type, and what you should see.

Supabase changes its screens from time to time. If a button has a slightly different name, look for the nearest match. If something doesn't match at all, stop and ask before guessing.

## 1. What Supabase is, and what we use it for

Supabase is a hosted **database** service. Each **project** is one complete, separate database with its own web address and keys. We use two projects:

| Project | Used by | Holds |
|---|---|---|
| **Test** | Netlify previews, the `Design` branch, and your own computer | Pretend data. Safe to break |
| **Live** | The real site (the `release` branch) | Real books now, and later real orders and customers' addresses |

Keeping them apart means nothing done while testing can touch real orders.

What we use from Supabase:
- **The database:** books, prices, analytics events, and later orders.
- **Staff sign-in:** for the back office, from stage 4. Nothing to do for it yet.

We don't use its file storage, "edge functions" or realtime features. You can ignore those parts of the dashboard.

**How the site reaches it:** only our own server talks to the database, using a **secret key**. Visitors' browsers never connect to Supabase directly. Every table is locked so the **publishable** (public) key can read nothing. If that key ever leaked, it would reveal nothing.

## 2. Words you'll see

| Word | Meaning |
|---|---|
| **Organization** | Your account's container for projects. One is enough |
| **Project** | One database. We have two: test and live |
| **Project ref** | The project's short ID, like `abcdefghijklmnopqrst`. It appears in its web address (`https://abcdefghijklmnopqrst.supabase.co`) and in the dashboard's address bar |
| **Project URL** | `https://<project ref>.supabase.co`. Not secret |
| **Publishable key** | Starts `sb_publishable_`. Meant to be public; we only use it to *test* that it can't read anything |
| **Secret key** | Starts `sb_secret_`. **Full access to everything, past all locks.** Only Netlify and the operations repository may hold it |
| **Database password** | Chosen when the project is created. Needed by the command line and the backups. **As sensitive as the secret key** |
| **Migration** | A file of database instructions in `site/supabase/migrations`. Our tables are created only by these files, never by hand, so test and live always match |
| **RLS** (row-level security) | The lock on each table. It is on for every table, with no exceptions |
| **Session pooler** | A second way to connect to the database, used by the nightly backups (§9) |
| **Older key names** | Older guides call the publishable key `anon` and the secret key `service_role`. Both still work, but use the new ones |

## 3. Rules that keep the data safe

1. **Never paste the secret key or the database password into a chat, an email, an issue or any file in this repository.** It's public. They go only into your password manager, Netlify's settings and the operations repository's secrets.
2. **Don't change tables in the dashboard** (Table Editor or SQL Editor). Changes come only from migration files, so that test and live stay identical. Looking is fine.
3. **Test first, then live.** Every database change goes to test, gets checked, and only then goes to live.
4. **Live changes before code:** a migration goes to live **before** the code that needs it is merged into `release`.
5. **If a key leaks,** replace it at once (§10). It takes five minutes, and the leaked one stops working.

## 4. Create the account

1. Go to [supabase.com](https://supabase.com) and choose **Start your project** or **Sign in**.
2. **Sign in with GitHub** is simplest, since you already have a GitHub account. An email and password also work.
3. If asked to create an **organization**, name it `Laurie Hanson Books` and choose the **Free** plan.
4. **Turn on two-step sign-in for your Supabase account:** open your account menu (top right) → **Account preferences** or **Security** → **Multi-factor authentication**, and add your authenticator app. This account will eventually hold customers' names and addresses.

The Free plan can't charge you: it has no card on file and stops at its limits rather than billing. It allows **two projects**, which is exactly what we need. So don't create practice projects in this organization; if you want to experiment, delete the experiment before creating ours.

## 5. Create the two projects

Do this twice: first **test**, then **live**.

1. In the dashboard, choose **New project**.
2. Fill in:

   | Field | Test | Live |
   |---|---|---|
   | Organization | Laurie Hanson Books | Laurie Hanson Books |
   | Project name | `lhb-test` | `lhb-live` |
   | Database password | Choose **Generate a password**, then save it in your password manager as "Supabase lhb-test database password" | The same, as "Supabase lhb-live database password". Use a **different** password from test |
   | Region | **East US (Ohio)** | **East US (Ohio)** |

   **The region can't be changed later**, so check it twice. Ohio sits next to Netlify's servers, which keeps pages fast.
3. Leave the other options as they are. If there are security options:
   - the **Data API** must stay **on**, because our server uses it;
   - an option to turn on row-level security automatically for new tables can be **on**.
4. Choose **Create new project** and wait a minute or two until it says it's ready.
5. Write down each project's **project ref** (from the address bar, or **Project Settings → General**). The refs aren't secret, so you can paste them into our chat.

## 6. Install the command line

The command line is how our migration files get into the databases. You already have Node.js, so no separate install is needed: `npx` downloads Supabase's tool the first time and reuses it after that.

Open **PowerShell** and check it works:

```powershell
cd C:\projects\LaurieHansonBooks\site
npx supabase@latest --version
```

The first time, `npx` may ask to install the `supabase` package; answer `y`. It then prints a version number, such as `3.7.0`.

*If you'd rather have a permanent `supabase` command:* install [Scoop](https://scoop.sh), then run `scoop bucket add supabase https://github.com/supabase/scoop-bucket.git` and `scoop install supabase`. You can then type `supabase` wherever this guide says `npx supabase@latest`.

**Always run these commands from the `site` folder.** That's where they find our migration files (`site\supabase`).

**Docker isn't needed** for anything in this guide. It's only needed to run a complete Supabase on your own computer, which is optional (§11).

## 7. Load our tables into each project

### Sign the command line in, once

```powershell
npx supabase@latest login
```

A browser window opens. Approve the request, then come back to PowerShell, which says you're logged in. This stores a personal access token on your computer, so you won't need to do it again.

### Test first

```powershell
npx supabase@latest link --project-ref <test project ref>
```

When it asks, paste the **test** database password. The password won't show as you type or paste; that's normal. "Linking" only tells the command line which project the following commands apply to.

```powershell
npx supabase@latest db push --dry-run
```

This shows what would happen, without changing anything. You should see these two files listed:
- `20261220000100_foundation.sql`
- `20261220000200_catalog_data.sql`

Then apply them:

```powershell
npx supabase@latest db push
```

Answer `Y` when it asks to confirm. Then check:

```powershell
npx supabase@latest migration list
```

Both migrations should show in the **Local** and the **Remote** columns.

### Check test in the dashboard

Open the **lhb-test** project, then **Table Editor**:
- Six tables: `books`, `editions`, `events`, `settings`, `shipping_rule`, `staff`.
- `books` has three rows: *Good Girl, Karma*, *Treasure's Gift* and *Cara Nose It All*.
- `editions` has three rows, with prices in cents: `500`, `500` and `1795`. *Cara*'s pre-order price is `1595`.
- `events` is empty.
- Tables aren't marked "Unrestricted". Supabase uses that word for a table with row-level security off. It should be on for all six.

Then open **Advisors → Security Advisor**:
- There should be **no errors**. Warnings about settings we haven't used yet, such as password rules, can wait.
- If you see an error that names one of our six tables or `insert_events`, stop and tell me what it says.

### Then live

Repeat the same steps with the live project:

```powershell
npx supabase@latest link --project-ref <live project ref>
npx supabase@latest db push --dry-run
npx supabase@latest db push
npx supabase@latest migration list
```

Use the **live** password. Read the `--dry-run` output, and make sure you linked the live ref, before answering `Y`.

**Before every `db push` from now on:** check which project you're linked to with `npx supabase@latest projects list`. The linked one is marked (●). Pushing to the wrong project is the easiest mistake to make here.

## 8. Give the keys to Netlify

In each Supabase project, open **Project Settings → API Keys**:
- **Secret key:** if there's no secret key yet, create one and name it `netlify`. Copy it.
- **Project URL:** copy it from **Project Settings → Data API**, or from the **Connect** button at the top.

In Netlify, in the **new** site's settings, open **Site configuration → Environment variables → Add a variable**, and choose **Different value for each deploy context**:

| Variable | Production (the `release` branch) | Deploy previews | Branch deploys (`Design`) |
|---|---|---|---|
| `NUXT_SUPABASE_URL` | live Project URL | test Project URL | test Project URL |
| `NUXT_SUPABASE_SECRET_KEY` | live secret key | test secret key | test secret key |

- If Netlify offers **Contains secret values**, tick it for `NUXT_SUPABASE_SECRET_KEY`.
- The other settings (`NUXT_SITE_ENV`, `NUXT_PUBLIC_SITE_INDEXABLE`) are already in `site/netlify.toml`. Don't add them here.

**After saving,** trigger a new deploy: **Deploys → Trigger deploy**. Open the deploy's address and check:
- the front page shows the three books;
- it does **not** say "Ordering is briefly unavailable". If it does, the site can't reach the database: re-check the two variables.

## 9. The operations repository

The [operations templates](../ops/README.md) explain this part. From Supabase it needs, for each project:
- the **Project URL** and **secret key** (the same as for Netlify, or a separate secret key named `ops`);
- the **session pooler connection string**, for the nightly backups. Open the project's **Connect** button and choose the **Session pooler** connection, in URI form. It looks like `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`. Replace `[YOUR-PASSWORD]` with that project's database password before saving it as the secret.

## 10. Day to day

| Situation | What to do |
|---|---|
| **A project is paused** (the dashboard says "Paused"; the site says "Ordering is briefly unavailable") | Free projects pause after **a week with no activity**. The daily keep-awake job should prevent it. To wake one: open it in the dashboard and choose **Restore project**; it takes a few minutes. Then find out why the keep-awake job didn't run. Paused free projects can be restored for a limited time, currently up to a year, so don't leave one paused |
| **A key or password has leaked** | Secret key: in **API Keys**, create a new secret key, put it into Netlify (and the operations repository), redeploy, then **delete the old key**. Database password: **Project Settings → Database → Reset database password**, then update the operations repository's connection strings |
| **A developer adds a migration** | They push it to test. Before their change is merged into `release`, the migration goes to live (§7, "Then live"). Expect to be asked to do this, or to give the developer access |
| **Someone else needs access** | **Organization settings → Team**. Invite only people who need it. The free plan allows a small team. Remove people when they finish |
| **Something looks wrong with the data** | Don't fix it in the Table Editor. Note what you saw and ask; the fix becomes a migration, so test and live stay the same |
| **Checking usage** | **Organization → Usage** shows database size and traffic against the free limits. We're far below them |
| **Backups** | The free plan makes no backups we can use; our own nightly backups do that job (§9, and the [operations templates](../ops/README.md)) |

## 11. Optional: Supabase on your own computer

The site runs on your computer without Supabase: `npm run dev` uses a built-in copy of the catalog.

There are two ways to try the site against a real database:
- **Point it at the test project.** Copy `site\.env.example` to `site\.env`, then fill in the **test** Project URL and secret key. **Never use live keys on your computer.**
- **Run a complete Supabase locally.** Install Docker Desktop, then run `npx supabase@latest start` in the `site` folder. This is only needed for database development; the automated checks on GitHub already do it on every pull request.

## 12. Checking the lock yourself (optional)

This test checks a project from outside, the way an attacker would. It confirms that the publishable key can read nothing and run nothing. Run it in PowerShell from the `site` folder, with the **test** project's values:

```powershell
$env:LOCKDOWN_SUPABASE_URL = "https://<test project ref>.supabase.co"
$env:LOCKDOWN_PUBLIC_KEY   = "<test publishable key>"
$env:LOCKDOWN_SECRET_KEY   = "<test secret key>"
npm run test:lockdown
Remove-Item Env:LOCKDOWN_*
```

Every check should pass. The last line clears the keys from that PowerShell window.

## 13. Checklist

- [ ] Supabase account created, with two-step sign-in on
- [ ] `lhb-test` and `lhb-live` created in **East US (Ohio)**, each with its own password saved in your password manager
- [ ] Command line works (`npx supabase@latest --version`) and is logged in
- [ ] Migrations pushed to test, then to live, and both show in `migration list`
- [ ] Table Editor shows six tables and three books in each project; Security Advisor shows no errors
- [ ] Netlify variables set for production, deploy previews and branch deploys; a fresh deploy shows the books without the "briefly unavailable" note
- [ ] Session pooler strings saved in the operations repository (when you set it up)

**Then tell me:**
- the two project refs;
- that the checklist is done.

**Not** the keys or passwords. I'll then check the Netlify preview and the remaining *Confirm* items in the technical design.

## Sources

- [Supabase CLI: getting started](https://supabase.com/docs/guides/local-development/cli/getting-started)
- [API keys](https://supabase.com/docs/guides/getting-started/api-keys), and [replacing a leaked key](https://supabase.com/docs/guides/security/rotate-leaked-api-keys)
- [Pausing of free projects](https://supabase.com/docs/guides/platform/free-project-pausing)
