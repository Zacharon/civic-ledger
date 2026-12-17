# Public site on Vercel

The public site runs on the free Vercel Hobby plan with **no database server**. Each production
build loads the real public records from the official sources, packs them into the deployment as
one compressed PGlite database, and the server reads that copy in memory. Owner direction for a
real-data public beta, at no cost: 2026-12-14 ([DECISIONS](DECISIONS.md) D6, A101). The earlier
fictional demo build (A100) is still available as a build command; the paid Render plan
([DEPLOY_RENDER.md](DEPLOY_RENDER.md), D1) stays the path for a writable production database.

## Two builds

| | Snapshot build (production) | Demo build |
|---|---|---|
| Command | `pnpm snapshot:build` (`scripts/snapshot/build.ts`) | `pnpm demo:build` (`scripts/demo/build.ts`) |
| Data | `pnpm ingest all` from the official public sources, at build time | the fictional dev seed |
| Compiled-in flag | `NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT=1` plus the load time | `NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1` |
| Banner on every page | "Public beta." with the load date and "check it at the source" | "Demo data, not real officeholders." |
| Response header | `x-civic-ledger-data: public-snapshot` | `x-civic-ledger-data: fictional-demo` |
| Record links and portraits | Bioguide, FEC and Voteview links; official portraits with credit | identifiers as text; generated placeholders |

Both builds:

- **Ship one archive.** The build writes `apps/web/bundle-db.tar.gz` (a gzipped PGlite data
  directory) and `apps/web/bundle-db.json` (`version: 3`, `data: "snapshot"` or `"demo"`, size,
  sha256). Both are traced into the server functions (`outputFileTracingIncludes` in
  `next.config.ts`).
- **Read only their own kind.** On the first read the server checks the archive against the
  manifest (size and sha256) and that the manifest's `data` matches the compiled-in flag, then
  loads it into memory (`createDb({ kind: 'pglite', archive })`). A demo build refuses a snapshot
  archive and a snapshot build refuses a demo archive, so fictional and real records can never be
  shown under the other's banner. A build with both flags is a demo.
- **Refuse database URLs.** `DATABASE_URL` and `DATABASE_URL_READONLY` are refused at build time
  and at server start.
- **Stay out of search indexes.** `robots: noindex` in page metadata and
  `x-robots-tag: noindex, nofollow, noarchive` on responses. For the snapshot this holds until it
  has its own domain (D4: tabulist.org is not bought yet); then remove it in `layout.tsx` and
  `proxy.ts`. `/robots.txt` (`app/robots.ts`) also asks every crawler to stay off the site:
  `noindex` alone kept pages out of results but crawlers still fetched them, and each fetch was a
  full server render (December 2026: 158% of the Hobby plan's 4 hours of Active CPU).
- **Turn away AI and SEO crawlers.** `proxy.ts` answers known AI-training and bulk SEO
  crawlers (GPTBot, ClaudeBot, CCBot, Bytespider, AhrefsBot and others,
  `src/server/crawler-guard.ts`) with a short `403` before the rate limiter or any render runs.
  Search engines, browsers and user-triggered fetchers such as ChatGPT-User are not on the list,
  and `/robots.txt`, `/api/health` and `/api/live` stay open. This is the backstop: the cheaper
  layer is the Vercel dashboard's Firewall → Bot Management (AI Bots: Deny, Bot Protection:
  Challenge), which stops these requests at the edge before the proxy runs.
- **Reuse reads and pages.** Pages render per request, so a bundled-data build keeps each
  capability result in memory for the life of the server process (`src/server/read-memo.ts`,
  500 entries, keyed by capability, input and UTC date; a failed read is not kept) and lets
  Vercel's CDN reuse a full page load for an hour (a `Vercel-CDN-Cache-Control` route header
  that `next.config.ts` adds from `src/server/cdn-cache.ts`; not `/api/*`, `/_next/*`, directory photos,
  portraits, client-navigation requests, requests with cookies or credentials, or private
  sites). The rule is fixed when the build runs, so changing `SITE_ACCESS` needs a redeploy. A
  new deployment starts with an empty memo and CDN cache. Builds on a live database are
  unchanged.

## What the snapshot build does

1. Refuses database URLs and removes any earlier archive.
2. Runs `pnpm ingest all --migrate` into a fresh PGlite directory (`.pglite/bundle-build`).
   `SNAPSHOT_CONGRESS` / `SNAPSHOT_CYCLE` pin the congress and FEC cycle; without them the ingest
   uses the current calendar year's (120th Congress and 2028 cycle from 2027-01-01). Around the
   2027-01-03 changeover, set `SNAPSHOT_CONGRESS=119` if the new congress has no votes yet.
3. Refuses to publish unless every source's latest run succeeded and each core table meets its
   floor (`scripts/snapshot/floors.ts`). A fresh database has no earlier load for the ingest
   shrink guard to compare with, so the floors catch an obviously truncated upstream file.
