import { describe, expect, it, vi } from 'vitest';
import { dispatch } from '../src/dispatch';
import { useSeededDb } from './helpers';

describe('directory.list • December public edition', () => {
  const db = useSeededDb();
  const find = (input: Record<string, unknown>) => dispatch('directory.list', input, db.ctx());
  it('sorts reported contributions across filings and retains reported zero', async () => {
    const first = await find({ sort: 'received', kind: 'Candidate' });
    const amounts = first.items.map((row) => Number(row.received));
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
    const last = await find({ sort: 'received', kind: 'Candidate', offset: first.total - 25 });
    expect(last.items.every((row) => row.received != null)).toBe(true);
    expect(last.items.some((row) => Number(row.received) === 0)).toBe(true);
  });
  it('keeps city and county roles separate and a combined office unique', async () => {
    const denver = { q: 'Denver', state: 'CO', kind: 'Officeholder' };
    const combined = await find({ ...denver, level: 'City and county' });
    expect(combined.total).toBe(14);
    expect(new Set(combined.items.map((r) => r.id)).size).toBe(14);
    for (const level of ['City', 'County'])
      expect((await find({ ...denver, level })).items).toEqual(combined.items);
    const council = await find({ q: 'King', level: 'County', kind: 'Officeholder', state: 'WA' });
    expect((await find({ level: 'School board' })).total).toBe(53);
    expect((await find({ q: 'Pierce County', level: 'County', kind: 'Officeholder' })).total).toBe(
      7,
    );
    expect((await find({ q: 'Seattle City council', kind: 'Officeholder' })).total).toBe(9);
    expect(council.total).toBe(9);
    expect(new Set(council.items.map((r) => r.office)).size).toBe(9);
    expect(
      (await find({ kind: 'Officeholder', state: 'WA', level: 'City', q: 'Tacoma' })).items[0]
        ?.office,
    ).toBe('Mayor');
  });
  it('keeps official district and ward numbers when sorting by name', async () => {
    for (const [state, q, level, total, seat, name] of [
      ['NY', 'New York City council', 'City', 51, 'District 51', 'Frank Morano'],
      ['MN', 'Minneapolis', 'City', 13, 'Ward 12', 'Aurin Chowdhury'],
      ['FL', 'Miami-Dade County', 'County', 13, 'District 7', 'Raquel A. Regalado'],
      ['CA', 'Los Angeles County', 'County', 5, 'District 1', 'María Elena Durazo'],
    ] as const) {
      const query = {
        state,
        q: q === 'Minneapolis' ? 'Minneapolis city council' : q,
        level,
        kind: 'Officeholder',
      };
      const items = [];
      for (let offset = 0; offset < total; offset += 25) {
        const page = await find({ ...query, offset });
        expect(page.total).toBe(total);
        items.push(...page.items);
      }
      expect(new Set(items.map((r) => r.office)).size).toBe(total);
      expect(items.find((r) => r.name === name)?.office.endsWith(seat)).toBe(true);
    }
  });
  it('links to external publishers separately from imported filings', async () => {
    const all = await find({});
    expect(all.total).toBe(
      16512 + 11524 + Object.values(all.filingCounts).reduce((a, b) => a + b, 0),
    );
    const co = await find({ state: 'CO', kind: 'Filing', q: '20265052176' });
    expect(co.total).toBe(1);
    expect(co.items[0]?.publisherId).toBe('20265052176');
    expect(all.filingCounts.CO).toBe(1784);
    expect(Object.keys(all.filingCounts).sort()).toEqual(
      all.filingPortals.map((p) => p.state).sort(),
    );
    expect((await find({ state: 'CA', kind: 'Filing' })).items[0]?.url).toContain(
      'www.sos.ca.gov/',
    );
    expect((await find({ state: 'OH', place: 'Franklin County', kind: 'Filing' })).total).toBe(45);
    expect(new Set(all.filingPortals.map((p) => p.state)).size).toBe(16);
    const tx = await find({ state: 'TX', kind: 'Candidate' });
    expect(tx.total).toBe(0);
    expect(tx.filingPortals).toMatchObject([{ state: 'TX', evidence: 'search index' }]);
    expect(
      (await find({ state: 'UT', level: 'School board' })).items.map((r) => r.office),
    ).not.toContainEqual(expect.stringContaining('Precinct 5'));
    const clark = await find({ state: 'NV', place: 'Clark County', level: 'County' });
    expect(clark.total).toBe(7);
    expect(clark.items.every((r) => r.place === 'Clark County')).toBe(true);
  });
  it('separates candidate listings and historical cycles from elected offices', async () => {
    expect((await find({ kind: 'Election' })).total).toBe(11524);
    expect((await find({ kind: 'Historical' })).total).toBe(12484);
    expect((await find({ kind: 'Election', state: 'NJ', year: '2025' })).total).toBe(167);
    expect((await find({ kind: 'Election', state: 'NJ', year: '2026' })).total).toBe(0);
    expect((await find({ kind: 'Election', state: 'VT' })).total).toBe(313);
    expect((await find({ kind: 'Officeholder', year: '2022' })).total).toBe(0);
  });
  it('finds state court filings under State', async () => {
    const input = { kind: 'Candidate', q: 'state supreme court justice' };
    expect((await find({ ...input, level: 'State' })).total).toBeGreaterThan(0);
    expect((await find({ ...input, level: 'Other' })).total).toBe(0);
  });
  it('keeps missing amounts unknown and filings distinct from office', async () => {
    const result = await find({ kind: 'Candidate', year: '2026', level: 'County' });
    expect(result.items.find((r) => r.id === 'ca-2026-3393599')?.received).toBeNull();
    expect(result.items.find((r) => r.id === 'ca-2026-3391656')?.received).toBe('26954.66');
    expect((await find({ year: '2026', kind: 'Officeholder' })).total).toBe(0);
    expect((await find({ kind: 'Committee', state: 'CA' })).total).toBe(0);
  });
  it('paginates by record and does not expose the public roster in demo mode', async () => {
    const first = await find({});
    expect(first.states).toHaveLength(50);
    const second = await find({ offset: first.next });
    expect(new Set([...first.items, ...second.items].map((x) => x.id)).size).toBe(50);
    vi.stubEnv('NEXT_PUBLIC_CIVIC_LEDGER_DEMO', '1');
    try {
      expect((await find({})).total).toBe(0);
      expect((await find({})).filingPortals).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
