# Refreshing the state roster

The [Open States people repository](https://github.com/openstates/people) publishes a curated roster. The December 15, 2026 [source revision](https://github.com/openstates/people/tree/c065715eda294ead4daf78fafc553f6ac7400dac/data) lists 7,322 legislative roles in all 50 states and 170 executive roles across 48 states. Alaska and Hawaii have no qualifying executive rows. This is a coverage gap. Vacancies, appointments, missing dates or late updates can affect the results. A listed office alone does not establish how a person took office.

## Collect

Run from the repository root with Python 3.12+ and PyYAML. Use a new destination for each run.

```sh
python -m pip install PyYAML==6.0.3
python -B scripts/finance/rosters.py data/raw/national/rosters
```

The default command downloads the public repository ZIP into temporary storage, reads the commit SHA from Git's ZIP comment, and writes only `rosters.json`. The collection needs no GitHub API token. To repeat the download at a specific revision add `--revision c065715eda294ead4daf78fafc553f6ac7400dac`. For offline review pass that flag together with `--archive data/raw/national/rosters/people.zip` and an existing archive. Both modes evaluate terms on the UTC run date. Running the same archive on a different day can yield a different result.

Upload only the normalized JSON as a review artifact. Raw archives contain additional personal fields and belong under ignored `data/raw/`. Each normalized row retains the source person ID and role index, public name, office, district when available, state, term end, retrieval date and a revision-pinned link. Only the legislature and executive directories for the 50 states are read. Term boundaries are inclusive. Undated roles remain eligible. Nebraska uses the unicameral legislature.

The output contains the state counts, missing executive and governor lists, retrieval date, revision and total count. The `records` field contains a base64-encoded gzip JSON array. The SHA-256 digest covers the decompressed UTF-8 bytes. The importer rejects missing chambers, unexpected loss of executive state coverage, duplicate role IDs or duplicate person-office pairs, invalid revision markers and existing output files. Distinct people can share a district.

## Review and promote

1. Verify the digest, row count and date, then compare IDs, office changes, district counts and gaps with the served edition. Investigate unexpected losses with the linked source files. Role indexes can change when the publisher reorders a person's history.
2. In a review branch decode `packages/core/src/capabilities/directory-data.json`. Replace only rows with kind `Officeholder` and level `State` from Open States. Preserve every municipal, county and filing row. Keep the base edition revision and date for the existing relative source paths. The refreshed state rows already have their own full URLs and retrieval dates.
3. Check unique IDs over the combined array, retain the directory's name and ID sort, and gzip and base64-encode the combined records. Update coverage text, counts and tests. A standalone roster file cannot replace the mixed directory edition.
4. Run `pnpm check`, verify the UI and API for changed offices, and review the proposed diff before promotion. The refresh itself does not change served data or deploy anything.
