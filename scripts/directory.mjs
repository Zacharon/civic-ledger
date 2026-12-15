// Build the reviewed December edition from public records. Never copy contact fields.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { parse } from 'yaml';

const [root, wa, king] = process.argv.slice(2);
const retrieved = '2026-12-14';
const revision = 'c065715eda294ead4daf78fafc553f6ac7400dac';
const rows = [];
const places = new Map([
  ['san francisco,CA', 'San Francisco'],
  ['denver,CO', 'Denver'],
  ['philadelphia,PA', 'Philadelphia'],
  ['honolulu,HI', 'Honolulu'],
]);
for (const st of readdirSync(root)) {
  if (!/^[a-z]{2}$/.test(st) || st === 'us') continue;
  const state = st.toUpperCase();
  for (const folder of ['legislature', 'executive', 'municipalities']) {
    if (!readdirSync(`${root}/${st}`).includes(folder)) continue;
    for (const file of readdirSync(`${root}/${st}/${folder}`)) {
      if (!file.endsWith('.yml')) continue;
      const path = [st, folder, file].join('/');
      const p = parse(readFileSync(`${root}/${path}`, 'utf8'));
      for (const r of p.roles ?? []) {
        if (
          r.start_date > retrieved ||
          (r.end_date && r.end_date < retrieved) ||
          !r.jurisdiction?.includes(`/state:${st}/`)
        )
          continue;
        const city = r.jurisdiction.match(/\/place:([^/]+)/)?.[1]?.replaceAll('_', ' ');
        if (folder === 'municipalities' && !city) continue;
        const combined = places.get(`${city},${state}`);
        const place = combined ?? city?.replace(/\b\w/g, (x) => x.toUpperCase()) ?? state;
        const role =
          {
            upper: 'State senate',
            lower: 'State house',
            legislature: 'Legislature',
            lt_governor: 'Lieutenant governor',
          }[r.type] ?? r.type.replaceAll('_', ' ');
        rows.push({
          id: `${p.id}#${p.roles.indexOf(r)}`,
          kind: 'Officeholder',
          name: p.name,
          state,
          place,
          level: combined ? 'City and county' : city ? 'City' : 'State',
          office:
            role[0].toUpperCase() +
            role.slice(1) +
            (r.district != null ? ` · District ${r.district}` : ''),
          source: path,
          term: r.end_date ?? null,
        });
      }
    }
  }
}
const council = [
  ...readFileSync(king, 'utf8').matchAll(
    /<a [^>]*councilmembers-districts\/[^>]*class="btn-rte"[^>]*>([^<]+)<\/a>[\s\S]*?<h3 [^>]*>District (\d+)<\/h3>/g,
  ),
];
if (council.length !== 9) throw Error('Check council roster');
for (const [, name, d] of council)
  rows.push({
    id: `king-${d}`,
    kind: 'Officeholder',
    name: name.replace('&ntilde;', 'ñ'),
    state: 'WA',
    place: 'King County',
    level: 'County',
    office: `County council · District ${d}`,
    source: 'king',
  });
const filings = JSON.parse(readFileSync(wa, 'utf8'));
if (filings.length < 8000 || filings.length >= 50000) throw Error('Check filing coverage');
for (const x of filings) {
  const place = x.jurisdiction ?? 'Jurisdiction unspecified';
  const type = x.jurisdiction_type;
  const level =
    type === 'City' || /^(CITY|TOWN) OF /.test(place)
      ? 'City'
      : type === 'County' || / CO$/.test(place)
        ? 'County'
        : ['Legislative', 'State'].includes(type)
          ? 'State'
          : 'Other';
  const amount = (k) => (x.has_reports === true && x[k] != null ? x[k] : null);
  rows.push({
    id: x.id,
    kind: x.filer_type === 'CA' ? 'Candidate' : 'Committee',
    name: x.filer_name,
    state: 'WA',
    place,
    level,
    office:
      (x.office ?? x.committee_category ?? 'Unspecified') +
      (x.position ? ` · Position ${x.position}` : ''),
    county: x.jurisdiction_county,
    year: x.election_year,
    status: x.candidate_committee_status,
    received: amount('contributions_amount'),
    spent: amount('expenditures_amount'),
    source: 'pdc',
  });
}
if (new Set(rows.map((r) => r.id)).size !== rows.length || rows.some((r) => !r.name))
  throw Error('Check identities');
rows.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
console.log(
  rows.length,
  Object.entries(Object.groupBy(rows, (r) => `${r.kind} ${r.level}`)).map(([k, v]) => [
    k,
    v.length,
  ]),
);
writeFileSync(
  'packages/core/src/capabilities/directory-data.json',
  `${JSON.stringify(
    { retrieved, revision, records: gzipSync(JSON.stringify(rows)).toString('base64') },
    null,
    2,
  )}\n`,
);
