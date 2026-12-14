# Public demo on Vercel

The public demo is the web app running on the **fictional dev seed**, not on real data.
It exists so people can see how the site works. Owner approval for this deployment:
2026-12-14 ([DECISIONS](DECISIONS.md) A100). The real-data deployment plan is separate:
[DEPLOY_RENDER.md](DEPLOY_RENDER.md).

## What makes it safe to show

- **Fictional records only.** `scripts/demo/build.ts` loads `pnpm db:seed`'s invented
  dataset (names such as "Avery Ashvale", parties "Harbor Party" and "Prairie Party",
  unassigned state codes ZV to ZZ, PACs named "Sample ...") into `apps/web/demo-db`.
  No real person, committee or bill appears in it.
- **The flag is compiled in.** The script runs `next build` with
  `NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1`, so the build itself carries demo mode. It cannot be
  switched off by a runtime setting.
- **Banner on every page.** The root layout renders "Demo data, not real officeholders."
  above the masthead on every page that uses it, including the 404 and error pages. It cannot be dismissed.
- **No real database.** A demo build refuses `DATABASE_URL` and `DATABASE_URL_READONLY`
  (at build and at server start), so a bannered site never serves real data and real data
  never appears next to fictional names.
- **No links from invented identifiers to real record pages.** Bioguide, FEC and Voteview
  links are not rendered in a demo build; the identifier is shown as text.
- **Machine readers are told too.** Every page and API response carries
  `x-civic-ledger-data: fictional-demo`, and pages send `robots: noindex, nofollow`.

## Vercel project settings

| Setting | Value |
|---|---|
| Git repository | `Zacharon/civic-ledger`, production branch `main` |
| Root directory | `apps/web` (files outside it are included, for the workspace packages) |
| Framework preset | Next.js |
| Install command | `pnpm install --frozen-lockfile` (from `apps/web/vercel.json`) |
| Build command | `pnpm --workspace-root run demo:build` (from `apps/web/vercel.json`) |
| Node.js | 24.x |
| Preview deployments | Off (only `main` deploys) |

Environment variables (none are secret):

| Variable | Value | Why |
|---|---|---|
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` | Use the `packageManager` pnpm version (11) that `engines` requires |
| `TRUSTED_PROXY_HEADER` | `x-real-ip` | Vercel sets this header to the client address, so rate limits are per client |

Never set `DATABASE_URL`, `DATABASE_URL_READONLY` or `DB_ALLOW_OWNER_CREDENTIALS` on this
project. The demo build refuses the first two.

## How it runs

At build time the seed is written to `apps/web/demo-db` (about 45 MB) with a manifest of its
directories and files (`apps/web/demo-db.manifest.json`); both are traced into the server
functions (`outputFileTracingIncludes` in `next.config.ts`). Function files are read-only on
Vercel, and tracing copies files but not directories (Postgres needs its empty ones), so each
server process rebuilds the directory under the OS temp directory from the manifest on first
use, checks every file's size, and opens PGlite there. A missing or truncated file stops the
server at startup with a clear message. A cold start pays for the copy; later requests in the
same process reuse it.

## Deploy and check

A push to `main` deploys to production. After a deploy, check:

1. `/api/live` returns 200 and `/api/health` returns 200.
2. `/`, `/explore`, `/compare`, `/races`, `/policy`, `/frameworks`, `/methodology`,
   `/sources`, one `/people/<slug>` and one `/races/2026/<seat>` return 200 and contain the
   demo banner (`data-demo-banner`).
3. `/api/v1/explore.table` returns fictional rows and the `x-civic-ledger-data` header.
