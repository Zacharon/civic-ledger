# Civic Ledger architecture review

Baseline `48d0e316413866f1c8f8e81bd4e2049b514794c3` on `arch/normalize-20261127`.
The [architecture](../ARCHITECTURE.md), [capability contract](../CAPABILITIES.md),
[design system](../DESIGN.md), and [decision register](../DECISIONS.md) remain authoritative.
The [tracked module index](MODULES.md) enumerates the source at this baseline.
See [progress](PROGRESS.md), [decisions](DECISIONS.md), and [optimization pool](OPTIMIZATION.md).

## Requirements and boundaries

The product is a public evidence ledger for U.S. federal members and candidates. A reader can
compare records, see the period and coverage each number represents, and trace facts to primary
sources. The default order is neutral. Outside spending keeps support and opposition separate,
stage and run states stay distinguishable, and a missing report or absent value stays distinct from
zero. Ideology and alignment require attributed methods and an opt-in view. FEC registration is a
filing record. A seat page carries its limits alongside the figures. The profile keeps official
portraits out of candidate comparisons. Design uses the Swiss × Editorial frame, self-hosted
Newsreader and Instrument Sans, dedicated vote, party and record-status tokens, accessible chart
labels or table equivalents, and a narrow exception for party colors in the seat chart.

The web UI, HTTP and MCP all enter the public core registry. The web and MCP obtain their
database handle through core exports, then pass a context to dispatch. Ingest and trusted operator
tools can work with the database directly. Core owns validation and business semantics. Database
schema, SQL migrations and publication views own persistent structure and invariants.
The owner approves editorial entries and release actions. Public reads are anonymous. Operators
need purpose-specific database credentials. There are no public write capabilities or accounts.

## Dependency and evidence

The static scan inspected 398 tracked TypeScript and JavaScript files in 673 tracked paths.
It resolved 748 distinct first-party runtime import edges across 252 implementation files,
counting type-only imports and barrel re-exports. It found no cycle in that static runtime graph
and no unresolved literal local import. After the implementation batches, the same scan resolved
751 edges across 253 implementation files, with no unresolved literal local imports or cycles.
The scan resolves relative imports, the web `@/` alias,
and declared package exports. Runtime route discovery, child processes, shell, SQL, YAML,
generated files and computed or conditional imports need separate evidence. Test imports add
client and integration harness edges that are outside the runtime graph.

| Edge | Responsibility |
| --- | --- |
| Web → core | Pages and HTTP dispatch. `server/db-config`, `server/db` and `server/readonly-gate` configure a pooled or PGlite context through core infrastructure exports. No web production file imports db or ingest directly. |
| MCP → core | Tool catalog, Zod schemas, dispatch, read context and credential attestation. The db dev dependency is for tests. |
| Core → db | Capability handlers query facts and materialized views with Drizzle. Common schemas also use database enum vocabulary. |
| Ingest → db and core | Loaders use db schemas, transactions and batching. Ingest uses core contracts, curated schemas and helpers. Calls to core in the smoke harness probe the read side. |
| Backup → db and core | `drill` uses db infrastructure. `record` uses shared core contracts. |
| Monitor → backup | The monitor CLI and ingest-report runner reuse backup receipt, safety or storage helpers. |
| Workflows → scripts, apps, packages | CI, agent parity, ingest, backup, and monitoring enter through package scripts, command-line programs and shell wrappers. |

## Web and adapters

| Modules | Owner and entry points |
| --- | --- |
| `app/layout`, `fonts`, `globals.css`, header, footer, navigation | Shell, local fonts, design tokens, navigation, responsive frame and source freshness. `error`, `global-error`, `not-found` own fallbacks. |
| `app/page`, `home/member-finder`, `charts/seat-chart`, `lib/seat-grid` | Member search and chamber composition. Home filters lead to Explore. The chart renders core's published counts and preserves the coverage guard. |
| `app/explore`, `components/explore/*`, `lib/explore-*`, `pagination` | Filters, column selection, numeric ordering and paged results. The URL is the durable UI state, with browser controls and pending navigation layered over the server query. Core owns row selection and ordering. |
| `app/compare`, `lib/compare-list`, `server/compare-names` | URL-backed selection of two to four members, label resolution and aligned evidence. The capability owns row values. |
| `app/people/[slug]`, `components/profile/*`, `member-portrait`, `district-locator` | Profile orchestration and streamed sections for history, money, votes, scores, promises and platforms. Portraits use the binary capability through the image route. District paths and their coverage come from core. |
| `app/policy/*`, `member-states`, vote and attendance presentation | Policy area index, vote filters and party/attendance presentation with distinct states for present, no vote, unknown party and incomplete coverage. |
| `app/races/*`, `lib/races` | Registration list and seat detail, URL encoding and display labels. Neutral name order, opt-in receipts sort, the filing disclosure, and missing-report semantics derive from the capability contract. |
| `app/frameworks`, `framework-builder`, `lib/framework-url` | URL-encoded scoring specs, opt-in evaluation, and evidence behind numerator and denominator. No per-user state is persisted. |
| `app/sources`, `app/methodology`, `components/sources`, `server/sources` | Source catalog, freshness and evidence links. Methodology uses shared explainers. Source components render links and marks, and keep unsafe schemes as text. |
| `components/charts/*`, `lib/format`, `labels`, `vote`, `attendance`, `party*`, `states`, `pages`, shared components | Presentation and URL vocabulary. Charts use HTML/SVG and sourced counts. Area labels, generic formatting, and missing-data UI live here. |
| `server/capabilities`, `observed-read`, `startup-check`, `instrumentation` | Public RSC reads, per-request memoization and read budget. A timed-out page read prevents further capability work in that request. Process/database startup verification is separate. |
| `app/api/*`, `server/api/*`, `proxy`, `server.mjs`, `next.config` | The API parses HTTP input, checks body limits, allocates request IDs and rate-limit buckets, dispatches, serializes JSON or JPEG, handles ETags and CORS, and generates OpenAPI from registry schemas. Liveness has no DB access. Readiness assesses sources and rate-limit identity. The bounded Node server and Next headers set connection and content protections. |
| MCP `index`, `cli`, `server`, `names`, `rate-limit` | Stdio process and compatible tool names, tool-per-session limiting, audience filter, structured result/error or image blocks, and diagnostic stderr. |

