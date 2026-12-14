import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkWebDbConfig, demoDataDir, webDbConfig } from '../src/server/db-config';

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

  function bundledDemoDb(): string {
    const source = mkdtempSync(join(tmpdir(), 'civic-demo-src-'));
    made.push(source);
    writeFileSync(join(source, 'PG_VERSION'), '17\n');
    mkdirSync(join(source, 'base'));
    writeFileSync(join(source, 'base', 'page'), 'x');
    return source;
  }

  it('refuses any database URL, so a bannered site never serves real data', () => {
    for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
      const problem = checkWebDbConfig({ NODE_ENV: 'production', [name]: READ_URL }, true);
      expect(problem).toMatch(`${name} is set on a demo build`);
      expect(problem).not.toContain('web-secret');
    }
  });

  it('opens a writable per-process copy of the bundled directory, made once', () => {
    const source = bundledDemoDb();
    const copy = demoDataDir(source);
    made.push(copy);
    expect(copy).not.toBe(source);
    expect(existsSync(join(copy, 'base', 'page'))).toBe(true);
    expect(existsSync(`${copy}.staging`)).toBe(false);
    expect(demoDataDir(source)).toBe(copy);
    expect(webDbConfig({ NODE_ENV: 'production' }, true)).toEqual({
      kind: 'pglite',
      dataDir: copy,
    });
  });

  it('fails clearly when the bundled directory is missing', () => {
    expect(() => demoDataDir(join(tmpdir(), 'civic-demo-missing'))).toThrow(
      /demo build but its database directory is missing/,
    );
  });
});
