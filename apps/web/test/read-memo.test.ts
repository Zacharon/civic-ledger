import { describe, expect, it } from 'vitest';
import { cdnCacheValue } from '../src/server/cdn-cache';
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
  const page = (pathname: string, headers: Record<string, string> = {}, method = 'GET') => ({
    method,
    pathname,
    headers: new Headers(headers),
  });
  const snapshot = { bundledData: 'snapshot', privateSite: false };

  it('caches full page loads of a public bundled-data build', () => {
    expect(cdnCacheValue(page('/people/some-member'), snapshot)).toMatch(/^max-age=\d+/);
    expect(cdnCacheValue(page('/explore', {}, 'HEAD'), snapshot)).not.toBeNull();
  });

  it('leaves everything else to the origin', () => {
    expect(cdnCacheValue(page('/explore'), { bundledData: null, privateSite: false })).toBeNull();
    expect(
      cdnCacheValue(page('/explore'), { bundledData: 'snapshot', privateSite: true }),
    ).toBeNull();
    expect(cdnCacheValue(page('/explore', {}, 'POST'), snapshot)).toBeNull();
    expect(cdnCacheValue(page('/api/v1/people.get'), snapshot)).toBeNull();
    expect(cdnCacheValue(page('/api/health'), snapshot)).toBeNull();
    expect(cdnCacheValue(page('/people/x/portrait'), snapshot)).toBeNull();
    expect(
      cdnCacheValue(page('/directory/photo/00240593-7a31-4725-8c31-c723115732bb'), snapshot),
    ).toBeNull();
    expect(cdnCacheValue(page('/directory'), snapshot)).not.toBeNull();
    expect(cdnCacheValue(page('/explore', { rsc: '1' }), snapshot)).toBeNull();
    expect(cdnCacheValue(page('/explore', { 'next-router-prefetch': '1' }), snapshot)).toBeNull();
    expect(cdnCacheValue(page('/explore', { authorization: 'Basic x' }), snapshot)).toBeNull();
  });
});