## Representative execution paths

| Caller | Shared contract and state |
| --- | --- |
| Explore and Compare | `explore.table`, `explore.facets` and `people.compare` read the indexed person projections. Queries apply current/former scope and read-model coverage. |
| Member profile | `people.get` and `people.glance` read profile identity and evidence. Section modules call `money.summary`, `votes.list`, `votes.attendance`, `scores.list` and `promises.list`. District and portrait capabilities read their specialized tables. |
| Policy and Frameworks | `policy.areas` and `votes.list` use the bill taxonomy and roll-call facts. `frameworks.list` and `frameworks.evaluate` combine reviewed or URL-provided rules with the same vote-time membership resolver. |
| Race pages | `races.list` and `races.get` read registrations, cycle/office records and election finance summaries. Receipts and outside spending retain their individual provenances. |
| Sources, health and monitor | `sources.status` reads source metadata, ingest receipts, checks and coverage. Public health applies a server threshold. Monitor adds attempt, freshness and optional scope policies and emits a draft. |
| JSON and MCP | HTTP maps the capability name from the route. MCP maps it from an underscore-separated tool name. Both use the same core input/output validation and keep transport-specific error, cache and binary representations. |

## Domain and persistence

| Modules | Owner and behavior |
| --- | --- |
| Core `capability`, `dispatch`, `capabilities/registry`, `errors`, `schemas/*`, `index` | Defines audience, version, transport, Zod input/output, canonical error codes and validated dispatch. There are 21 public reads and the local curator validator in the registry. Ingest and operations CLIs have separate operator contracts. |
| Core `people`, `person-card`, `explore`, `facets`, `chamber` | Identity, current/former scope, neutral sortable rows, per-field facets and coverage, and office composition. Explore and related queries read the materialized projection. |
| Core `glance`, `glance/format`, `glance/text`, `explainers`, `explainers/content` | Shared deterministic summaries of sourced observations and shared methodology text. Numeric display rules shared with web live in `core/format` after batch 2. |
| Core `money`, `outside-spending`, `races`, `races/*` | Campaign cycles and money in integer cents, attributed PAC totals, coverage, amended and independent expenditure facts, filed candidate rows and placement. Race utilities own codes, names, seat keys and disclosures. Person and race outside-spending helpers use different grouping keys by design. |
| Core `votes`, `attendance`, `policy`, `frameworks`, `frameworks/*` | Roll-call evidence, party-at-vote attribution, eligibility, policy taxonomy, and auditable scoring. Vote and framework reads share `voteTimeTerm` for A98. |
| Core `districts`, `portraits`, `scores`, `promises`, `sources`, `curated`, `curated/*`, `contracts/ingest`, `cli/curate-validate` | Geographic paths, JPEG metadata and bytes, licensed and provisional scores, promise evidence, public freshness, curated YAML validation, and typed ingest input and receipts. |
| DB `client`, `readonly-attestation`, `index` | PGlite or pg/Drizzle handle and connection settings, pool diagnostics, default dev path and read-only role verification. Web and MCP own the process lifetimes of these handles. |
| DB `schema/*`, `migrate`, `migrations/0000–0009`, `read-model`, `upsert` | Identity and terms, money/candidates, legislation, scores, curated evidence, geography, portraits, operations and provenance. Natural keys support upsert. SQL owns actual constraints and view refresh behavior. `person_card` and `person_card_scorecard` publish derived data. |
| DB `cli/*`, `seed/*`, `drizzle.config` | Forward migrations and synthetic fixtures for people, races, maps, portraits and source catalog. A PostgreSQL seed requires its explicit guard. |
| `data/curated/*` | Versioned, reviewed author input for industry rules, policy areas, platforms, promises and frameworks. The validation and loader share Zod schemas. The private and unpublished editorial workload is outside this checkout. |

