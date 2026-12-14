import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Vitest here does not transform JSX (tsconfig keeps jsx "preserve" for Next), so the
// banner text is checked through lib/demo and the wiring through the component sources.
const webDir = join(import.meta.dirname, '..');
const source = (rel: string) => readFileSync(join(webDir, rel), 'utf8');

async function demoModule(flag: string | undefined, snapshot?: string) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_CIVIC_LEDGER_DEMO', flag);
  vi.stubEnv('NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT', snapshot);
  return import('../src/lib/demo');
}

describe('demo-data banner', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('is on only when the build sets NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1', async () => {
    expect((await demoModule('1')).DEMO_BUILD).toBe(true);
    expect((await demoModule('0')).DEMO_BUILD).toBe(false);
    expect((await demoModule(undefined)).DEMO_BUILD).toBe(false);
  });

  it('says the data is invented and describes no real person', async () => {
    const { DEMO_HEADLINE, DEMO_DETAIL } = await demoModule('1');
    expect(DEMO_HEADLINE).toBe('Demo data, not real officeholders.');
    expect(DEMO_DETAIL).toContain('invented');
    expect(DEMO_DETAIL).toContain('describe no real person');
  });

  it('is rendered by the root layout on every page and cannot be dismissed', () => {
    const banner = source('src/components/demo-banner.tsx');
    expect(banner).toContain('if (DEMO_BUILD) {');
    expect(banner).toContain('{DEMO_HEADLINE}');
    expect(banner).toContain('{SNAPSHOT_HEADLINE}');
    // The demo branch comes first, so a build with both flags still says the data is invented.
    expect(banner.indexOf('if (DEMO_BUILD)')).toBeLessThan(banner.indexOf('if (SNAPSHOT_BUILD)'));
    expect(banner).not.toMatch(/onClick|useState|<button/);
    expect(source('app/layout.tsx')).toContain('<DemoBanner />');
  });

  it('is the snapshot notice only on a snapshot build; a build with both flags is a demo', async () => {
    const snapshot = await demoModule(undefined, '1');
    expect(snapshot.SNAPSHOT_BUILD).toBe(true);
    expect(snapshot.BUNDLED_DATA).toBe('snapshot');
    const both = await demoModule('1', '1');
    expect(both.SNAPSHOT_BUILD).toBe(false);
    expect(both.BUNDLED_DATA).toBe('demo');
    expect((await demoModule(undefined, undefined)).BUNDLED_DATA).toBeNull();
  });

  it('says the snapshot records are real, when they were loaded, and to check the source', async () => {
    const { SNAPSHOT_HEADLINE, snapshotDetail } = await demoModule(undefined, '1');
    expect(SNAPSHOT_HEADLINE).toBe('Public beta.');
    expect(snapshotDetail('2026-12-14T09:30:00.000Z')).toContain('last loaded on 2026-12-14 (UTC)');
    expect(snapshotDetail('2026-12-14T09:30:00.000Z')).toContain('official public sources');
    expect(snapshotDetail('')).toContain('loaded when the site is built');
    expect(snapshotDetail('')).not.toContain('invented');
  });
});
