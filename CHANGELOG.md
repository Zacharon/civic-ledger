# Changelog

All notable changes are recorded here. The project follows [Semantic Versioning](https://semver.org/)
and the format of [Keep a Changelog](https://keepachangelog.com/). No release has been
tagged; the first tag waits for the production-readiness gate and owner approval
(DECISIONS A48). Versions in the `package.json` files stay `0.0.0` until then.

## [0.1.0-unreleased]

### Added

- A static copy of the public snapshot for Cloudflare (`pnpm static:build`), for testing; the
  live site is unchanged. See `docs/DEPLOY_CLOUDFLARE_STATIC.md` for what it leaves out.
- The snapshot build collects database statistics, which makes member profiles render far faster.

- Member photos beside names in lists: the Explore table and phone cards, the Home "Congress at a
  glance" table and Compare headers show each member's official portrait at list size, or the
  same empty frame when none is on file. Member rows (`explore.table`, `people.get` `card`,
  `people.compare`) carry `portraitUrl`. Race pages still show no photos.
- Easier navigation on a member record: each summary figure links to the section that explains
  it, a "Jump to" list ends the header on wide screens, and the Source records panel folds below
  1024px so the section links follow the header. "State and local" joins the main navigation,
  which takes its own masthead row from 1024px.
- State officeholder photos in the state and local directory: a freely licensed Wikipedia lead
  photo for 3,320 officeholders, matched through the article their Open States record links, with
  the author, licence and file page beside it (`directory.list` `photo`). Photos are served from
  the site, so readers' browsers do not contact Wikimedia. `scripts/finance/wiki_photos.py`
  collects a reviewed edition ([docs/wiki-photos.md](docs/wiki-photos.md)).
- The state and local directory opens on a list of states; choosing one lists its officials.
- Public snapshot build (D6, A101): `pnpm snapshot:build` loads every source with
  `pnpm ingest all` at build time, refuses to publish a failed or implausibly small load, packs
  the database as one 75.6 MiB archive (`apps/web/bundle-db.tar.gz` plus a checksummed
  manifest) and builds the web app with a "Public beta." banner and the load date. The server
  loads the archive into memory and reads only an archive of its build's kind. Vercel now builds
  the snapshot (`apps/web/vercel.json`); `refresh-site.yml` rebuilds it daily once the owner adds
  a Deploy Hook. `pnpm snapshot:build --from-db <dir>` packs an already loaded database.
- Public demo build (A100): `pnpm demo:build` loads the fictional dev seed and builds the web
  app with a compiled-in demo flag; every page shows a "Demo data, not real officeholders"
  banner, pages no longer link invented identifiers to real record pages, member images are
  labelled as generated placeholders, responses carry
  `x-civic-ledger-data: fictional-demo`, and database URLs are refused. Vercel settings in
  [DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md).
- MIT license for the code; source data keeps each source's own terms.
- Hosted dev environment preparation (D5, A99): `render.dev.yaml` (private dev web and
  database, separate names from production), [RENDER_DEV.md](docs/RENDER_DEV.md) with the
  environment-variable list, owner steps, restore drill and alert test; an optional
  `SITE_ACCESS=private` HTTP Basic gate with noindex that keeps the health probes open;
  monitor credentials for a private site; Blueprint invariant tests for both Blueprints.
- Official member portraits (A81-A85): ingest source `member-photos` (public-domain GPO Member
  Guide photos via unitedstates/images, self-hosted in `person_portrait`, migration 0007),
  `people.portrait@1` (binary public read; file over HTTP, image block over MCP),
  `portrait` facts on `people.get`, `/people/<slug>/portrait`, and a 4:5 portrait or a neutral
  tile in the member record header. Member records only; never on race pages.
- Races: `candidate` table (migration 0008, `fec-bulk@3`), `races.list` / `races.get`
  capabilities (API and MCP), `/races` and `/races/<cycle>/<seat>` pages, a race line on
  member profiles and a Races nav link (DECISIONS A21 amendment, A86-A95).
- Monorepo: `packages/db` (Drizzle schema, forward-only SQL migrations, read-model
  materialized views), `packages/core` (the capability registry: 13 public read
  capabilities plus the operator-only `ingest.run` and `curated.validate`),
  `packages/ingest` (adapters for congress-legislators, Voteview, FEC bulk, GovInfo
  BILLSTATUS and git-reviewed curated YAML), `packages/mcp` (stdio MCP server) and
  `apps/web` (Next 16 UI, `/api/v1` JSON API with OpenAPI, health).
- Ingest runtime: per-source advisory lock, `ingest_run` ledger, snapshot checksum
  dedupe, bounded retries with jitter, streaming parse.
- Ingest shrink guard: a load that would delete more than 10% of a source's rows, or
  load under half the last run's records, is rolled back and recorded `failed`;
  `--allow-shrink` overrides (A42).
- District locator map on current members' profiles: `census-boundaries` ingest source (Census 2025 cartographic boundary files, 119th Congress), `district_map` table (migration `0006`), public `districts.shape@1` read capability (API and MCP) and the reusable `DistrictLocator` component, with the boundary vintage and as-of date on every map (A75-A79).
- `GET /api/live` liveness probe separate from `/api/health` readiness (A47).
- Page rate limiting (300 per minute per client) next to the API limits (A43).
- `scripts/db/roles.sql`: read-only and ingest database roles, `DATABASE_URL_READONLY`
  for the web app, MCP server and report CLI (A44).
- Environment-configurable pool size and timeouts, with a separate longer statement
  timeout for ingest (A45).
- `pnpm test:pg`: the Postgres 17 suite (embedded server locally, service container in
  CI), and a CI job that runs it (A40).
- CI: dependency audit step and Dependabot configuration (A48).

### Changed

- The demo build ships the same archive format (`bundle-db.tar.gz`, manifest version 3) in place
  of the `demo-db` directory copied to the temp directory at startup. `createDb` takes
  `{ kind: 'pglite', archive }` to load a gzipped data-directory dump into memory.
- The dev-tree audit exception for picomatch (GHSA-fc5q-39xc-vjpf, A97) is removed: GitHub
  withdrew the advisory on 2026-11-18, and the exception's 2026-12-17 expiry would have failed CI.
- Production `render.yaml` health-checks `/api/live` (never rate limited), as the dev
  Blueprint does, instead of `/api/health`, whose rate-limit bucket outside traffic shares.
- The Postgres e2e fixture keeps the web process handle until the process has exited, and
  `close()` runs every cleanup step and then reports each failure instead of swallowing them.
- The GitHub repository is now `Zacharon/tabulist` (owner, 2026-12-14); README links, the
  Render dev runbook and D4 point at the new name. The old URL redirects.
- `scripts/backup/cli.ts restore --report` writes the report when the integrity comparison
  fails, then exits non-zero; before, the failure threw first and no report was written. The
  mismatch summary prints first, and if the report cannot be written the error names both
  failures. A scratch-cleanup error no longer replaces a failed restore's own error.
- Product name is now Tabulist (D4). Page titles, header and footer wordmark, error page,
  OpenAPI title, MCP instructions, private-site realm, methodology source names, the curated
  source name and the dev seed map publisher say Tabulist. Repository, package, database and
  infrastructure identifiers keep the `civic-ledger` codename.
- An ingest load is one transaction; a failed or refused run changes nothing (A41).
- In production the API and pages refuse traffic (503) unless `TRUSTED_PROXY_HEADER` is
  set or `RATE_LIMIT_SINGLE_BUCKET=1` acknowledges a single shared bucket (A43).
- `pg` pools report idle-connection errors instead of crashing the process (A45).

### Fixed

- The restore preflight connection (the check that the target is empty) now has a 60 s
  statement timeout, a 30 s lock timeout and a 90 s client-side cap, so a hung target fails
  the restore instead of stalling it (readiness VC-011). The server limits are set on the
  session after connecting and the cap is passed with each query, so parameters in the target
  URL cannot lift them, and closing the connection is bounded at 10 s.
- Compare keeps its members while you browse: Explore and profiles carry the chosen members
  in the URL (`compare=`), a banner on Explore names them, and a profile offers "Add to
  comparison (n of 4)" or "Back to comparison" instead of always starting a new one. Before,
  each "Compare with others" restarted with one member, so a second or third member had to
  be typed in.
- The default Vitest suite runs on half the cores (`maxWorkers: '50%'`): with one worker per
  core, tests that spawn a child process with its own PGlite timed out under the full run.
- `cli-credentials.test.ts` gives the spawned MCP CLI 120 s instead of 30 s and reports a
  timeout as a start-up problem; under the full parallel suite a cold start was killed and
  read as `status: null`.
- Ingest: an ordinary retry right after a `--force-replay` returns the replay run
  (`deduplicated: true`) instead of refusing it as `snapshot_superseded`. Idempotency now
  compares the requested key with the latest successful run of the scope; `replayOf` still
  names the key's earliest run, and a truly superseded snapshot is still refused (A54,
  H3R2-01).
- Ingest: cancellation and the run deadline stop the FEC loader at the next statement of
  its staging, SQL dedupe, kept-page and sweep phases (`LoadContext.checkpoint`); before,
  an abort during pas2/IE post-processing still ran the remaining stats, page, write and
  cleanup statements before rolling back (A52, H3R2-02).
- Ingest: `INGEST_MAX_DOWNLOAD_BYTES` also applies to a cached copy reused on 304. A copy
  over the current cap is not revalidated (full fetch, streaming cap applies), and the
  cache integrity hash stops when the run is cancelled (A53, A65, H3R2-03).
- `packageManager` pins pnpm 11.13.1. pnpm marked 11.13.0 a broken release, and
  `pnpm/action-setup` refuses to install it, so every CI job failed at setup.
- The db CLIs and the web server agree on the default PGlite directory: both use
  `defaultPgliteDir()`, the workspace-root `.pglite/dev`. The CLIs used to resolve it
  against the working directory, so `migrate`/`seed` run from apps/web (as the Agent
  parity workflow does) filled `apps/web/.pglite/dev` while the server opened an empty
  root database and `/api/health` stayed 503.
- Documentation that over-claimed: cache invalidation by `revalidateTag` (there is none;
  freshness is time-based, A46), `GET /` as a liveness probe (A47), the stale CSP
  comment, and the agent-native evidence counts (13 capabilities, 39 parity tests).
- `pnpm test:pg` no longer prints `TypeError: done is not a function` from
  embedded-postgres after the summary (H3R2-05). The local server runs in a child process
  (`test-pg/embedded-server.ts`) that `global-setup.ts` starts and stops, so the
  package's exit hooks never run in the vitest process; a failing test still exits
  nonzero (A56).
- CI `secret-scan` scans the full git history. `gitleaks/gitleaks-action` limited push
  scans to the pushed first-parent range (8 commits, then 0); the job now runs the
  pinned, checksum-verified gitleaks 8.30.1 CLI (`gitleaks git --redact`) over every
  commit checkout fetched, with no license key or secret.
- Current-state documentation that contradicted the code or was stale: ARCHITECTURE said
  the read model refreshes after the commit (it refreshes inside the publication
  transaction, A50); AGENT_NATIVE_EVIDENCE still said ingest repairs were in progress and
  that there was no GitHub remote (gate statuses now follow the round-2 review, none
  upgraded); the OPERATIONS restore drill proposed `pnpm test` against a seeded copy as
  verification (replaced by assertions against the exact restored target; the drill has
  not been run); the byte-cap defaults comment claimed small-host headroom that was never
  measured (now an unmeasured proposal pending owner/host sizing, A53).
- Ingest: FEC cancellation now holds at every loader statement (A52, H3R3; residual of
  H3R2-02). An abort after a stage DROP still ran the stage CREATE, an abort after the
  first cycle-sweep DELETE still ran the other four, and the candidacy insert after the
  office upsert and the first statement of each savepoint callback (after the driver's
  SAVEPOINT) also ran without a check. The FEC loader now calls the run checkpoint
  before every statement it issues and at the start of every savepoint callback; tested
  after each of the fixture reload's 39 statement/savepoint boundaries on PGlite and
  Postgres, plus a lost lock (still `failed`).
- Docs: the OPERATIONS restore drill required `sources.status` and recorded capability
  answers to equal the pre-backup JSON. Regenerated `readModelRefreshedAt` / `refreshedAt`
  values always differ after a restore, and date-dependent "current" answers can. It now
  names the excluded volatile fields, compares date-dependent answers as of the record
  date or lists them as excluded, keeps exact checks for everything else, and reports
  strict-health freshness separately from content integrity (H3R3-01; still never run).
- Docs: OPERATIONS no longer says an app rollback "never changes a contract that
  clients saw": stable `/api/v1` paths are design intent; previous-app and previous-client
  compatibility is unverified (VC-055).

### Security

- `pnpm audit --prod`: no known vulnerabilities (2026-10-16). One moderate advisory in
  the dev-only `drizzle-kit` tree is accepted and recorded in A48.
- vite (dev-only, through vitest) held at `^8.3.8` by a `pnpm-workspace.yaml` override
  (2026-11-24): GHSA-p4f5-76q4-ffq7 (critical, fixed in 8.3.7) and GHSA-rq7h-c2jc-7f22.
  `pnpm --filter @civic-ledger/web dev` now binds `next dev` to `127.0.0.1`.
