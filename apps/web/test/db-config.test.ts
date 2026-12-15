import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createDb } from '@civic-ledger/db';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BUNDLE_ARCHIVE,
  BUNDLE_MANIFEST,
  bundleArchive,
  bundleRoot,
  checkWebDbConfig,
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

/**
 * The public demo and snapshot builds (scripts/site/bundle.ts) read only their bundled archive,
 * loaded into memory, and only one of their own kind.
 */
// Building and loading a real PGlite archive takes over 30 s on a slower machine while the
// rest of the suite runs in parallel, so these tests get more room than the default.
describe('bundled-data build database', { timeout: 120_000 }, () => {
  const made: string[] = [];
  afterEach(() => {
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
    globalThis.__civicLedgerBundleArchive = undefined;
  });

  // Dumping a PGlite data directory takes seconds on slower machines, and the tamper cases
  // change only the manifest, so each kind's archive is built once and its bytes reused.
  const archives = new Map<'demo' | 'snapshot', Promise<Buffer>>();
  async function archiveBytes(data: 'demo' | 'snapshot'): Promise<Buffer> {
    const handle = createDb({ kind: 'pglite' });
    if (handle.kind !== 'pglite') throw new Error('unreachable');
    try {
      await handle.client.exec(
        `create table person (name text); insert into person values ('${data}')`,
      );
      return Buffer.from(await (await handle.client.dumpDataDir('gzip')).arrayBuffer());
    } finally {
      await handle.close();
    }
  }

  /** An archive and manifest as the build writes them: a real gzipped PGlite data directory. */
  async function bundle(
    data: 'demo' | 'snapshot' = 'demo',
    tamper: (manifest: Record<string, unknown>) => void = () => {},
  ): Promise<string> {
    const dir = mkdtempSync(join(tmpdir(), 'civic-bundle-'));
    made.push(dir);
    let built = archives.get(data);
    if (!built) {
      built = archiveBytes(data);
      archives.set(data, built);
    }
    const bytes = await built;
    writeFileSync(join(dir, BUNDLE_ARCHIVE), bytes);
    const manifest: Record<string, unknown> = {
      version: 3,
      data,
      archive: BUNDLE_ARCHIVE,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
    tamper(manifest);
    writeFileSync(join(dir, BUNDLE_MANIFEST), JSON.stringify(manifest));
    return join(dir, BUNDLE_MANIFEST);
  }

  it('refuses any database URL, so a bannered site never serves real data', () => {
    for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
      const problem = checkWebDbConfig({ NODE_ENV: 'production', [name]: READ_URL }, 'demo');
      expect(problem).toMatch(`${name} is set on a demo build`);
      expect(problem).not.toContain('web-secret');
    }
  });

  it('refuses any database URL on a snapshot build too', () => {
    for (const name of ['DATABASE_URL', 'DATABASE_URL_READONLY']) {
      const problem = checkWebDbConfig({ NODE_ENV: 'production', [name]: READ_URL }, 'snapshot');
      expect(problem).toMatch(`${name} is set on a snapshot build`);
      expect(problem).not.toContain('web-secret');
      expect(() => webDbConfig({ [name]: READ_URL }, 'snapshot')).toThrow('snapshot build');
    }
  });

  it('lets a function without the bundle start; the first read reports a missing bundle', () => {
    const cwd = process.cwd();
    const empty = mkdtempSync(join(tmpdir(), 'civic-bundle-proxy-'));
    made.push(empty);
    process.chdir(empty);
    try {
      expect(checkWebDbConfig({ NODE_ENV: 'production' }, 'demo')).toBeNull();
      expect(() => webDbConfig({ NODE_ENV: 'production' }, 'snapshot')).toThrow(
        'This is a snapshot build but its database manifest is missing',
      );
    } finally {
      process.chdir(cwd);
    }
  });

  it('checks the archive once and loads it into memory', async () => {
    const manifest = await bundle('snapshot');
    const archive = bundleArchive('snapshot', manifest);
    expect(archive).toBe(join(manifest, '..', BUNDLE_ARCHIVE));
    expect(bundleArchive('snapshot', join(tmpdir(), 'never-read.json'))).toBe(archive);
    expect(webDbConfig({ NODE_ENV: 'production' }, 'snapshot')).toEqual({
      kind: 'pglite',
      archive,
    });
    const handle = createDb({ kind: 'pglite', archive });
    try {
      if (handle.kind !== 'pglite') throw new Error('unreachable');
      expect((await handle.client.query('select name from person')).rows).toEqual([
        { name: 'snapshot' },
      ]);
    } finally {
      await handle.close();
    }
  });

  it('reads only a bundle of its own kind: never real records in a demo, never the seed in a snapshot', async () => {
    const real = await bundle('snapshot');
    expect(() => bundleArchive('demo', real)).toThrow(
      'This is a demo build but its bundled database holds "snapshot" data.',
    );
    const fictional = await bundle('demo');
    expect(() => bundleArchive('snapshot', fictional)).toThrow(
      'This is a snapshot build but its bundled database holds "demo" data.',
    );
  });

  it('refuses an archive that does not match its manifest', async () => {
    const altered = await bundle('demo', (m) => {
      m.sha256 = '0'.repeat(64);
    });
    expect(() => bundleArchive('demo', altered)).toThrow('does not match its manifest');
    const short = await bundle('demo', (m) => {
      m.bytes = Number(m.bytes) + 1;
    });
    expect(() => bundleArchive('demo', short)).toThrow('does not match its manifest');
    const oldFormat = await bundle('demo', (m) => {
      m.version = 2;
    });
    expect(() => bundleArchive('demo', oldFormat)).toThrow('manifest version: 2');
  });

  it('finds the bundle from apps/web (next start) and from the repository root (Vercel)', () => {
    const root = mkdtempSync(join(tmpdir(), 'civic-bundle-root-'));
    made.push(root);
    const web = join(root, 'apps', 'web');
    mkdirSync(web, { recursive: true });
    writeFileSync(join(web, BUNDLE_MANIFEST), '{}');
    expect(bundleRoot(web)).toBe(web);
    expect(bundleRoot(root)).toBe(web);
    const empty = mkdtempSync(join(tmpdir(), 'civic-bundle-none-'));
    made.push(empty);
    expect(bundleRoot(empty)).toBe(empty);
  });
});
