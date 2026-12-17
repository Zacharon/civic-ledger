import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CDN_CACHE_SOURCE, cdnCacheHeaderRules, isBundledBuild } from '../src/server/cdn-cache';
import { createReadMemo, processReadMemo } from '../src/server/read-memo';

describe('bundled-data read memo', () => {
  it('runs a read once and shares the result, including while it is in flight', async () => {
    const memo = createReadMemo(10, () => '2026-12-16');
    let calls = 0;
    const compute = async () => {
      calls += 1;
      return { value: 42 };
    };
    const [a, b] = await Promise.all([
      memo.run('people.get\0{}', compute),
      memo.run('people.get\0{}', compute),
    ]);
    expect(a).toBe(b);
    await memo.run('people.get\0{}', compute);
    expect(calls).toBe(1);
    await memo.run('people.get\0{"slug":"x"}', compute);
    expect(calls).toBe(2);
  });

  it('forgets a failed read so the next request tries again', async () => {
    const memo = createReadMemo(10, () => '2026-12-16');
    let calls = 0;
    const failing = async () => {
      calls += 1;
      throw new Error('timeout');
    };
    await expect(memo.run('k', failing)).rejects.toThrow('timeout');
    await expect(memo.run('k', failing)).rejects.toThrow('timeout');
    expect(calls).toBe(2);
    expect(memo.size).toBe(0);
  });

  it('evicts the least recently used entry past its bound', async () => {
    const memo = createReadMemo(2, () => '2026-12-16');
    const calls: string[] = [];
    const run = (key: string) => memo.run(key, async () => void calls.push(key));
    await run('a');
    await run('b');
    await run('a');
    await run('c');
    expect(memo.size).toBe(2);
    await run('a');
    await run('b');
    expect(calls).toEqual(['a', 'b', 'c', 'b']);
  });

  it('starts fresh on a new day, since some reads depend on the current date', async () => {
    let day = '2026-12-16';
    const memo = createReadMemo(10, () => day);
    let calls = 0;
    const compute = async () => {
      calls += 1;
      return calls;
    };
    await memo.run('races.list\0{}', compute);
    day = '2026-12-17';
    await memo.run('races.list\0{}', compute);
    expect(calls).toBe(2);
  });

  it('is off for builds that read a live database', () => {
    expect(processReadMemo(null)).toBeNull();
    expect(processReadMemo('snapshot')).toBe(processReadMemo('demo'));
  });
});

describe('CDN caching of snapshot pages', () => {
  const snapshot = { NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT: '1' };
  // The same match path-to-regexp builds for a `/:path(...)` source.
  const inner = CDN_CACHE_SOURCE.slice('/:path('.length, -1);
  const matches = (pathname: string) => new RegExp(`^/(${inner})/?$`).test(pathname);

  it('gives a public bundled-data build one CDN rule for page loads', () => {
    const [rule, ...rest] = cdnCacheHeaderRules(snapshot);
    expect(rest).toHaveLength(0);
    expect(rule?.headers).toEqual([
      { key: 'Vercel-CDN-Cache-Control', value: expect.stringMatching(/^max-age=\d+/) },
    ]);
    expect(rule?.missing.map((m) => m.key).sort()).toEqual(
      ['authorization', 'cookie', 'next-router-prefetch', 'rsc'].sort(),
    );
    expect(cdnCacheHeaderRules({ NEXT_PUBLIC_CIVIC_LEDGER_DEMO: '1' })).toHaveLength(1);
    expect(cdnCacheHeaderRules({ ...snapshot, SITE_ACCESS: 'public' })).toHaveLength(1);
  });

  it('adds nothing for live-database builds or private sites', () => {
    expect(cdnCacheHeaderRules({})).toEqual([]);
    expect(cdnCacheHeaderRules({ ...snapshot, SITE_ACCESS: 'private' })).toEqual([]);
    expect(cdnCacheHeaderRules({ ...snapshot, SITE_ACCESS: 'bogus' })).toEqual([]);
  });

  it('covers pages but not the API, Next assets or portraits', () => {
    for (const path of ['/', '/explore', '/people/some-member', '/compare', '/apiary']) {
      expect(matches(path), path).toBe(true);
    }
    for (const path of ['/api', '/api/health', '/api/v1/people.get', '/_next/data/x.json']) {
      expect(matches(path), path).toBe(false);
    }
    expect(matches('/people/x/portrait')).toBe(false);
    expect(matches('/directory/photo/00240593-7a31-4725-8c31-c723115732bb')).toBe(false);
    expect(matches('/directory')).toBe(true);
  });

  it('reads the same build switches as src/lib/demo.ts and is wired into next.config.ts', () => {
    const demo = readFileSync(join(import.meta.dirname, '../src/lib/demo.ts'), 'utf8');
    expect(demo).toContain("process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1'");
    expect(demo).toContain("process.env.NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT === '1'");
    expect(isBundledBuild({ NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT: '0' })).toBe(false);
    const config = readFileSync(join(import.meta.dirname, '../next.config.ts'), 'utf8');
    expect(config).toContain('...cdnCacheHeaderRules(process.env)');
  });
});
