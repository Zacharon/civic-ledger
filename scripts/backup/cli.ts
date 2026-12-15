import { createHash, randomBytes } from 'node:crypto';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import pg from 'pg';
import {
  checkKey,
  checkSecret,
  decryptFile,
  encryptFile,
  hashFile,
  type Manifest,
  signManifest,
  verifyArchiveFile,
  verifyManifest,
} from './archive';
import {
  type BackupRecord,
  type CompareResult,
  compareAgainst,
  formatReport,
  RECORD_VERSION,
  takeRecord,
} from './record';
import { databaseIdentity, pgEnvironment, runTool, safeError, scratchDirectory } from './safety';
import { createStore, type Store } from './storage';

const identityHash = (url: string) =>
  createHash('sha256').update(databaseIdentity(url)).digest('hex');
export async function createBackup(options: {
  sourceUrl: string;
  secret: string;
  store: Store;
  pgDump?: string;
  now?: Date;
}): Promise<Manifest> {
  checkSecret(options.secret);
  databaseIdentity(options.sourceUrl);
  const scratch = await scratchDirectory();
  try {
    const now = options.now ?? new Date();
    const id = `civic-ledger-${now.toISOString().replace(/[-:.]/g, '')}-${randomBytes(4).toString('hex')}`;
    const dump = join(scratch.path, 'civic-ledger.dump');
    const record = await takeRecord({
      url: options.sourceUrl,
      dumpFile: dump,
      pgDump: options.pgDump || 'pg_dump',
    });
    const recordPath = join(scratch.path, 'record.json');
    await writeFile(recordPath, JSON.stringify(record), { mode: 0o600, flag: 'wx' });
    const files = {} as Manifest['files'];
    for (const kind of ['dump', 'record'] as const) {
      const encrypted = join(scratch.path, `${kind}.enc`);
      await encryptFile(kind === 'dump' ? dump : recordPath, encrypted, options.secret);
      files[kind] = {
        key: `daily/${id}.${kind}.enc`,
        bytes: (await stat(encrypted)).size,
        sha256: await hashFile(encrypted),
      };
    }
    const manifest = signManifest(
      {
        version: 2,
        id,
        takenAt: record.takenAt,
        recordDate: record.recordDate,
        sourceIdentitySha256: identityHash(options.sourceUrl),
        files,
        cipher: 'aes-256-gcm+scrypt',
      },
      options.secret,
    );
    for (const kind of ['dump', 'record'] as const)
      await options.store.put(join(scratch.path, `${kind}.enc`), manifest.files[kind].key);
    const path = join(scratch.path, 'manifest.json');
    await writeFile(path, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    await options.store.put(path, `daily/${id}.manifest.json`);
    // Weekly copies retain independently signed keys and can be restored without daily objects.
    if (now.getUTCDay() === 0 && now.getUTCHours() < 12) {
      const { hmac: _hmac, ...unsigned } = manifest;
      const weekly = signManifest(
        {
          ...unsigned,
          files: {
            dump: { ...files.dump, key: files.dump.key.replace('daily/', 'weekly/') },
            record: { ...files.record, key: files.record.key.replace('daily/', 'weekly/') },
          },
        },
        options.secret,
      );
      for (const kind of ['dump', 'record'] as const)
        await options.store.put(join(scratch.path, `${kind}.enc`), weekly.files[kind].key);
      const weeklyPath = join(scratch.path, 'weekly.json');
      await writeFile(weeklyPath, JSON.stringify(weekly), { mode: 0o600 });
      await options.store.put(weeklyPath, `weekly/${id}.manifest.json`);
    }
    // Success becomes visible only after every required object has been uploaded.
    await options.store.put(path, 'latest.json');
    return manifest;
  } finally {
    await scratch.close();
  }
}

export async function retentionPlan(store: Store, secret: string): Promise<string[]> {
  const remove: string[] = [];
  for (const [tier, keep] of [
    ['daily', 14],
    ['weekly', 8],
  ] as const) {
    const keys = (await store.list(tier))
      .filter((key) => key.endsWith('.manifest.json'))
      .sort()
      .reverse();
    const retainedPeriods = new Set<string>();
    for (const key of keys) {
      checkKey(key);
      const m = verifyManifest(await store.json(key), secret);
      if (
        key !== `${tier}/${m.id}.manifest.json` ||
        !Object.values(m.files).every((f) => f.key.startsWith(`${tier}/`))
      )
        throw new Error('retention manifest belongs to a different archive tier');
      const date = new Date(m.takenAt);
      if (tier === 'weekly') date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      const period = date.toISOString().slice(0, 10);
      if (!retainedPeriods.has(period) && retainedPeriods.size < keep) {
        retainedPeriods.add(period);
        continue;
      }
      remove.push(m.files.dump.key, m.files.record.key, key);
    }
  }
  return remove;
}

/**
 * The connection that checks the restore target is empty. Every limit is set, so a target
 * that hangs (a lock held elsewhere, an overloaded server) fails the restore instead of
 * stalling it: 30 s to connect, 60 s per statement on the server, 30 s for a lock, and a
 * 90 s client-side cap in case the server never answers.
 */
export function restorePreflightClientConfig(connectionString: string): pg.ClientConfig {
  return {
    connectionString,
    connectionTimeoutMillis: 30_000,
    statement_timeout: 60_000,
    lock_timeout: 30_000,
    query_timeout: 90_000,
  };
}

const PREFLIGHT_QUERY_TIMEOUT_MS = 90_000;

const RESTORE_TARGET_OBJECTS_SQL = `select count(*) as count from (
  select n.nspname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  union all select n.nspname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  union all select n.nspname from pg_type t join pg_namespace n on n.oid=t.typnamespace
  union all select nspname from pg_namespace where nspname <> 'public'
) objects where nspname not in ('pg_catalog','information_schema')
  and nspname not like 'pg_toast%' and nspname not like 'pg_temp%'`;

/** The parts of a pg client the restore preflight uses; tests pass a fake. */
export type PreflightClient = {
  connect(): Promise<unknown>;
  query<R extends pg.QueryResultRow>(config: {
    text: string;
    query_timeout: number;
  }): Promise<{ rows: R[] }>;
  end(): Promise<unknown>;
  readonly connection: { readonly stream: { destroy(): void } };
};

/**
 * Connects to the restore target and reports whether it holds no objects. pg lets a
 * connection string's own parameters override the client config, so the server limits are
 * also set on the session after connecting and the client-side cap is passed with each query;
 * nothing in the target URL can lift them. Closing is bounded too: if the server never
 * acknowledges the goodbye, the socket is destroyed after `endTimeoutMs`; a failed connect
 * destroys it at once. `set_config` is schema-qualified so the target cannot shadow it.
 */
export async function restoreTargetIsEmpty(
  client: PreflightClient,
  endTimeoutMs = 10_000,
): Promise<boolean> {
  try {
    await client.connect();
  } catch (error) {
    // pg rejects a refused startup without closing the socket, which can keep the CLI alive.
    client.connection.stream.destroy();
    throw error;
  }
  try {
    await client.query({
      text: "select pg_catalog.set_config('statement_timeout', '60000', false), pg_catalog.set_config('lock_timeout', '30000', false)",
      query_timeout: PREFLIGHT_QUERY_TIMEOUT_MS,
    });
    const { rows } = await client.query<{ count: string }>({
      text: RESTORE_TARGET_OBJECTS_SQL,
      query_timeout: PREFLIGHT_QUERY_TIMEOUT_MS,
    });
    return rows[0]?.count === '0';
  } finally {
    let timer: NodeJS.Timeout | undefined;
    const ended = await Promise.race([
      client.end().then(() => true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), endTimeoutMs);
      }),
    ]).finally(() => clearTimeout(timer));
    if (!ended) client.connection.stream.destroy();
  }
}

