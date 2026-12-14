import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkWebDbConfig,
  demoBundleRoot,
  demoDataDir,
  webDbConfig,
} from '../src/server/db-config';

const OWNER_URL = 'postgres://owner:owner-secret@db.example/civic';
const READ_URL = 'postgres://civic_web:web-secret@db.example/civic';

/** The check `instrumentation.ts` runs before the production server accepts traffic. */
describe('web database configuration at startup', () => {
  it('refuses a production server without a read-only role', () => {
    const problem = checkWebDbConfig({ NODE_ENV: 'production', DATABASE_URL: OWNER_URL });
    expect(problem).toMatch(/DATABASE_URL_READONLY is not set/);
    expect(problem).not.toContain('owner-secret');
    expect(checkWebDbConfig({ NODE_ENV: 'production', PGLITE_DATA_DIR: 'x' })).toMatch(
      /DB_ALLOW_OWNER_CREDENTIALS=1/,
    );
  });

  it('starts on the read-only role, and reads with it', () => {
    const env = {
      NODE_ENV: 'production',
      DATABASE_URL: OWNER_URL,
      DATABASE_URL_READONLY: READ_URL,
    };
    expect(checkWebDbConfig(env)).toBeNull();
    expect(webDbConfig(env)).toMatchObject({ kind: 'pg', url: READ_URL });
  });

  it('starts on PGlite in production only when acknowledged; development is unchanged', () => {
    const ack = { NODE_ENV: 'production', DB_ALLOW_OWNER_CREDENTIALS: '1', PGLITE_DATA_DIR: 'db' };
    expect(checkWebDbConfig(ack)).toBeNull();
    expect(webDbConfig(ack)).toEqual({ kind: 'pglite', dataDir: resolve('db') });
    expect(checkWebDbConfig({ NODE_ENV: 'development', DATABASE_URL: OWNER_URL })).toBeNull();
    expect(webDbConfig({ DATABASE_URL: OWNER_URL })).toMatchObject({ url: OWNER_URL });
  });
});

/** The public demo build (scripts/demo/build.ts) reads only its bundled fictional database. */
describe('demo build database', () => {
  const made: string[] = [];
  afterEach(() => {
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
    globalThis.__civicLedgerDemoDir = undefined;
  });

  /** A bundled directory as file tracing leaves it: empty directories and files dropped. */
  function bundledDemoDb(files: [string, number][] = [['base/page', 1]]): {
    source: string;
    manifest: string;
  } {
    const source = mkdtempSync(join(tmpdir(), 'civic-demo-src-'));
    made.push(source);
    mkdirSync(join(source, 'base'));
    writeFileSync(join(source, 'PG_VERSION'), '17\n');
    writeFileSync(join(source, 'base', 'page'), 'x');
    const manifest = join(source, 'manifest.json');
    writeFileSync(
      manifest,
      JSON.stringify({
        version: 1,
        dirs: ['base', 'pg_tblspc', 'pg_logical', 'pg_logical/snapshots'],
        files: [['PG_VERSION', 3], ['base/empty', 0], ...files],
      }),
    );
    return { source, manifest };
  }

  it('refuses any database URL, so a bannered site never serves real data', () => {
    for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
      const problem = checkWebDbConfig({ NODE_ENV: 'production', [name]: READ_URL }, true);
      expect(problem).toMatch(`${name} is set on a demo build`);
      expect(problem).not.toContain('web-secret');
    }
  });

  it('lets a function without the bundle start; the first read reports a missing bundle', () => {
    const cwd = process.cwd();
    const empty = mkdtempSync(join(tmpdir(), 'civic-demo-proxy-'));
    made.push(empty);
    process.chdir(empty);
    try {
      expect(checkWebDbConfig({ NODE_ENV: 'production' }, true)).toBeNull();
      expect(() => webDbConfig({ NODE_ENV: 'production' }, true)).toThrow(
        'database manifest is missing',
      );
    } finally {
      process.chdir(cwd);
    }
  });

  it('rebuilds a writable per-process copy from the manifest, once', () => {
    const { source, manifest } = bundledDemoDb();
    const copy = demoDataDir(source, manifest);
    made.push(copy);
    expect(copy).not.toBe(source);
    expect(readFileSync(join(copy, 'base', 'page'), 'utf8')).toBe('x');
    expect(existsSync(join(copy, 'pg_tblspc'))).toBe(true);
    expect(existsSync(join(copy, 'pg_logical', 'snapshots'))).toBe(true);
    expect(readFileSync(join(copy, 'base', 'empty'), 'utf8')).toBe('');
    expect(existsSync(`${copy}.staging`)).toBe(false);
    expect(demoDataDir(source, manifest)).toBe(copy);
    expect(webDbConfig({ NODE_ENV: 'production' }, true)).toEqual({
      kind: 'pglite',
      dataDir: copy,
    });
  });

  it('finds the bundle from apps/web (next start) and from the repository root (Vercel)', () => {
    const root = mkdtempSync(join(tmpdir(), 'civic-demo-root-'));
    made.push(root);
    const web = join(root, 'apps', 'web');
    mkdirSync(web, { recursive: true });
    writeFileSync(join(web, 'demo-db.manifest.json'), '{}');
    expect(demoBundleRoot(web)).toBe(web);
    expect(demoBundleRoot(root)).toBe(web);
    const empty = mkdtempSync(join(tmpdir(), 'civic-demo-none-'));
    made.push(empty);
    expect(demoBundleRoot(empty)).toBe(empty);
  });

  it('fails clearly when the bundle is missing or incomplete', () => {
    expect(() =>
      demoDataDir(join(tmpdir(), 'civic-demo-missing'), join(tmpdir(), 'nope.json')),
    ).toThrow(/demo build but its database manifest is missing/);
    const lost = bundledDemoDb([['base/lost', 8]]);
    expect(() => demoDataDir(lost.source, lost.manifest)).toThrow(
      /base\/lost is missing or truncated/,
    );
    const short = bundledDemoDb([['base/page', 5]]);
    expect(() => demoDataDir(short.source, short.manifest)).toThrow(
      /base\/page is missing or truncated/,
    );
  });
});
