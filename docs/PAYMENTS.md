# Following campaign payments

Use **Trace campaign payments** on the homepage or follow an individual committee or member's money links. The list orders records by transaction date, newest first, with a source key to break ties. Signed amounts preserve adjustments. No payment establishes how a person voted, why they acted or whether a commitment was kept. Use the linked promises, votes and platform sections to inspect the underlying evidence. A missing entry is not a finding.

## What the records cover

Colorado adds 16,764 expenditure records dated October or November from the [2026 TRACER archive](https://tracer.sos.colorado.gov/PublicSite/DataDownload.aspx), bringing the four-state payment edition to 63,612 entries. The annual download had 107,418 records. The archive year and transaction year can differ. Colorado retains the filer ID, committee name, expenditure category, signed cents, source ID, date, amendment flags and reference. Recipient names and addresses are omitted. Use the archive record ID for verification. Never sum original and corrected records as net spending.

Federal results come from the existing [FEC committee-to-candidate file](https://www.fec.gov/campaign-finance-data/contributions-committees-candidates-file-description/). They cover loaded 2026-cycle direct and in-kind contributions, including negative adjustments. The filing ID, candidate ID, committee ID, transaction type, date and database provenance are retained. Where a candidate master name cannot be joined by ID and cycle the ID remains visible. Links to a person require the existing person mapping. The candidate page is a source entry point. Use the submission ID to locate a particular row in the bulk file.

The three Socrata feeds by state were retrieved December 15, 2026. They contain 46,848 entries, including 401 negative amounts. The table counts entries, not unique vendors, payments received by officials or net spending.

| Publisher | October | November | Included |
| --- | ---: | ---: | --- |
| [Washington PDC](https://data.wa.gov/d/tijg-9zyp) | 12,737 | 4,593 | Candidate and committee expenditures, including grouped expenses |
| [New York Board of Elections](https://data.ny.gov/d/ajsb-8pni) | 17,745 | 8,183 | Expenditures/Payments with a populated entity name |
| [Hawaii candidates](https://hicscdata.hawaii.gov/d/3maa-4fgr) | 2,213 | 434 | Candidate expenditures |
| [Hawaii noncandidate committees](https://hicscdata.hawaii.gov/d/riiu-7d4b) | 905 | 38 | Noncandidate expenditures |

State dates are the publishers' expenditure or schedule dates. Payees can be organizations, people or a report's grouping label. These rows can include reimbursements, refunds, transfers and later corrections. No inference of personal enrichment, duplicate consolidation by name or cross-source summation is made. Source links query the projected public row by its publisher ID. A replaced record may no longer be available at that link. The projected fields omit street addresses and contact details.

## Read interfaces

`GET /api/v1/payments.list?source=HI&month=2026-11&q=ActBlue`, MCP `payments_list`, and `/payments` use the same registry entry. Sources are FEC (default), CO, HI, NY and WA. Omit month for all available dates. Exact FEC IDs select the corresponding committee or candidate. Use the returned offset `next` for another 25 entries. The demo exposes no real payments.

## Refresh and history

`node scripts/payment-edition.mjs 2026-11 data/raw/review-1` fetches a completed month. It refuses to overwrite a prior edition and rejects empty, capped, malformed or duplicate-key inputs. A single feed reaching 50,000 entries requires a paginated collector before promotion. The JSON includes the source query, retrieval date, SHA-256 and row count for each feed, plus compressed normalized records.

Run `node scripts/payment-changes.mjs packages/core/src/payments/2026-11.json data/raw/review-1/2026-11.json data/raw/review-1/changes.json` to compare the same reporting month. A missing baseline yields null differences. A publisher ID change appears as a removal and addition. Changes can reflect late reporting or replacement by the publisher.

The Payment History workflow stages the two previous calendar months each Tuesday at 17:43 UTC if TABULIST_PAYMENT_HISTORY is true. A manual dispatch runs once. Each successful run uploads separate review files for 90 days. It has read-only repository access. There is no automatic publication, merge or deployment. Reviewed editions are versioned in Git. To promote a new month update the edition imports, month choices, coverage copy and tests together. Older months remain in Git. The scheduled job does not refresh the separate officeholder and committee snapshots.

## Address lookup

Explicit consent is required for `POST /api/v1/address.lookup` or MCP `address_lookup` with JSON fields `address` and `consent: true`. The frontend sends a POST body, never a search URL. The server forwards the address to the [U.S. Census geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html). Avoid private addresses in logs and tools. The result contains only geography, is marked no-store and is not written to the project database. External service and client retention policies are separate. Manual state and district lookup remains available.

The 119th Congress uses ACS2025_Current because Current_Current returned 120th Congress boundaries during verification. Only one match with a matching congressional layer is accepted. A geography is a boundary estimate. State links match chamber and district text, and local links are partial roster searches. They do not establish ward or school district membership. Verify with the local election office. Confirm coverage after the congressional rollover before relying on the 120th Congress.

## Evidence

The shared read registry and edition files supply gates 1–3. Tests cover dispatch, HTTP, MCP, consent, result boundaries and filters. Gate 4 uses labeled forms, pagination, manual alternatives and source links. For the external lookup the user reviews and authorizes the address before submission, can retry a failed lookup, and receives a Census vintage and district instead of a retained address. Payment refreshes are review-only, individually identified and reversible by retaining the previous reviewed edition.
