/**
 * Edge caching for bundled-data builds on Vercel (A100-A103). Every page is rendered per
 * request, so without this each view of a member page cost a server render. The snapshot is
 * frozen at build time and a new deployment starts with an empty CDN cache, so a page served
 * for the same URL can be reused for a while.
 *
 * The rule is a route header from `next.config.ts` `headers()`, not a header set in
 * `proxy.ts`: Vercel's CDN did not act on the proxy's header (A103). The function's own
 * `Cache-Control` (Next's `private, no-store` for dynamic pages) still reaches browsers;
 * `Vercel-CDN-Cache-Control` is read only by Vercel's CDN and stripped before the response
 * leaves it. Only full HTML page loads are cached: React Server Component requests (client
 * navigation and prefetch) share the URL but not the body, so they are left alone, as are
 * `/api/*` (its own cache classes), `/_next/*`, portraits (their own ETag rules), directory
 * photos (their own keyed rules, and a failed fetch must not be kept), requests with
 * credentials or cookies, and private sites. Route headers are fixed at build time, so
 * the build's environment decides: changing `SITE_ACCESS` needs a redeploy.
 */

export const CDN_CACHE_HEADER = 'Vercel-CDN-Cache-Control';
export const CDN_CACHE_VALUE = 'max-age=3600, stale-while-revalidate=86400';

/** Every path except `/api`, `/api/*`, `/_next/*`, `/directory/photo/*` and `.../portrait`. */
export const CDN_CACHE_SOURCE = '/:path((?!api(?:/|$)|_next/|directory/photo/|.*/portrait$).*)';

/** Requests carrying any of these are never given the CDN rule. */
export const CDN_CACHE_SKIP_HEADERS = [
  'rsc',
  'next-router-prefetch',
  'authorization',
  'cookie',
] as const;

export interface CdnHeaderRule {
  source: string;
  missing: { type: 'header'; key: string }[];
  headers: { key: string; value: string }[];
}

/** True when the build serves a bundled archive (mirrors `BUNDLED_DATA` in src/lib/demo.ts). */
export function isBundledBuild(env: Record<string, string | undefined>): boolean {
  return env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1' || env.NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT === '1';
}

/** The `next.config.ts` header rules for this build: none unless it is a public bundled build. */
export function cdnCacheHeaderRules(env: Record<string, string | undefined>): CdnHeaderRule[] {
  const siteAccess = (env.SITE_ACCESS ?? '').trim().toLowerCase();
  if (!isBundledBuild(env) || (siteAccess !== '' && siteAccess !== 'public')) return [];
  return [
    {
      source: CDN_CACHE_SOURCE,
      missing: CDN_CACHE_SKIP_HEADERS.map((key) => ({ type: 'header' as const, key })),
      headers: [{ key: CDN_CACHE_HEADER, value: CDN_CACHE_VALUE }],
    },
  ];
}
