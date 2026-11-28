# Architecture work log

## Worktree and scope

- Assigned root `Workspace/_worktrees/arch-20261127/Civic_Ledger`
- Common Git directory `Workspace/20_Products/Civic_Ledger/.git`
- Branch `arch/normalize-20261127`
- Base `48d0e316413866f1c8f8e81bd4e2049b514794c3`, also canonical `main` and local `origin/main`
- The assigned checkout began clean. The canonical checkout's read-only status showed
  one untracked acceptance draft. See [decisions](DECISIONS.md) for the branch and owner holds.
- The [architecture review](README.md) and [module index](MODULES.md) cover the tracked
  baseline. The [optimization pool](OPTIMIZATION.md) records evidence needed for further work.

## Baseline

Node 24.22.3 and pnpm 11.13.1 are available. The worktree had no installed dependencies.
Initial `pnpm check` hit registry EACCES during automatic installation. Direct offline
use of the shared pnpm store failed opening its SQLite index under the sandbox. A read-only
copy of the lockfile's package index entries and blob files into the worktree allowed
`pnpm install --offline --frozen-lockfile --package-import-method=copy --store-dir
.pglite/architecture-verification/store` to install all 297 packages without downloads.

| Before check | Result |
| --- | --- |
| Race contract ownership check | Exit 1. The race pages duplicated validation or disclosure. |
| `pnpm exec vitest run --maxWorkers=2 apps/web/test/races-lib.test.ts packages/core/test/races-seats.test.ts packages/core/test/races.test.ts apps/web/test/parity.test.ts` | 105 passed across four files. |
| Numeric formatter ownership check | Exit 1. Core glance and web held separate numeric rules. |
| `pnpm exec vitest run --maxWorkers=2 apps/web/test/format.test.ts apps/web/test/races-lib.test.ts apps/web/test/vote-visuals.test.ts packages/core/test/glance.test.ts packages/core/test/glance-text.test.ts` | 50 passed across five files. |
| Formatting compatibility witness | Serialized full and compact currency, counts, percentages, signed values, ordinals and dates, including missing values and rounding edges. |

The first full `pnpm check` started before code edits. Its lint and typecheck stages
finished against the baseline. The run completed with 841 passing tests and a successful
Next build across the editing window, so it does not serve as an immutable baseline or final result.

## Batch 1 · Race capability ownership

Commit `b45a96de26f296ed75fce800d76efcebe01c3694`.

- The race detail page and metadata validate decoded route inputs with `RacesGetInput`.
  The list uses core state and chamber schemas. Both pages render the receipt disclosure
  from their own capability output. The seat decoder and schema now use the same grammar.
- The four-digit race URL, malformed-route 404s, lowercase seat keys, alphabetical default,
  opt-in receipts sort, HTTP and MCP inputs and outputs, and exact OpenAPI seat pattern were
  preserved. There is no database query or storage contract change.
- The worktree ownership predicate changed from exit 1 to exit 0. The focused race command
  above plus `apps/web/test/openapi.test.ts` passed 110 tests across five files.
- The independent read-only reviewer found no issues and ran 1,720 old/new checks on
  decoded pages, seat keys and list filters, plus an exact JSON Schema pattern check.
  Scoped Biome and `git diff --check` passed. The reviewer inspected the design candidate,
  which touches different hunks in the shared files. Reviewer browser, database and build:
  NOT RUN. Existing Playwright parity already compares both race disclosures with REST and MCP.
  The malformed-address spec now includes the leading-zero cycle.

## Batch 2 · Shared numeric evidence formatting

Commit `10e635a346a1bca398f219257f0de7615bcbae87`.

- Core Glance and web tables, charts and framework controls now use the same numeric helpers
  through a dependency-free module. The web's existing formatter exports keep their callers.
  Full-dollar formatting, null/invalid handling, dates, years and other presentation rules
  keep their original behavior and owners. Wire and data shapes are unchanged.
- The worktree ownership predicate changed from exit 1 to exit 0. The focused formatting
  command above plus `apps/web/test/url-state.test.ts` passed 61 tests across six files.
  The serialized web-format witness was byte-identical across baseline and candidate.
- The independent read-only reviewer found no issues. They compared 8,504 formatter cases
  and 30 explicit zero and near-zero cases, resolved the package subpath and traced its real
  client callers. Scoped Biome passed. The reviewer did not run browsers, databases or builds.

Both unattended-loop records froze the resulting files and closed green. The worktree
graph's coverage moved from 252 runtime modules and 748 edges to 253 and 751. There
were no cycles or unresolved literal local imports in either graph.

## Runtime checks and remaining holds

- A built Next production server on loopback rendered five race list/detail HTML and REST
  pairs with the same disclosure. Eight malformed or unknown URLs returned 404, including
  the added leading-zero cycle. The test loaded only fictional records in a worktree PGlite.
  The first probe timed out waiting for startup. The second reached the app and exposed
  an assertion that treated React's HTML comment separators as visible text. Increasing
  the bounded startup wait and reading heading text independently of markup verified the path.
- `pnpm test:pg test-pg/capabilities.pgtest.ts` stopped in global setup before capability
  tests ran. Its embedded child reported `embedded Postgres failed to start: undefined`.
  A direct child start failed to return a ready message within 45 seconds. A separate
  disposable cluster using the same PostgreSQL 17.10 `initdb` also timed out before creating
  a test connection. This blocks real PostgreSQL capability results in this Windows session.
  The harness and dependencies match the baseline.
- The first final verification run passed lint and typecheck, then reported 839 of 841
  Vitest cases passing. Forcing temporary fixtures inside the checkout broke the backup
  test's deliberate outside-checkout rule. The unchanged raw-restore test also hit its
  30-second timeout under that run's load. The retry restores the runner's normal system
  temporary fixtures and uses four workers. Test and production code stayed fixed.
  The corrected `pnpm check` exited 0 with 85 files and 841 tests passing. Lint, typecheck
  and the Next production build also passed. Biome's existing warnings and Turbopack's
  dynamic filesystem tracing warning in `packages/db/src/client.ts` remained.
- The pinned Playwright Chromium build 1255 is absent. The race spec's request-only
  size test passed against the production server. Its 11 browser cases could not launch
  under the pinned setup. Playwright retried `races.spec.ts --project=desktop`
  against the final production build and seeded PGlite, using the installed
  Chromium headless shell 1248 through a scratch config. All 12 checks passed,
  including navigation, filtering without JavaScript, alphabetical and receipt sorting,
  missing reports, profile links, and malformed path status. The retry also repeated
  the five HTML/API comparisons and eight HTTP 404 probes. Real PostgreSQL rendered
  parity and hosted acceptance remain unverified.
- Work in the read-isolation and operations, visual design, and dependency branches requires
  its specific base or decision. Remaining hypotheses and their next checks are listed in the
  [optimization pool](OPTIMIZATION.md). Hosted rollout, live ingest, restore, actual alert
  delivery and production performance were outside the local evidence.