4. Deletes the 450x550 portraits (about 80 MiB; pages use the 225x275 file without them), runs
   `VACUUM FULL`, and checkpoints.
5. Copies the directory without the WAL segments that are no longer needed (PGlite keeps every
   segment it wrote, about 800 MiB after a full load), opens the copy, checks the floors again,
   and dumps it gzipped as the archive.
6. Runs `next build` with the snapshot flag and the load time.

Any failure exits non-zero, the Vercel build fails, and Vercel keeps serving the previous
deployment. The build holds no credentials: every source is public and needs no key.

`pnpm snapshot:build --from-db .pglite/live` packs a copy of a database already loaded with
`pnpm ingest all` instead of running the ingest (for a local check); the same checks apply.

### Measured 2026-12-14 (local, Windows, other jobs running)

| Step | Result |
|---|---|
| Ingest, all seven sources | 33 min: congress-legislators 0.8, voteview 4.3, fec-bulk 8.6, govinfo-billstatus 6.6, curated 0.2, census-boundaries 1.8, member-photos 11.1 |
| Loaded | 12,771 people, 45,568 terms, 1,680 roll calls, 405,604 vote positions, 20,648 bills, 9,010 FEC candidates, 222,584 contributions, 42,699 independent expenditures, 483 district shapes, 539 members with portraits |
| Database | 401 MB of tables; 1,090 MiB on disk with WAL; 290 MiB compacted |
| Archive | 75.6 MiB gzipped |
| Pack and `next build` from a loaded database | 1 min 46 s |
| Load into memory at first read | about 2.2 s, process RSS about 750 MB |

Vercel limits that apply (Hobby): 45 min per build, 250 MB per function (uncompressed), 2 GB
function memory. The ingest is the long step; a build that runs out of time keeps the previous
deployment.

## Vercel project settings

| Setting | Value |
|---|---|
| Git repository | `Zacharon/tabulist`, production branch `main` |
| Root directory | `apps/web` (files outside it are included, for the workspace packages) |
| Framework preset | Next.js |
| Install command | `pnpm install --frozen-lockfile` (from `apps/web/vercel.json`) |
| Build command | `pnpm --workspace-root run snapshot:build` (from `apps/web/vercel.json`) |
| Node.js | 24.x |
| Preview deployments | Off (a project setting, not in `vercel.json`) |
| Ignored build step | `test ! -f vercel.json`: a commit without `apps/web/vercel.json` (anything before the demo build) is skipped |

Environment variables (none are secret):

| Variable | Value | Why |
|---|---|---|
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` | Use the `packageManager` pnpm version (11) that `engines` requires |
| `TRUSTED_PROXY_HEADER` | `x-real-ip` | Vercel sets this header to the client address, so rate limits are per client |
| `SNAPSHOT_CONGRESS`, `SNAPSHOT_CYCLE` | unset, or a number | Optional pins (step 2 above) |

Never set `DATABASE_URL`, `DATABASE_URL_READONLY` or `DB_ALLOW_OWNER_CREDENTIALS` on this
project; both builds refuse the first two.

## Daily refresh

The data is as fresh as the last build. `.github/workflows/refresh-site.yml` asks Vercel for a
production build every day at 10:17 UTC through a Deploy Hook. It is off until the owner:

1. In the Vercel project: Settings, Git, Deploy Hooks: create a hook named `daily-refresh` for
   branch `main`, and copy its URL.
2. In GitHub (`Zacharon/tabulist`): Settings, Secrets and variables, Actions: add the secret
   `VERCEL_DEPLOY_HOOK_URL` with that URL, and the variable `CIVIC_SNAPSHOT_REFRESH` = `true`.

The workflow runs on a GitHub-hosted runner (free for a public repository) and only sends the
POST. `workflow_dispatch` runs it by hand.

## Deploy and check

A push to `main` deploys to production. After a deploy, check:

1. `/api/live` returns 200 and `/api/health` returns 200.
2. `/`, `/explore`, `/compare`, `/races`, `/policy`, `/frameworks`, `/methodology`,
   `/sources`, one `/people/<slug>` and one `/races/2026/<seat>` return 200 and contain the
   banner (`data-snapshot-banner`, or `data-demo-banner` on a demo build).
3. `/api/v1/explore.table` returns rows and the `x-civic-ledger-data` header.
4. A long-serving member's page (for example `/people/nancy-pelosi-p000197`) shows the official
   portrait, and its portrait URL returns `image/jpeg`.
5. `/robots.txt` says `Disallow: /`, and a second load of the same page answers with
   `x-vercel-cache: HIT`. Vercel's Usage page should show Active CPU flat between deploys.

To go back to the fictional demo, change the build command in `apps/web/vercel.json` to
`pnpm --workspace-root run demo:build`. To undo a bad deploy, use Vercel's instant rollback to
the previous production deployment.
