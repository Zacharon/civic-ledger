# Municipal campaign finance collections

Each city job collects monetary contributions and expenditures dated from January 1, 2025 through the day before the run in UTC. Each refresh reads the entire window again so late filings and corrections can appear. The dates are transaction dates, independent of election cycle. A successful fetch may include old disclosures if the portal has stopped updating.

| Code | Jurisdiction and filing scope | Monetary contributions | Expenditures |
| --- | --- | --- | --- |
| LA | Los Angeles, CA, city candidate and officeholder committees | [CA460 Schedule A](https://data.lacity.org/d/m6g2-gc6c) | [CA460 expenditure file](https://data.lacity.org/d/5mrt-4zhe) |
| OAK | Oakland, CA, e-filed itemized entries of $100 or more | [Form 460 Schedule A](https://data.oaklandca.gov/d/3xq4-ermg) | [Form 460 Schedule E](https://data.oaklandca.gov/d/bvfu-nq99) |
| SF | City and County of San Francisco, CA, most recent filing versions, itemized entries only | [Schedule A](https://data.sf.gov/d/pitq-e56w) | [Schedule E](https://data.sf.gov/d/pitq-e56w) |
| NYC | New York City, NY, regular campaign datasets, candidate IDs scoped by election and committee | [Schedule ABC](https://data.cityofnewyork.us/d/rjkp-yttg) | [Schedule F](https://data.cityofnewyork.us/d/qxzj-vkn2) |

The collector excludes undated transactions, future dates and other schedules. It skips LA miscellaneous cash increases and separate NYC special-election files. The SF feed represents one consolidated jurisdiction. Do not count it once for the city and again for the county. The coverage of each feed depends on its filing rules. Avoid adding rows across portals or treating sums as net campaign totals. Refunds, memo entries, reporting thresholds and amendments can affect comparisons.

## Reproduce a review

From the repository root run `python -B scripts/finance/cities.py LA data/raw/city-review`, replacing LA with the desired code. Use a fresh output path for each edition. [DataSF](https://data.sf.gov/d/pitq-e56w) warns that downloads during the nightly rebuild can be incomplete. The SF job refuses to run from 07:00 through 15:59 UTC to cover midnight to 8 a.m. Pacific year-round.

The resulting `city-LA.json` includes the retrieval timestamp, source IDs and links, query filters, revision timestamps, per-source counts, last transaction dates and missing filer ID counts. Rows retain source and Socrata row key, filer label, nullable filer ID, transaction kind, day and signed integer cents. NYC also retains the committee and election. The query omits donor and vendor identities, addresses and free-text memos. A row key identifies a record in the downloaded edition and may change when a portal replaces its dataset. Avoid joining editions on that key alone.

The importer rejects empty or oversized result sets, short pages, repeated row keys, changed counts or maximum update timestamps and non-cent amounts. These checks cannot detect every upstream omission. The SHA-256 covers the UTF-8 compact JSON records array in source query order with Unicode characters unescaped. Compare each source's date and row counts before promoting an edition. The script writes review files only.
