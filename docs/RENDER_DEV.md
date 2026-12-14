# Hosted dev environment on Render

Prepared 2026-12-07 after the owner's decision to move forward on a dev environment
([DECISIONS](DECISIONS.md) D5). **Nothing here has been provisioned.** Creating the
Blueprint is a paid action that needs the owner signed in to Render. This page is the
dev-only subset of [DEPLOY_RENDER.md](DEPLOY_RENDER.md); where a step says "as in
DEPLOY_RENDER", the commands and safety rules there apply unchanged.

## What the dev environment is

- A private copy of the site on real public data, for the owner and reviewers. It is
  not the launch. P4, the App Pre-Launch Gate, the public name (D4) and publisher
  permissions (D2) still gate production.
- Blueprint file: [`render.dev.yaml`](../render.dev.yaml). Production stays in
  `render.yaml`. The two use different service and database names, so creating one
  never touches the other.
- Private by default. `SITE_ACCESS=private` puts every page and API call behind HTTP
  Basic credentials and sends `X-Robots-Tag: noindex, nofollow, noarchive`. Only
  `/api/live` and `/api/health` stay open, because Render's health check, an uptime
  monitor and the operations monitor need them. Every response on a private site is
  sent `Cache-Control: private, no-store`, whatever the route would send in
  production, so no shared cache can keep a signed-in page. `/api/health` shows database status and per-source
  freshness, nothing else. Next's built static files (`/_next/static`) are also
  outside the gate; they hold code and styles, not data.
- Render's health check uses `/api/live`, which never touches the rate limiter, so
  public traffic sharing the single bucket cannot fail the platform probe. Database
  readiness (`/api/health`) is checked by the monitor and the uptime checker.
- Same safety model as production: the web process gets only the select-only
  `civic_web` login, never the schema owner; automatic deploys and previews are off;
  the database starts closed to the internet; sessions are direct (no pooler).

| | Dev (`render.dev.yaml`) | Production (`render.yaml`) |
|---|---|---|
| Web service | `civic-ledger-dev-web`, plan `0.5c-512mb` | `civic-ledger-web`, plan `1c-2g` |
| Database | `civic-ledger-dev-db`, plan `0.1c-256mb`, 10 GB, PostgreSQL 17 | `civic-ledger-db`, plan `0.5c-1g`, 20 GB, PostgreSQL 17 |
| Access | Private (HTTP Basic), noindex | Public |
| Scheduled ingest, backup, monitor workflows | Not enabled; run by hand | Prepared, disabled until production setup |

Plans are starting points, not measured sizes. If a full ingest's read-model refresh
is killed or misses its deadline, raise the database to `0.5c-1g` in the dashboard.
Check the current price of each plan on Render before creating anything; this page
makes no price claim.

## Environment variables (names only)

Values never go in git, chat, screenshots or shell history. Generate passwords with a
password manager and keep them there.

### Set on the Render web service

| Variable | Value source | Notes |
|---|---|---|
| `NODE_VERSION` | Blueprint | `24.21.0` |
| `NODE_ENV` | Blueprint | `production` |
| `HOSTNAME` | Blueprint | `0.0.0.0` |
| `NEXT_TELEMETRY_DISABLED` | Blueprint | `1` |
| `DATABASE_URL_READONLY` | **Owner, secret** | Internal URL for the `civic_web` login, ending `?uselibpqcompat=true&sslmode=require` (see the TLS note below) |
| `DB_POOL_MAX` | Blueprint | `3` (small database) |
| `RATE_LIMIT_SINGLE_BUCKET` | Blueprint | `1`: all callers share one bucket until Render's forwarding header chain is proven |
| `DB_STATEMENT_TIMEOUT_MS` | Blueprint | `15000` |
| `DB_LOCK_TIMEOUT_MS` | Blueprint | `30000` |
| `SITE_ACCESS` | Blueprint | `private` |
| `SITE_ACCESS_USER` | **Owner, secret** | Any name without `:` |
| `SITE_ACCESS_PASSWORD` | **Owner, secret** | At least 16 characters; the server refuses to start otherwise |

Never set `DATABASE_URL` or `DB_ALLOW_OWNER_CREDENTIALS` on the web service.

