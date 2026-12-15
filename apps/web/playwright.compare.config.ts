import { defineConfig } from '@playwright/test';

const port = Number(process.env.COMPARE_PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Use pnpm proof compare');
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  testMatch: 'compare-browse.spec.ts',
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 90000,
  expect: { timeout: 10000 },
  reporter: 'list',
  projects: [{ name: 'compare-proof' }],
  use: {
    baseURL,
    trace: { mode: 'on', screenshots: false, snapshots: true },
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `node e2e/support/start-server.mjs ${port} 0 --loopback`,
    url: `${baseURL}/sources`,
    timeout: 180000,
    reuseExistingServer: false,
  },
});
