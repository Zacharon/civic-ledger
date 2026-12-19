import { type CapabilityInput, dispatch } from '@civic-ledger/core';
import { describe, expect, it } from 'vitest';
import { exploreTable } from '../static-copy/explore';
import { variantKey } from '../static-copy/variant-key.js';
import { seededStack } from './stack';

const stack = seededStack();

/** What scripts/static/build.ts writes to `_data/members.json`. */
async function dump() {
  const page = await dispatch(
    'explore.table',
    { filters: { scope: 'all' }, sort: [{ column: 'sortName' }], limit: 100 },
    stack().ctx,
  );
  expect(page.total).toBeLessThanOrEqual(100);
  return page;
}

describe('static copy: Explore in the browser', () => {
  it('answers like the database for filters, sorts and pages', async () => {
    const { rows, scorecardColumns } = await dump();
    const sample = rows.find((r) => r.isCurrent && r.state && r.district !== null);
    expect(sample).toBeDefined();
    const filters: NonNullable<CapabilityInput<'explore.table'>['filters']>[] = [
      { scope: 'current' },
      { scope: 'all' },
      { scope: 'current', chamber: 'senate' },
      { scope: 'all', state: sample?.state ?? 'AA' },
      { scope: 'current', state: sample?.state ?? 'AA', district: sample?.district ?? 1 },
      { scope: 'current', party: sample?.party ?? 'Democrat' },
      { scope: 'all', q: sample?.fullName.slice(1, 4).toUpperCase() },
      { scope: 'current', q: 'no such member' },
    ];
    const columns = ['sortName', 'state', 'party', 'district', 'tenureYears', 'dwNominateDim1'];
    const sorts: CapabilityInput<'explore.table'>['sort'][] = [
      [],
      ...[...columns, 'totalReceiptsCents', 'missedVoteRate'].flatMap((column) => [
        [{ column, direction: 'asc' as const }],
        [{ column, direction: 'desc' as const }],
      ]),
      [
        { column: 'chamber', direction: 'asc' },
        { column: 'pacShare', direction: 'desc' },
      ],
    ];
    for (const filter of filters)
      for (const sort of sorts) {
        const input = { filters: filter, sort, limit: 7, offset: 3 };
        const expected = await dispatch('explore.table', input, stack().ctx);
        const actual = exploreTable(rows, scorecardColumns, input);
        const view = (t: typeof expected) => ({
          total: t.total,
          sort: t.sort,
          slugs: t.rows.map((r) => r.slug),
        });
        expect(view(actual), JSON.stringify(input)).toEqual(view(expected));
      }
  });
});

describe('static copy: saved filter URLs', () => {
  const key = (path: string) => variantKey(new URL(path, 'http://site'));

  it('ignores parameter order, empty values, page 1 and campaign tags', () => {
    expect(key('/races?chamber=house&state=CA')).toBe(key('/races?state=CA&chamber=house'));
    expect(key('/races?state=CA&chamber=&page=1&utm_source=x')).toBe('/races?state=CA');
    expect(key('/races?state=')).toBe('/races');
    expect(key('/policy/health?page=2')).toBe('/policy/health?page=2');
  });
});
