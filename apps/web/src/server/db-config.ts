import { cpSync, existsSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { type DbConfig, dbConfigFromEnv, defaultPgliteDir } from '@civic-ledger/core';
import { DEMO_BUILD } from '../lib/demo';

type Env = Readonly<Record<string, string | undefined>>;

declare global {
  // The demo build's writable copy of its bundled database, made once per server process.
  var __civicLedgerDemoDir: string | undefined;
}

/**
 * The public demo build ships the fictional seed as a PGlite directory (`apps/web/demo-db`,
 * written by `scripts/demo/build.ts`). Hosts such as Vercel mount the bundle read-only, so each
 * process opens its own copy under the OS temp directory. The copy is staged and renamed, so a
 * half-written directory is never opened.
 */
export function demoDataDir(source = join(process.cwd(), 'demo-db')): string {
  if (globalThis.__civicLedgerDemoDir) return globalThis.__civicLedgerDemoDir;
  if (!existsSync(join(source, 'PG_VERSION'))) {
    throw new Error(
      'This is a demo build but its database directory is missing. Build it with scripts/demo/build.ts.',
    );
  }
  const target = join(tmpdir(), `civic-ledger-demo-db-${process.pid}`);
  const staging = `${target}.staging`;
  rmSync(staging, { recursive: true, force: true });
  rmSync(target, { recursive: true, force: true });
  cpSync(source, staging, { recursive: true });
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
    for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
      if (env[name]?.trim()) {
        throw new Error(`${name} is set on a demo build. The demo reads only its fictional data.`);
      }
    }
    return { kind: 'pglite', dataDir: demoDataDir() };
  }
  const fromEnv = dbConfigFromEnv(env, { readOnly: true });
  if (fromEnv.kind === 'pg') return fromEnv;
  const dataDir = env.PGLITE_DATA_DIR?.trim();
  return { kind: 'pglite', dataDir: dataDir ? resolve(dataDir) : defaultPgliteDir() };
}

/** The startup check: null when the server may start, else the reason it must not. */
export function checkWebDbConfig(env: Env, demo: boolean = DEMO_BUILD): string | null {
  try {
    webDbConfig(env, demo);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
