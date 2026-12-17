import { expect, type Page } from '@playwright/test';
import { formatCents, formatNumber, formatShare, formatYears } from '../../src/lib/format';

export type Row = Record<string, unknown> & { slug: string; fullName: string };
export type Comparison = {
  people: Row[];
  voteAgreement: Array<{
    a: string;
    b: string;
    agreed: number;
    sharedVotes: number;
    rate: unknown;
  }>;
};

/** Column id in the URL → the capability field it shows (written here, not imported). */
const FIELD: Record<string, (row: Row) => unknown> = {
  total: (r) => r.totalReceiptsCents,
  pac: (r) => r.pacShare,
  small: (r) => r.smallDollarShare,
  coverage: (r) => r.industryCodingCoverage,
  industries: (r) => (r.topIndustries as Array<{ name: string }>).map((i) => i.name),
  outsideFor: (r) => r.outsideSupportCents,
  outsideAgainst: (r) => r.outsideOpposeCents,
  missed: (r) => r.missedVoteRate,
  eligible: (r) => r.votesEligible,
  dim1: (r) => r.dwNominateDim1,
  dim2: (r) => r.dwNominateDim2,
  tenure: (r) => r.tenureYears,
  kept: (r) => r.promiseKeptRate,
  rated: (r) => r.promisesRated,
};
/** `scorecard:<publisher>` columns show that publisher's score for the row. */
function fieldFor(column: string): ((row: Row) => unknown) | undefined {
  if (!column.startsWith('scorecard:')) return FIELD[column];
  const publisherId = column.slice('scorecard:'.length);
  return (r) =>
    (r.scorecards as Array<{ publisherId: string; score: number }>).find(
      (c) => c.publisherId === publisherId,
    )?.score ?? null;
}
const SHARES = new Set(['pac', 'small', 'coverage', 'missed', 'kept']);

/** The text a person reads in a metric cell, from the API value and the app's formatters. */
function shownText(column: string, value: unknown): string | null {
  if (value === null) return null;
  if (column === 'total' || column.startsWith('outside')) {
    return formatCents(value as number, { compact: true });
  }
  if (SHARES.has(column)) return formatShare(value as number);
  if (column === 'eligible' || column === 'rated') return formatNumber(value as number);
  if (column === 'tenure') return formatYears(value as number);
  return null; // position strips and industry lists: compared by data-value only
}

interface Cell {
  owner: string;
  column: string;
  value: unknown;
  text: string;
}

export async function cells(page: Page, selector: string): Promise<Cell[]> {
  const raw = await page.locator(selector).evaluateAll((tds) =>
    tds.map((td) => ({
      owner: td.closest('[data-slug]')?.getAttribute('data-slug') ?? td.getAttribute('data-slug'),
      column: td.getAttribute('data-column') ?? '',
      value: td.getAttribute('data-value') ?? 'undefined',
      text: (td as HTMLElement).innerText.trim(),
    })),
  );
  return raw.map((c) => ({ ...c, owner: c.owner ?? '', value: JSON.parse(c.value) }));
}

export function expectCellsMatch(found: Cell[], rows: Row[]) {
  expect(found.length).toBeGreaterThan(0);
  for (const cell of found) {
    const row = rows.find((r) => r.slug === cell.owner);
    const field = fieldFor(cell.column);
    expect(row, `row ${cell.owner}`).toBeDefined();
    if (!row || !field) throw new Error(`unmapped cell ${cell.owner} ${cell.column}`);
    expect(cell.value, `${cell.owner} ${cell.column}`).toEqual(field(row));
    const text = shownText(cell.column, cell.value);
    if (text !== null) expect(cell.text, `${cell.owner} ${cell.column} text`).toBe(text);
  }
}

export async function expectComparison(page: Page, slugs: string[], comparison: Comparison) {
  expect(comparison.people.map((person) => person.slug)).toEqual(slugs);
  const table = page.getByRole('region', { name: 'Comparison table' });
  // The portrait comes first in each column head, so match the name link by its class.
  await expect(table.locator('thead th > a.compare-name')).toHaveText(
    comparison.people.map((person) => person.fullName),
  );
  const rows = await table.locator('tbody tr:has(> td)').evaluateAll((trs) =>
    trs.map((tr) =>
      Array.from(tr.querySelectorAll(':scope > td'), (td) => ({
        slug: td.getAttribute('data-slug'),
        column: td.getAttribute('data-column'),
      })),
    ),
  );
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    const column = row[0]?.column;
    expect(column).toBeTruthy();
    expect(row, `member order for ${column}`).toEqual(slugs.map((slug) => ({ slug, column })));
  }
  const found = await cells(page, 'tbody td[data-slug][data-column]');
  expectCellsMatch(found, comparison.people);
  const pairs = await page
    .locator('li[data-pair]')
    .evaluateAll((lis) =>
      lis.map((li) => [
        li.getAttribute('data-pair'),
        JSON.parse(li.getAttribute('data-value') ?? 'null'),
      ]),
    );
  expect(pairs).toEqual(
    comparison.voteAgreement.map((p) => [`${p.a},${p.b}`, [p.agreed, p.sharedVotes, p.rate]]),
  );
  return { cells: found.length, pairs: pairs.length };
}
