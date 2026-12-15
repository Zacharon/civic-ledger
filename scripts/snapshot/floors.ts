/**
 * What a snapshot must hold before it is published (scripts/snapshot/build.ts). A fresh
 * database has no earlier load for the ingest shrink guard to compare with, so a truncated
 * upstream file could otherwise publish a near-empty table. The floors sit well under the
 * counts of a normal load (measured 2026-12-14, docs/DEPLOY_VERCEL.md) and only catch a
 * load that is obviously broken.
 */
export const SNAPSHOT_FLOORS: Readonly<Record<string, number>> = {
  // 12,771 people and 45,568 terms: every member of Congress since 1789.
  person: 10_000,
  term: 40_000,
  // 1,680 roll calls and 405,604 positions late in the 119th Congress. A new congress starts
  // with none, so these only require that some votes loaded.
  rollcall: 1,
  vote_position: 100,
  // 20,648 bills (119th); 9,010 FEC candidates (2026 cycle; a new cycle starts much smaller).
  bill: 1,
  candidate: 100,
  // 483 Census shapes; 539 people with portraits (1,078 files, 539 after the 450x550 trim).
  district_map: 400,
  person_portrait: 400,
};

/** Every source `pnpm ingest all` runs; each must have succeeded in this build. */
export const SNAPSHOT_SOURCES = [
  'congress-legislators',
  'voteview',
  'fec-bulk',
  'govinfo-billstatus',
  'curated',
  'census-boundaries',
  'member-photos',
] as const;

/** The reasons a snapshot must not be published; empty when it may. */
export function checkSnapshot(
  counts: Readonly<Record<string, number>>,
  latestRuns: readonly { source: string; status: string }[],
  floors: Readonly<Record<string, number>> = SNAPSHOT_FLOORS,
  checkRuns = true,
): string[] {
  const problems: string[] = [];
  const status = new Map(latestRuns.map((run) => [run.source, run.status]));
  for (const source of checkRuns ? SNAPSHOT_SOURCES : []) {
    const latest = status.get(source);
    if (latest !== 'succeeded') problems.push(`${source}: latest run is ${latest ?? 'missing'}`);
  }
  for (const [table, floor] of Object.entries(floors)) {
    const count = counts[table];
    if (count === undefined) problems.push(`${table}: not counted`);
    else if (count < floor) problems.push(`${table}: ${count} rows, fewer than ${floor}`);
  }
  return problems;
}
