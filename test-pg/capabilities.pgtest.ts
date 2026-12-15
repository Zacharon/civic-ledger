import {
  type CapabilityContext,
  createDb,
  type DbHandle,
  dispatchByName,
  publicCapabilities,
} from '@civic-ledger/core';
import { runMigrations } from '@civic-ledger/db/migrate';
import { seedDevData } from '@civic-ledger/db/seed';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createCapabilityHandler } from '../apps/web/src/server/api/handler';
import { createLogger } from '../apps/web/src/server/api/logger';
import { ORIGIN, POST_ONLY, plain, toQuery } from '../apps/web/test/stack';
import { type MigratedDatabase, migratedDatabase } from './helpers';

/**
 * Representative inputs for every public capability, run against seeded Postgres and compared
 * with the same inputs on seeded PGlite (the engine the default suite uses) and through the
 * real /api/v1 handler. Differences between engines (ordering, casts, timestamps) show here.
 */
let pgDb: MigratedDatabase;
let lite: DbHandle;
let pgCtx: CapabilityContext;
let liteCtx: CapabilityContext;
let cases: Record<string, Array<Record<string, unknown>>>;

/** Wall-clock stamps (read-model refresh times) differ between two seeds; shape must not. */
const stamps = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value).replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, '<time>'),
  );

beforeAll(async () => {
  pgDb = await migratedDatabase();
  await seedDevData(pgDb.handle.db);
  lite = createDb({ kind: 'pglite' });
  await runMigrations(lite);
  await seedDevData(lite.db);
  pgCtx = { db: pgDb.handle.db };
  liteCtx = { db: lite.db };

  const people = (await dispatchByName('people.search', { limit: 100 }, pgCtx)) as {
    items: Array<{ slug: string }>;
  };
  const [a, b, c] = people.items.map((p) => p.slug) as [string, string, string];
  let withPromises = a;
  for (const { slug } of people.items) {
    const result = (await dispatchByName('promises.list', { slug }, pgCtx)) as {
      summary: { total: number };
    };
    if (result.summary.total > 0) {
      withPromises = slug;
      break;
    }
  }
  const frameworks = (await dispatchByName('frameworks.list', {}, pgCtx)) as {
    items: Array<{ spec: Record<string, unknown> }>;
  };
  const spec = frameworks.items[0]?.spec;
  if (!spec) throw new Error('Seed has no framework');

  cases = {
    'address.lookup': [{ address: 'Seattle City Hall', consent: true }],
    'payments.list': [{}, { source: 'HI', month: '2026-11', q: 'ActBlue' }],
    'committees.list': [{}, { sort: 'independent', offset: 25 }],
    'directory.list': [{ state: 'NY', level: 'City' }],
    'people.search': [
      {},
      { q: 'a', chamber: 'senate', limit: 5, offset: 1 },
      { state: 'ZY' },
      { party: 'Harbor Party', limit: 3 },
    ],
    'people.get': [{ slug: a }, { slug: b }],
    'people.portrait': [{ slug: a }, { slug: a, size: 450 }],
    'people.glance': [{ slug: a }, { slug: b }],
    'explainers.list': [{}, { id: 'pac' }],
    'districts.shape': [
      { state: 'ZV', district: 3 },
      { state: 'ZX' },
      { slug: 'emerson-elderquay' },
    ],
    'people.compare': [{ slugs: [a, b] }, { slugs: [a, b, c] }],
    'explore.table': [
      {},
      {
        filters: { chamber: 'house' },
        sort: [{ column: 'totalReceiptsCents', direction: 'desc' }, { column: 'sortName' }],
        limit: 10,
      },
      { filters: { state: 'ZV', q: 'a' }, limit: 5, offset: 2 },
    ],
    'money.summary': [{ slug: a }, { slug: a, cycle: 2024 }],
    'votes.list': [
      { slug: a, limit: 5 },
      { policyArea: 'education', congress: 119, chamber: 'senate' },
      { limit: 3, offset: 1 },
    ],
    'votes.attendance': [
      { slug: a },
      { slug: b, congress: 119 },
      { slug: 'jules-kindlewood' },
      { slug: 'cornelius-oakhurst' },
    ],
    'chamber.composition': [{}],
    'scores.list': [{ slug: a }, { slug: c }],
    'promises.list': [{ slug: withPromises }, { slug: withPromises, status: 'kept' }],
    'policy.areas': [{}],
    'races.list': [{}, { state: 'ZV' }],
    'races.get': [{ seat: 'zv-senate' }, { seat: 'zz-3', sort: 'receipts' }],
    'frameworks.list': [{}],
    'frameworks.evaluate': [
      { framework: spec, limit: 5 },
      { framework: spec, people: { chamber: 'senate' }, limit: 3, offset: 1 },
      { framework: spec, people: { slugs: [a, b] } },
    ],
    'sources.status': [{}],
    'explore.facets': [{}],
  };
});

