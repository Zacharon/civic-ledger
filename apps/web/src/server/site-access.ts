import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Optional HTTP Basic access gate for a non-public deployment (the hosted dev environment,
 * docs/RENDER_DEV.md). `SITE_ACCESS` unset or `public` leaves the site open, which is the
 * production default. `SITE_ACCESS=private` requires `SITE_ACCESS_USER` and a
 * `SITE_ACCESS_PASSWORD` of at least 16 characters; every page and API response then needs
 * those credentials, except the two probes Render's health check and the uptime monitor use.
 * A private site also tells crawlers not to index it. Any other value, or private mode with
 * missing or short credentials, is a configuration error: the server refuses to start and,
 * if it starts anyway, every gated request fails closed with 503.
 */

export const SITE_ACCESS_MIN_PASSWORD_LENGTH = 16;

/** Probes stay open so Render's health check and an external uptime monitor work without credentials. */
export const SITE_ACCESS_OPEN_PATHS: ReadonlySet<string> = new Set(['/api/live', '/api/health']);

export const NOINDEX_VALUE = 'noindex, nofollow, noarchive';

export type SiteAccessConfig =
  | { mode: 'public' }
  | { mode: 'private'; realm: string; expectedDigest: Buffer }
  | { mode: 'invalid'; problem: string };

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

export function loadSiteAccessConfig(
  env: Record<string, string | undefined> = process.env,
): SiteAccessConfig {
  const mode = (env.SITE_ACCESS ?? '').trim().toLowerCase();
  if (mode === '' || mode === 'public') return { mode: 'public' };
  if (mode !== 'private') {
    return { mode: 'invalid', problem: 'SITE_ACCESS must be "public" or "private".' };
  }
  const user = env.SITE_ACCESS_USER ?? '';
  const password = env.SITE_ACCESS_PASSWORD ?? '';
  if (user.trim() === '' || user.includes(':')) {
    return {
      mode: 'invalid',
      problem: 'SITE_ACCESS=private needs SITE_ACCESS_USER (non-empty, without ":").',
    };
  }
  if (password.length < SITE_ACCESS_MIN_PASSWORD_LENGTH) {
    return {
      mode: 'invalid',
      problem: `SITE_ACCESS=private needs SITE_ACCESS_PASSWORD of at least ${SITE_ACCESS_MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  // Only a digest is kept; the plain password is never stored or logged by this module.
  return {
    mode: 'private',
    realm: 'Civic Ledger (private)',
    expectedDigest: digest(`${user}:${password}`),
  };
}

/** The startup refusal message, or null when the access configuration is usable. */
export function siteAccessProblem(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const config = loadSiteAccessConfig(env);
  return config.mode === 'invalid' ? config.problem : null;
}

function presentedDigest(header: string | null): Buffer | null {
  if (!header) return null;
  const match = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header);
  if (!match?.[1]) return null;
  const decoded = Buffer.from(match[1], 'base64').toString('utf8');
  if (!decoded.includes(':')) return null;
  return digest(decoded);
}

export type SiteAccessDecision =
  | { kind: 'pass'; responseHeaders: Headers }
  | { kind: 'block'; response: Response };

/**
 * Decides one request. Pure apart from hashing, so tests use plain `Request` objects. The
 * comparison is between two SHA-256 digests of equal length, in constant time.
 */
export function checkSiteAccess(
  request: Request,
  config: SiteAccessConfig,
  requestId: string,
): SiteAccessDecision {
  if (config.mode === 'public') return { kind: 'pass', responseHeaders: new Headers() };

  const pathname = new URL(request.url).pathname;
  const base = {
    'cache-control': 'no-store',
    'x-robots-tag': NOINDEX_VALUE,
    'x-request-id': requestId,
  };
  if (SITE_ACCESS_OPEN_PATHS.has(pathname)) {
    return { kind: 'pass', responseHeaders: new Headers({ 'x-robots-tag': NOINDEX_VALUE }) };
  }
  if (config.mode === 'invalid') {
    return {
      kind: 'block',
      response: new Response('Service unavailable: site access is not configured.\n', {
        status: 503,
        headers: { ...base, 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' },
      }),
    };
  }
  const presented = presentedDigest(request.headers.get('authorization'));
  if (presented && timingSafeEqual(presented, config.expectedDigest)) {
    return { kind: 'pass', responseHeaders: new Headers({ 'x-robots-tag': NOINDEX_VALUE }) };
  }
  return {
    kind: 'block',
    response: new Response('This environment is private. Sign in to continue.\n', {
      status: 401,
      headers: {
        ...base,
        'content-type': 'text/plain; charset=utf-8',
        'www-authenticate': `Basic realm="${config.realm}", charset="UTF-8"`,
      },
    }),
  };
}
