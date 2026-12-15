import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatch } from '../src/dispatch';
import { useSeededDb } from './helpers';

describe('payment and address records', () => {
  const db = useSeededDb();
  afterEach(() => vi.unstubAllGlobals());
  it('retains individual payments, including cents and source keys', async () => {
    const co = await dispatch(
      'payments.list',
      { source: 'CO', month: '2026-11', q: '1732536' },
      db.ctx(),
    );
    expect(co.items.find((row) => row.key === '1732536')).toMatchObject({
      amountCents: -304,
      amendment: true,
      reference: '1732534',
      payee: null,
    });
    const result = await dispatch(
      'payments.list',
      { source: 'HI', month: '2026-11', q: 'ActBlue Hawaii' },
      db.ctx(),
    );
    const payment = result.items.find((r) => r.url.includes('row-7hmu_nsh2.2ae7'));
    expect(payment?.key).toEqual('row-7hmu_nsh2.2ae7');
    expect(payment).toMatchObject({
      amountCents: 1000000,
      day: '2026-11-01',
      feed: 'HI-PAC',
      payee: 'Committee - DEMOCRATIC PARTY OF HAWAII',
    });
    expect(payment?.url).toContain('riiu-7d4b');
    const ny = await dispatch(
      'payments.list',
      { source: 'NY', month: '2026-11', q: '500677172Disb' },
      db.ctx(),
    );
    expect(ny.items[0]?.amountCents).toBe(4);
    const oct = await dispatch('payments.list', { source: 'WA', month: '2026-10' }, db.ctx());
    expect(oct.items.every((r) => r.day?.startsWith('2026-10'))).toBe(true);
    expect(oct.next).toBe(25);
  });
  it('requires permission and returns only geographic context for one match', async () => {
    const match = {
      matchedAddress: 'private',
      addressComponents: { state: 'WA' },
      geographies: {
        States: [{ GEOID: '53' }],
        '119th Congressional Districts': [{ GEOID: '5307' }],
        Counties: [{ NAME: 'King County' }],
      },
    };
    const reply = (addressMatches: unknown[]) => Response.json({ result: { addressMatches } });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reply([match]))
      .mockResolvedValueOnce(reply([match, match]))
      .mockResolvedValueOnce(reply([]))
      .mockRejectedValueOnce(Error('private'));
    vi.stubGlobal('fetch', fetcher);
    const ctx = { ...db.ctx(), today: '2026-12-15' };
    const lookup = (consent = true) =>
      dispatch('address.lookup', { address: 'private test address', consent }, ctx);
    await expect(lookup(false)).rejects.toMatchObject({ code: 'invalid_input' });
    expect(fetcher).not.toHaveBeenCalled();
    const result = await lookup();
    expect(result.area).toMatchObject({
      district: 7,
      county: 'King County',
      state: 'WA',
      congress: 119,
    });
    expect(JSON.stringify(result)).not.toContain('private');
    expect((await lookup()).status).toBe('ambiguous');
    expect((await lookup()).status).toBe('unmatched');
    expect((await lookup()).status).toBe('unavailable');
  });
});