afterAll(async () => {
  await lite?.close();
  await pgDb?.cleanup();
});

const names = publicCapabilities().map((c) => c.name);
const binary = new Set(
  publicCapabilities()
    .filter((c) => c.transport === 'binary')
    .map((c) => c.name),
);
interface MediaOutput {
  bytes: Uint8Array;
  sha256: string;
}

describe('public capabilities on real Postgres', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('has representative inputs for every public capability', () => {
    expect(Object.keys(cases).sort()).toEqual([...names].sort());
  });

  it.each(names)('%s matches PGlite and answers 200 over /api/v1', async (name) => {
    if (name === 'address.lookup')
      vi.stubGlobal('fetch', async () => Response.json({ result: { addressMatches: [] } }));
    const handler = createCapabilityHandler({
      context: () => pgCtx,
      logger: createLogger({ level: 'silent' }),
    });
    for (const input of cases[name] ?? []) {
      if (binary.has(name)) {
        // Image bytes: identical on both engines and byte-identical over HTTP.
        const pgFile = (await dispatchByName(name, input, pgCtx)) as MediaOutput;
        const liteFile = (await dispatchByName(name, input, liteCtx)) as MediaOutput;
        expect(Buffer.from(pgFile.bytes).equals(Buffer.from(liteFile.bytes))).toBe(true);
        expect(pgFile.sha256).toBe(liteFile.sha256);
        const served = await handler(
          new Request(`${ORIGIN}/api/v1/${name}?${toQuery(input)}`, { method: 'GET' }),
          name,
        );
        expect(served.status, `${name} over HTTP`).toBe(200);
        expect(served.headers.get('etag')).toBe(`"${pgFile.sha256}"`);
        expect(Buffer.from(await served.arrayBuffer()).equals(Buffer.from(pgFile.bytes))).toBe(
          true,
        );
        continue;
      }
      const onPg = plain(await dispatchByName(name, input, pgCtx));
      const onLite = plain(await dispatchByName(name, input, liteCtx));
      expect(stamps(onPg), `${name} ${JSON.stringify(input)}: Postgres vs PGlite`).toEqual(
        stamps(onLite),
      );

      const post = POST_ONLY.has(name);
      const query = post || Object.keys(input).length === 0 ? '' : `?${toQuery(input)}`;
      const response = await handler(
        new Request(
          `${ORIGIN}/api/v1/${name}${query}`,
          post
            ? {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(input),
              }
            : { method: 'GET' },
        ),
        name,
      );
      expect(response.status, `${name} ${JSON.stringify(input)} over HTTP`).toBe(200);
      expect(await response.json()).toEqual(onPg);
    }
  });

  it('reports the same invalid-input error body as PGlite', async () => {
    const failure = (ctx: CapabilityContext) =>
      dispatchByName('people.search', { limit: 0 }, ctx).then(
        () => null,
        (error: { toBody(): unknown }) => error.toBody(),
      );
    expect(await failure(pgCtx)).toEqual(await failure(liteCtx));
    expect(await failure(pgCtx)).not.toBeNull();
  });
});
