# Tabulist

Tabulist is a non-partisan record of U.S. members of Congress and federal candidates. It puts campaign money, roll-call votes and voting-record positions in one sortable table, and links every number to the public record it came from. The same data is available to people in a web app and to programs through a JSON API and an MCP server. Attributed third-party scores, promises and platforms have a place in the table but no records yet (see below).

The repository is `Zacharon/tabulist` (renamed 2026-12-14). Package names (`@civic-ledger/*`) and database identifiers keep the codename, Civic Ledger ([docs/DECISIONS.md](docs/DECISIONS.md) D4).

## Live site

The hosted public beta is offline for now. The description below is how it behaves when it is up.

The site serves real public records: current members of Congress, their roll-call votes, FEC campaign money and outside spending, bills, district maps and official portraits. Each production build loads them from the official sources listed below and ships them inside the deployment; a banner on every page gives the date they were loaded, and every figure links to its source. It runs on the free Vercel plan with no database server. See [docs/DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md) for how it is built and refreshed. A fictional-data demo build (`pnpm demo:build`) is still available for showing the site without real records.

![Tabulist home page with the public-beta banner, on records loaded 2026-12-14](docs/images/site-home.png)

## What it does

- **Explore**: one table of members with filters, sortable columns and a column picker. No default sort uses an ideological score.
- **Member records**: money raised and spent, PAC and outside spending, roll-call votes and attendance, DW-NOMINATE position, career timeline, district map and official portrait, each with numbered source notes.
- **Compare**: up to four members side by side.
- **Races**: every FEC-registered House and Senate candidate for a cycle, with money totals and outside spending.
- **Policy areas**: roll calls by Congress.gov policy area, with how each party voted.
- **Frameworks**: opt-in alignment rules that name their author and show the numerator, denominator and bills behind each result.
- **Sources**: per-source freshness and coverage, so gaps read as "No data" rather than zero.
- **API and MCP**: the UI, `/api/v1` and the MCP server call the same capability registry in `packages/core`, so they return the same values. See [docs/API.md](docs/API.md).

## Data sources

The ingest adapters in `packages/ingest/src/adapters` load these public sources:

