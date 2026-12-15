# Midwest public filing indexes

The December 15, 2026 check found 5,582 entries across five sources. The sources measure different things. A ballot listing does not establish a financial transaction, victory, or current service. Counts are source records and may include the same person more than once.

| State | Entries | Scope and publication |
| --- | ---: | --- |
| IL | 4,563 | [State Board of Elections committees](https://www.elections.il.gov/CampaignDisclosureDataFiles/Committees.txt) with status A, active at retrieval regardless of creation year. This is a changing register. The requested year labels the edition, not a historical reconstruction. [Field dictionary](https://www.elections.il.gov/CampaignDisclosureDataFiles/CampaignDisclosureDataDictionary.txt) |
| MN | 452 | [Campaign Finance Board candidate expenditure file](https://register.cfb.mn.gov/reports-and-data/self-help/data-downloads/campaign-finance/?download=-1315784544) from [data downloads](https://register.cfb.mn.gov/reports-and-data/self-help/data-downloads/campaign-finance/). One principal campaign committee per registration number with a 2026 itemized expenditure or contribution made in the over-$200 series. The most recent transaction date supplies the name, with alphabetical last spelling for ties. Committees without a qualifying entry are absent. |
| MI | 463 | [Michigan Department of State primary listing](https://mi-boe.entellitrak.com/etk-mi-boe-prod/page.request.do?electionType=PRI&electionYear=2026&page=page.miboePublicReport) as linked on the [elections data page](https://www.michigan.gov/sos/elections/Election-Results-and-Data). August 4, 2026 gubernatorial and state legislative rows with blank status. Excludes withdrawals, disqualifications, federal and judicial contests. The campaign finance landing page returned HTTP 403 during collection. |
| OH | 45 | [Franklin County Board of Elections](https://vote.franklincountyohio.gov/election-info/2026) November general [precinct workbook](https://vote.franklincountyohio.gov/getmedia/2fc16de9-5bc0-45a7-a6dc-4b4d997e2bcc/ElectionResultsCSV). The first three rows identify statewide executive, Supreme Court and state legislative choices appearing in this county only. The governor line records the named ticket lead. State portal requests returned HTTP 403. These are ballot choices, without vote totals or campaign finance amounts. |
| WI | 59 | [Madison City Clerk finance reports](https://www.cityofmadison.com/clerk/elections-voting/candidates-campaigns/campaign-finance-reports). One 2026 filer heading with at least one linked PDF. Unlinked headings are omitted. No donor details or report text are collected. [Wisconsin Sunshine](https://campaignfinance.wi.gov/browse-data) displays a noncommercial use notice. This collector leaves that system out and covers the city only. |

## Reproduction

Run from the repository root with Python 3.12 or newer, using a new ignored folder for every refresh. Each run downloads from the publisher and stops on an existing output file.

```powershell
foreach ($state in 'IL','MI','WI','OH','MN') {
  python -B scripts/finance/import_states.py $state data/raw/finance-review --year 2026
  if ($LASTEXITCODE -ne 0) { throw "Review $state import failure" }
}
```

Only the 2026 edition has been verified. Illinois and Minnesota preserve published committee identifiers. Other IDs are SHA-256 hashes of state, edition, office or index label, and published name. Spelling corrections can change these identifiers. They identify entries within an edition and should never be used to infer identity across sources. The adapter exports ID, name, office or filing description, and publisher link. Treat missing sources as unavailable and inspect changed counts before publication.
