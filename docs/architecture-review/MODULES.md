# Tracked module index

Inventory from `git ls-tree -r --name-only 48d0e31`. For owners, runtime paths and
dependencies, see the [architecture review](README.md). Tracked inputs are grouped by directory.

## First-party source, contracts and configuration

| Directory | Tracked files |
| --- | --- |
| Repository root | `.dockerignore`, `.env.example`, `.gitattributes`, `.gitignore`, `.gitleaksignore`, `AGENTS.md`, `CHANGELOG.md`, `CLAUDE.md`, `README.md`, `biome.json`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `render.yaml`, `tsconfig.base.json`, `tsconfig.json`, `vitest.config.ts`, `vitest.pg.config.ts` |
| `.github` | `dependabot.yml` |
| `.github/workflows` | `agent-parity.yml`, `backup.yml`, `ci.yml`, `ingest.yml`, `monitor.yml` |
| `apps/web/app/api/health` | `route.ts` |
| `apps/web/app/api/live` | `route.ts` |
| `apps/web/app/api/v1/[capability]` | `route.ts` |
| `apps/web/app/api/v1/openapi.json` | `route.ts` |
| `apps/web/app/compare` | `page.tsx` |
| `apps/web/app` | `error.tsx`, `fonts.ts`, `global-error.tsx`, `globals.css`, `layout.tsx`, `not-found.tsx`, `page.tsx` |
| `apps/web/app/explore` | `page.tsx` |
| `apps/web/app/frameworks` | `page.tsx` |
| `apps/web/app/methodology` | `page.tsx` |
| `apps/web/app/people/[slug]` | `page.tsx` |
| `apps/web/app/people/[slug]/portrait` | `route.ts` |
| `apps/web/app/policy/[area]` | `member-states.ts`, `page.tsx` |
| `apps/web/app/policy` | `page.tsx` |
| `apps/web/app/races/[cycle]/[seat]` | `page.tsx` |
| `apps/web/app/races` | `page.tsx` |
| `apps/web/app/sources` | `page.tsx` |
| `apps/web` | `instrumentation.ts`, `next.config.ts`, `package.json`, `playwright.config.ts`, `playwright.parity.config.ts`, `playwright.real.config.ts`, `playwright.rollback.config.ts`, `postcss.config.mjs`, `proxy.ts`, `server.d.mts`, `server.mjs`, `tsconfig.json` |
| `apps/web/src/components/charts` | `attendance-strip.tsx`, `bar-list.tsx`, `career-timeline.tsx`, `member-scatter.tsx`, `party-breakdown.tsx`, `party-disclosure.tsx`, `position-strip.tsx`, `receipts-stack.tsx`, `seat-chart.tsx`, `share-bar.tsx`, `tally-bar.tsx` |
| `apps/web/src/components` | `district-locator.tsx`, `full-title.tsx`, `member-portrait.tsx`, `nav-links.tsx`, `no-data.tsx`, `pagination.tsx`, `party-chip.tsx`, `scroll-region.tsx`, `site-footer.tsx`, `site-header.tsx`, `sources.tsx` |
| `apps/web/src/components/explore` | `cell.tsx`, `column-picker.tsx`, `explore-cards.tsx`, `explore-controls.tsx`, `explore-table.tsx`, `explore-transition.tsx`, `url-action-button.tsx` |
| `apps/web/src/components/frameworks` | `framework-builder.tsx` |
| `apps/web/src/components/home` | `member-finder.tsx` |
| `apps/web/src/components/profile` | `glance.tsx`, `ideology-status.ts`, `industry-figure.tsx`, `member-district-map.tsx`, `money-section.tsx`, `outside-spending.tsx`, `platform-section.tsx`, `promises-section.tsx`, `scores-section.tsx`, `section.tsx`, `votes-section.tsx` |
| `apps/web/src/lib` | `attendance.ts`, `compare-list.ts`, `explore-columns.ts`, `explore-params.ts`, `explore-pending.ts`, `explore-query.ts`, `format.ts`, `framework-url.ts`, `labels.ts`, `pages.ts`, `party-breakdown.ts`, `party.ts`, `races.ts`, `run-counts.ts`, `seat-grid.ts`, `states.ts`, `vote.ts` |
| `apps/web/src/server/api` | `body.ts`, `cache.ts`, `config.ts`, `context.ts`, `guard.ts`, `handler.ts`, `health.ts`, `http.ts`, `logger.ts`, `media.ts`, `openapi.ts`, `query.ts`, `rate-limit-identity.ts`, `rate-limit.ts`, `request-id.ts`, `runtime.ts` |
| `apps/web/src/server` | `capabilities.ts`, `compare-names.ts`, `db-config.ts`, `db.ts`, `district-map.ts`, `observed-read.ts`, `readonly-gate.ts`, `sources.ts`, `startup-check.ts` |
| `data/curated` | `README.md` |
| `data/curated/frameworks` | `README.md` |
| `data/curated/industry_map` | `10-taxonomy.yaml`, `20-fec-code-rules.yaml`, `30-organization-rules.yaml`, `40-keyword-rules.yaml`, `README.md` |
| `data/curated/platforms` | `README.md` |
| `data/curated/policy_areas` | `README.md`, `congress-gov.yaml` |
| `data/curated/promises` | `README.md` |
| `docs` | `AGENT_NATIVE_EVIDENCE.md`, `API.md`, `ARCHITECTURE.md`, `CAPABILITIES.md`, `DATA_SOURCES.md`, `DECISIONS.md`, `DEPLOY_RENDER.md`, `DESIGN.md`, `INGEST.md`, `OPERATIONS.md` |
| `docs/postmortems` | `TEMPLATE.md` |
| `packages/core` | `package.json`, `tsconfig.json` |
| `packages/core/src/capabilities` | `attendance.ts`, `chamber.ts`, `curated.ts`, `districts.ts`, `explainers.ts`, `explore.ts`, `facets.ts`, `frameworks.ts`, `glance.ts`, `money.ts`, `outside-spending.ts`, `people.ts`, `person-card.ts`, `policy.ts`, `portraits.ts`, `promises.ts`, `races.ts`, `registry.ts`, `scores.ts`, `sources.ts`, `votes.ts` |
| `packages/core/src` | `capability.ts`, `dispatch.ts`, `errors.ts`, `index.ts` |
| `packages/core/src/cli` | `curate-validate.ts` |
| `packages/core/src/contracts` | `ingest.ts` |
| `packages/core/src/curated` | `schemas.ts`, `validate.ts` |
| `packages/core/src/explainers` | `content.ts` |
| `packages/core/src/frameworks` | `membership.ts`, `score.ts`, `spec.ts` |
| `packages/core/src/glance` | `format.ts`, `text.ts` |
| `packages/core/src/races` | `fec-codes.ts`, `name.ts`, `notice.ts`, `placement.ts`, `seat.ts` |
| `packages/core/src/schemas` | `common.ts`, `provenance.ts` |
| `packages/db` | `drizzle.config.ts`, `package.json`, `tsconfig.json` |
| `packages/db/migrations` | `0000_init.sql`, `0001_person_card.sql`, `0002_ingest_columns.sql`, `0003_candidate_summary.sql`, `0004_person_card_scope_and_shares.sql`, `0005_ingest_receipts_and_coverage.sql`, `0006_district_map.sql`, `0007_person_portraits.sql`, `0008_candidate.sql`, `0009_evidence_checks_provisional.sql`, `README.md` |
| `packages/db/src/cli` | `migrate.ts`, `seed.ts` |
| `packages/db/src` | `client.ts`, `index.ts`, `migrate.ts`, `read-model.ts`, `readonly-attestation.ts`, `upsert.ts` |
| `packages/db/src/schema` | `candidate.ts`, `curated.ts`, `geography.ts`, `identity.ts`, `index.ts`, `legislation.ts`, `money.ts`, `operations.ts`, `portraits.ts`, `provenance.ts`, `read-model.ts`, `scores.ts` |
| `packages/db/src/seed` | `catalog.ts`, `district-maps.ts`, `fixtures.ts`, `index.ts`, `races.ts`, `random.ts`, `synthetic-jpeg.ts` |
| `packages/ingest` | `package.json`, `tsconfig.json` |
| `packages/ingest/src` | `adapter.ts`, `cli.ts`, `index.ts`, `report-cli.ts`, `report.ts` |
| `packages/ingest/src/adapters/census-boundaries` | `geometry.ts`, `index.ts`, `load.ts`, `parse.ts`, `read.ts` |
| `packages/ingest/src/adapters/congress-legislators` | `index.ts`, `load.ts`, `parse.ts` |
| `packages/ingest/src/adapters/curated` | `index.ts`, `industry-coding.ts`, `load.ts`, `parse.ts` |
| `packages/ingest/src/adapters/fec-bulk` | `dedupe.ts`, `index.ts`, `load.ts`, `parse.ts`, `stage.ts` |
| `packages/ingest/src/adapters/govinfo-billstatus` | `final-passage.ts`, `index.ts`, `load.ts`, `parse.ts` |
| `packages/ingest/src/adapters` | `lookups.ts`, `registry.ts` |
| `packages/ingest/src/adapters/member-photos` | `index.ts`, `jpeg.ts`, `load.ts`, `parse.ts`, `plan.ts` |
| `packages/ingest/src/adapters/voteview` | `index.ts`, `load.ts`, `parse.ts` |
| `packages/ingest/src/parse` | `csv.ts`, `json-array.ts`, `values.ts`, `zip.ts` |
| `packages/ingest/src/runtime` | `batch.ts`, `cancel.ts`, `counts.ts`, `download.ts`, `errors.ts`, `http.ts`, `ledger.ts`, `limits.ts`, `lock.ts`, `logger.ts`, `run.ts`, `shrink-guard.ts`, `snapshot.ts` |
| `packages/ingest/src/smoke` | `cli.ts`, `real.ts`, `recorder.ts` |
| `packages/mcp` | `package.json`, `tsconfig.json` |
| `packages/mcp/src` | `cli.ts`, `index.ts`, `names.ts`, `rate-limit.ts`, `server.ts` |
| `scripts/audit` | `cli.ts`, `exceptions.json`, `exceptions.ts` |
| `scripts/backup` | `Dockerfile`, `archive.ts`, `cli.ts`, `drill.ts`, `dump.sh`, `raw.ts`, `record.ts`, `restore.sh`, `safety.ts`, `storage.ts` |
| `scripts/db` | `roles.sql` |
| `scripts/monitor` | `assess.ts`, `cli.ts`, `ingest-runner.ts` |

