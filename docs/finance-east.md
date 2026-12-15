# Eastern campaign filing indexes

The December 15, 2026 collection returned 17,241 records across five states. A record can describe a committee, candidate, ballot appearance or filed report. The combined count does not measure unique people or dollars. These sources do not establish who won an election.

| State | Publisher | Records | What a row represents |
| --- | --- | ---: | --- |
| FL | [Division of Elections](https://dos.elections.myflorida.com/committees/downloadcomlist.asp) | 1,971 | An entity on the current active committee download, keyed by account number. The type distinguishes political committees, party organizations and other reporting entities. |
| LA | [Board of Ethics](https://ethics.la.gov/CampaignFinanceSearch/PACLists.aspx) | 354 | A PAC on the default 2026 list, all sizes. The CSV count must match the page total. The year identifies the registration list, and dissolved PACs may appear. |
| MA | [Office of Campaign and Political Finance](https://api.ocpf.us/filers/listings/C) | 1,394 | An active candidate filer identified by CPF ID, with office sought when supplied. An active account does not establish ballot qualification. |
| NC | [State Board of Elections](https://www.ncsbe.gov/results-data/candidate-lists) | 3,775 | A nonfederal candidate, contest and election date in the [2026 filing spreadsheet](https://s3.amazonaws.com/dl.ncsbe.gov/Elections/2026/Candidate%20Filing/Candidate_Listing_2026.csv). Primary and general election records are separate. This index contains no finance totals. |
| PA | [Department of State](https://www.pa.gov/agencies/dos/resources/voting-and-elections-resources/campaign-finance-data) | 9,747 | A named report in the [2026 archive](https://www.pa.gov/content/dam/copapwp-pagov/en/dos/resources/voting-and-elections/campaign-finance/campaign-finance-data/2026.zip), identified by CampaignfinanceID. Multiple filings and amendments can share a filer ID. |

Florida and Massachusetts publish current snapshots at these URLs. The collector rejects earlier years. Louisiana supports the preselected year only. The Louisiana export omits a PAC ID, so the key hashes the list year and name. North Carolina repeats contests for participating counties. Its key hashes election date, contest and ballot name. Identical text can collapse distinct candidates, and corrections to key fields create new keys. Neither generated key should be used to match people across sources.

Pennsylvania uses only the filer table. Of 9,943 source rows, 156 had filer type 3, 36 had no type, and four type 2 rows had blank names. The importer keeps named filings with codes 1 and 2 and leaves the filer classification unspecified. Three records for filer 2009217 had unescaped quotation marks around PAC. The reader repairs that literal field before strict CSV parsing.

## Repeat the check

From the repository root, use Python 3.12 and a new output directory for each review. Existing state files are protected against overwrite.

```powershell
foreach ($state in 'FL','MA','LA','NC','PA') {
    python -B scripts/finance/import_states.py $state data/raw/finance-review --year 2026
}
```

For this edition, all five live runs succeeded. Decoding each output reproduced its SHA-256 checksum. The rows had unique keys within each state and exactly four fields (`id`, `name`, `office`, `url`). The collector keeps contact details out of the output. A successful local collection does not establish that an edition has been published.
