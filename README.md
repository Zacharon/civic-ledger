# Tabulist

<!-- public-floorplan:start -->
## Explore the architecture

[**Open the interactive Floorplan**](https://zacharon.github.io/Zacharon/floorplans/civic-ledger.html) · [Standalone HTML file](docs/floorplan.html)

A map of this repository's public source at `820d3bb4`. Public-source map; retained file set from the reviewed local map, refreshed against the public revision.
<!-- public-floorplan:end -->

Tabulist (codename Civic Ledger) is a non-partisan site that combines public campaign money, votes, independent scores, promises and platforms for U.S. officeholders and candidates in one sortable table. Every number links to its primary source.

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Capability contract (human + agent): [docs/CAPABILITIES.md](docs/CAPABILITIES.md)
- Decisions (incl. open owner decisions; the name is D4): [docs/DECISIONS.md](docs/DECISIONS.md)
- Project state (vault): `40_Knowledge/Obsidian_Vault/01_PROJECTS/Civic_Ledger/`

Status: build phase, not deployed. The repository, local folder, package names (`@civic-ledger/*`) and database identifiers keep the codename until the owner approves a rename (D4).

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
pnpm test        # Vitest unit tests
pnpm test:pg     # Postgres suite (vitest.pg.config.ts)
pnpm check       # lint + typecheck + test + build; must pass before reporting work done
```

Playwright configuration is in `apps/web/playwright.config.ts`. That suite includes accessibility and keyboard specs (`apps/web/e2e/a11y.spec.ts`, `apps/web/e2e/keyboard.spec.ts`) and a narrow-phone comparison case described in [PR #30](https://github.com/Zacharon/civic-ledger/pull/30) (four members at 320px width; Remove links keep a 44px minimum target height).

The Postgres suite checks, among other things, that a read-only role can select from core tables and views and cannot insert, update, delete, truncate, or change schema (SQLSTATE `42501`), and that migrations can be applied twice without adding extra migration rows. See `test-pg/roles.pgtest.ts` and `test-pg/migrations.pgtest.ts`.

Examples of failures that were written up, fixed, and covered by tests:

- Vote attribution used the wrong chamber's term; same-chamber rules and a bounded window were added in [PR #23](https://github.com/Zacharon/civic-ledger/pull/23), with unit tests and migration drift checks. Before merge, the PR recorded `vitest 827/827` and `test:pg 91/91` on November 18, 2026. That is a historical local/CI result, not a count from this README draft.
- Comparison controls overflowed on a 320px phone; fixed and covered in [PR #30](https://github.com/Zacharon/civic-ledger/pull/30).

## Develop

Requires Node 24+ and pnpm 11 (`corepack enable`). No Docker: local and test databases are embedded Postgres (PGlite) under `.pglite/` unless `DATABASE_URL` is set.

```sh
pnpm install          # workspace deps (lockfile committed)
pnpm db:migrate       # apply SQL migrations (PGlite at .pglite/dev, or DATABASE_URL)
pnpm db:seed          # load the FICTIONAL dev dataset (refuses DATABASE_URL without --allow-postgres)
pnpm check            # lint + typecheck + test + build; must pass before reporting work done
```

Other scripts: `pnpm db:generate` (Drizzle migration from schema changes), `pnpm ingest <source>` (operator CLI, phase 2), `pnpm curate:validate` (check `data/curated/**` YAML), `pnpm --filter @civic-ledger/web dev` (web app). Copy `.env.example` to `.env` for API keys; never commit it.

| Path | Holds |
|---|---|
| `packages/db` | Drizzle schema, SQL migrations, `person_card` read model, client factory, dev seed |
| `packages/core` | Capability registry + `dispatch`, zod schemas, curated-file schemas, `ingest.run@1` contract |
| `packages/ingest` | `SourceAdapter` contract and CLI (adapters: phase 2) |
| `packages/mcp` | MCP adapter entry (phase 2) |
| `apps/web` | Next.js App Router UI and `/api/v1` (phase 2) |
| `data/curated` | Git-reviewed YAML; see its README for the `schema_version` contract |
