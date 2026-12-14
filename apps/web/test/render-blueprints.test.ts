import { access, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { SITE_ACCESS_OPEN_PATHS } from '../src/server/site-access';

/**
 * Guards the two prepared Render Blueprints (docs/DEPLOY_RENDER.md, docs/RENDER_DEV.md).
 * Nothing here talks to Render; these are the invariants a reviewer would otherwise check by
 * eye before the owner creates a Blueprint, which is the paid provisioning boundary.
 */

interface EnvVar {
  key: string;
  value?: string;
  sync?: boolean;
  fromDatabase?: unknown;
  fromService?: unknown;
  generateValue?: boolean;
}
interface Blueprint {
  services: Array<{
    type: string;
    name: string;
    plan: string;
    autoDeployTrigger: string;
    healthCheckPath: string;
    envVars: EnvVar[];
  }>;
  databases: Array<{
    name: string;
    connectionPool: string;
    ipAllowList: unknown[];
    postgresMajorVersion: string;
  }>;
  previews: { generation: string };
}

const root = new URL('../../../', import.meta.url);

async function blueprint(file: string): Promise<Blueprint> {
  return parse(await readFile(new URL(file, root), 'utf8')) as Blueprint;
}

function envMap(vars: EnvVar[]): Map<string, EnvVar> {
  return new Map(vars.map((v) => [v.key, v]));
}

describe.each(['render.yaml', 'render.dev.yaml'])('%s', (file) => {
  it('keeps the web process on the read-only login only', async () => {
    const bp = await blueprint(file);
    const web = bp.services.filter((s) => s.type === 'web');
    expect(web).toHaveLength(1);
    const env = envMap(web[0]?.envVars ?? []);
    expect(env.has('DATABASE_URL')).toBe(false);
    expect(env.has('DB_ALLOW_OWNER_CREDENTIALS')).toBe(false);
    for (const v of env.values()) {
      expect(v.fromDatabase, v.key).toBeUndefined();
      expect(v.fromService, v.key).toBeUndefined();
    }
    expect(env.get('DATABASE_URL_READONLY')?.sync).toBe(false);
    expect(env.get('NODE_ENV')?.value).toBe('production');
    expect(env.get('RATE_LIMIT_SINGLE_BUCKET')?.value).toBe('1');
  });

  it('never deploys on its own and creates no previews', async () => {
    const bp = await blueprint(file);
    for (const s of bp.services) expect(s.autoDeployTrigger).toBe('off');
    expect(bp.previews.generation).toBe('off');
  });

  it('keeps the database closed and on direct sessions', async () => {
    const bp = await blueprint(file);
    expect(bp.databases).toHaveLength(1);
    for (const db of bp.databases) {
      expect(db.connectionPool).toBe('none');
      expect(db.ipAllowList).toEqual([]);
      expect(db.postgresMajorVersion).toBe('17');
    }
  });

  it('health-checks liveness, which skips the rate limiter, not readiness', async () => {
    const bp = await blueprint(file);
    // The platform probe must not share the single rate-limit bucket with public traffic:
    // /api/live is never rate limited (guard.ts), /api/health is.
    expect(bp.services[0]?.healthCheckPath).toBe('/api/live');
  });

  it('health-checks a route that exists and that the private-site gate leaves open', async () => {
    const bp = await blueprint(file);
    const path = bp.services[0]?.healthCheckPath ?? '';
    // Tied to the real exemption set: dropping the exemption fails this test.
    expect(SITE_ACCESS_OPEN_PATHS.has(path)).toBe(true);
    await access(new URL(`apps/web/app${path}/route.ts`, root));
  });

  it('holds no secret values in the file', async () => {
    const bp = await blueprint(file);
    for (const v of bp.services.flatMap((s) => s.envVars)) {
      if (/PASSWORD|SECRET|TOKEN|_URL/.test(v.key)) {
        expect(v.value, v.key).toBeUndefined();
        expect(v.sync, v.key).toBe(false);
      }
    }
  });
});

describe('dev blueprint', () => {
  it('is private, separately named, and documented variable by variable', async () => {
    const [dev, prod] = await Promise.all([blueprint('render.dev.yaml'), blueprint('render.yaml')]);
    const env = envMap(dev.services[0]?.envVars ?? []);
    expect(env.get('SITE_ACCESS')?.value).toBe('private');
    expect(env.get('SITE_ACCESS_USER')?.sync).toBe(false);
    expect(env.get('SITE_ACCESS_PASSWORD')?.sync).toBe(false);
    // Production stays public; the gate is a dev-only setting.
    expect(envMap(prod.services[0]?.envVars ?? []).has('SITE_ACCESS')).toBe(false);

    const prodNames = new Set([...prod.services, ...prod.databases].map((r) => r.name));
    for (const r of [...dev.services, ...dev.databases]) {
      expect(r.name).toMatch(/-dev-/);
      expect(prodNames.has(r.name)).toBe(false);
    }

    const doc = await readFile(new URL('docs/RENDER_DEV.md', root), 'utf8');
    for (const key of env.keys()) expect(doc, key).toContain(`\`${key}\``);
  });
});