**TLS note.** The pinned `pg` driver treats a bare `sslmode=require` as `verify-full`,
which rejects the self-signed certificate Render uses on internal connections: the
web would start and `/api/live` would answer, but every read would fail. For the
internal URL, append `?uselibpqcompat=true&sslmode=require`. That encrypts the
connection without authenticating the server certificate, which is the guarantee
Render offers on its private network. The
`uselibpqcompat` parameter is for Node only; `psql` rejects it, so never paste this
URL into `psql`. For the external URL used from your machine,
`sslmode=verify-full` works if Node trusts Render's external certificate.

### Set only in the owner's shell for one operator step

| Variable | Used by | Login |
|---|---|---|
| `DATABASE_URL` (migrate, roles) | `pnpm db:migrate`, `psql -f scripts/db/roles.sql` | Schema owner (`civic_dev_owner`), external URL |
| `DATABASE_URL` (ingest) | `pnpm ingest …` | `civic_loader`, external URL |
| `CIVIC_RAW_ROOT` | ingest, raw backup | Absolute folder outside the checkout, with the scope marker file (DEPLOY_RENDER "Before the setup sitting") |
| `BACKUP_DATABASE_URL` | `scripts/backup/cli.ts backup` | Owner login (backup reads every table and sequence) |
| `BACKUP_ENCRYPTION_KEY` | backup, restore, monitor | At least 32 random bytes; lose it and the archives cannot be read |
| `BACKUP_LOCAL_DIR` **or** `BACKUP_S3_BUCKET` (+ `BACKUP_S3_PREFIX`, AWS region and credentials) | backup, restore, monitor | Exactly one. A local folder is fine for the dev drill; it is not off-provider proof |
| `RESTORE_DATABASE_URL` | `scripts/backup/cli.ts restore` | Owner login of a **separate, empty** recovery database |
| `CIVIC_SITE_URL` | monitor | The dev site's HTTPS origin, for example `https://civic-ledger-dev-web.onrender.com` |
| `CIVIC_SITE_ACCESS_USER`, `CIVIC_SITE_ACCESS_PASSWORD` | monitor | Same pair as the web gate, so the monitor can read `/api/v1/sources.status` |
| `CIVIC_ALERT_ASSIGNEE` | monitor | The owner's exact GitHub login; required even on a healthy run, or the monitor exits before writing anything |
| `CIVIC_CONGRESS`, `CIVIC_CYCLE` | monitor | `119`, `2026` for the current scope |
| `PG_DUMP`, `PG_RESTORE` | backup, restore | Optional paths to PostgreSQL 17 tools if they are not on `PATH` |

## Owner steps

Do these in one sitting of about two hours, signed in to Render and GitHub. An agent
can prepare commands and check outputs alongside, but cannot sign in, create
resources, or hold the secrets.

1. **Approve the branch.** Merge the reviewed pull request that adds this page (or tell
   an agent which commit to deploy). Render deploys a branch, so `main` must contain
   `render.dev.yaml`.
2. **Create the Blueprint.** Render dashboard → New → Blueprint → connect
   `Zacharon/civic-ledger`, branch `main`, **Blueprint path `render.dev.yaml`**.
   Review the two resources and their plans. Render asks for the three `sync: false`
   values now, and only now:
   - `SITE_ACCESS_USER` and `SITE_ACCESS_PASSWORD`: enter the real values.
   - `DATABASE_URL_READONLY`: the `civic_web` login does not exist yet. Enter the
     placeholder `postgresql://pending.invalid/pending`; do not leave it blank, because
     a production web process refuses to start without it. Never enter the owner URL.
     With the placeholder the web starts, `/api/live` answers, and every database read
     fails until step 5.
   Create the Blueprint. Then open the Blueprint's **Settings** and set **Auto Sync**
   to **No**, so later pushes to `main` never change these resources without a
   manual sync. (`autoDeployTrigger: off` stops code deploys; Auto Sync is separate.)
3. **Open the database to your IP only.** Database → Networking → add your current
   public IP. Copy the external URL into a private shell variable, not a file in the
   checkout.
