/**
 * Public snapshot build (docs/DEPLOY_VERCEL.md "Snapshot build"). Runs the full ingest
 * (`pnpm ingest all`: Congress legislators, Voteview, FEC bulk, GovInfo BILLSTATUS, curated
 * YAML, Census boundaries, member portraits) from the official public sources into a fresh
 * PGlite database, checks that every source loaded and that the core tables are not
 * implausibly small, keeps the standard 225x275 portraits only, compacts and packs the database
 * as `apps/web/bundle-db.tar.gz` with a manifest that says `snapshot`, then runs `next build`
 * with `NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT=1` and the load time compiled in. The server loads
 * the archive into memory and never reads a database URL; the build holds no credentials,
 * because every source is public and needs no key.
 *
 * Any failed source, or a table under its floor, fails the build, so the host keeps serving
 * the previous deployment rather than a partial one.
 */
import { spawnSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createDb } from '@civic-ledger/db';
import {
  buildDir,
  clearBundle,
  nextBuild,
  refuseDatabaseUrls,
  root,
  writeBundle,
} from '../site/bundle';
import { checkSnapshot, SNAPSHOT_FLOORS } from './floors';

refuseDatabaseUrls('snapshot');
clearBundle();

// The ingest defaults to the congress and FEC cycle of the current calendar year. Around a
// changeover (the 120th Congress opens 2027-01-03) the host can pin either one, for example
// SNAPSHOT_CONGRESS=119, until the new congress has votes and bills to show.
const scope: string[] = [];
for (const [name, flag] of [
  ['SNAPSHOT_CONGRESS', '--congress'],
  ['SNAPSHOT_CYCLE', '--cycle'],
] as const) {
  const value = process.env[name]?.trim();
  if (!value) continue;
  if (!/^\d+$/.test(value)) {
    console.error(`Refusing the snapshot build: ${name} must be a whole number, got "${value}".`);
    process.exit(1);
  }
  scope.push(flag, value);
}

// `--from-db <dir>` packs a copy of a database an operator already loaded with
// `pnpm ingest all` (for a local check) instead of running the ingest; the same checks apply.
const fromAt = process.argv.indexOf('--from-db');
const fromDb = fromAt === -1 ? undefined : process.argv[fromAt + 1];
if (fromAt !== -1 && !fromDb) {
  console.error('Refusing the snapshot build: --from-db needs a directory.');
  process.exit(2);
}
if (fromDb) {
  cpSync(resolve(fromDb), buildDir, { recursive: true });
  console.log(`Packing a copy of ${fromDb}; no ingest runs.`);
} else {
  const tsx = createRequire(join(root, 'package.json')).resolve('tsx/cli');
  const ingest = spawnSync(
    process.execPath,
    [tsx, 'packages/ingest/src/cli.ts', 'all', '--db', buildDir, '--migrate', ...scope],
    { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] },
  );
  if (ingest.status !== 0) {
    console.error(`Refusing the snapshot build: the ingest exited with ${String(ingest.status)}.`);
    process.exit(1);
  }
}

// The banner's "last loaded" date: when the newest ingest finished, which with `--from-db` is
// earlier than this build.
let loadedAt = new Date().toISOString();
const handle = createDb({ kind: 'pglite', dataDir: buildDir });
if (handle.kind !== 'pglite') throw new Error('The snapshot bundle is a PGlite database.');
try {
  const counts = await countTables((sql) => handle.client.query(sql).then((r) => r.rows));
  const runs = await handle.client.query<{ source: string; status: string }>(
    'select distinct on (source_id) source_id as source, status from ingest_run order by source_id, id desc',
  );
  console.table(counts);
  const [latest] = (
    await handle.client.query<{ at: Date | null }>('select max(finished_at) as at from ingest_run')
  ).rows;
  if (latest?.at) loadedAt = new Date(latest.at).toISOString();
  const problems = checkSnapshot(counts, runs.rows);
  if (problems.length > 0) {
    console.error(`Refusing the snapshot build:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  // The archive is loaded into memory on every cold start. The 450x550 portraits are about
  // 80 MiB of the 106 MiB of portraits; pages fall back to the 225x275 file without them.
  await handle.client.exec(`delete from person_portrait where variant = '450x550'`);
  await handle.client.exec('VACUUM FULL');
  // PGlite has no autovacuum, so without this the planner has no statistics and a member
  // profile takes tens of seconds instead of about one.
  await handle.client.exec('ANALYZE');
  await handle.client.exec('CHECKPOINT');
} finally {
  await handle.close();
}

// `--static`: pages built to be saved as files by scripts/static/build.ts.
if (process.argv.includes('--static')) process.env.NEXT_PUBLIC_CIVIC_LEDGER_STATIC = '1';
await writeBundle('snapshot', async (query) => {
  const problems = checkSnapshot(await countTables(query), [], SNAPSHOT_FLOORS, false);
  if (problems.length > 0) throw new Error(`The packed snapshot lost rows: ${problems.join('; ')}`);
});
nextBuild({
  NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT: '1',
  NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT_AT: loadedAt,
  NEXT_PUBLIC_CIVIC_LEDGER_DEMO: '',
});

async function countTables(
  query: (sql: string) => Promise<Record<string, unknown>[]>,
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of Object.keys(SNAPSHOT_FLOORS)) {
    const [row] = await query(`select count(*)::int as n from ${table}`);
    counts[table] = Number(row?.n ?? 0);
  }
  return counts;
}
