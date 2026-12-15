/**
 * Shared steps of the public bundled-data builds (`scripts/demo/build.ts`,
 * `scripts/snapshot/build.ts`): refuse database URLs, pack the loaded PGlite database into one
 * gzipped archive inside the web app with a manifest, and run `next build` with the build's
 * compiled-in flags. The server side is apps/web/src/server/db-config.ts (`bundleArchive`),
 * which checks the archive against the manifest and loads it into memory.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDb } from '@civic-ledger/db';

export type BundledData = 'demo' | 'snapshot';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const webDir = join(root, 'apps', 'web');
/** Where a build loads its data before packing it (gitignored, outside the traced app). */
export const buildDir = join(root, '.pglite', 'bundle-build');
const compactDir = join(root, '.pglite', 'bundle-compact');
/** Keep in step with BUNDLE_ARCHIVE / BUNDLE_MANIFEST in apps/web/src/server/db-config.ts. */
export const archivePath = join(webDir, 'bundle-db.tar.gz');
export const manifestPath = join(webDir, 'bundle-db.json');

export interface BundleManifest {
  version: 3;
  /** What the archive holds; the server reads it only on a build of the same kind. */
  data: BundledData;
  /** Archive file name next to the manifest, its size and sha256. */
  archive: string;
  bytes: number;
  sha256: string;
}

/** A bundled-data build reads only its own database, so a database URL is a mistake. */
export function refuseDatabaseUrls(label: string, env: NodeJS.ProcessEnv = process.env): void {
  for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
    if (env[name]?.trim()) {
      console.error(`Refusing the ${label} build: ${name} is set. It reads only its bundled data.`);
      process.exit(1);
    }
  }
}

/** Removes earlier build output, so a failed build never leaves a stale archive behind. */
export function clearBundle(): void {
  for (const path of [buildDir, compactDir, archivePath, manifestPath])
    rmSync(path, { recursive: true, force: true });
}

const dirBytes = (dir: string): number =>
  readdirSync(dir, { withFileTypes: true }).reduce(
    (sum, entry) =>
      sum +
      (entry.isDirectory()
        ? dirBytes(join(dir, entry.name))
        : statSync(join(dir, entry.name)).size),
    0,
  );
const mib = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MiB`;

/** A WAL segment file name: 24 hex digits. */
const WAL_SEGMENT = /[\\/]pg_wal[\\/]([0-9A-F]{24})$/;

/**
 * Packs the closed database at `buildDir` into the archive and writes the manifest. PGlite keeps
 * every WAL segment it ever wrote (a full real load leaves about 800 MiB), and none before the
 * last checkpoint is needed once the database was shut down cleanly. So the directory is first
 * copied with only the segments from the checkpoint's redo segment to the current one, that
 * copy is opened and checked with `verify`, and only then dumped (gzip) as the archive.
 */
export async function writeBundle(
  data: BundledData,
  verify: (query: (sql: string) => Promise<Record<string, unknown>[]>) => Promise<void>,
): Promise<void> {
  let handle = createDb({ kind: 'pglite', dataDir: buildDir });
  if (handle.kind !== 'pglite') throw new Error('unreachable');
  const wal = (
    await handle.client.query<{ redo: string; current: string }>(
      'select redo_wal_file as redo, pg_walfile_name(pg_current_wal_lsn()) as current from pg_control_checkpoint()',
    )
  ).rows[0];
  await handle.close();
  if (!wal) throw new Error('No checkpoint information in the bundle database.');
  cpSync(buildDir, compactDir, {
    recursive: true,
    filter: (path) => {
      const segment = WAL_SEGMENT.exec(path)?.[1];
      return segment === undefined || (segment >= wal.redo && segment <= wal.current);
    },
  });
  console.log(
    `Compacted the database from ${mib(dirBytes(buildDir))} to ${mib(dirBytes(compactDir))}.`,
  );

  handle = createDb({ kind: 'pglite', dataDir: compactDir });
  if (handle.kind !== 'pglite') throw new Error('unreachable');
  try {
    const client = handle.client;
    await verify(async (sql) => (await client.query<Record<string, unknown>>(sql)).rows);
    const archive = await client.dumpDataDir('gzip');
    writeFileSync(archivePath, Buffer.from(await archive.arrayBuffer()));
  } finally {
    await handle.close();
  }
  const bytes = readFileSync(archivePath);
  const manifest: BundleManifest = {
    version: 3,
    data,
    archive: 'bundle-db.tar.gz',
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  rmSync(compactDir, { recursive: true, force: true });
  console.log(`Bundle (${data}): apps/web/bundle-db.tar.gz, ${mib(manifest.bytes)}.`);
}

/** Runs `next build` in apps/web with the given compiled-in variables; exits with its status. */
export function nextBuild(env: Record<string, string>): never {
  const next = createRequire(join(webDir, 'package.json')).resolve('next/dist/bin/next');
  const build = spawnSync(process.execPath, [next, 'build'], {
    cwd: webDir,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
  process.exit(build.status ?? 1);
}
