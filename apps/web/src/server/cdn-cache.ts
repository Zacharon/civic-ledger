/**
 * Edge caching for bundled-data builds on Vercel (A100/A101). Every page is rendered per
 * request, so without this each view of a member page cost a server render. The snapshot is
 * frozen at build time and a new deployment starts with an empty CDN cache, so a page served
 * for the same URL can be reused for a while. `Vercel-CDN-Cache-Control` is read only by
 * Vercel's CDN and stripped before the response leaves it; browsers keep Next's own
 * `Cache-Control`. Only full HTML page loads are cached: React Server Component requests
 * (client navigation and prefetch) share the URL but not the body, so they are left alone, as
 * are `/api/*` (its own cache classes), portraits (their own ETag rules), directory photos
 * (their own keyed rules, and a failed fetch must not be kept) and private sites.
 */

export const CDN_CACHE_HEADER = 'vercel-cdn-cache-control';
export const CDN_CACHE_VALUE = 'max-age=3600, stale-while-revalidate=86400';

export interface CdnCacheRequest {
  method: string;
  pathname: string;
  headers: Headers;
}

export function cdnCacheValue(
  request: CdnCacheRequest,
  options: { bundledData: string | null; privateSite: boolean },
): string | null {
  if (options.bundledData === null || options.privateSite) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (request.pathname === '/api' || request.pathname.startsWith('/api/')) return null;
  if (request.pathname.endsWith('/portrait')) return null;
  if (request.pathname.startsWith('/directory/photo/')) return null;
  if (request.headers.has('rsc') || request.headers.has('next-router-prefetch')) return null;
  if (request.headers.has('authorization') || request.headers.has('cookie')) return null;
  return CDN_CACHE_VALUE;
}
