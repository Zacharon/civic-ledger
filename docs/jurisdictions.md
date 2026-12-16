# Washington candidate campaign summaries

The [Washington Public Disclosure Commission campaign finance summary](https://data.wa.gov/Politics/Campaign-Finance-Summary/3h9x-7bvm) combines campaign registrations, declarations, election records, deposits and financial reports. The PDC restricts commercial use of its list of individuals. Keep the edition for noncommercial review only. Review the source's release condition before any redistribution.

Run `python -B scripts/finance/jurisdictions.py data/raw/wa-review` with a new output folder. Python's standard library is sufficient. The collector requests candidate records from election year 2024 onward, including future campaigns already on file. It writes `wa-campaigns.json` after checking source counts, unique campaign IDs and financial coverage. An edition reaching 50,000 rows stops for review. The file records UTC retrieval time, the source filter, campaign-specific source links and a SHA-256 of the sorted-key, compact JSON records array (Python default ASCII escaping). The field selection excludes addresses, phone numbers, email and treasurer details.

Each row represents one campaign in an election year. These are cumulative summaries. Do not add successive editions together, combine these figures with itemized payment imports or treat them as personal income. Candidate records can include withdrawn and discontinued campaigns. Political committees outside the candidate feed are excluded. Amounts are integer cents. Missing amounts remain null even if another amount is reported. Independent expenditure fields describe outside spending. The PDC's `has_reports` flag is retained separately.

The collector uses the office sought and PDC jurisdiction type. State includes legislative and statewide offices. Local offices beginning with COUNTY are county offices. Local mayor and CITY offices are municipal. Other local offices, courts, appointments and unknown types remain separate. The jurisdiction county is context, never a second campaign or a substitute for the office. No mailing address is used to assign an office.

On December 15, 2026, 6,695 records covered election years 2024 through 2030. The source can change between requests. Counts below measure distinct PDC jurisdiction codes and the presence of at least one reported contribution or expenditure total, including explicit zero. They do not establish complete filing coverage.

| Office group | Campaigns | Campaigns with amounts | Jurisdictions | Jurisdictions with amounts |
| --- | ---: | ---: | ---: | ---: |
| State | 849 | 733 | 99 | 99 |
| County | 1,047 | 602 | 39 | 38 |
| Municipal | 1,870 | 608 | 280 | 122 |
| Other local | 2,431 | 445 | 962 | 215 |
| Judicial | 493 | 249 | 102 | 65 |
| Appointed | 2 | 0 | 2 | 0 |
| Unknown | 3 | 0 | 1 | 0 |
