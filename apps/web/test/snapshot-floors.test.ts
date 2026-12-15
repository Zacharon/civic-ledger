import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSnapshot, SNAPSHOT_FLOORS, SNAPSHOT_SOURCES } from '../../../scripts/snapshot/floors';

const allSucceeded = SNAPSHOT_SOURCES.map((source) => ({ source, status: 'succeeded' }));
const atFloor = { ...SNAPSHOT_FLOORS };

/** The publish gate of the snapshot build (scripts/snapshot/build.ts). */
describe('snapshot publish gate', () => {
  it('passes a load where every source succeeded and every table is at its floor', () => {
    expect(checkSnapshot(atFloor, allSucceeded)).toEqual([]);
  });

  it('refuses a load with a failed or missing source', () => {
    const runs = allSucceeded
      .filter((run) => run.source !== 'member-photos')
      .map((run) => (run.source === 'fec-bulk' ? { ...run, status: 'failed' } : run));
    expect(checkSnapshot(atFloor, runs)).toEqual([
      'fec-bulk: latest run is failed',
      'member-photos: latest run is missing',
    ]);
  });

  it('refuses a table under its floor or not counted', () => {
    const { term: _term, ...withoutTerm } = atFloor;
    const problems = checkSnapshot({ ...withoutTerm, person: 12 }, allSucceeded);
    expect(problems).toContain(`person: 12 rows, fewer than ${SNAPSHOT_FLOORS.person}`);
    expect(problems).toContain('term: not counted');
  });
});

/** The production deployment builds the snapshot and ships its archive (docs/DEPLOY_VERCEL.md). */
describe('public site wiring', () => {
  const web = join(import.meta.dirname, '..');
  it('builds the snapshot on Vercel and traces the archive and manifest into the functions', () => {
    const vercel = JSON.parse(readFileSync(join(web, 'vercel.json'), 'utf8')) as {
      buildCommand: string;
    };
    expect(vercel.buildCommand).toBe('pnpm --workspace-root run snapshot:build');
    const nextConfig = readFileSync(join(web, 'next.config.ts'), 'utf8');
    expect(nextConfig).toContain("'./bundle-db.tar.gz', './bundle-db.json'");
  });
});
