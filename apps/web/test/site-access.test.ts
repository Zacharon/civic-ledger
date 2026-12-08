import { describe, expect, it } from 'vitest';
import {
  checkSiteAccess,
  loadSiteAccessConfig,
  NOINDEX_VALUE,
  siteAccessProblem,
} from '../src/server/site-access';

const PASSWORD = 'correct-horse-battery-staple';
const PRIVATE = {
  SITE_ACCESS: 'private',
  SITE_ACCESS_USER: 'owner',
  SITE_ACCESS_PASSWORD: PASSWORD,
};

function basic(user: string, password: string): string {
  return `Basic ${Buffer.from(`${user}:${password}`, 'utf8').toString('base64')}`;
}

function request(path: string, authorization?: string): Request {
  return new Request(`https://dev.example.test${path}`, {
    headers: authorization ? { authorization } : {},
  });
}

describe('site access configuration', () => {
  it('is public when unset or "public" (the production default)', () => {
    expect(loadSiteAccessConfig({}).mode).toBe('public');
    expect(loadSiteAccessConfig({ SITE_ACCESS: ' Public ' }).mode).toBe('public');
    expect(siteAccessProblem({})).toBeNull();
  });

  it('accepts private mode with a user and a long password', () => {
    expect(loadSiteAccessConfig(PRIVATE).mode).toBe('private');
    expect(siteAccessProblem(PRIVATE)).toBeNull();
  });

  it.each([
    [{ SITE_ACCESS: 'closed' }, /must be "public" or "private"/],
    [{ SITE_ACCESS: 'private', SITE_ACCESS_PASSWORD: PASSWORD }, /SITE_ACCESS_USER/],
    [{ ...PRIVATE, SITE_ACCESS_USER: 'a:b' }, /SITE_ACCESS_USER/],
    [{ ...PRIVATE, SITE_ACCESS_PASSWORD: 'short-password' }, /at least 16/],
    [{ SITE_ACCESS: 'private', SITE_ACCESS_USER: 'owner' }, /at least 16/],
  ])('refuses an unusable configuration %#', (env, message) => {
    expect(siteAccessProblem(env)).toMatch(message);
  });

  it('never repeats the password in its problem text', () => {
    const problem = siteAccessProblem({ ...PRIVATE, SITE_ACCESS_USER: '' });
    expect(problem).not.toContain(PASSWORD);
  });
});

describe('site access decisions', () => {
  const config = loadSiteAccessConfig(PRIVATE);

  it('passes every request untouched when public', () => {
    const decision = checkSiteAccess(request('/people'), loadSiteAccessConfig({}), 'r1');
    expect(decision.kind).toBe('pass');
    if (decision.kind === 'pass') expect([...decision.responseHeaders]).toEqual([]);
  });

  it('asks for credentials on pages and the API, with noindex and no caching', async () => {
    for (const path of ['/', '/people/B001230', '/api/v1/person.search?q=a', '/api/openapi.json']) {
      const decision = checkSiteAccess(request(path), config, 'r2');
      expect(decision.kind).toBe('block');
      if (decision.kind !== 'block') continue;
      expect(decision.response.status).toBe(401);
      expect(decision.response.headers.get('www-authenticate')).toMatch(
        /^Basic realm=".+", charset="UTF-8"$/,
      );
      expect(decision.response.headers.get('x-robots-tag')).toBe(NOINDEX_VALUE);
      expect(decision.response.headers.get('cache-control')).toBe('no-store');
      expect(decision.response.headers.get('x-request-id')).toBe('r2');
      expect(await decision.response.text()).not.toContain(PASSWORD);
    }
  });

  it('lets the right credentials through and marks the response noindex', () => {
    const decision = checkSiteAccess(request('/compare', basic('owner', PASSWORD)), config, 'r3');
    expect(decision.kind).toBe('pass');
    if (decision.kind === 'pass')
      expect(decision.responseHeaders.get('x-robots-tag')).toBe(NOINDEX_VALUE);
  });

  it.each([
    ['wrong password', basic('owner', `${PASSWORD}x`)],
    ['wrong user', basic('Owner', PASSWORD)],
    ['bearer scheme', `Bearer ${PASSWORD}`],
    ['no colon', `Basic ${Buffer.from('owner').toString('base64')}`],
    ['not base64', 'Basic ???'],
    ['empty', 'Basic '],
  ])('refuses %s', (_label, header) => {
    expect(checkSiteAccess(request('/', header), config, 'r4').kind).toBe('block');
  });

  it('keeps the liveness and health probes open for the platform health check', () => {
    for (const path of ['/api/live', '/api/health']) {
      const decision = checkSiteAccess(request(path), config, 'r5');
      expect(decision.kind).toBe('pass');
      if (decision.kind === 'pass')
        expect(decision.responseHeaders.get('x-robots-tag')).toBe(NOINDEX_VALUE);
    }
    // Only exact probe paths: no prefix or suffix tricks.
    expect(checkSiteAccess(request('/api/live/../v1/person.search'), config, 'r5').kind).toBe(
      'block',
    );
    expect(checkSiteAccess(request('/api/healthz'), config, 'r5').kind).toBe('block');
  });

  it('fails closed with 503 when the configuration is invalid', () => {
    const invalid = loadSiteAccessConfig({ SITE_ACCESS: 'private' });
    const decision = checkSiteAccess(request('/', basic('owner', PASSWORD)), invalid, 'r6');
    expect(decision.kind).toBe('block');
    if (decision.kind === 'block') expect(decision.response.status).toBe(503);
    expect(checkSiteAccess(request('/api/live'), invalid, 'r6').kind).toBe('pass');
  });
});
