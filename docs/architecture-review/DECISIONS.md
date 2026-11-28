# Architecture decisions for this worktree

The project's [decision register](../DECISIONS.md) governs accepted product and release decisions.
The entries here are local to the baseline and the changes listed in [progress](PROGRESS.md).

## 1. Use the race capability contract at the page boundary

The detail page and its metadata independently enter the same `inputOf` helper. The helper
had its own even-year bounds and seat grammar. The two race pages also carried a web copy
of the FEC registration notice already returned by both core reads. These duplicate sources
could diverge as validated URLs or disclosures change.

- Keep the current implementations and test that their outputs agree. This preserves today's
  behavior but requires parallel edits for a future contract change.
- Delete page validation and rely on dispatch alone. This would require translating invalid
  input from dispatch into a Next 404 and would start the concurrent source read on malformed
  paths. Core still needs to validate all callers.
- Validate decoded URL input with the existing `RacesGetInput` and render each response's
  `notice`. Keep four-digit path decoding and default sort behavior in the adapter. This
  deletes the extra business rules and the duplicated text while preserving 404s and the
  existing typed JSON and MCP contracts.

The third option is the local decision. The parser and generated OpenAPI schema retain the
same seat pattern. Page metadata, body and their existing tests cover the normal entry points.

## 2. Share the formatting of numeric evidence

Web tables and charts have nullable presentation helpers. Core's deterministic member glance
builds numeric evidence text for all callers. Keep their different missing-value and date
policies at the calling layer. Put the identical numeric rules in a pure core module so a
change to signed decimals, compact dollar amounts, small percentages, counts or ordinals
reaches both callers.

- Keep two copies and compare outputs in a test. This leaves two places to edit.
- Replace the helpers with browser locale formatting or send only raw values in the glance.
  Both would change visible output. Sending only values also changes the capability contract.
- Move shared numeric functions behind a browser-safe core package subpath and let the
  existing web helpers delegate after checking null and non-finite inputs. Keep the glance's
  prose-only rules where they are. This gives both callers the same source and keeps database
  code out of the client import path.

The third option is the local decision, contingent on the focused semantics suite,
production build and local review in [progress](PROGRESS.md).

## Decisions requiring a separate base or owner action

- Any changes to read isolation, pg pool behavior, skew detection, the incident drill or its
  CI wiring need reconciliation with `career/civic-backend-operations-20261127` at
  `db7f27039668803954639fbb64516ab93004c452`, which is outside the assigned base.
- Rebase a visual change against the owner-reviewed design decision and the candidate
  `claude/human-design-pass-20261118` at `988f25f42f238e796868103e78ea6e2b201f81fe`.
- Resolve the dependency and dev bind policy from `security/vite-patch-20261124`
  at `9f70f73eee274b7806a24f9ba749e7298bb84f36` with its own review.
- The canonical checkout has an untracked `REQUIREMENTS_ACCEPTANCE.md`. It identifies itself
  as a draft subject to owner adoption. The current architecture and capability contracts
  remain the acceptance baseline here.
- Curated content approval, scorecard publisher clearance, public name, Render provisioning,
  hosted recovery and alert verification remain governed by D1–D4 and the release gates.
