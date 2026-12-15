import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string' }, negative: { type: 'boolean' } },
});
if (positionals.length !== 1 || positionals[0] !== 'compare') {
  console.error('Usage: pnpm proof compare [--out directory] [--negative]');
  process.exit(2);
}
const web = resolve(import.meta.dirname, '..');
const repo = resolve(web, '../..');
const root = resolve(values.out ?? join(web, 'test-results', 'proof'));
mkdirSync(root, { recursive: true });
const output = mkdtempSync(join(root, 'compare-'));
console.log('Review evidence:', output);
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const report = {
  revision: git('rev-parse', 'HEAD'),
  dirty: !!git('status', '--porcelain'),
  started: new Date().toISOString(),
  node: process.version,
  negative: !!values.negative,
  seed: 'packages/db/src/seed',
  seedFiles: Object.fromEntries(
    globSync('packages/db/src/seed/**/*.ts', { cwd: repo })
      .sort()
      .map((file) => [file, hash(join(repo, file))]),
  ),
  verdict: 'FAIL',
};
const run = (cmd, args, env) => {
  const result = spawnSync(process.execPath, [join(web, 'node_modules', cmd), ...args], {
    env,
    cwd: web,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${cmd} failed: ${result.signal ?? result.status}`);
};
const scratch = mkdtempSync(join(tmpdir(), 'tabulist-compare-'));
try {
  const env = {
    ...process.env,
    DATABASE_URL: '',
    DATABASE_URL_READONLY: '',
    PGLITE_DATA_DIR: '',
    NEXT_PUBLIC_CIVIC_LEDGER_DEMO: '0',
    NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT: '0',
    NEXT_TELEMETRY_DISABLED: '1',
  };
  run('next/dist/bin/next', ['build'], env);
  report.build = readFileSync(join(web, '.next/BUILD_ID'), 'utf8').trim();
  const probe = createServer();
  await new Promise((resolve, reject) =>
    probe.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  report.port = probe.address().port;
  await new Promise((resolve, reject) => probe.close((err) => (err ? reject(err) : resolve())));
  // Keep Playwright's disposable server seed and browser profiles inside this run's scratch directory.
  run(
    '@playwright/test/cli.js',
    [
      'test',
      '--config',
      'playwright.compare.config.ts',
      '--output',
      join(output, 'tests'),
      ...(values.negative ? ['--grep', '320 px'] : []),
    ],
    {
      ...env,
      TEMP: scratch,
      TMP: scratch,
      TMPDIR: scratch,
      COMPARE_PORT: String(report.port),
      COMPARE_NEGATIVE: values.negative ? '1' : '0',
    },
  );
  if (values.negative) throw new Error('Regression control escaped the geometry checks');
  const metrics = globSync('tests/**/metrics.json', { cwd: output }).map((path) =>
    JSON.parse(readFileSync(join(output, path), 'utf8')),
  );
  if (
    metrics
      .map((m) => m.width)
      .sort()
      .join(',') !== '320,390'
  )
    throw new Error('Missing phone evidence');
  report.measurements = metrics;
  if (
    globSync('tests/**/trace.zip', { cwd: output }).length !== 3 ||
    globSync('tests/**/*.png', { cwd: output }).length !== 6
  )
    throw new Error('Missing trace or screenshot');
  if (report.build !== readFileSync(join(web, '.next/BUILD_ID'), 'utf8').trim())
    throw new Error('Build changed during proof');
  report.verdict = 'PASS';
} catch (error) {
  report.failure = error.message;
  throw error;
} finally {
  const artifacts = globSync('tests/**/*.{json,png,zip}', { cwd: output });
  report.sha256 = Object.fromEntries(artifacts.map((file) => [file, hash(join(output, file))]));
  writeFileSync(join(output, 'proof.json'), `${JSON.stringify(report, null, 2)}\n`);
  rmSync(scratch, { recursive: true, force: true, maxRetries: 4 });
}
console.log('PASS Compare at 320, 390 and 1440 px. Evidence:', output);
