/**
 * Writes the static copy (docs/DEPLOY_CLOUDFLARE_STATIC.md) to `apps/web/dist`. Run by
 * `pnpm static:build` after a snapshot build made with `NEXT_PUBLIC_CIVIC_LEDGER_STATIC=1`: it
 * starts that build, saves every page as HTML, dumps the records the browser-rendered pages need
 * and bundles their code.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createDb } from '@civic-ledger/db';
import { raceHref } from '../../apps/web/src/lib/races';
import { variantKey } from '../../apps/web/static-copy/variant-key.js';
import { dispatch } from '../../packages/core/src';
import { peopleCompare } from '../../packages/core/src/capabilities/people';
import { webDir } from '../site/bundle';
import { bundleClient } from './client-bundle';
import { brokenLinks } from './links';

const dist = join(webDir, 'dist');
const staticDir = join(webDir, 'static-copy');
const SERVERS = Number(process.env.STATIC_SERVERS ?? 2);
const FIRST_PORT = 3410;
/** Cloudflare's limits for one Worker version's static assets (free plan). */
const MAX_FILES = 20_000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** Rendered in the browser, so their saved HTML is only the unfiltered first view. */
const CLIENT_PAGES = ['/explore', '/compare', '/directory', '/committees', '/payments'];
const VARIANT_PATHS = /^\/(races|policy|frameworks)(\/|$)/;

const manifest = JSON.parse(readFileSync(join(webDir, 'bundle-db.json'), 'utf8'));
if (manifest.data !== 'snapshot') throw new Error('The static copy is built from a snapshot.');

// STATIC_RESUME=1 keeps the pages an interrupted export of the same build already saved.
const resume = process.env.STATIC_RESUME === '1';
if (!resume) rmSync(dist, { recursive: true, force: true });
const write = (path: string, body: string | Uint8Array) => {
  const file = join(dist, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
};

// 1. Records, read from the same archive the server loads.
const handle = createDb({
  kind: 'pglite',
  archive: join(webDir, 'bundle-db.tar.gz'),
});
const ctx = { db: handle.db };
const rows = [];
let scorecardColumns: unknown[] = [];
for (let offset = 0; ; offset += 100) {
  const page = await dispatch(
    'explore.table',
    { filters: { scope: 'all' }, sort: [{ column: 'sortName' }], limit: 100, offset },
    ctx,
  );
  scorecardColumns = page.scorecardColumns;
  rows.push(...page.rows);
  if (rows.length >= page.total || page.rows.length === 0) break;
}
write('_data/members.json', JSON.stringify({ rows, scorecardColumns }));
for (const scope of ['current', 'all'] as const) {
  const facets = await dispatch('explore.facets', { scope }, ctx);
  write(`_data/facets-${scope}.json`, JSON.stringify(facets));
}
write('_data/sources.json', JSON.stringify(await dispatch('sources.status', {}, ctx)));
const current = rows.filter((r) => r.isCurrent).map((r) => r.slug);
// Called directly: the public input allows four members, the handler computes every pair.
const { voteAgreement } = await peopleCompare.handler(ctx, { slugs: current });
write(
  '_data/agreement.json',
  JSON.stringify(
    Object.fromEntries(
      voteAgreement
        .filter((p) => p.sharedVotes > 0)
        .map((p) => [
          [p.a, p.b].sort().join(' '),
          { sharedVotes: p.sharedVotes, agreed: p.agreed },
        ]),
    ),
  ),
);
const races = await dispatch('races.list', {}, ctx);
const areas = await dispatch('policy.areas', {}, ctx);
const frameworks = await dispatch('frameworks.list', {}, ctx);
await handle.close();
console.log(`Records: ${rows.length} members, ${current.length} current.`);

// 2. The built app, several copies because each renders one page at a time.
const next = createRequire(join(webDir, 'package.json')).resolve('next/dist/bin/next');
const servers: ChildProcess[] = [];
const origins: string[] = [];
for (let i = 0; i < SERVERS; i++) {
  const port = FIRST_PORT + i;
  const origin = `http://127.0.0.1:${port}`;
  // A server already on the port would be saved in place of this build.
  if (
    await fetch(origin).then(
      () => true,
      () => false,
    )
  )
    throw new Error(`Port ${port} is already in use.`);
  servers.push(
    spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: webDir,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: {
        ...process.env,
        PAGE_RATE_LIMIT_PER_MINUTE: '10000000',
        RATE_LIMIT_SINGLE_BUCKET: '1',
        LOG_LEVEL: 'error',
        // The first render of a cold server is slow; a saved page must not be an error page.
        WEB_READ_TIMEOUT_MS: '120000',
      },
    }),
  );
  origins.push(origin);
}
const stop = () => {
  for (const server of servers) server.kill();
};
process.on('exit', stop);

