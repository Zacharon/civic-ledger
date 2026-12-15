# Western campaign finance indexes

The December 15, 2026 live verification returned 17,998 public records. A record can be a filer, a municipal registration or certification, or a label from a published spending chart. Counts cannot be added to measure distinct people. These imports do not report transaction totals, election outcomes, current officeholders or evidence of misconduct.

| State | Records | Publisher and scope |
| --- | ---: | --- |
| CA | 13,284 | [California Secretary of State CAL-ACCESS bulk files](https://www.sos.ca.gov/campaign-lobbying/helpful-resources/raw-data-campaign-finance-and-lobbying-activity). Recipient committees with one unambiguous active name on their latest valid effective date through retrieval. |
| TX | 4,206 | [Texas Ethics Commission active filers](https://www.ethics.texas.gov/data-reports/campaign-finance/active-filer-lists/). 2,437 political committee entries and 1,769 candidate or officeholder entries. A filer with multiple types has multiple rows. |
| AZ | 17 | [City of Phoenix candidate records](https://www.phoenix.gov/administration/departments/cityclerk/programs-services/elections/november-election-26/candidate-information-26.html). Candidates with a dated committee registration or update in council districts 2, 4, 6 and 8. This does not establish ballot certification. |
| OR | 13 | [Portland Small Donor Elections](https://www.portland.gov/smalldonorelections/all-about-2026-election). Certified program candidates in council districts 3 and 4 only. |
| ID | 478 | [Vote Idaho campaign spending and independent expenditures](https://voteidaho.gov/data-and-dashboards/spending-and-expenditures/). The four published charts contain 237 legislative primary, 204 legislative general, 22 state primary and 15 state general labels. Preserve publisher abbreviations and contest stages. Never join these labels to people by surname. |

California and Texas publish current snapshots. The request year limits collection to the current year and does not select historical activity. Arizona, Oregon and Idaho use confirmed 2026 pages only. Statewide coverage for Arizona and Oregon remains open. The Arizona Spotlight API returned HTTP 403 and the Oregon ORESTAR service timed out during verification. No inference about statewide availability follows from either failure.

## Reproduce a collection

From the repository root, run `python -B scripts/finance/import_states.py CA data/raw/finance-review --year 2026` in a fresh output directory. Substitute TX, AZ, OR or ID for CA. The importer refuses to overwrite prior editions. Live checks used Python 3.14.5 on Windows. The module uses only standard library interfaces available in Python 3.12. No dependency installation, account or API key is needed.

California uses the official ZIP archive. The linked full download was about 1.6 GB during verification. The importer requests the central directory and the compressed `FILERNAME_CD.TSV` member using HTTP byte ranges, about 18 MB combined. It checks the ZIP member checksum before returning records. It groups by FILER_ID and excludes conflicting same-day names or statuses, malformed dates, future dates and undecodable names. Texas uses the workbook filer ID and type. For the remaining three sources the identifier hashes the public label and scope. Corrections to those labels can change identifiers.

Only the source ID or derived key, public name or chart label, scope and source URL enter an edition. Contact columns are ignored. A conservative name filter excludes strings resembling contact details and may exclude legitimate names. The local review excluded two California records and no others. Compare future editions with their publishers before promotion.
