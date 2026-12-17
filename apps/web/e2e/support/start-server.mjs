// Boots `next start` against a fresh, isolated PGlite for one Playwright web server.
// Usage: node e2e/support/start-server.mjs <port> [extraPeople]
// Never touches the developer's .pglite/dev database.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = resolve(here, '../..');
const repoRoot = resolve(webDir, '../..');
const [port = '3300', extraPeople = '0'] = process.argv.slice(2);
if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error('Expected a TCP port from 1 to 65535');
}
const dataRoot = join(tmpdir(), `civic-ledger-e2e-${port}`);
const tsx = join(repoRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');

rmSync(dataRoot, { recursive: true, force: true });
mkdirSync(dataRoot, { recursive: true });
const env = { ...process.env, DATABASE_URL: '', DATABASE_URL_READONLY: '' };

// The seed CLI writes PGlite to `<cwd>/.pglite/dev`.
const seed = spawnSync(process.execPath, [tsx, join(repoRoot, 'packages/db/src/cli/seed.ts')], {
  cwd: dataRoot,
  env,
  stdio: 'inherit',
});
if (seed.status !== 0) process.exit(seed.status ?? 1);

const dataDir = join(dataRoot, '.pglite', 'dev');
if (Number(extraPeople) > 0) {
  const scale = spawnSync(
    process.execPath,
    [tsx, join(here, 'scale-db.ts'), dataDir, extraPeople],
    {
      cwd: webDir,
      env,
      stdio: 'inherit',
    },
  );
  if (scale.status !== 0) process.exit(scale.status ?? 1);
}

const server = spawn(process.execPath, [join(webDir, 'server.mjs'), '-p', port], {
  cwd: webDir,
  env: {
    ...env,
    NODE_ENV: 'production',
    HOSTNAME: process.argv[4] === '--loopback' ? '127.0.0.1' : '0.0.0.0',
    PGLITE_DATA_DIR: dataDir,
    // next start runs as production: a lone test client behind no proxy needs the explicit
    // single-bucket acknowledgement, and page loads must not trip the page limiter.
    RATE_LIMIT_SINGLE_BUCKET: '1',
    PAGE_RATE_LIMIT_PER_MINUTE: '100000',
    // A throwaway local PGlite has no roles; production mode needs the explicit go-ahead.
    DB_ALLOW_OWNER_CREDENTIALS: '1',
  },
  stdio: 'inherit',
});
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));
