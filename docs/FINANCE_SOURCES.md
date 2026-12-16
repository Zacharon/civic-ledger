# Where to check state campaign filings

The December 15, 2026 edition adds 42,605 searchable index entries across 16 states. Use **Record → Filing** in the directory. Some entries refer to the same filer across multiple reports. The publisher links below are research starting points. The import notes identify the actual files and the local alternatives where statewide collection was unavailable.

| Edition | Records | Scope |
| --- | ---: | --- |
| [West](finance-west.md) | 17,998 | California and Texas registries, Idaho spending chart labels, Phoenix and Portland programs |
| [Midwest](finance-midwest.md) | 5,582 | Illinois and Minnesota committees, Madison finance reports, Michigan primary listings and Franklin County ballot choices in Ohio |
| [East and South](finance-east.md) | 17,241 | Florida and Louisiana committees, Massachusetts candidate filers, North Carolina candidate listings and Pennsylvania reports |
| [Colorado TRACER](https://tracer.sos.colorado.gov/PublicSite/DataDownload.aspx) | 1,784 | Distinct committee IDs in the 2026 expenditure archive. The name comes from the latest expenditure date, with the record key breaking ties. |

The [payment guide](PAYMENTS.md) covers individual transactions. Michigan, North Carolina and Ohio provide election records only here. The North Carolina statewide finance search returned HTTP 403 during verification. The Wisconsin, Arizona and Oregon imports are municipal selections. Idaho labels must not be used as unique person IDs.

Start with the office, election year and committee name. Use the publisher's registration ID to distinguish committees with similar names. Check the filing period and amendments before comparing figures. A payment reported by an independent group may concern a candidate without going to the candidate's campaign.

| State | Publisher and source | How to find the record |
| --- | --- | --- |
| AZ | [Arizona Secretary of State](https://azsos.gov/elections/campaign-finance-reporting) | Open Spotlight (See the Money) for report PDFs, committee totals and independent spending by candidate. BEACON is the filing system. |
| CA | [California Secretary of State](https://www.sos.ca.gov/campaign-lobbying/helpful-resources/raw-data-campaign-finance-and-lobbying-activity) | Download the CAL-ACCESS archive and use its table descriptions to interpret the tab-separated files. Keep lobbying records separate from campaign spending. |
| CO | [Colorado Secretary of State](https://tracer.sos.colorado.gov/PublicSite/DataDownload.aspx) | Choose a reporting year in TRACER. Contributions, expenditures and loans each have their own zipped CSV. |
| FL | [Florida Division of Elections](https://dos.fl.gov/elections/candidates-committees/campaign-finance/campaign-finance-database) | Choose contribution or expenditure records and filter by election or committee. This database covers filings received by the division. |
| ID | [Idaho Secretary of State](https://sunshine.voteidaho.gov/campaignfinance/) | Open Sunshine in a JavaScript-enabled browser. Choose PACs, vendor expenditures or bulk downloads. A static request returned only the application shell. |
| IL | [Illinois State Board of Elections](https://www.elections.il.gov/campaigndisclosure/ExpenditureSearchByAllExpenditures.aspx) | Start with expenditure search. Switch to the candidate or committee tab to narrow results. |
| LA | [Louisiana Board of Ethics](https://ethics.la.gov/CampaignFinanceSearch/) | Use report images to check the electronic search. Electronic results can repeat a payment and exclude paper submissions. |
| MA | [Massachusetts Office of Campaign and Political Finance](https://api.ocpf.us/) | The read-only API documents filer, transaction and report endpoints. Check its developer portal before implementing a client. |
| MI | [Michigan Bureau of Elections](https://www.michigan.gov/sos/elections/disclosure/cfr) | Use the committee index for state registrations and All-Transactions Reports for annual zipped tab-separated files. Check the transaction class before combining receipts and contributions. |
| MN | [Minnesota Campaign Finance and Public Disclosure Board](https://register.cfb.mn.gov/reports-and-data/self-help/data-downloads/campaign-finance/) | Choose the filer category and reporting threshold. The board provides separate extracts for itemized spending and independent expenditures. |
| NC | [North Carolina State Board of Elections](https://www.ncsbe.gov/campaign-finance/search-campaign-funding-and-spending-reports-and-penalties) | Search committee reports by entity or document type, then use transaction search. The database refreshes overnight. |
| OH | [Ohio Secretary of State](https://www.ohiosos.gov/elections/campaign-finance) | Use Campaign Finance Reports for state filings. BOE-FILE is a separate search for local board filings. |
| OR | [Oregon Secretary of State](https://sos.oregon.gov/elections/campaign-finance/pages/search-campaign-finance.aspx) | Use ORESTAR for transaction search. The agency links to a separate archive for reports before 2007. |
| PA | [Pennsylvania Department of State](https://www.pa.gov/agencies/dos/programs/voting-and-elections/campaign-finance) | Search state, legislative and judicial campaigns and registered committees. Other local filings may require contacting the county. |
| TX | [Texas Ethics Commission](https://webservices.ethics.state.tx.us/search/cf/) | Select custom report search or the campaign finance CSV database. Check the archive date before comparing it with an individual filing. |
| WI | [Wisconsin Ethics Commission](https://ethics.wi.gov/Pages/CampaignFinance/ViewReports.aspx) | Use filed reports, transactions or registered committees. For local candidate and local referendum filings, check the relevant local clerk. |

## Automated collection and review

The Payment History workflow runs independent jobs for all 16 states on Tuesdays at 17:43 UTC when enabled and on manual dispatch. A failed state leaves the previous publication intact. Each successful job saves a compressed JSON edition for 90 days, with a SHA-256 of sorted normalized rows, a retrieval date and the requested year. Colorado also saves an expenditure file. The first edition uses 2026 election files and current registries. Verify new year URLs and schemas before changing the election edition. California, Florida, Massachusetts and Texas use current registers. Other jobs keep refreshing 2026 until reviewed.

Run `python -B scripts/finance/import_states.py CO data/raw/review-new` with a fresh directory, substituting any state code above. After reviewing row counts, source links, identifiers and contact-field exclusions, place approved state files in one folder. Include the matching Colorado expenditure file when updating CO. Run `python -B scripts/finance/review.py data/raw/review-new packages/core/src/capabilities/filing-editions.json`. It retains other states. Run `pnpm check` and review the change before publication. Scheduled collection never writes to the live database or automatically commits or deploys.

## Original portal discovery and limits

OSINT Forge’s Source Discovery Engine extracted agency links from the [FEC directory of state election offices](https://www.fec.gov/introduction-campaign-finance/how-to-research-public-records/state-election-offices/). Its proposals include navigation links. Each filing portal above was checked separately against the publisher’s page or indexed content. No Forge connector was enabled.

Direct page requests succeeded for 12 states. Arizona returned a browser challenge and Ohio returned a maintenance page. Texas and Wisconsin did not complete a direct request. Those four entries rely on agency content available through web search. A successful page request establishes access to the landing page only. No test of full archive availability, completeness, reuse permissions or API credentials was performed.

## State and local transactions

The Tuesday run starts at 17:43 UTC to avoid the San Francisco rebuild. Each new source runs independently. Successful jobs write dated JSON review artifacts for 90 days. These files are separate from the public directory. An absent artifact means the job needs checking. It does not imply zero activity.

- [City records](cities.md) cover Los Angeles, Oakland, New York City and the consolidated City and County of San Francisco.
- [Washington PDC campaign summaries](jurisdictions.md) identify the reporting office and jurisdiction, including county and municipal campaigns. Observe the PDC restrictions on commercial use.
- [State extracts](more_states.md) cover Connecticut receipts and disbursements, Nebraska receipts, loans and spending, and Colorado loans and payments for the 2026 edition.
- The [Washington contributions](https://data.wa.gov/d/kv7h-kjye) and [spending](https://data.wa.gov/d/tijg-9zyp) jobs preserve source report numbers. Only contributions carry the selected campaign jurisdiction fields. A donor or vendor address cannot identify the office.
- Hawaii publishes [candidate contributions](https://hicscdata.hawaii.gov/d/jexd-xbcg) and [candidate spending](https://hicscdata.hawaii.gov/d/3maa-4fgr) for state and county offices. The separate noncandidate feeds cover [contributions](https://hicscdata.hawaii.gov/d/rajm-32md) and [spending](https://hicscdata.hawaii.gov/d/riiu-7d4b). HI-PAC is the internal feed code for noncandidate committees.

Run `python -B scripts/finance/cities.py WA data/raw/wa-review` with WA, HI or HI-PAC and a fresh directory. These feeds select transactions with a reported amount starting January 1, 2025 through the previous UTC day. They retain noncash indicators where available and exclude contributor and vendor contacts. Each edition includes the exact filter, source revision, record count, last transaction date, missing filer ID count and a digest of the records. Amounts are signed cents. A successful fetch can still contain older filings.

Do not add these figures to the two-month payment editions or to campaign summaries. Overlapping reports, refunds, amended filings, in-kind contributions and different reporting periods make those sums misleading. State portals may omit locally filed records. The feeds above provide partial coverage and cannot establish that an unlisted campaign received or spent nothing.