4. **Migrate and create roles** from a checkout of the deployed commit, as in
   DEPLOY_RENDER step 3: `pnpm db:migrate`, then `scripts/db/roles.sql`, then create
   `civic_web` (read-only, `default_transaction_read_only = on`) and `civic_loader`
   with passwords from the password manager ([OPERATIONS](OPERATIONS.md) "Database
   roles and connections"). Do not run `pnpm db:seed` on the hosted database.
5. **Set the read-only URL** on `civic-ledger-dev-web` → Environment:
   `DATABASE_URL_READONLY` = internal URL for `civic_web` ending
   `?uselibpqcompat=true&sslmode=require` (TLS note above). After the deploy, check
   that `/api/health` reports the database as `ok`, not just that `/api/live` is 200.
   Check the access pair is still there. Then Manual Deploy → the exact commit.
6. **Check the gate.** Without credentials: `/api/live` → 200, `/api/health` → 200
   (degraded is fine before ingest), `/` → 401 with a sign-in prompt. With
   credentials: `/` loads. The response headers include `x-robots-tag: noindex` and
   `cache-control: private, no-store`.
7. **Load real data** from your machine with `DATABASE_URL` set to the external
   `civic_loader` URL: `pnpm ingest all --congress 119 --cycle 2026
   --deadline-minutes 45 --raw-dir "$CIVIC_RAW_ROOT"`. Inspect the run receipts
   (`pnpm ingest:report`). Then `/api/health?strict=1` should answer 200.
8. **Back up, then restore into a second empty database** (the drill below).
9. **Prove one alert reaches you** (the alert test below).
10. **Close the database again.** Remove your IP from the allow list. Record the
    results (sizes, times, any failures) in the vault project's NEXT_ACTIONS, or tell
    an agent to.

## Restore drill on dev

The point is to time a real backup and restore on hosted data, which no local test
can do. Commands and refusals are those of DEPLOY_RENDER steps 7 to 10.

1. With ingest quiet, set the backup variables and run
   `pnpm exec tsx scripts/backup/raw.ts backup`, then
   `pnpm exec tsx scripts/backup/cli.ts backup`. Keep the printed receipt and the
   manifest key (`daily/<archive>.manifest.json`).
2. Create a second database in the dashboard, for example `civic-ledger-dev-restore`,
   same region and PostgreSQL 17, smallest paid plan, closed except your IP. Do not
   migrate it. Set `RESTORE_DATABASE_URL` to its owner login.
3. Preview: `pnpm exec tsx scripts/backup/cli.ts restore --manifest
   daily/<archive>.manifest.json --target-database <dbname>`, where `<dbname>` is the
   database name in `RESTORE_DATABASE_URL` (the path after the host), which Render may
   generate differently from the dashboard resource name. It checks the manifest and
   target name and does not connect.
4. Execute: add `--execute --report restore-report.json` (keep the report outside
   the checkout). It refuses a non-empty target. The rollback covers the restore
   transaction only: the comparison runs after the restore has committed. If the
   comparison fails, the command still writes the report (with `passed: false` and every
   mismatch), prints the summary, then exits non-zero with `restore integrity comparison
   failed (N mismatches)`. The recovery database stays populated and a retry against it
   is refused: inspect that database, or delete it and restore into a new empty one. A
   failure before the comparison (refused target, checksum, `pg_restore` error) writes no
   report.
5. Read the report's comparison. Either way, write down data size, backup minutes and
   restore minutes against the targets RPO 24 h and RTO 4 h.
6. Delete the recovery database in the dashboard when finished (owner action).

## Alert test on dev

The monitor drafts incident issues; it never sends anything on its own
([DEPLOY_RENDER](DEPLOY_RENDER.md) "Monitoring, supervision and human-only delivery").

1. Run `pnpm exec tsx scripts/monitor/cli.ts --out <draft-folder>` with the monitor
   variables set. On a healthy dev site the digest lists every probe as passing and
   no drafts are written.
2. Make one real finding: suspend `civic-ledger-dev-web` in the dashboard, run the
   monitor again, and confirm a downtime draft appears. Resume the service.
3. Deliver that one draft yourself after reading it. Add "DEV alert test" to its
   title first, so it is not mistaken for a production incident:
   `gh api --method POST repos/Zacharon/civic-ledger/issues --input <draft>.json`
   (create the `civic-ops` label first). Confirm the GitHub notification reached
   your email or phone, then close the issue.
4. Optional but recommended: point a free external uptime checker at
   `https://<dev-host>/api/live` every 5 minutes with email alerts. It needs no
   credentials.

## Tear down

Suspend the web service in the dashboard when it is not in use, and check Render's
billing page for what a suspended service and an idle database still cost. Deleting
the database destroys its data and is permanent: take a backup first if anything
should survive. Both are owner actions in the dashboard.
