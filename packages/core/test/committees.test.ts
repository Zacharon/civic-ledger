import { describe, expect, it, vi } from 'vitest';
import { dispatch } from '../src/dispatch';
import { useSeededDb } from './helpers';

describe('FEC committee summaries', () => {
  const db = useSeededDb();
  const find = (input: Record<string, unknown>) => dispatch('committees.list', input, db.ctx());
  it('preserves official fields, cents and zero', async () => {
    expect((await find({ q: 'c00000059' })).items[0]).toMatchObject({
      receipts: '80018.15',
      disbursements: '126000',
      cash: '98303.56',
      toCommittees: '106000',
      independent: '0',
      through: '2026-11-23',
    });
    expect((await find({ q: 'C00147645' })).items[0]?.receipts).toBe('0.88');
  });
  it('omits missing reports from ranked results and excludes future reports', async () => {
    expect((await find({ q: 'C00006205' })).items[0]?.receipts).toBeNull();
    expect((await find({ q: 'C00006205', sort: 'receipts' })).total).toBe(0);
    const page = await find({ sort: 'independent' });
    expect((await find({ q: 'C00953455' })).items[0]).toMatchObject({
      future: true,
      receipts: null,
      independent: null,
    });
    expect(page.total).toBe(10524);
    const next = await find({ sort: 'independent', offset: page.next });
    const rows = [...page.items, ...next.items];
    expect(new Set(rows.map((r) => r.id)).size).toBe(50);
    expect(rows.every((r) => r.through && r.through <= page.retrieved)).toBe(true);
    const amounts = rows.map((r) => Number(r.independent));
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
  });
  it('locates committees by their mailing state and keeps ID filtering exact', async () => {
    expect((await find({ q: 'C00000059', state: 'MO' })).total).toBe(1);
    expect((await find({ q: 'C00000059', state: 'OH' })).total).toBe(0);
    for (const state of 'AK AL AR AZ CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY'.split(
      ' ',
    )) {
      const result = await find({ state, sort: 'receipts' });
      expect(result.total).toBeGreaterThan(0);
      expect(result.items.every((r) => r.state === state)).toBe(true);
    }
  });
  it('keeps the demo empty after loading public data', async () => {
    expect((await find({})).total).toBe(13097);
    vi.stubEnv('NEXT_PUBLIC_CIVIC_LEDGER_DEMO', '1');
    try {
      expect((await find({})).total).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
