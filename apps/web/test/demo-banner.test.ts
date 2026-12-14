import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Vitest here does not transform JSX (tsconfig keeps jsx "preserve" for Next), so the
// banner text is checked through lib/demo and the wiring through the component sources.
const webDir = join(import.meta.dirname, '..');
const source = (rel: string) => readFileSync(join(webDir, rel), 'utf8');

async function demoModule(flag: string | undefined) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_CIVIC_LEDGER_DEMO', flag);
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
    expect(banner).toContain('if (!DEMO_BUILD) return null');
    expect(banner).toContain('{DEMO_HEADLINE}');
    expect(banner).not.toMatch(/onClick|useState|<button/);
    expect(source('app/layout.tsx')).toContain('<DemoBanner />');
  });
});
