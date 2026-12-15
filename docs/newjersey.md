# New Jersey candidate history

The [New Jersey Division of Elections 2025 archive](https://www.nj.gov/state/elections/election-information-2025.shtml) publishes official general election lists for November 4, 2025.

| Published list | What the importer includes |
| --- | --- |
| [General Assembly](https://www.nj.gov/state/elections/assets/pdf/election-results/2025/2025-official-general-candidates-general-assembly.pdf) | 159 candidates across 40 legislative districts, one district per page. Page 41 gives the total. |
| [Governor and lieutenant governor](https://www.nj.gov/state/elections/assets/pdf/election-results/2025/2025-official-general-candidates-governor-ltgovernor.pdf) | Four tickets, each with two named candidates. Page 5 counts tickets. The export separates the two offices for eight entries. |

These are historical candidate listings. They cannot establish a win, current office, campaign activity in 2026, or money received. The import excludes primaries, local offices, and other election years.

## Reproduce

In the repository's Python environment, install the tested PDF parser and use a new output directory for each edition.

```powershell
python -m pip install pypdf==7.1.1
python -B scripts/finance/newjersey.py data/raw/national/nj
```

The collector reads both documents in memory and writes only `nj.json`. The array contains state, candidate name as printed without incumbency symbols, office and year, a record ID derived from year, state, office and name, and a link to the source PDF page. The record ID identifies a listing within this election. Spelling corrections change it. The PDFs themselves also contain address information that the export excludes.

The December 15, 2026 live check returned 167 unique IDs and 167 distinct names. A separate check using PDF text positions and party rows matched every exported name on all 44 pages of candidate listings. The layout parser checks each district heading, published totals and allowed name characters. If the documents or layout change, review both PDF columns and wrapped names before publishing a replacement.
