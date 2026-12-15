import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type DbConfig, dbConfigFromEnv, defaultPgliteDir } from '@civic-ledger/core';
import { BUNDLED_DATA, type BundledData } from '../lib/demo';

type Env = Readonly<Record<string, string | undefined>>;

declare global {
  // A bundled-data build's archive path, checked against its manifest once per process.
  var __civicLedgerBundleArchive: string | undefined;
}

/** Archive and manifest names inside apps/web, written by scripts/site/bundle.ts. */
export const BUNDLE_ARCHIVE = 'bundle-db.tar.gz';
export const BUNDLE_MANIFEST = 'bundle-db.json';

interface BundleManifest {
  version: 3;
  /** What the archive holds; must match the build's compiled-in flag. */
  data: BundledData;
  archive: string;
  bytes: number;
  sha256: string;
}

/**
 * Where the bundled database sits. `next start` runs from apps/web; a Vercel function runs
 * from the deployment root with the traced files under their repository paths (apps/web/...).
 */
export function bundleRoot(cwd = process.cwd()): string {
  const candidates = [cwd, join(/* turbopackIgnore: true */ cwd, 'apps', 'web')];
  return (
    candidates.find((dir) => existsSync(join(/* turbopackIgnore: true */ dir, BUNDLE_MANIFEST))) ??
    cwd
  );
}

/**
 * The public demo and snapshot builds ship their database as one gzipped PGlite data-directory
 * archive (`apps/web/bundle-db.tar.gz`) plus a manifest (`bundle-db.json`) with what it holds,
 * its size and sha256, both written by the build script. The server checks the archive against
 * the manifest once per process and then loads it into memory (`createDb`), so nothing is
 * written to the host's read-only or size-limited disk. A build reads only an archive of its
 * own kind: a demo build never serves real records, and a snapshot build never serves the
 * fictional seed. A missing, altered or wrong-kind archive fails the first read clearly.
 */
export function bundleArchive(
  expected: BundledData,
  manifestPath = join(/* turbopackIgnore: true */ bundleRoot(), BUNDLE_MANIFEST),
): string {
  if (globalThis.__civicLedgerBundleArchive) return globalThis.__civicLedgerBundleArchive;
  if (!existsSync(manifestPath)) {
    throw new Error(
      `This is a ${expected} build but its database manifest is missing. Build it with scripts/${expected}/build.ts.`,
    );
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BundleManifest;
  if (manifest.version !== 3) {
    throw new Error(`Unknown bundled database manifest version: ${String(manifest.version)}.`);
  }
  if (manifest.data !== expected) {
    throw new Error(
      `This is a ${expected} build but its bundled database holds ${JSON.stringify(manifest.data)} data.`,
    );
  }
  if (manifest.archive !== BUNDLE_ARCHIVE) {
    throw new Error(
      `Unexpected bundled database archive name: ${JSON.stringify(manifest.archive)}.`,
    );
  }
  const archive = join(/* turbopackIgnore: true */ manifestPath, '..', BUNDLE_ARCHIVE);
  const bytes = existsSync(archive) ? readFileSync(archive) : null;
  if (
    bytes === null ||
    bytes.length !== manifest.bytes ||
    createHash('sha256').update(bytes).digest('hex') !== manifest.sha256
  ) {
    throw new Error(
      `This ${expected} build's database archive is missing or does not match its manifest.`,
    );
  }
  globalThis.__civicLedgerBundleArchive = archive;
  return archive;
}

/**
 * `DATABASE_URL_READONLY` selects Postgres (in development `DATABASE_URL` too). Otherwise
 * PGlite at `PGLITE_DATA_DIR`, defaulting to the repo-root `.pglite/dev` that
 * `pnpm db:seed` fills (the Next server runs from apps/web; both use `defaultPgliteDir`).
 * Throws on a production configuration without a read-only role, unless acknowledged
 * (see packages/db client).
 *
 * A demo or snapshot build reads only its bundled database and refuses any database URL, so
 * a demo-bannered site can never be pointed at real data, or real data at fictional people.
 */
export function webDbConfig(
  env: Env = process.env,
  bundle: BundledData | null = BUNDLED_DATA,
): DbConfig {
  if (bundle !== null) {
    const problem = bundleUrlProblem(env, bundle);
    if (problem !== null) throw new Error(problem);
    return { kind: 'pglite', archive: bundleArchive(bundle) };
  }
  const fromEnv = dbConfigFromEnv(env, { readOnly: true });
  if (fromEnv.kind === 'pg') return fromEnv;
  const dataDir = env.PGLITE_DATA_DIR?.trim();
  return { kind: 'pglite', dataDir: dataDir ? resolve(dataDir) : defaultPgliteDir() };
}

/** A bundled-data build reads only its own bundle: any database URL is refused. */
function bundleUrlProblem(env: Env, bundle: BundledData): string | null {
  for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
    if (env[name]?.trim())
      return bundle === 'demo'
        ? `${name} is set on a demo build. The demo reads only its fictional data.`
        : `${name} is set on a snapshot build. The snapshot reads only its bundled public records.`;
  }
  return null;
}

/**
 * The startup check: null when the server may start, else the reason it must not. On a
 * bundled-data build it checks only the database URLs: the startup check also runs in
 * functions that read no data (the Vercel proxy function has no copy of the bundle), so a
 * missing, altered or wrong-kind bundle is reported by the first read instead
 * (`bundleArchive`).
 */
export function checkWebDbConfig(
  env: Env,
  bundle: BundledData | null = BUNDLED_DATA,
): string | null {
  if (bundle !== null) return bundleUrlProblem(env, bundle);
  try {
    webDbConfig(env, bundle);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
