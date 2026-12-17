import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import { defineCapability } from '../capability';
import edition from './directory-data.json';
import { DirectoryPhotoSchema, directoryPhoto } from './directory-photos';
import elections from './election-edition.json';
import filingEditions from './filing-editions.json';
import portals from './finance-portals.json';
import schools from './local-schools.json';
import west from './local-west.json';

const kind = z.enum(['Officeholder', 'Candidate', 'Committee', 'Filing', 'Election', 'Historical']);
const level = z.enum(['State', 'County', 'City', 'City and county', 'School board', 'Other']);
const amount = z
  .string()
  .regex(/^-?\d+(\.\d{1,2})?$/)
  .nullish();
const record = z.object({
  id: z.string(),
  name: z.string(),
  state: z.string(),
  place: z.string(),
  level,
  kind,
  office: z.string(),
  source: z.string(),
  retrieved: z.string().optional(),
  county: z.string().optional(),
  status: z.string().optional(),
  publisherId: z.string().optional(),
  year: z.string().optional(),
  term: z.string().nullish(),
  received: amount,
  spent: amount,
});
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function load() {
  const rows = record
    .array()
    .parse(JSON.parse(gunzipSync(Buffer.from(edition.records, 'base64')).toString()));
  // PDC groups judicial candidates together regardless of the government they serve.
  for (const row of rows) {
    if (row.source !== 'pdc' || row.kind !== 'Candidate' || row.level !== 'Other') continue;
    if (/^(STATE SUPREME COURT JUSTICE|APPEALS COURT JUDGE|STATE BOARD)/.test(row.office))
      row.level = 'State';
    if (row.office.startsWith('MUNICIPAL COURT JUDGE')) row.level = 'City';
  }

  // Seat numbers come from the listed roster, never a person's position in search results.
  const regional = [
    {
      state: 'NY',
      level: 'City',
      place: 'New York City',
      title: 'City council',
      seat: 'District',
      source: 'https://council.nyc.gov/districts/',
      members: {
        '1': 'Christopher Marte',
        '2': 'Harvey Epstein',
        '3': 'Carl Wilson',
        '4': 'Virginia Maloney',
        '5': 'Julie Menin',
        '6': 'Gale A. Brewer',
        '7': 'Shaun Abreu',
        '8': 'Elsie Encarnacion',
        '9': 'Yusef Salaam',
        '10': 'Carmen De La Rosa',
        '11': 'Eric Dinowitz',
        '12': 'Kevin C. Riley',
        '13': 'Shirley Aldebol',
        '14': 'Pierina Ana Sanchez',
        '15': 'Oswald Feliz',
        '16': 'Althea Stevens',
        '17': 'Justin Sanchez',
        '18': 'Amanda Farías',
        '19': 'Vickie Paladino',
        '20': 'Sandra Ung',
        '21': 'Shanel Thomas-Henry',
        '22': 'Tiffany Cabán',
        '23': 'Linda Lee',
        '24': 'James F. Gennaro',
        '25': 'Shekar Krishnan',
        '26': 'Julie Won',
        '27': 'Nantasha Williams',
        '28': 'Ty Hankerson',
        '29': 'Lynn Schulman',
        '30': 'Phil Wong',
        '31': 'Selvena N. Brooks-Powers',
        '32': 'Joann Ariola',
        '33': 'Lincoln Restler',
        '34': 'Jennifer Gutiérrez',
        '35': 'Crystal Hudson',
        '36': 'Chi Ossé',
        '37': 'Sandy Nurse',
        '38': 'Alexa Avilés',
        '39': 'Shahana Hanif',
        '40': 'Rita C. Joseph',
        '41': 'Darlene Mealy',
        '42': 'Chris Banks',
        '43': 'Susan Zhuang',
        '44': 'Simcha Felder',
        '45': 'Farah N. Louis',
        '46': 'Mercedes Narcisse',
        '47': 'Kayla Santosuosso',
        '48': 'Inna Vernikov',
        '49': 'Kamillah M. Hanks',
        '50': 'David Carr',
        '51': 'Frank Morano',
      },
    },
    {
      state: 'FL',
      level: 'County',
      place: 'Miami-Dade County',
      title: 'County commissioner',
      seat: 'District',
      source: 'https://www.miamidade.gov/global/government/commission/home.page',
      members: {
        '1': 'Oliver G. Gilbert, III',
        '2': 'Marleine Bastien',
        '3': 'Keon Hardemon',
        '4': 'Micky Steinberg',
        '5': 'Vicki L. Lopez',
        '6': 'Natalie Milian Orbis',
        '7': 'Raquel A. Regalado',
        '8': 'Danielle Cohen Higgins',
        '9': 'Kionne L. McGhee',
        '10': 'Anthony Rodriguez',
        '11': 'Roberto J. Gonzalez',
        '12': 'Juan Carlos "JC" Bermudez',
        '13': 'René Garcia',
      },
    },
    {
      state: 'CA',
      level: 'County',
      place: 'Los Angeles County',
      title: 'County supervisor',
      seat: 'District',
      source: 'https://bos.lacounty.gov/',
      members: {
        '1': 'María Elena Durazo',
        '2': 'Holly J. Mitchell',
        '3': 'Lindsey P. Horvath',
        '4': 'Janice Hahn',
        '5': 'Kathryn Barger',
      },
    },
    {
      state: 'MN',
      level: 'City',
      place: 'Minneapolis',
      title: 'City council',
      seat: 'Ward',
      source: 'https://www.minneapolismn.gov/government/city-council/members/',
      members: {
        '1': 'Elliott Payne',
        '2': 'Robin Wonsley',
        '3': 'Michael Rainville',
        '4': 'LaTrisha Vetaw',
        '5': 'Pearll Warren',
        '6': 'Jamal Osman',
        '7': 'Elizabeth Shaffer',
        '8': 'Soren Stevenson',
        '9': 'Jason Chavez',
        '10': 'Aisha Chughtai',
        '11': 'Jamison Whiting',
        '12': 'Aurin Chowdhury',
        '13': 'Linea Palmisano',
      },
    },
  ] as const;
  for (const { state, level, place, title, seat, source, members } of regional) {
    for (const [number, name] of Object.entries(members)) {
      rows.push({
        state,
        level,
        place,
        name,
        source,
        id: `${state}-${place}-${seat}-${number}`,
        kind: 'Officeholder',
        retrieved: '2026-12-15',
        office: `${title} · ${seat} ${number}`,
      });
    }
  }
  const groups = [
    [
      'County',
      'Pierce County',
      'County council',
      'https://www.piercecountywa.gov/99/Pierce-County-Council',
      [
        'Dave Morell',
        'Paul Herrera',
        'Amy Cruver',
        'Rosie Ayala',
        'Bryan Yambe',
        'Jani Hitchen',
        'Robyn Denson',
      ],
    ],
    [
      'City',
      'Seattle',
      'City council',
      'https://seattle.gov/council/members',
      [
        'Rob Saka',
        'Eddie Lin',
        'Joy Hollingsworth',
        'Maritza Rivera',
        'Nilu Jenks',
        'Dan Strauss',
        'Robert Kettle',
        'Alexis Mercedes Rinck',
        'Dionne Foster',
      ],
    ],
    [
      'School board',
      'Seattle Public Schools',
      'Board director',
      'https://www.seattleschools.org/about/school-board/meet-the-board/',
      [
        'Liza Rankin',
        'Kathleen Smith',
        'Evan Briggs',
        'Joe Mizrahi',
        'Vivian Song',
        'Gina Topp',
        'Jen LaVallee',
      ],
    ],
  ] as const;
  for (const [level, place, title, source, names] of groups) {
    for (const [i, name] of names.entries()) {
      rows.push({
        id: `WA-${place}-${i + 1}`,
        state: 'WA',
        place,
        level,
        kind: 'Officeholder',
        name,
        source,
        retrieved: '2026-12-15',
        office:
          title +
          ' · ' +
          (level === 'City' && i > 6 ? 'At-large position ' : 'District ') +
          (i + 1),
      });
    }
  }
  for (const group of [...west, ...schools]) {
    const { state, place, source, retrieved, title } = group;
    for (const [seat, name] of Object.entries(group.members)) {
      rows.push(
        record.parse({
          id: `${state}-${place}-${seat}`,
          state,
          place,
          level: group.level,
          name,
          kind: 'Officeholder',
          source,
          retrieved,
          office: `${title} · ${seat}`,
        }),
      );
    }
  }
  for (const [state, archive] of Object.entries(filingEditions)) {
    if (state === 'payments') continue;
    const entries = z
      .array(
        z.object({
          name: z.string(),
          id: z.string(),
          office: z.string(),
          url: z.url({ protocol: /^https$/ }),
        }),
      )
      .parse(JSON.parse(gunzipSync(Buffer.from(archive.records, 'base64')).toString()));
    for (const entry of entries) {
      rows.push({
        state,
        place:
          (
            { AZ: 'Phoenix', OR: 'Portland', WI: 'Madison', OH: 'Franklin County' } as Record<
              string,
              string
            >
          )[state] ?? state,
        level: 'Other',
        kind: 'Filing',
        id: `filing-${state}-${entry.id}`,
        publisherId: /^[0-9a-f]{32,64}$/i.test(entry.id) ? undefined : entry.id,
        name: entry.name,
        office: entry.office,
        source: entry.url,
        retrieved: archive.retrieved,
      });
    }
  }
  const candidates = z
    .array(
      z.object({
        state: z.string(),
        name: z.string(),
        office: z.string(),
        id: z.string(),
        year: z.string(),
        historical: z.boolean(),
        url: z.url({ protocol: /^https$/ }),
      }),
    )
    .parse(JSON.parse(gunzipSync(Buffer.from(elections.records, 'base64')).toString()));
  for (const c of candidates) {
    rows.push({
      id: `election-${c.id}`,
      name: c.name,
      state: c.state,
      place: c.state,
      kind: c.historical ? 'Historical' : 'Election',
      level: 'State',
      source: c.url,
      year: c.year,
      office: c.office,
      retrieved: elections.retrieved,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
  return rows.map((row) => ({
    row,
    search: normalize(
      [
        row.name,
        row.place,
        row.office,
        row.county && `${row.county} County`,
        row.state,
        row.year,
        row.status,
        row.publisherId,
      ].join(' '),
    ),
  }));
}
let cache: ReturnType<typeof load> | undefined;

function sourceUrl(row: z.infer<typeof record>) {
  if (row.kind === 'Filing' && row.state === 'CA') {
    return publishers.find((p) => p.state === 'CA')?.url ?? row.source;
  }
  if (row.source.startsWith('https://')) return row.source;
  if (row.source === 'pdc')
    return `https://data.wa.gov/resource/3h9x-7bvm.json?id=${encodeURIComponent(row.id)}`;
  if (row.source === 'king')
    return 'https://kingcounty.gov/en/dept/council/governance-leadership/county-council/councilmembers-districts';
  return `https://github.com/openstates/people/blob/${edition.revision}/data/${row.source}`;
}

const portalSchema = z.array(
  z.object({
    state: z.string(),
    publisher: z.string(),
    url: z.url({ protocol: /^https$/ }),
    checked: z.string(),
    evidence: z.enum(['landing page', 'search index', 'application shell']),
  }),
);
const publishers = portalSchema.parse(portals);
export const directoryList = defineCapability({
  name: 'directory.list',
  version: 1,
  kind: 'read',
  audience: 'public',
  summary:
    'Search state and local rosters, Washington campaign filings and state filing indexes. Use Filing for additional publisher indexes. Amounts are USD strings or unavailable. A filing does not establish election or active status.',
  input: z.strictObject({
    q: z.string().max(100).optional(),
    place: z.string().trim().min(1).max(150).optional(),
    kind: kind.optional(),
    level: level.optional(),
    state: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    year: z.enum(['2022', '2024', '2025', '2026']).optional(),
    district: z.string().max(30).optional(),
    sort: z.enum(['received', 'spent']).optional(),
    offset: z.number().int().min(0).max(10000000).default(0),
  }),
  output: z.object({
    filingPortals: portalSchema,
    filingCounts: z.record(z.string(), z.number()),
    retrieved: z.string(),
    total: z.number(),
    states: z.array(z.string()),
    items: z.array(
      record.extend({
        url: z.string(),
        photo: DirectoryPhotoSchema.nullable().describe(
          'Officeholders only: a freely licensed Wikipedia lead photo with its licence and credit, or null',
        ),
      }),
    ),
    next: z.number().nullable(),
  }),
  async handler(_ctx, input) {
    const demo = process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1';
    if (!demo) cache ??= load();
    const rows = demo ? [] : (cache ?? []);
    const words = normalize(input.q ?? '')
      .trim()
      .split(/\s+/);
    const matches = rows.filter(
      ({ row, search }) =>
        (!input.place || normalize(row.place) === normalize(input.place)) &&
        (!input.district || row.office.endsWith(` · District ${input.district}`)) &&
        (input.kind
          ? row.kind === input.kind
          : row.kind !== 'Historical' || input.year === '2022' || input.year === '2024') &&
        (!input.state || row.state === input.state) &&
        (!input.year || row.year === input.year) &&
        (!input.sort || row[input.sort] != null) &&
        (!input.level ||
          input.level === row.level ||
          (row.level === 'City and county' && ['City', 'County'].includes(input.level))) &&
        words.every((w) => search.includes(w)),
    );
    const sort = input.sort;
    if (sort) matches.sort((a, b) => Number(b.row[sort]) - Number(a.row[sort]));
    const end = input.offset + 25;
    return {
      filingPortals: demo ? [] : publishers.filter((p) => !input.state || input.state === p.state),
      filingCounts: demo
        ? {}
        : Object.fromEntries(
            Object.entries(filingEditions)
              .filter(([k]) => k !== 'payments')
              .map(([k, v]) => [k, v.count]),
          ),
      retrieved: edition.retrieved,
      total: matches.length,
      states: [...new Set(rows.map((r) => r.row.state))].sort(),
      items: matches.slice(input.offset, end).map(({ row }) => ({
        ...row,
        url: sourceUrl(row),
        photo: row.kind === 'Officeholder' ? directoryPhoto(row.id) : null,
      })),
      next: end < matches.length ? end : null,
    };
  },
});
