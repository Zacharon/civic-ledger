# Photos of state officeholders

The state and local directory shows a photo beside a state officeholder when the person's
English Wikipedia article has a freely licensed lead image. The match uses the article link that
the [Open States people repository](https://github.com/openstates/people) itself lists for the
person, so no name matching is involved. See [DATA_SOURCES.md](DATA_SOURCES.md) section 6c for the
source terms.

The served edition is `packages/core/src/capabilities/directory-photos.json`. On December 16, 2026
it was built from Open States revision `c065715eda294ead4daf78fafc553f6ac7400dac`, then
re-filtered offline (no new requests) when the credit rules below were tightened on December 17:

| Count | Meaning |
| ---: | --- |
| 6,910 | People with exactly one linked English Wikipedia article |
| 3,320 | Photos kept: 1,412 public domain, 219 CC0, 803 CC BY, 886 CC BY-SA |
| 3,342 | Articles with no free lead image |
| 209 | Lead images under another licence (for example "Copyrighted free use" or owner-dedicated public domain marks) |
| 16 | Files whose page lists other restrictions |
| 13 | Attribution licences with no author or credit named ("Unknown", "Own work" and similar count as none) |
| 2 | CC BY or BY-SA files with no licence link |
| 8 | Files that are not JPEG or PNG |

## What a record holds

Each record keeps the Open States person UUID, the article URL, the Wikidata item, the Wikimedia
thumbnail URL (250 px wide) and its size, the file page, the licence and its URL, and the author or
credit as the file page states it (HTML removed, at most 200 characters). No image bytes are
stored. The `records` field is a base64-encoded gzip JSON array, and `sha256` covers the
decompressed bytes. The loader refuses an edition whose digest does not match.

## How the site serves a photo

The page never loads Wikimedia directly. `/directory/photo/<person>` fetches the one thumbnail the
edition lists for that person, with no redirects, a 10-second limit, and a 1 MB cap counted
while the body streams in. It accepts only JPEG and PNG, so the site's `img-src 'self'` policy
stays as it is and readers' browsers make no request to Wikimedia. An unknown person returns 404.
Only the edition's current key (`?v=`) is fetched, and that response is cached for a year by
browsers and Vercel's CDN. Any other query string is redirected (308) to the current key without
fetching, so varying the query cannot multiply upstream requests. A failed fetch (502) is never cached, and the snapshot's page-level
CDN rule leaves these paths alone. The demo build serves no photos.

Every photo has a credit line under the name: author or credit, licence (linked), and file page.
"Author not stated" appears only on public domain and CC0 files, where no credit is required:
the collector drops a CC BY or BY-SA file unless it names an author or publisher (an Artist or
Credit value other than "Unknown", "N/A", "Own work" and the like) and links its licence. Only the
licence names "Public domain", "CC0" and "CC BY" or "CC BY-SA" with a version are accepted.

## Collect

Run from the repository root with Python 3.12+ and PyYAML. Use a new destination for each run.

```sh
python -m pip install PyYAML==6.0.3
python -B scripts/finance/wiki_photos.py data/raw/national/photos \
  --revision c065715eda294ead4daf78fafc553f6ac7400dac
```

Pass `--archive <people.zip>` to read a saved Open States archive instead of downloading it. Use
the same revision as the served roster so that every person UUID resolves to a directory row.

The collector sends the generic User-Agent "Tabulist public photo collector", waits 1.5 seconds
between Wikipedia API requests, honours `Retry-After` (up to 300 seconds) and backs off on HTTP 429
and network errors. A full run makes a few hundred API requests. It writes only
`photos.json` and never overwrites an existing file.

## Review and promote

1. Check the digest, the count and the `skipped` and `rejectedLicences` totals against the served
   edition. A large drop usually means Wikimedia changed its thumbnail host or metadata; the
   collector's tests cover the shapes seen so far.
2. Look at a sample of new and changed records on their file pages: the licence, the credit and
   that the photo shows the officeholder.
3. Copy `photos.json` to `packages/core/src/capabilities/directory-photos.json`, keeping
   `revision`, `retrieved`, `source`, the counts, `sha256` and `records`.
4. Run `pnpm check` and look at `/directory` for a few states. Changing the edition changes each
   affected photo's cache key, so readers get the new file.

The collection changes no served data on its own and deploys nothing.
