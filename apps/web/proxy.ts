import { type NextRequest, NextResponse } from 'next/server';
import { BUNDLED_DATA } from './src/lib/demo';
import { REQUEST_ID_HEADER } from './src/server/api/request-id';
import { apiGuard } from './src/server/api/runtime';
import { CDN_CACHE_HEADER, cdnCacheValue } from './src/server/cdn-cache';
import {
  checkSiteAccess,
  loadSiteAccessConfig,
  NOINDEX_VALUE,
  type SiteAccessConfig,
} from './src/server/site-access';

let siteAccess: SiteAccessConfig | undefined;

/**
 * Next 16 `proxy` (formerly middleware, Node runtime): request id + per-client rate limit for
 * every page and `/api/*` call, then the optional private-site gate (`SITE_ACCESS=private`,
 * docs/RENDER_DEV.md). The rate limit runs first so failed sign-ins spend the caller's budget.
 * Static assets are excluded (see matcher); pages use a separate, more generous bucket than
 * the API (docs/OPERATIONS.md "Rate limiting").
 */
export async function proxy(request: NextRequest): Promise<Response> {
  const result = await apiGuard().check(request);
  if (result.kind === 'block') return result.response;

  siteAccess ??= loadSiteAccessConfig();
  const access = checkSiteAccess(request, siteAccess, result.requestId);
  if (access.kind === 'block') return access.response;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_ID_HEADER, result.requestId);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const [name, value] of result.responseHeaders) response.headers.set(name, value);
  for (const [name, value] of access.responseHeaders) response.headers.set(name, value);
  // API readers never see the page banner; a bundled-data build marks every response instead.
  // The snapshot stays out of search indexes until it has its own domain (D4, docs/DEPLOY_VERCEL.md).
  if (BUNDLED_DATA !== null) {
    response.headers.set(
      'x-civic-ledger-data',
      BUNDLED_DATA === 'demo' ? 'fictional-demo' : 'public-snapshot',
    );
    response.headers.set('x-robots-tag', NOINDEX_VALUE);
    // Let Vercel's CDN answer repeat page loads for the frozen snapshot (src/server/cdn-cache.ts).
    const cdnCache = cdnCacheValue(
      { method: request.method, pathname: request.nextUrl.pathname, headers: request.headers },
      { bundledData: BUNDLED_DATA, privateSite: siteAccess.mode !== 'public' },
    );
    if (cdnCache !== null) response.headers.set(CDN_CACHE_HEADER, cdnCache);
  }
  return response;
}

// Everything except Next's static files, the image optimizer and the favicon.
export const config = { matcher: '/((?!_next/static|_next/image|favicon.ico).*)' };
