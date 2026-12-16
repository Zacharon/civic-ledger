# State finance transaction archives

Run `python -B scripts/finance/more_states.py CT data/raw/finance-review` from the repository root, substituting NE or CO. Each run writes one new `STATE-transactions.json` for review. The three collectors use Python's standard library. The 2026 editions are pinned so that corrections stay visible. Check the publisher's filenames, headers and volume before adding a new year.

## Verified downloads

The December 15, 2026 US Eastern run returned 248,074 source rows. These counts include amendments, noncash records and disclosures. They cannot be summed into spending totals.

| Publisher | Edition | Source rows |
| --- | --- | ---: |
| [Connecticut SEEC](https://seec.ct.gov/Portal/eCRIS/CurPreYears) | Calendar year party and PAC committees, 12,155 disbursements and 30,774 receipts. Election year candidate and exploratory committees, 23,656 disbursements and 109,253 receipts. | 175,838 |
| [Nebraska Accountability and Disclosure Commission](https://nadc-e.nebraska.gov/PublicSite/DataDownload.aspx) | Reporting year contribution and loan file, 42,464 receipts. Expenditure file, 28,792 rows. | 71,256 |
| [Colorado TRACER](https://tracer.sos.colorado.gov/PublicSite/DataDownload.aspx) | Loan file, 711 loan records and 269 payments. Payments use their own payment date and amount. The existing expenditure import runs separately. | 980 |

## Reading the files

Join each record's `source` to the edition's `sources` map for the download URL, SHA-256 of the original download and row count. The edition includes a UTC retrieval timestamp. The one-based CSV data row identifies a record within that exact file. Source rows may move between editions. Keep the report or record ID and filer ID when comparing them. Connecticut report IDs can span multiple transactions. Nebraska repeats expenditure IDs, so deduplicating on that field would drop disclosures. Thirteen Nebraska contributor-source disclosures had no reported amount and retain null.

Amounts are integer US cents. The source category distinguishes in-kind and other receipts. Filing and transaction dates can span different years. Connecticut receipt rows have no amendment status field. Review original and amended records before calculating any totals. The files exclude contact details, donor and payee names, and free-text descriptions. The source agency's jurisdiction does not identify the office or spending location. These archives do not establish coverage of every local race.

The collector checks response size, ZIP contents and CRC where applicable, CSV structure, dates, amounts and source-specific minimum counts. A smaller valid-looking file can still omit rows. Compare the source counts and hashes between editions before publication. A connection failure, timeout, HTTP 429 or 5xx is retried twice, after 5 and 10 seconds; any other failed download or rejected record prevents writing the edition.
