/**
 * Public demo build (README "Live demo", docs/DEPLOY_VERCEL.md). Loads the fictional dev seed
 * into a PGlite directory inside the web app (`apps/web/demo-db`), then runs `next build` with
 * `NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1`. That flag is compiled into the build: every page shows
 * the demo-data banner, and the server reads only a copy of this directory, never a
 * database URL. Used as the Vercel build command; never point it at real data.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb } from '@civic-ledger/db';
import { runMigrations } from '@civic-ledger/db/migrate';
import { seedDevData } from '@civic-ledger/db/seed';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const webDir = join(root, 'apps', 'web');
const dataDir = join(webDir, 'demo-db');
const manifestPath = join(webDir, 'demo-db.manifest.json');

for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
  if (process.env[name]?.trim()) {
    console.error(`Refusing the demo build: ${name} is set. The demo reads only fictional data.`);
    process.exit(1);
  }
}

rmSync(dataDir, { recursive: true, force: true });
rmSync(manifestPath, { force: true });
const handle = createDb({ kind: 'pglite', dataDir });
try {
  await runMigrations(handle);
  const { counts } = await seedDevData(handle.db);
  console.log('Fictional demo data loaded into apps/web/demo-db.');
  console.table(counts);
} finally {
  await handle.close();
}

/**
 * Deployment file tracing copies files, not directories, and may drop empty ones, but
 * Postgres needs its empty directories (pg_tblspc, pg_notify, ...) and empty relation files.
 * The manifest lists every directory and file so the server can rebuild and check the copy
 * (apps/web/src/server/db-config.ts).
 */
const dirs: string[] = [];
const files: [string, number][] = [];
const walk = (rel: string) => {
  for (const entry of readdirSync(join(dataDir, rel), { withFileTypes: true })) {
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      dirs.push(path);
      walk(path);
    } else files.push([path, statSync(join(dataDir, path)).size]);
  }
};
walk('');
writeFileSync(manifestPath, `${JSON.stringify({ version: 1, dirs, files })}\n`);
console.log(`Manifest: ${dirs.length} directories, ${files.length} files.`);

const next = createRequire(join(webDir, 'package.json')).resolve('next/dist/bin/next');
const build = spawnSync(process.execPath, [next, 'build'], {
  cwd: webDir,
  stdio: 'inherit',
  env: { ...process.env, NEXT_PUBLIC_CIVIC_LEDGER_DEMO: '1' },
});
process.exit(build.status ?? 1);
