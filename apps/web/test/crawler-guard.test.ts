import { describe, expect, it } from 'vitest';
import { isBlockedCrawler, refuseCrawler } from '../src/server/crawler-guard';

function request(path: string, userAgent?: string): Request {
  return new Request(`https://tabulist.example.test${path}`, {
    headers: userAgent ? { 'user-agent': userAgent } : {},
  });
}

const CRAWLERS = [
  'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
  'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  'CCBot/2.0 (https://commoncrawl.org/faq/)',
  'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
  'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
];

const ALLOWED = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  'Claude-User/1.0',
];

describe('crawler guard', () => {
  it('refuses AI-training and bulk SEO crawlers on pages and the API', () => {
    for (const agent of CRAWLERS) {
      expect(isBlockedCrawler(agent), agent).toBe(true);
      for (const path of ['/', '/people/some-member', '/api/v1/members']) {
        const response = refuseCrawler(request(path, agent));
        expect(response?.status, `${agent} ${path}`).toBe(403);
        expect(response?.headers.get('cache-control')).toBe('no-store');
      }
    }
  });

  it('lets browsers, search engines and user-triggered fetchers through', () => {
    for (const agent of ALLOWED) {
      expect(refuseCrawler(request('/', agent)), agent).toBeNull();
    }
    expect(refuseCrawler(request('/'))).toBeNull();
  });

  it('keeps robots.txt and the health probes open to everyone', () => {
    for (const path of ['/robots.txt', '/api/health', '/api/live']) {
      expect(refuseCrawler(request(path, CRAWLERS[0])), path).toBeNull();
    }
  });
});
