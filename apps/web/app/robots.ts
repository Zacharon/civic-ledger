import type { MetadataRoute } from 'next';
import { BUNDLED_DATA } from '../src/lib/demo';

/**
 * `/robots.txt`. The bundled-data builds (demo and public snapshot) already send `noindex`,
 * but that only keeps pages out of results: crawlers still fetched every member, compare and
 * payments page, and each fetch was a full server render. Until the snapshot has its own
 * domain (D4, docs/DEPLOY_VERCEL.md) those builds ask every crawler to stay away. Other builds
 * keep the default (crawl allowed).
 */
export default function robots(): MetadataRoute.Robots {
  if (BUNDLED_DATA !== null) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/' } };
}