/** The restore committed but its integrity comparison failed; `report` says what differed. */
export class RestoreComparisonError extends Error {
  constructor(readonly report: CompareResult) {
    super(`restore integrity comparison failed (${report.mismatches.length} mismatches)`);
    this.name = 'RestoreComparisonError';
  }
}

type RestoreOptions = Parameters<typeof restoreBackup>[0];
type RestoreResult = Awaited<ReturnType<typeof restoreBackup>>;

/**
 * The `restore` command: runs the restore, prints the summary, writes `--report` (also when
 * the comparison fails, so the operator keeps the mismatches), then rethrows a failure. The
 * summary prints first, so a report that cannot be written never hides the mismatches.
 */
export async function runRestoreCommand(
  options: RestoreOptions & { reportPath?: string },
  io: {
    restore?: (options: RestoreOptions) => Promise<RestoreResult>;
    write?: (text: string) => void;
  } = {},
): Promise<RestoreResult> {
  const { reportPath, ...restoreOptions } = options;
  const restore = io.restore ?? restoreBackup;
  const write = io.write ?? ((text: string) => process.stdout.write(text));
  let result: RestoreResult;
  try {
    result = await restore(restoreOptions);
  } catch (error) {
    if (!(error instanceof RestoreComparisonError)) throw error;
    write(`${formatReport(error.report)}\n`);
    if (reportPath) {
      const failed: RestoreResult = { mode: 'executed', report: error.report };
      try {
        await writeFile(reportPath, `${JSON.stringify(failed, null, 2)}\n`, { mode: 0o600 });
      } catch (writeError) {
        const reason = writeError instanceof Error ? writeError.message : String(writeError);
        throw new AggregateError(
          [error, writeError],
          `${error.message}; the --report file was not written: ${reason}`,
        );
      }
    }
    throw error;
  }
  write(
    result.report
      ? `${formatReport(result.report)}\n`
      : 'PREVIEW: authenticated archive; separate target confirmed; no database effects\n',
  );
  if (reportPath)
    await writeFile(reportPath, `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 });
  return result;
}

/**
 * Closes the restore's scratch directory. When the restore already failed, a cleanup error
 * is printed instead of thrown, so it cannot replace the restore's own error (a comparison
 * mismatch carries the report the operator needs).
 */
export async function closeAfterRestore(
  close: () => Promise<void>,
  restoreFailed: boolean,
  warn: (text: string) => void = (text) => process.stderr.write(text),
): Promise<void> {
  try {
    await close();
  } catch (closeError) {
    if (!restoreFailed) throw closeError;
    warn(`restore scratch cleanup failed: ${safeError(closeError)}\n`);
  }
}

export async function restoreBackup(options: {
  targetUrl: string;
  expectedDatabase: string;
  manifestKey: string;
  secret: string;
  store: Store;
  pgRestore?: string;
  execute?: boolean;
  webBaseUrl?: string;
}): Promise<{ mode: 'preview' | 'executed'; report?: Awaited<ReturnType<typeof compareAgainst>> }> {
  databaseIdentity(options.targetUrl);
  if (
    !options.expectedDatabase ||
    decodeURIComponent(new URL(options.targetUrl).pathname.slice(1)) !== options.expectedDatabase
  )
    throw new Error('restore database does not match --target-database');
  checkKey(options.manifestKey);
  const manifest = verifyManifest(await options.store.json(options.manifestKey), options.secret);
  if (!options.manifestKey.endsWith(`/${manifest.id}.manifest.json`))
    throw new Error('manifest key does not match archive identity');
  if (identityHash(options.targetUrl) === manifest.sourceIdentitySha256)
    throw new Error('restore target is the backup source; use a separate empty database');
  if (!options.execute) return { mode: 'preview' };
  const started = performance.now();
  const scratch = await scratchDirectory();
  let restoreFailed = false;
  try {
    for (const kind of ['dump', 'record'] as const) {
      const encrypted = join(scratch.path, `${kind}.enc`);
      await options.store.get(manifest.files[kind].key, encrypted);
      await verifyArchiveFile(encrypted, manifest.files[kind]);
      await decryptFile(
        encrypted,
        join(scratch.path, kind === 'dump' ? 'civic-ledger.dump' : 'record.json'),
        options.secret,
      );
    }
    const record = JSON.parse(
      await readFile(join(scratch.path, 'record.json'), 'utf8'),
    ) as BackupRecord;
    if (
      record.version !== RECORD_VERSION ||
      !record.dump ||
      record.recordDate !== manifest.recordDate ||
      record.takenAt !== manifest.takenAt
    )
      throw new Error('authenticated backup record does not match manifest');
    const dump = join(scratch.path, 'civic-ledger.dump');
    if (
      (await hashFile(dump)) !== record.dump.sha256 ||
      (await stat(dump)).size !== record.dump.bytes
    )
      throw new Error('decrypted dump checksum mismatch');
    const restoreBin = options.pgRestore || 'pg_restore';
    const version = await runTool(restoreBin, ['--version']);
    if (
      Number(/PostgreSQL\) (\d+)/.exec(version)?.[1]) !== Number(record.serverVersion.split('.')[0])
    )
      throw new Error('pg_restore major version must match backup server');
    const client = new pg.Client(restorePreflightClientConfig(options.targetUrl));
    if (!(await restoreTargetIsEmpty(client)))
      throw new Error('restore target contains objects; refusing to overwrite existing state');
    // No --clean, DROP or pre-migration; pg_dump contains the complete original schema.
    await runTool(
      restoreBin,
      [
        `--dbname=${decodeURIComponent(new URL(options.targetUrl).pathname.slice(1))}`,
        '--single-transaction',
        '--exit-on-error',
        '--no-owner',
        '--no-privileges',
        dump,
      ],
      pgEnvironment(options.targetUrl),
    );
    const report = await compareAgainst({
      url: options.targetUrl,
      record,
      refreshIfEmpty: true,
      webBaseUrl: options.webBaseUrl,
    });
    report.timingsMs.restoreTotal = Math.round(performance.now() - started);
    if (!report.passed) throw new RestoreComparisonError(report);
    return { mode: 'executed', report };
  } catch (error) {
    restoreFailed = true;
    throw error;
  } finally {
    await closeAfterRestore(() => scratch.close(), restoreFailed);
  }
}

export async function executeRetention(
  store: Store,
  secret: string,
  reviewedKeys: string[],
): Promise<string[]> {
  const current = await retentionPlan(store, secret);
  if (JSON.stringify(reviewedKeys) !== JSON.stringify(current))
    throw new Error('retention preview is stale; review a fresh plan');
  // Each exact unlink/delete is retryable; the signed manifest is removed last.
  for (const key of current) await store.remove(key);
  return current;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const { values } = parseArgs({
    args,
    options: {
      execute: { type: 'boolean', default: false },
      manifest: { type: 'string' },
      'target-database': { type: 'string' },
      report: { type: 'string' },
      'web-base-url': { type: 'string' },
      plan: { type: 'string' },
    },
  });
  if (command === 'help' || !command) {
    process.stdout.write(
      'backup cli: backup | restore --manifest <daily/key.manifest.json> --target-database <empty-db> [--execute] [--report <file>] | retention [--execute]\nConnections and encryption key are environment-only. Restore and retention default to preview.\n',
    );
    return;
  }
  const store = await createStore();
  const secret = process.env.BACKUP_ENCRYPTION_KEY ?? '';
  checkSecret(secret);
  if (command === 'backup') {
    const sourceUrl = process.env.BACKUP_DATABASE_URL;
    if (!sourceUrl) throw new Error('BACKUP_DATABASE_URL is required');
    const manifest = await createBackup({ sourceUrl, secret, store, pgDump: process.env.PG_DUMP });
    process.stdout.write(`${JSON.stringify(manifest)}\n`);
  } else if (command === 'restore') {
    const targetUrl = process.env.RESTORE_DATABASE_URL;
    if (!targetUrl || !values.manifest || !values['target-database'])
      throw new Error('RESTORE_DATABASE_URL, --manifest and --target-database are required');
    await runRestoreCommand({
      targetUrl,
      secret,
      store,
      manifestKey: values.manifest,
      expectedDatabase: values['target-database'],
      execute: values.execute,
      pgRestore: process.env.PG_RESTORE,
      webBaseUrl: values['web-base-url'],
      reportPath: values.report,
    });
  } else if (command === 'retention') {
    const keys = await retentionPlan(store, secret);
    if (values.execute) {
      if (!values.plan)
        throw new Error('retention --execute requires --plan <reviewed-preview.json>');
      const reviewed = JSON.parse(await readFile(values.plan, 'utf8')) as { deleteKeys?: string[] };
      if (!Array.isArray(reviewed.deleteKeys))
        throw new Error('retention preview lacks deleteKeys');
      await executeRetention(store, secret, reviewed.deleteKeys);
    }
    process.stdout.write(
      `${JSON.stringify({ mode: values.execute ? 'executed' : 'preview', deleteKeys: keys })}\n`,
    );
  } else throw new Error('unknown backup command; use help');
}
if (process.argv[1] && basename(process.argv[1]) === basename(fileURLToPath(import.meta.url))) {
  main().catch((error) => {
    process.stderr.write(`${safeError(error)}\n`);
    process.exitCode = 1;
  });
}
