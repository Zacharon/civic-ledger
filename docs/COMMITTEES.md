# Federal committee records

The [FEC PAC and party summary](https://www.fec.gov/files/bulk-downloads/2026/webk26.zip)
retrieved December 15, 2026 contains 13,097 committee IDs for the 2025–26 cycle.
It is a separate edition from state reports and candidate records. Do not add their totals.
This is a summary of committee finances. Identifying individual payees requires transaction data.

The [FEC dictionary](https://www.fec.gov/campaign-finance-data/pac-and-party-summary-file-description/)
defines receipts (6), disbursements (13), cash at period close (20), contributions to other
committees (23), independent expenditures (24) and coverage end (27). Each row links to
the committee using its FEC ID and cycle. The source may revise figures later.
2,560 rows lack coverage dates and 13 carry future dates. Both remain searchable
with null amounts. Reported zero is preserved. Through dates vary across committees.

## Using the directory

Open `/committees` or call `GET /api/v1/committees.list?sort=independent`.
MCP exposes `committees_list` with the same inputs. Pass `q` for a name or ID,
`offset` for pagination (25 per page) and `sort` for name, receipts, disbursements,
cash, toCommittees or independent. Name is alphabetical. Financial rankings descend,
exclude unknowns, and break ties by name and ID. The demo returns no records.
Each page scales its bars to its largest positive value. Compare exact amounts across pages.

## Rebuild and verify

The weekly collector runs `python -B scripts/finance/national.py fec data/raw/national/review` with a fresh destination. It joins the [committee master](https://www.fec.gov/campaign-finance-data/committee-master-file-description/) and summary by FEC committee ID, retaining just the mailing state from the master. The state indicates a mailing address. It cannot establish where money was spent or which state agency has jurisdiction. All 50 states have entries reporting receipts. The unfiltered list includes 191 rows without usable state codes, including 188 unmatched IDs. The edition records both source hashes.

To review a state use `/committees?state=MO` or `/api/v1/committees.list?state=MO`. Compare the artifact to the previous edition before replacing `packages/core/src/capabilities/committee-data.json`. Update counts, dates and tests before running `pnpm check`.

Gates 1–3 use one public read and one edition across web, HTTP and MCP.
See the committee tests and adapter parity tests. Gate 4 uses a labelled GET form,
linked records, reporting dates and pagination. Gates 5–7 do not apply to a read-only search.