| Source | What it supplies |
|---|---|
| [unitedstates/congress-legislators](https://github.com/unitedstates/congress-legislators) | Members, terms, parties and identifiers (Bioguide, FEC, ICPSR) |
| [Voteview](https://voteview.com/) | Roll calls, member votes and DW-NOMINATE scores |
| [FEC bulk data](https://www.fec.gov/data/browse-data/) | Candidates, committees, totals, PAC contributions and independent expenditures |
| [GovInfo BILLSTATUS](https://www.govinfo.gov/bulkdata/BILLSTATUS) | Bills, sponsors, policy areas and the roll calls tied to each bill |
| [U.S. Census Bureau cartographic boundary files](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html) | State and congressional district shapes |
| [unitedstates/images](https://github.com/unitedstates/images) | Official member portraits (from the GPO Member Guide) |
| [`data/curated`](data/curated/README.md) | Git-reviewed YAML: industry coding rules, policy-area vocabulary, and the format for promises, platforms and frameworks |

Formats, licenses and quirks of each source are in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). Individual donor names from FEC data are never shown (52 U.S.C. 30111(a)(4)); only aggregates are.

## What is built and what is not

Built:

- Ingest for all seven sources above, with a run ledger, checksummed raw snapshots, a shrink guard that refuses truncated upstream files, and per-row provenance.
- PostgreSQL schema and migrations (Drizzle), with a read-only database role for the web process.
- The web app, `/api/v1` with an OpenAPI document, and a read-only MCP server.
- Operator tooling for encrypted backups and restore previews.
- Unit, Postgres and Playwright test suites (see Testing).

Not built or not live:

- **No hosted site on real data.** The only public deployment is the fictional demo above. Real data loads locally with `pnpm ingest all`. A production deployment on Render is prepared in [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md) but not provisioned.
- **No third-party scorecards.** Interest-group ratings are not ingested until each publisher grants permission ([docs/DECISIONS.md](docs/DECISIONS.md) D2). The only score in real data is Voteview's DW-NOMINATE.
- **No curated promises, platforms or frameworks yet.** The schema, validator and loader exist; no records have been approved, so real data has no alignment results.
- **No state legislators.** Federal offices only.

## Develop

Requires Node 24+ and pnpm 11 (`corepack enable`). No Docker: local and test databases are embedded Postgres (PGlite) under `.pglite/` unless `DATABASE_URL` is set.

```sh
pnpm install          # workspace deps (lockfile committed)
pnpm db:migrate       # apply SQL migrations (PGlite at .pglite/dev, or DATABASE_URL)
pnpm db:seed          # load the fictional dev dataset (refuses DATABASE_URL without --allow-postgres)
pnpm --filter @civic-ledger/web dev   # web app on http://127.0.0.1:3000
pnpm check            # lint + typecheck + test + build
```

To load real data instead of the fictional seed, run `pnpm ingest all` (operator guide: [docs/INGEST.md](docs/INGEST.md)). Other scripts: `pnpm db:generate` (Drizzle migration from schema changes), `pnpm curate:validate` (check `data/curated/**` YAML), `pnpm demo:build` (the demo build). Copy `.env.example` to `.env` for local overrides; never commit it.

| Path | Holds |
|---|---|
| `packages/db` | Drizzle schema, SQL migrations, `person_card` read model, client factory, fictional dev seed |
| `packages/core` | Capability registry and `dispatch`, zod schemas, curated-file schemas, `ingest.run@1` contract |
| `packages/ingest` | `SourceAdapter` contract, operator CLI and the source adapters |
| `packages/mcp` | Read-only MCP stdio server and CLI backed by the shared capability layer |
| `apps/web` | Next.js App Router UI and `/api/v1` |
| `data/curated` | Git-reviewed YAML; see its README for the `schema_version` contract |

Design and contracts: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/CAPABILITIES.md](docs/CAPABILITIES.md), [docs/DESIGN.md](docs/DESIGN.md), [docs/DECISIONS.md](docs/DECISIONS.md).

## Testing

Automated tests cover unit logic, real Postgres behavior, and Playwright end-to-end checks in `apps/web`.

Test files counted on December 5, 2026, in these folders (fixtures and helper modules omitted):

| Suite | Test files |
|---|---|
| `packages/core/test/*.test.ts` | 27 |
| `packages/ingest/test/*.test.ts` | 24 |
| `packages/db/test/*.test.ts` | 6 |
| `packages/mcp/test/*.test.ts` | 3 |
| `test-pg/*.pgtest.ts` | 11 |
| `apps/web/e2e/*.spec.ts` | 16 |
| `apps/web/e2e-real/*.spec.ts` | 1 |
| Total in those folders | 88 |

```sh
pnpm test        # Vitest unit tests (PGlite and committed fixtures; no network)
pnpm test:pg     # Postgres suite (vitest.pg.config.ts)
pnpm check       # lint + typecheck + test + build
pnpm --filter @civic-ledger/web exec playwright install --only-shell chromium
pnpm proof compare  # fresh production build, fictional PGlite, loopback only
```

The [Compare browser tests](apps/web/e2e/compare-browse.spec.ts) follow the table to
the Compare page, then open four fictional members at 320 and 390 pixels. They remove
Blair, reload and check the remaining members and desktop values against
`people.compare`. Each run writes `proof.json`, screenshots, measurements and
Playwright traces under `apps/web/proof-results/compare-*`, outside Playwright's
temporary output. Use `--out <directory>` to choose another location. A passing
receipt requires the same Git revision and tracked file contents at the start
and end of the run. Add `--negative`
to reproduce the former 4px Remove link overhang on the 320px page. This run must
exit nonzero at “Remove targets fit their columns”.

Playwright configuration is in `apps/web/playwright.config.ts`. That suite includes accessibility and keyboard specs (`apps/web/e2e/a11y.spec.ts`, `apps/web/e2e/keyboard.spec.ts`) and a narrow-phone comparison case described in [PR #30](https://github.com/Zacharon/tabulist/pull/30) (four members at 320px width; Remove links keep a 44px minimum target height).

The Postgres suite checks, among other things, that a read-only role can select from core tables and views and cannot insert, update, delete, truncate, or change schema (SQLSTATE `42501`), and that migrations can be applied twice without adding extra migration rows. See `test-pg/roles.pgtest.ts` and `test-pg/migrations.pgtest.ts`.

Examples of failures that were written up, fixed, and covered by tests:

- Vote attribution used the wrong chamber's term; same-chamber rules and a bounded window were added in [PR #23](https://github.com/Zacharon/tabulist/pull/23), with unit tests and migration drift checks. Before merge, the PR recorded `vitest 827/827` and `test:pg 91/91` on November 18, 2026.
- Comparison controls overflowed on a 320px phone; fixed and covered in [PR #30](https://github.com/Zacharon/tabulist/pull/30).

<!-- public-floorplan:start -->
## Explore the architecture

[**Open the interactive Floorplan**](https://zacharon.github.io/Zacharon/floorplans/civic-ledger.html) · [Standalone HTML file](docs/floorplan.html)

A map of this repository's public source at `820d3bb4`. Public-source map; retained file set from the reviewed local map, refreshed against the public revision.
<!-- public-floorplan:end -->

## License

The code is released under the [MIT License](LICENSE). Source data is not covered by it: data from the FEC, Voteview, GovInfo, the Census Bureau, the unitedstates projects and any other source stays under that source's own terms (summarized in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)).
