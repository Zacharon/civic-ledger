/**
 * Public demo build (docs/DEPLOY_VERCEL.md "Demo build"). Loads the fictional dev seed into a
 * PGlite database, packs it as `apps/web/bundle-db.tar.gz` with a manifest that says `demo`,
 * then runs `next build` with `NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1`. That flag is compiled into the
 * build: every page shows the demo-data banner, and the server reads only a demo archive,
 * never a database URL. Never point it at real data.
 */
import { createDb } from '@civic-ledger/db';
import { runMigrations } from '@civic-ledger/db/migrate';
import { seedDevData } from '@civic-ledger/db/seed';
import { buildDir, clearBundle, nextBuild, refuseDatabaseUrls, writeBundle } from '../site/bundle';

refuseDatabaseUrls('demo');
clearBundle();
const handle = createDb({ kind: 'pglite', dataDir: buildDir });
try {
  await runMigrations(handle);
  const { counts } = await seedDevData(handle.db);
  console.log('Fictional demo data loaded.');
  console.table(counts);
} finally {
  await handle.close();
}
await writeBundle('demo', async (query) => {
  const [row] = await query('select count(*)::int as n from person');
  if (!row || Number(row.n) === 0) throw new Error('The demo bundle has no people.');
});
nextBuild({ NEXT_PUBLIC_CIVIC_LEDGER_DEMO: '1', NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT: '' });
