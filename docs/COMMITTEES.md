# Federal committee records

The [FEC PAC and party summary](https://www.fec.gov/files/bulk-downloads/2026/webk26.zip)
retrieved December 14, 2026 contains 13,092 committee IDs for the 2025–26 cycle.
It is a separate edition from state reports and candidate records. Do not add their totals.
This is a summary of committee finances. Identifying individual payees requires transaction data.

The [FEC dictionary](https://www.fec.gov/campaign-finance-data/pac-and-party-summary-file-description/)
defines receipts (6), disbursements (13), cash at period close (20), contributions to other
committees (23), independent expenditures (24) and coverage end (27). Each row links to
the committee using its FEC ID and cycle. The source may revise figures later.
2,556 rows lack coverage dates and 11 carry future dates. Both remain searchable
with null amounts. Reported zero is preserved. Through dates vary across committees.

## Using the directory

Open `/committees` or call `GET /api/v1/committees.list?sort=independent`.
MCP exposes `committees_list` with the same inputs. Pass `q` for a name or ID,
`offset` for pagination (25 per page) and `sort` for name, receipts, disbursements,
cash, toCommittees or independent. Name is alphabetical. Financial rankings descend,
exclude unknowns, and break ties by name and ID. The demo returns no records.
Each page scales its bars to its largest positive value. Compare exact amounts across pages.

## Rebuild and verify

Extract webk26.txt from the FEC archive under ignored data/raw/fec-summary.
Run `node scripts/fec-committees.mjs data/raw/fec-summary/webk26.txt YYYY-MM-DD`
with the actual retrieval date. Review source counts and dates, update scope notes and
tests, then run `pnpm check`. The generated edition records the SHA-256 of the input.
This refresh is manual. No browser download of the entire file is required.

Gates 1–3 use one public read and one edition across web, HTTP and MCP.
See the committee tests and adapter parity tests. Gate 4 uses a labelled GET form,
linked records, reporting dates and pagination. Gates 5–7 do not apply to a read-only search.