## Tests and harnesses

| Directory | Tracked files |
| --- | --- |
| `apps/web/e2e-real` | `screenshots.spec.ts` |
| `apps/web/e2e` | `a11y.spec.ts`, `before-hydration.spec.ts`, `compare-browse.spec.ts`, `design-system.spec.ts`, `district-locator.spec.ts`, `keyboard.spec.ts`, `performance.spec.ts`, `portraits.spec.ts`, `product-glance-mobile.spec.ts`, `product-glance.spec.ts`, `races.spec.ts`, `screenshots.spec.ts`, `shared-values.spec.ts`, `url-state.spec.ts`, `vote-visuals.spec.ts`, `workflow.spec.ts` |
| `apps/web/e2e/support` | `change-data.ts`, `pg-stack.ts`, `postgres-server.ts`, `scale-db.ts`, `seed-parity.ts`, `start-server.mjs`, `supplemental-values.ts` |
| `apps/web/rollback` | `compatibility.spec.ts`, `old-client.ts` |
| `apps/web/test` | `compare-list.test.ts`, `db-config.test.ts`, `district-map.test.ts`, `format.test.ts`, `handler.test.ts`, `health.test.ts`, `ideology-status.test.ts`, `log-sink-failure.test.ts`, `observed-read-budget.test.ts`, `observed-read.test.ts`, `openapi.test.ts`, `parity.test.ts`, `policy-member-states.test.ts`, `portrait-http.test.ts`, `query.test.ts`, `races-lib.test.ts`, `rate-limit-identity.test.ts`, `rate-limit.test.ts`, `readonly-gate.test.ts`, `scores-provisional.test.ts`, `server-boundary.test.ts`, `stack.ts`, `url-state.test.ts`, `vote-semantics.test.ts`, `vote-visuals.test.ts`, `web-hardening.test.ts` |
| `packages/core/test` | `audit-exceptions.test.ts`, `catalog.test.ts`, `coverage-null.test.ts`, `curated.test.ts`, `dispatch.test.ts`, `districts.test.ts`, `explore.test.ts`, `facets.test.ts`, `frameworks.test.ts`, `glance-text.test.ts`, `glance.test.ts`, `helpers.ts`, `money-refunds.test.ts`, `money.test.ts`, `ops-backup.test.ts`, `ops-monitor.test.ts`, `people.test.ts`, `portraits.test.ts`, `race-name.test.ts`, `races-seats.test.ts`, `races.test.ts`, `restore-normalization.test.ts`, `scope.test.ts`, `scores-promises.test.ts`, `vote-membership.test.ts`, `vote-party-resolver.test.ts`, `vote-visuals.test.ts`, `votes.test.ts` |
| `packages/db/test` | `client-readonly.test.ts`, `client.test.ts`, `migrations.test.ts`, `pool-diagnostics.test.ts`, `readonly-attestation.test.ts`, `seed.test.ts` |
| `packages/ingest/test` | `bounded.test.ts`, `cancellation-fec-boundaries.test.ts`, `cancellation-fec.test.ts`, `cancellation.test.ts`, `candidate-load.test.ts`, `census-boundaries.test.ts`, `download-cache-cap.test.ts`, `evidence-monitor.test.ts`, `evidence-raw-restore.test.ts`, `evidence-snapshots.test.ts`, `fec-sql-dedupe.test.ts`, `helpers.ts`, `http.test.ts`, `member-photos.test.ts`, `parse.test.ts`, `pipeline.test.ts`, `publication.test.ts`, `replay-current.test.ts`, `replay-manifest.test.ts`, `rules.test.ts`, `runtime.test.ts`, `shrink-guard.test.ts`, `shrink-scope.test.ts`, `smoke.test.ts`, `voteview-reconcile.test.ts` |
| `packages/ingest/test/support` | `census-fixture.ts`, `crash-run.ts`, `crash.ts`, `evidence.ts`, `fec-boundary-scenarios.ts`, `jpeg-segments.ts`, `memory-probe.ts`, `publication-scenarios.ts`, `zip.ts` |
| `packages/mcp/test` | `cli-credentials.test.ts`, `index.test.ts`, `server.test.ts` |
| `test-pg` | `cancellation-fec-boundaries.pgtest.ts`, `capabilities.pgtest.ts`, `embedded-server.ts`, `global-setup.ts`, `helpers.ts`, `ingest.pgtest.ts`, `migrations-branch-0006.pgtest.ts`, `migrations-forward.pgtest.ts`, `migrations.pgtest.ts`, `pool.pgtest.ts`, `publication.pgtest.ts`, `readonly-attestation.pgtest.ts`, `readonly-credentials.pgtest.ts`, `roles.pgtest.ts` |

## Fixtures, metadata and evidence

| Role | Tracked paths | Coverage |
| --- | --- | --- |
| Source and config | 332 | Listed above, including curated YAML, SQL and entry points. |
| Test source and harnesses | 137 | Listed above. |
| Fixture and migration metadata | 62 | PGlite, PostgreSQL and browser inputs. Fixture generators are test tooling. |
| Captured evidence and generated visuals | 142 | Historical receipts, logs, browser screenshots and public Floorplan. |

Raw snapshots, local DBs, env secrets, archives and build output are outside this review.

## Worktree changes

- [`packages/core/src/format.ts`](../../packages/core/src/format.ts) adds a dependency-free
  `@civic-ledger/core/format` export for browser and capability text.
- The existing race routes, seat parser, formatting helpers, and tests remain in the modules
  listed above. The [progress log](PROGRESS.md) records the caller changes.
