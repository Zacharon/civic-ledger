# Architecture optimization pool

Use the [module map](README.md) for ownership and the [work log](PROGRESS.md) for actual
outcomes. Each entry names the boundary and the evidence needed to change it.

| Priority | Candidate and existing callers | Decision or next falsifiable check |
| --- | --- | --- |
| High | Race contract drift across detail metadata/body, list, REST and MCP | Batch 1. Exercise accepted and malformed routes, neutral default and requested receipts sort, and rendered/HTTP/MCP disclosure parity. |
| Medium | Numeric evidence formatting in core Glance and web Explore, profiles, race and vote views | Batch 2. Protect exact strings at compact thresholds and signed zero. Run active web format and core glance suites. Keep optional/invalid handling in adapter wrappers. |
| High | A public capability may combine independently committed reads in `people.glance`, `races`, API health or `sources.status` | Hold for `db7f270`. Read its diff and use its real-PG torn-read/drill repro before further work. The baseline contains no snapshot boundary. |
| High | Freshness semantics across `sources.status`, API health, UI source displays and `scripts/monitor/assess` | Hold overlapping health work for `db7f270`. Keep alert scope and legacy fallback distinct. Use unavailable, no-run, stale, partial and unchanged-recheck fixtures before any shared evaluation. |
| High | Production-scale Explore/filter queries and source publication timing | Keep the materialized view until representative scrubbed, authorized PostgreSQL EXPLAIN and receipt timing are available. PGlite and synthetic browser tests check correctness and basic budgets. |
| Medium | Turbopack traces the worktree through `db/client.defaultPgliteDir`. The warning lists server components, routes, instrumentation and proxy callers | Compare standalone-trace path counts and build size before scoping filesystem discovery. Preserve default PGlite directory resolution for web, MCP, DB CLI and test fixtures. Coordinate with the operations branch, which edits the same client module. |
| Medium | Runtime HTTP configuration in `api/runtime`, handler method selection, `api/openapi`, and rate limit configuration | Route policy is deliberately presentation logic. HTTP and MCP limits have different identities. Current method and cache policy have explicit tests. Any metadata extraction needs exact OpenAPI and observed header/method parity first. |
| Medium | Read-only adapter initialization in web and MCP | Both already use db-owned primitives via core. Host-specific startup/runtime attestation and diagnostics differ. Touch only with parity across env, roles and request error mapping, plus an independent H3 review. |
| Medium | Web Explore sort/column metadata in `explore-columns` and supported DB fields in core `explore` and `person-card` | Keep URL aliases and presentation labels local. Assert all enabled adapter sort keys map to actual inputs with a cleared and an uncleared publisher, then evaluate whether shared metadata removes repetition. Coordinate separately with unpublished comparison work. |
| Medium | Framework vocabulary and limits in `web/src/lib/framework-url` and core `frameworks/spec` | The builder loads at most 100 candidate rows. A URL or copied framework already at 200 rules can still offer an unselected row, and the URL decoder drops a 201st rule. The direct API also accepts weights with more than two fractional digits, which the URL codec cannot represent. Add an at-cap builder case and a copied-framework round trip before changing visible rules or validation. Preserve first-target dedupe and compatibility with existing links. |
| Medium | Recorded vote states in db, core membership/frameworks, and web vote presentation | A98 already centralizes term attribution. Preserve API schema ordering and present/unavailable distinctions before sharing more vocabulary. Web color and state labels stay presentation. |
| Medium | Profile and race outside-spending queries use the same expense table | Keep grouping by person and by filed candidate distinct. Options include extracting an SQL aggregate or keeping both. Fixtures with multiple candidate IDs, amendments and unattributed IDs must disprove accidental double counting. |
| Medium | Roll-call, attendance and card projections use separate time windows and source tables | Avoid collapsing the different denominators. Measure freshness and same-slice values across generated view, core capabilities and HTML before changing SQL ownership. |
| Low | `runtime/batch.upsertAll` has no tracked caller and is outside the ingest package export. `web/server/api/context` forwards the shared web context for health and capability handlers | Deletion would remove unused or one-line plumbing. Neither changes a user-facing problem. Skip isolated cleanup without a nearby substantive edit. |
| Low | Core barrel mixes pure helpers and server DB exports | An explicit pure entry point is proportionate for a real browser consumer. A complete barrel split changes import and packaging contracts for all adapters. Measure client/server bundle boundaries before pursuing broader changes. |
| Blocked | Auth, shared limiter, CDN invalidation, deployment, live role/schema changes, source expansion and name/branding | Wait for respective owner decision, base or hosted operating evidence. Do not use architecture work as release approval. |

Known deviations worth tracking include the baseline races duplication, the purpose-specific
DB primitives exposed through the core barrel, CLI-only operator capabilities outside the
public registry, and the distinction between `sources.status` freshness output and alert policy.
The API health wrapper and monitor each need their own result model because their scopes and
actions differ. The UI's compact currency mode and the core glance used identical algorithms,
while the web's full-dollar, null, date and truncation rules have separate callers and behavior.