async function ready(origin: string) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${origin}/api/live`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${origin} did not start`);
}

const assets = new Set<string>();
const variants: Record<string, string> = {};
const queued = new Set<string>();
const queue: string[] = [];
const add = (href: string) => {
  const key = variantKey(new URL(href, 'http://site'));
  if (queued.has(key)) return;
  queued.add(key);
  queue.push(key);
};
const unescapeHtml = (text: string) => text.replaceAll('&amp;', '&');

/** Plain HTML: no framework scripts, plus the browser entry on the search pages. */
function clean(html: string, path: string): string {
  if (/<template id="B:|\$RC\(/.test(html))
    throw new Error(`${path} streamed part of the page; it needs its scripts`);
  const out = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<link\b(?=[^>]*\bas="script")[^>]*>/g, '')
    .replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '');
  // A comparison carried in the address has to reach the profile's compare button.
  if (path.startsWith('/people/'))
    return out.replace('</head>', '<script defer src="/_static/profile.js"></script></head>');
  if (!CLIENT_PAGES.includes(path)) return out;
  return out.replace(
    '</head>',
    '<script src="/_static/pending.js"></script><script type="module" src="/_static/client.js"></script></head>',
  );
}

function discover(html: string) {
  for (const [, raw = ''] of html.matchAll(/(?:src|href)="(\/people\/[^"/]+\/portrait[^"]*)"/g))
    assets.add(unescapeHtml(raw));
  for (const [, set = ''] of html.matchAll(/srcset="([^"]+)"/gi))
    for (const part of set.split(',')) {
      const [url = ''] = part.trim().split(' ');
      if (url.startsWith('/people/')) assets.add(unescapeHtml(url));
    }
  for (const [, raw = ''] of html.matchAll(/href="(\/[^"#]*\?[^"#]*)(?:#[^"]*)?"/g)) {
    const url = new URL(unescapeHtml(raw), 'http://site');
    // The framework builder needs the live server, so its pages are not saved.
    const builder = url.searchParams.has('build') || url.searchParams.has('rules');
    if (VARIANT_PATHS.test(url.pathname) && !builder) add(url.pathname + url.search);
  }
}

// Next streams late parts of a page to browsers, but sends it whole to link-preview fetchers.
// A reused connection can be reset as the server closes it, so a dropped request is retried.
async function render(url: URL): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Twitterbot' } });
      const body = await res.arrayBuffer();
      if (res.status < 500 || attempt === 3) return new Response(body, res);
    } catch (error) {
      if (attempt === 3) throw new Error(`Could not fetch ${url.pathname}`, { cause: error });
    }
  }
}

let saved = 0;
async function save(origin: string, key: string) {
  const url = new URL(key, origin);
  const name = url.search
    ? `_v/${createHash('sha256').update(key).digest('hex').slice(0, 20)}`
    : '';
  const file = name ? `${name}.html` : url.pathname === '/' ? 'index.html' : `${url.pathname}.html`;
  if (name) variants[key] = `/${name}`;
  if (resume && existsSync(join(dist, file))) {
    discover(readFileSync(join(dist, file), 'utf8'));
    saved++;
    return;
  }
  const res = await render(url);
  if (res.status !== 200) throw new Error(`${key} answered ${res.status}`);
  const html = clean(await res.text(), url.pathname);
  discover(html);
  write(file, html);
  if (++saved % 1000 === 0) console.log(`${saved} pages, ${queue.length} queued`);
}

async function drain(run: (origin: string, item: string) => Promise<void>, items: string[]) {
  let at = 0;
  await Promise.all(
    origins.flatMap((origin) =>
      [0, 1].map(async () => {
        while (at < items.length) await run(origin, items[at++] as string);
      }),
    ),
  );
}

