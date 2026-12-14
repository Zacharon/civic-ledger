import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { type DbConfig, dbConfigFromEnv, defaultPgliteDir } from '@civic-ledger/core';
import { DEMO_BUILD } from '../lib/demo';

type Env = Readonly<Record<string, string | undefined>>;

declare global {
  // The demo build's writable copy of its bundled database, made once per server process.
  var __civicLedgerDemoDir: string | undefined;
}

interface DemoManifest {
  version: 1;
  dirs: string[];
  files: [path: string, size: number][];
}

/**
 * Where the bundled demo database sits. `next start` runs from apps/web; a Vercel function runs
 * from the deployment root with the traced files under their repository paths (apps/web/...).
 */
export function demoBundleRoot(cwd = process.cwd()): string {
  const candidates = [cwd, join(/* turbopackIgnore: true */ cwd, 'apps', 'web')];
  return (
    candidates.find((dir) =>
      existsSync(join(/* turbopackIgnore: true */ dir, 'demo-db.manifest.json')),
    ) ?? cwd
  );
}

/**
 * The public demo build ships the fictional seed as a PGlite directory (`apps/web/demo-db`)
 * plus a manifest of its directories and files (`demo-db.manifest.json`), both written by
 * `scripts/demo/build.ts`. Hosts such as Vercel mount the bundle read-only and their file
 * tracing keeps files, not directories, so each process rebuilds its own copy under the OS
 * temp directory from the manifest: every directory (Postgres needs the empty ones), every
 * file checked against its recorded size, empty files recreated. The copy is staged and
 * renamed, so a half-written directory is never opened; anything missing fails clearly.
 */
export function demoDataDir(
  source = join(/* turbopackIgnore: true */ demoBundleRoot(), 'demo-db'),
  manifestPath = join(/* turbopackIgnore: true */ demoBundleRoot(), 'demo-db.manifest.json'),
): string {
  if (globalThis.__civicLedgerDemoDir) return globalThis.__civicLedgerDemoDir;
  if (!existsSync(manifestPath)) {
    throw new Error(
      'This is a demo build but its database manifest is missing. Build it with scripts/demo/build.ts.',
    );
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as DemoManifest;
  if (manifest.version !== 1) {
    throw new Error(`Unknown demo database manifest version: ${String(manifest.version)}.`);
  }
  const target = join(tmpdir(), `civic-ledger-demo-db-${process.pid}`);
  const staging = `${target}.staging`;
  rmSync(staging, { recursive: true, force: true });
  rmSync(target, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  for (const dir of manifest.dirs) mkdirSync(join(staging, dir), { recursive: true });
  for (const [file, size] of manifest.files) {
    const from = join(source, file);
    if (existsSync(from) && statSync(from).size === size) copyFileSync(from, join(staging, file));
    else if (size === 0) writeFileSync(join(staging, file), '');
    else
      throw new Error(`This demo build's database is incomplete: ${file} is missing or truncated.`);
  }
  renameSync(staging, target);
  globalThis.__civicLedgerDemoDir = target;
  return target;
}

/**
 * `DATABASE_URL_READONLY` selects Postgres (in development `DATABASE_URL` too). Otherwise
 * PGlite at `PGLITE_DATA_DIR`, defaulting to the repo-root `.pglite/dev` that
 * `pnpm db:seed` fills (the Next server runs from apps/web; both use `defaultPgliteDir`).
 * Throws on a production configuration without a read-only role, unless acknowledged
 * (see packages/db client).
 *
 * The demo build reads only its bundled fictional database and refuses any database URL, so
 * a demo-bannered site can never be pointed at real data, or real data at fictional people.
 */
export function webDbConfig(env: Env = process.env, demo: boolean = DEMO_BUILD): DbConfig {
  if (demo) {
    const problem = demoUrlProblem(env);
    if (problem !== null) throw new Error(problem);
    return { kind: 'pglite', dataDir: demoDataDir() };
  }
  const fromEnv = dbConfigFromEnv(env, { readOnly: true });
  if (fromEnv.kind === 'pg') return fromEnv;
  const dataDir = env.PGLITE_DATA_DIR?.trim();
  return { kind: 'pglite', dataDir: dataDir ? resolve(dataDir) : defaultPgliteDir() };
}

/** A demo build reads only its bundled fictional data: any database URL is refused. */
function demoUrlProblem(env: Env): string | null {
  for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
    if (env[name]?.trim())
      return `${name} is set on a demo build. The demo reads only its fictional data.`;
  }
  return null;
}

/**
 * The startup check: null when the server may start, else the reason it must not. On a demo
 * build it checks only the database URLs: the startup check also runs in functions that read
 * no data (the Vercel proxy function has no copy of the bundle), so a missing or truncated
 * bundle is reported by the first read instead (`demoDataDir`).
 */
export function checkWebDbConfig(env: Env, demo: boolean = DEMO_BUILD): string | null {
  if (demo) return demoUrlProblem(env);
  try {
    webDbConfig(env, demo);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
