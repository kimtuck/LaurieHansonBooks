# Operations repository templates

These files are templates for the **private operations repository** described in [TECHNICAL_DESIGN.md §8](../docs/TECHNICAL_DESIGN.md#8-scheduled-jobs). They hold no secrets, so they can live in this public repository. The jobs themselves run in the private one, so database connection details never come near public code.

## Setting it up (owner)

1. Create a **private** GitHub repository, for example `lhb-ops`.
2. Copy `workflows/*.yml` from this folder into its `.github/workflows/` folder. Commit them yourself: GitHub emails failures of scheduled jobs to the person who last changed the schedule.
3. Add the repository secrets below (Settings → Secrets and variables → Actions). Add `LIVE_DB_URL` at launch, when live backups start. Add the other `LIVE_` ones now: the keep-awake job needs them, or the live project pauses after a week.
4. Run each workflow once by hand (Actions → the workflow → Run workflow) and check that it succeeds.

| Secret | What | Where to find it |
|---|---|---|
| `TEST_SUPABASE_URL` | Test project's address | Supabase → test project → Project Settings → Data API, or the Connect button |
| `TEST_SUPABASE_SECRET_KEY` | Test project's secret key (`sb_secret_…`) | Project Settings → API Keys |
| `TEST_DB_URL` | Test project's **session pooler** connection string, with the password | Supabase → Connect → Session pooler ([setup guide §9](../docs/SUPABASE_SETUP.md#9-the-operations-repository)). GitHub's machines have no IPv6, so the direct connection won't work |
| `LIVE_SUPABASE_URL`, `LIVE_SUPABASE_SECRET_KEY` | The same for the live project | Now |
| `LIVE_DB_URL` | Live project's session pooler connection string | At launch |
| `LIVE_SITE_URL` | The live site's address, e.g. `https://lauriehansonbooks.com` | At launch. Until it is set, `daily-check.yml` skips itself |
| `BACKUP_AGE_RECIPIENT` | The **public** half of the backup key (starts `age1…`) | See below |

## The backup key

Backups are encrypted with [age](https://age-encryption.org). Only the owner can open them.

1. Install age, then run `age-keygen -o lhb-backup-key.txt`.
2. Keep `lhb-backup-key.txt` in your password manager. It's the only way to open a backup. Don't put it in GitHub or email it.
3. Copy the line `# public key: age1…`, without `# public key: `, into the `BACKUP_AGE_RECIPIENT` secret.

To open a backup: download it from the workflow run (Artifacts), or from the repository's Releases for monthly copies. Then run `age -d -i lhb-backup-key.txt -o backup.tar.gz backup-….tar.gz.age`.

## What runs

| Workflow | When | What |
|---|---|---|
| `keep-awake.yml` | Daily | Reads one row from each database, so free projects aren't paused after a week without use |
| `daily-check.yml` | Daily, from launch | Opens the main pages, checks the site is open to search engines and that the sitemap lists pages, then sends one test visit and confirms the live database saved it |
| `backup.yml` | Nightly | Copies each database, **restores the copy into a scratch Supabase and checks it**, then encrypts it. Nightly copies are kept 30 days; the copy made on the 1st of each month is kept as a release for 12 months |

*These workflows are untested until the repository and its secrets exist; the first manual runs are the test.*
