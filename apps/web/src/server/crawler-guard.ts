/**
 * Refuses known AI-training and bulk SEO crawlers before any page or API work runs.
 *
 * `robots.txt` asks them to stay away, but many ignore it, and on Vercel's free plan every
 * page they pull is a server render charged to the account's CPU allowance. The proxy calls
 * this first, so a refused crawler costs one regex test and a short 403.
 *
 * Search engines (Googlebot, Bingbot, DuckDuckBot and the like) and ordinary browsers are not
 * on the list. Neither are user-triggered fetchers such as ChatGPT-User or Claude-User, which
 * act for a person asking about a page or calling the public API.
 */
export const BLOCKED_CRAWLER_PATTERN = new RegExp(
  [
    'GPTBot',
    'OAI-SearchBot',
    'ClaudeBot',
    'Claude-Web',
    'anthropic-ai',
    'CCBot',
    'Bytespider',
    'PerplexityBot',
    'meta-externalagent',
    'FacebookBot',
    'Diffbot',
    'Amazonbot',
    'cohere-ai',
    'Timpibot',
    'ImagesiftBot',
    'Omgilibot',
    'YouBot',
    'AhrefsBot',
    'SemrushBot',
    'MJ12bot',
    'DotBot',
    'PetalBot',
    'DataForSeoBot',
    'BLEXBot',
  ].join('|'),
  'i',
);

/** Paths every client may read, crawler or not: the robots file and the health probes. */
const ALWAYS_OPEN = new Set(['/robots.txt', '/api/health', '/api/live']);

export function isBlockedCrawler(userAgent: string | null): boolean {
  return userAgent !== null && BLOCKED_CRAWLER_PATTERN.test(userAgent);
}

/** A 403 for a blocked crawler, or `null` to let the request through. */
export function refuseCrawler(request: Request): Response | null {
  const { pathname } = new URL(request.url);
  if (ALWAYS_OPEN.has(pathname)) return null;
  if (!isBlockedCrawler(request.headers.get('user-agent'))) return null;
  return new Response('Automated crawling is not allowed on this site.\n', {
    status: 403,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

/** User agents named in robots.txt as disallowed even on builds that allow crawling. */
export const ROBOTS_DISALLOWED_AGENTS = [
  'GPTBot',
  'ClaudeBot',
  'CCBot',
  'Bytespider',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'meta-externalagent',
  'Amazonbot',
  'AhrefsBot',
  'SemrushBot',
];
