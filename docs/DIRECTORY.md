# State and local records

The December 14, 2026 base contains 16,303 records. On December 15, 209 more offices, 42,605 filing index entries and 11,524 election entries brought the default directory to 70,641 records. Another 12,484 historical candidate rows are available through a separate filter. Counts refer to roles, source entries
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
| [Maricopa County](https://www.maricopa.gov/224/Board-of-Supervisors) | 5 | County supervisor |
| [San Francisco](https://media.api.sf.gov/documents/18277_CityCounty_of_San_Francisco_2026F_GOBs_OS.pdf#page=5) | 11 | Supervisor |
| [Denver](https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Denver-City-Council/Council-Members-Websites-Info) | 13 | City council |
| [Missoula County](https://www.missoulacounty.gov/departments/commissioners/meet-your-commissioners/) | 3 | County commissioner |
| [Clark County](https://www.clarkcountynv.gov/government/board_of_county_commissioners/) | 7 | County commissioner |
| [Washoe County](https://www.washoecounty.gov/bcc/profile/index.php) | 5 | County commissioner |
| [Multnomah County](https://multco.us/elected/board-county-commissioners) | 5 | County commissioner |
| [Salt Lake County](https://www.saltlakecounty.gov/council/) | 9 | County council |
| [Dallas Independent School District](https://www.dallasisd.org/board-of-trustees/board-members/) | 9 | Trustee |
| [Metropolitan Nashville Public Schools](https://www.mnps.org/about/board-of-education) | 9 | Board of Education member |
| [Albuquerque Public Schools](https://www.aps.edu/about-us/board/board-members) | 7 | Board of Education member |
| [Charlotte-Mecklenburg Schools](https://www.cmsk12.org/board/board-members) | 6 | Board of Education member |
| [Fairfax County Public Schools](https://www.fcps.edu/about-fcps/leadership/school-board/school-board-members) | 9 | School board member |
| [Salt Lake City School District](https://www.slcschools.org/board-of-education-home) | 6 | Board of Education member |
| [Washington PDC](https://data.wa.gov/Politics/Campaign-Finance-Summary/3h9x-7bvm) | 5,431 candidate and 3,066 committee records | 2025 and 2026 filings, including discontinued campaigns and out-of-state committees reporting in Washington. |

The directory describes what each publisher listed. It does not resolve identities across publishers,
certify incumbency or infer a winner. The original filing can change after retrieval.
Contributions and expenditures are separate US dollar amounts. An absent report or amount
is null. Sorting by either amount includes reported zeroes and excludes missing values.
No donor names, personal contact fields or recipient-level vendor payments are imported.

School coverage excludes student representatives. Charlotte-Mecklenburg and Fairfax include district seats only. Salt Lake City excludes the appointed Precinct 5 seat. Local coverage is partial.

Since December 16, state officeholder rows show a freely licensed Wikipedia lead photo when
the person's own Open States record links an English Wikipedia article that has one (3,320 people).
Each photo is credited with its author, licence and file page; see
[wiki-photos.md](wiki-photos.md). Candidate, filing and election rows show no photos. "What counts as a
record?" states the photo coverage from the served edition. With no
search or filter the page lists states to choose from instead of the first page of all records.

The directory returns filingPortals filtered by state, and filingCounts for all indexed states. The external links are separate from the searchable Filing rows. Index entries use Other when the source does not establish the level of government. They omit financial totals and may have different reporting periods. A filing year filter selects the dated Washington summaries. See the [publication guide](FINANCE_SOURCES.md) for access limits.

## Nationwide collection

The weekly Payment History workflow collects [Open States rosters](roster-refresh.md), [FEC committee summaries](COMMITTEES.md), candidate listings and historical cycles in independent review jobs. State campaign reporting systems still have [separate and partial coverage](FINANCE_SOURCES.md). Collection saves artifacts for 90 days. Publication requires review.

Choose Election for the [2026 contest index](elections-national.md) covering 49 states and [New Jersey’s 2025 general election](newjersey.md). Names and contests adapted from [Call the Map](https://www.callthemap.com/results) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), including [civicAPI](https://civicapi.org), compiled from state and county election offices. Vermont and New Jersey use their own government lists. A candidate can appear under multiple offices, dates and sources. Listings do not establish incumbency, a win or money received.

Choose Historical for state legislative candidates in the most recent available cycle per state, 2022 for 46 states and 2024 for four. Adapted from Bonica, Adam. 2024. [Database on Ideology, Money in Politics, and Elections, public version 4.0](https://data.stanford.edu/dime). Stanford University Libraries. Only state legislative candidate identifiers, names, office, district, state and cycle are used. No ideology scores, donor information or inferred dollar figures are included.

Run `python -B scripts/finance/national.py history data/raw/national/review`. Combine reviewed history.json, candidates.json and nj.json from the same collection date there. Run `python -B scripts/finance/publish_candidates.py data/raw/national/review YYYY-MM-DD` using the retrieval date. This validates state coverage and creates the local candidate edition. Check data and run `pnpm check` before submission. Each collector refreshes its documented election period. New periods require explicit source and schema verification.

## Queries

Use `GET /api/v1/directory.list?state=WA&year=2026&kind=Candidate&sort=received`
or the same parameters on `/directory`. The MCP tool accepts the same fields.
Optional filters include `q` (all words, accent insensitive), `state` (two capitals),
`year`, `kind` (Officeholder, Candidate, Committee, Filing, Election or Historical) and `level` (State, County,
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