try {
  await Promise.all(origins.map(ready));
  const fixed = ['/', '/methodology', '/sources', '/policy', '/races', '/frameworks'];
  for (const path of [...fixed, ...CLIENT_PAGES]) add(path);
  for (const area of areas.items) add(`/policy/${area.id}`);
  for (const f of frameworks.items) add(`/frameworks?f=${f.slug}`);
  for (const chamber of ['house', 'senate']) add(`/races?chamber=${chamber}`);
  for (const state of new Set(races.items.map((i) => i.seat.state)))
    for (const chamber of ['', '&chamber=house', '&chamber=senate'])
      add(`/races?state=${state}${chamber}`);
  // STATIC_PROFILE_LIMIT trims former members for a quick local run.
  const limit = Number(process.env.STATIC_PROFILE_LIMIT ?? Number.POSITIVE_INFINITY);
  for (const [i, row] of rows.entries()) if (row.isCurrent || i < limit) add(`/people/${row.slug}`);
  for (const item of races.items) add(raceHref(races.cycle, item.seat.key));
  // Saved pages link further variants, so the queue grows while it drains.
  while (queue.length > 0) await drain(save, queue.splice(0));

  for (const row of rows) if (row.portraitUrl) assets.add(row.portraitUrl);
  await drain(
    async (origin, path) => {
      const res = await render(new URL(path, origin));
      if (!res.ok) throw new Error(`${path} answered ${res.status}`);
      write(new URL(path, origin).pathname, new Uint8Array(await res.arrayBuffer()));
    },
    [...assets],
  );
  const [origin = ''] = origins;
  write('robots.txt', await (await render(new URL(`${origin}/robots.txt`))).text());
  write('404.html', clean(await (await render(new URL(`${origin}/no-such-page`))).text(), '/404'));
} finally {
  stop();
}

// 3. Framework CSS and fonts, the browser code and the hosting rules.
cpSync(join(webDir, '.next', 'static'), join(dist, '_next', 'static'), {
  recursive: true,
  filter: (path) => statSync(path).isDirectory() || !/\.(js|map)$/.test(path),
});
await bundleClient(join(dist, '_static'));
cpSync(join(webDir, 'static-copy', 'profile.js'), join(dist, '_static', 'profile.js'));
// Hides the unfiltered saved page while a filtered one renders.
write(
  '_static/pending.js',
  'if(location.search){document.documentElement.setAttribute("data-pending","");var s=document.createElement("style");s.textContent="[data-pending] #main{visibility:hidden}";document.head.append(s);setTimeout(function(){document.documentElement.removeAttribute("data-pending")},15000)}\n',
);

const { default: nextConfig } = await import('../../apps/web/next.config');
const security = (await nextConfig.headers?.())?.[0]?.headers ?? [];
write(
  '_headers',
  [
    '/*',
    ...security.map((h) => `  ${h.key}: ${h.value}`),
    '  X-Robots-Tag: noindex, nofollow, noarchive',
    '  x-civic-ledger-data: public-snapshot',
    '/_next/static/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '/people/*/portrait',
    '  Content-Type: image/jpeg',
    '',
  ].join('\n'),
);
writeFileSync(join(staticDir, 'variants.json'), `${JSON.stringify(variants)}\n`);

const files: { path: string; bytes: number }[] = [];
const walk = (dir: string) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else files.push({ path, bytes: statSync(path).size });
  }
};
walk(dist);
const total = files.reduce((sum, f) => sum + f.bytes, 0);
console.log(
  `Static copy: ${files.length} files, ${(total / 1048576).toFixed(0)} MiB, ${saved} pages (${Object.keys(variants).length} filtered), ${assets.size} portraits.`,
);
const large = files.filter((f) => f.bytes > MAX_FILE_BYTES);
if (files.length > MAX_FILES || large.length > 0) {
  console.error(
    `Over Cloudflare's asset limits: ${files.length} files; too large: ${large.map((f) => f.path).join(', ') || 'none'}`,
  );
  process.exit(1);
}
// Former members left out by STATIC_PROFILE_LIMIT are expected to be missing.
const broken = [...brokenLinks(dist)].filter(
  ([url]) => !(process.env.STATIC_PROFILE_LIMIT && url.startsWith('/people/')),
);
if (broken.length > 0) {
  console.error(`${broken.length} broken links, for example:`, broken.slice(0, 10));
  process.exit(1);
}
process.exit(0);
