# 2026 state candidate index

The December 15, 2026 edition includes 11,357 named contest entries across 49 states. Of these, 10,810 are legislative entries and 547 cover other state offices. New Jersey has no included entries. The counts describe rows, and a person may appear in more than one contest or in another filing index. Some states held only limited contests. No vote totals, winners, current officeholders or campaign finance claims are inferred.

## Sources and credit

Candidate names and contests adapted from [Call the Map](https://www.callthemap.com/results) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), including [civicAPI](https://civicapi.org), compiled from state and county election offices. The [download page and terms](https://www.callthemap.com/results/data) describe those sources. Retain these credits and links with redistributions. The [manifest](https://www.callthemap.com/results/data/2026/manifest.json) for this edition was generated at 2026-12-15 16:10:41 UTC. Individual source reading times vary.

| Dataset | Input rows | Included | Selection |
| --- | ---: | ---: | --- |
| [State legislatures](https://www.callthemap.com/results/data/2026/legislatures.csv) | 14,593 | 10,514 | Omitted 2,299 aggregate lines and replaced all 1,780 Vermont entries with a state roster. |
| [Other races](https://www.callthemap.com/results/data/2026/races.csv) | 2,824 | 530 | Omitted 1,790 federal entries, 81 aggregate lines and four malformed Illinois names. Replaced 419 Vermont entries. |
| [Vermont Secretary of State](https://sos.vermont.gov/elections/election-info-resources/candidates) | 2,619 | 313 | Used only the legislative and statewide offices from the [qualified candidate workbook](https://outside.vermont.gov/dept/sos/Elections_Division/election_info_resources/candidates/2026_general_election_qualified_candidates.xlsx), updated October 30, 2026. Excluded federal, local and separate write-in listings. |

Vermont's results included free-text write-ins that could not establish candidacy. The state workbook supplies 296 legislative and 17 other state candidates. Elsewhere the index retains named results, including names explicitly labeled as write-ins. An appearance in a return alone cannot establish that a person filed or campaigned. Generic write-in totals, all-others lines and none-of-the-above options are excluded.

The importer collapses whitespace, adds district labels to generic contest titles and generates IDs from year, state, contest, district or race identifier and name. It uses the original source link supplied for each contest or the Vermont workbook. Treat an ID as local to its source. Changes in spelling can change the ID. No cross-source person matching is attempted.

## Refresh and verify

Run in a fresh review directory. The online command saves both source CSVs, the publisher manifest, the Vermont workbook and the projected `candidates.json`. Keep raw material under ignored storage. The Vermont workbook contains contact fields that the projection omits.

```sh
python -B scripts/finance/elections.py data/raw/national/elections
python -B scripts/finance/elections.py data/raw/national/elections --offline
```

The offline command rebuilds from the downloaded inputs. Both modes check CSV sizes, row counts and SHA-256 values against the supplied manifest, and reject a changed Call the Map schema or license URL. Vermont has no matching manifest. The collector checks its sheet name, column headings and unique keys and prints a local SHA-256 digest. This edition's workbook digest was `d30d2a95abfad041f840595af3028699b2fa06b9c45fa35dbeffb6d76bbbfddc`.
