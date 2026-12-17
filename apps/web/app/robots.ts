import type { MetadataRoute } from 'next';
import { BUNDLED_DATA } from '../src/lib/demo';
import { ROBOTS_DISALLOWED_AGENTS } from '../src/server/crawler-guard';

/**
 * `/robots.txt`. The bundled-data builds (demo and public snapshot) already send `noindex`,
 * but that only keeps pages out of results: crawlers still fetched every member, compare and
 * payments page, and each fetch was a full server render. Until the snapshot has its own
 * domain (D4, docs/DEPLOY_VERCEL.md) those builds ask every crawler to stay away. Other builds
 * allow search engines and turn away AI-training and bulk SEO crawlers.
 */
export default function robots(): MetadataRoute.Robots {
  if (BUNDLED_DATA !== null) return { rules: { userAgent: '*', disallow: '/' } };
  // Search engines may crawl; AI-training and bulk SEO crawlers are asked to stay away (the
  // proxy also refuses them, src/server/crawler-guard.ts).
  return {
    rules: [
      { userAgent: ROBOTS_DISALLOWED_AGENTS, disallow: '/' },
      { userAgent: '*', allow: '/' },
    ],
  };
}