## Ingest and operations

| Modules | Owner and behavior |
| --- | --- |
| Ingest `adapter`, `index`, `adapters/registry`, `cli` | Defines plan/fetch/parse/load stages and connects each adapter, with cycle/congress/run options, deadlines, input limits, fixture mode and operator credentials. |
| Ingest `runtime/run`, `ledger`, `snapshot`, `lock`, `cancel`, `shrink-guard`, `counts`, `limits`, `errors`, `logger` | Per-source lock, raw manifest/hash and replay, receipt state, cancellation, staged writes and publish/rollback. Facts, view refresh and success receipt commit together. Counts and error classification keep bad, partial and stale inputs visible. |
| Ingest `runtime/http`, `download`, `batch`, `parse/*` | Bounded download with transient retries and jitter, local snapshot/cache file handling, CSV/JSON/ZIP parsers, exact cents and normalization, and bounded batch helpers. Adapter-specific insert order and dedupe stay with the owning adapter. |
| `adapters/congress-legislators`, `voteview`, `lookups` | Member identifiers and terms, roll calls and positions, and provisional ideology. Voteview reconciles source and matching completeness before publication. |
| `adapters/fec-bulk`, `govinfo-billstatus` | FEC staged candidates, committees, totals, contributions and independent spending with dedupe and sweeps. BILLSTATUS loads the bill and subject taxonomy and final-passage linkage. |
| `adapters/curated`, `census-boundaries`, `member-photos` | Reviewed evidence and industry coding, projected/simplified district paths, and official JPEG plan/verification/metadata stripping. |
| Ingest `report-cli`, `report`, `smoke/*` | Read-only inspection of ingest receipts and provenance, and a separate live-data smoke command for a local ingest DB. |
| `scripts/audit/*`, `scripts/db/roles.sql` | Dated dependency exception validation and explicit PostgreSQL role grants. |
| `scripts/backup/*` | Operator backup, restore preview/execute, retention, raw file archive, machine receipts and disposal-safe drills. Shell handles pg_dump/restore, TypeScript owns orchestration and storage metadata. |
| `scripts/monitor/*`, workflows, `render.yaml` | Observe source/schedule and backup state, produce draft incidents, and provision only under the owner gate. Monitor output includes unknown and failure states. |

Runtime env boundaries are documented in [operations](../OPERATIONS.md), [ingest](../INGEST.md)
and the tracked environment template. Web and MCP favor read-only PostgreSQL credentials,
with PGlite for local fixtures. Ingest uses the batch pool and explicit lock, statement, request,
cache and total-run budgets. HTTP caching uses deterministic ETags and age controls. Pages are
dynamic and React dedupes identical reads for the current request. HTTP buckets are per process
and MCP limits are per session. HTTP and ingest logs use structured request/run IDs. Failed
logging is isolated in the web path and operations scripts produce operator receipts. No user
session or application cookie is a store of record.

## Alternatives and tradeoffs

| Current boundary | Feasible alternative and decision |
| --- | --- |
| Next server components and thin adapters | A separate API-backed SPA would add a second read hop and client loading state. Keep the RSC and registry path for server-rendered public views. |
| PostgreSQL and Drizzle, PGlite locally | A different local DB would lose SQL and migration fidelity. Real PostgreSQL remains necessary for lock, publication, credentials, pool and crash behavior. |
| Materialized Explore projection | Direct joins can simplify writes but move expensive aggregation to every sort. Retain the projection and measure freshness, publication and query plans before revisiting. |
| Versioned registry, GET/POST JSON and MCP stdio | Independently implemented API/MCP would drift. Extract only browser-safe value helpers if multiple calling surfaces benefit. Keep HTTP response policy and MCP envelope separate. |
| Cron/CLI ingestion with snapshots | A queue or always-on worker could improve scheduling and visibility at higher infrastructure cost. Existing replay, cancellation, bounded loads and receipts are the relevant local checks. |
| Per-process rate limit and TTL/CDN caching | A shared limiter or push invalidation needs replica topology and operating evidence. Current policies are intentionally local and documented. |
| Small HTML/SVG charts and URL state | A chart library and state store add client payload and can reduce accessibility or URL parity. Existing controls and table equivalents are the baseline. |

## Toolchain and evidence

Node 24 and pinned pnpm 11 run Biome, TypeScript, Vitest, Next and Playwright. The default
database tests use fictional or committed small fixtures and PGlite, opt-in PostgreSQL tests
exercise real driver and SQL behavior, and parity tests triangulate rendered HTML, HTTP and MCP.
The dependency audit, secret scan, data validation, migration matrix, rollback harness and
production browser suites each verify a different surface. Existing Floorplan is a generated
public-source snapshot at `820d3bb4`. Historical evidence, checked-in visual snapshots, fixture
data and migration metadata were inventoried by role. They are excluded from runtime graph
totals. Local graph inspection supplies no hosted, live-provider, full-scale query-plan or
release assurance. See [progress](PROGRESS.md) for what ran in this worktree.
