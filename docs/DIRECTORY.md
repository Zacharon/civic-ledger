# State and local records

The December 14, 2026 base contains 16,303 records. On December 15, 105 more offices brought the directory to 16,408 records. Counts refer to roles
or reporting years. A person may have multiple records. The federal Explore
table and Races retain their own sources and update schedule.

| Source | Records | Limits |
| --- | ---: | --- |
| [Open States](https://github.com/openstates/people/tree/c065715eda294ead4daf78fafc553f6ac7400dac/data) | 7,492 state roles and 305 municipal roles | Roster entries in all 50 states. Terms without end dates may lag changes. Some vacancies, appointments and local offices are absent. |
| [King County](https://kingcounty.gov/en/dept/council/governance-leadership/county-council/councilmembers-districts) | 9 | Council only. |
| [Pierce County](https://www.piercecountywa.gov/99/Pierce-County-Council) | 7 | Council districts |
| [New York City](https://council.nyc.gov/districts/) | 51 | City Council districts |
| [Minneapolis](https://www.minneapolismn.gov/government/city-council/members/) | 13 | City Council wards |
| [Miami-Dade County](https://www.miamidade.gov/global/government/commission/home.page) | 13 | County commission districts |
| [Los Angeles County](https://bos.lacounty.gov/) | 5 | County supervisor districts |
| [Seattle](https://seattle.gov/council/members) | 9 | Seven council districts and two at-large positions |
| [Seattle Public Schools](https://www.seattleschools.org/about/school-board/meet-the-board/) | 7 | School board districts |
| [Washington PDC](https://data.wa.gov/Politics/Campaign-Finance-Summary/3h9x-7bvm) | 5,431 candidate and 3,066 committee records | 2025 and 2026 filings, including discontinued campaigns and out-of-state committees reporting in Washington. |

The directory describes what each publisher listed. It does not resolve identities across publishers,
certify incumbency or infer a winner. The original filing can change after retrieval.
Contributions and expenditures are separate US dollar amounts. An absent report or amount
is null. Sorting by either amount includes reported zeroes and excludes missing values.
No donor names, personal contact fields or recipient-level vendor payments are imported.

## Queries

Use `GET /api/v1/directory.list?state=WA&year=2026&kind=Candidate&sort=received`
or the same parameters on `/directory`. The MCP tool accepts the same fields.
Optional filters include `q` (all words, accent insensitive), `state` (two capitals),
`year`, `kind` (Officeholder, Candidate or Committee) and `level` (State, County,
City, City and county, School board or Other), plus exact district suffix via `district`. Name order is the default. Use `sort=spent` or
`sort=received` for descending amounts. Pass the returned `next` as `offset` for the
next 25 records. The demo returns no directory rows.

San Francisco, Denver and Philadelphia mayoral entries match city and county
filters once each. Other cities and counties retain distinct records. This is a
curated mapping, not a nationwide address resolver. The PDC jurisdiction type and
reported jurisdiction name determine a filing's level. Other includes special
districts, judicial filings and unknown jurisdictions.

## Rebuilding the edition

This is a reviewed snapshot, separate from the daily congressional build.
Keep inputs outside Git. Extract the pinned Open States archive, save the King County
page as HTML and download the [projected PDC JSON](https://data.wa.gov/resource/3h9x-7bvm.json?%24select=id,filer_type,filer_name,office,jurisdiction,jurisdiction_type,jurisdiction_county,position,candidate_committee_status,committee_category,contributions_amount,expenditures_amount,has_reports,updated_at,election_year&%24where=election_year%20in%20%282025,2026%29&%24limit=50000&%24order=id).
For a new edition update the retrieval date and revision in the script, verify the
district roster, dates, jurisdiction mappings and filing counts against the sources,
then run `node scripts/directory.mjs <extracted-data-directory> <pdc.json> <council.html>`.
Review the normalized counts and update the coverage text and tests before publishing.
The generated JSON stores gzip-compressed normalized records, with the edition date
and Open States revision shared across rows. Source keys link back to the specific
roster file, council district or PDC record.

## Verification

Gates 1–3 use the registered public read and a single versioned edition. See
`apps/web/test/parity.test.ts` for HTTP, MCP and dispatch comparisons and
`packages/core/test/directory.test.ts` for identity, missing data and demo isolation.
Gate 4 uses server-rendered GET controls, labelled filters, source links and pagination.
Gates 5–7 are inapplicable to this read-only feature.
