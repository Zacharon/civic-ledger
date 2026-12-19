/**
 * `explore.table` over rows already in the browser, for the static copy. The rows are dumped by
 * the real capability in `sortName` order, so that order stands in for the database's collation.
 * apps/web/test/static-explore.test.ts holds it to the database's answers.
 */
import type { CapabilityInput, CapabilityOutput } from '@civic-ledger/core';

type Table = CapabilityOutput<'explore.table'>;
type Row = Table['rows'][number];

const DEFAULT_SORT: Table['sort'] = [
  { column: 'state', direction: 'asc' },
  { column: 'sortName', direction: 'asc' },
];

export function exploreTable(
  all: readonly Row[],
  scorecardColumns: Table['scorecardColumns'],
  input: CapabilityInput<'explore.table'>,
): Table {
  const { scope = 'current', chamber, state, district, party, q } = input.filters ?? {};
  const limit = input.limit ?? 50;
  const offset = input.offset ?? 0;
  const sort: Table['sort'] = input.sort?.length
    ? input.sort.map((s) => ({ column: s.column, direction: s.direction ?? 'asc' }))
    : DEFAULT_SORT;

  const position = new Map<Row, number>();
  const nameRank = new Map<Row, number>();
  let previous: Row | undefined;
  for (const [i, row] of all.entries()) {
    position.set(row, i);
    const tie = previous && previous.sortName === row.sortName ? nameRank.get(previous) : i;
    nameRank.set(row, tie ?? i);
    previous = row;
  }

  const value = (row: Row, column: string): number | string | null => {
    if (column === 'sortName') return nameRank.get(row) ?? 0;
    if (column.startsWith('scorecard:')) {
      const cell = row.scorecards.find((s) => `scorecard:${s.publisherId}` === column);
      return cell ? (cell.score - cell.scaleMin) / (cell.scaleMax - cell.scaleMin) : null;
    }
    return (row as unknown as Record<string, number | string | null>)[column] ?? null;
  };

  const needle = q?.trim().toLowerCase();
  const rows = all.filter(
    (row) =>
      (scope === 'all' || row.isCurrent) &&
      (!chamber || row.chamber === chamber) &&
      (!state || row.state === state) &&
      (district === undefined || row.district === district || row.chamber === 'senate') &&
      (!party || row.party === party) &&
      (!needle || row.fullName.toLowerCase().includes(needle)),
  );
  rows.sort((a, b) => {
    for (const { column, direction } of sort) {
      const x = value(a, column);
      const y = value(b, column);
      if (x === y) continue;
      // Missing values come last in either direction.
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : 1) * (direction === 'asc' ? 1 : -1);
    }
    return (position.get(a) ?? 0) - (position.get(b) ?? 0);
  });

  return {
    rows: rows.slice(offset, offset + limit),
    sort,
    scorecardColumns,
    total: rows.length,
    limit,
    offset,
  };
}
