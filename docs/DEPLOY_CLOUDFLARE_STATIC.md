# Static copy on Cloudflare

A second way to publish the public snapshot: every page saved as a file and served by Cloudflare's
static assets, with no server to render it. Page views of static files are free and unlimited, so
crawler traffic does not use up a quota. **Only a test copy exists. The live site has not moved**,
and moving it needs the owner's approval.

## Build and deploy

```sh
pnpm static:build   # snapshot build with full ingest, then the export to apps/web/dist
npx wrangler@4.176.0 deploy -c apps/web/static-copy/wrangler.jsonc
```

The config deploys the Worker `tabulist-static-test` to its `workers.dev` address. It has no
custom domain or route. Saved pages carry `noindex` and `/robots.txt` disallows crawling.

For a local check, pack an already loaded database instead of ingesting again:

```sh
NEXT_PUBLIC_CIVIC_LEDGER_STATIC=1 pnpm snapshot:build --static --from-db .pglite/live
pnpm exec tsx scripts/static/build.ts
npx wrangler@4.176.0 dev -c apps/web/static-copy/wrangler.jsonc
```

`STATIC_SERVERS` sets how many copies of the app render at once (default 2, about 1 GB of memory
each). `STATIC_PROFILE_LIMIT=0` saves current members' profiles only.

## How it works

| Part | How it is served |
|---|---|
| Home, profiles, races, policy areas, frameworks, sources, methodology | HTML saved from the running snapshot build, with the framework scripts removed |
| Explore, Compare, State and local, PACs and parties, Campaign payments | The same page components, run in the browser (`apps/web/static-copy/client.tsx`) |
| Filtered Races, Policy and Frameworks addresses | One saved file each; a small Worker (`static-copy/worker.js`) maps the query string to it |
| Portraits | Saved files |
| A comparison carried to a profile | `static-copy/profile.js` updates the compare button |

The Worker runs only for `/races`, `/races/*`, `/policy/*` and `/frameworks`, which count against
the free plan's 100,000 requests a day. Everything else is a plain file. The export fails if the
result passes the free plan's 20,000 files or 25 MiB per file.

## What the static copy leaves out

| Feature | In the static copy |
|---|---|
| Federal contribution search (Campaign payments, "FEC") | Notice with a link to FEC.gov; state payments work |
| Street address lookup | Not shown; the state and district filters work |
| State officeholder photos | Not shown; the page says so |
| Profile votes: policy filter and older pages | Newest 20 votes, with the total |
| Profile money: earlier election cycles | Newest cycle |
| Building or editing a framework, and filtering its members | Not shown |
| Comparing former members | Current members only |
| `/api/v1` and the MCP server | Not available, and the pages do not mention them |

Restoring any of these needs a server or a data service.

## Refreshing the data

Run the two commands again. Who counts as a current member is fixed when the copy is built, so
rebuild after a new Congress is seated (January 3). Nothing rebuilds it on a schedule yet, and
`.github/workflows/refresh-site.yml` still targets Vercel.
