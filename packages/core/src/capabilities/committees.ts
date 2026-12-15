import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import { defineCapability } from '../capability';
import data from './committee-data.json';

const amount = z
  .string()
  .regex(/^-?\d+(\.\d{1,2})?$/)
  .nullable();
const committee = z.object({
  state: z.string().nullable(),
  id: z.string().regex(/^C\d{8}$/),
  name: z.string(),
  through: z.string().nullable(),
  future: z.boolean(),
  receipts: amount,
  disbursements: amount,
  cash: amount,
  toCommittees: amount,
  independent: amount,
});
let cache: z.infer<typeof committee>[] | undefined;
export const committeesList = defineCapability({
  name: 'committees.list',
  kind: 'read',
  version: 1,
  audience: 'public',
  summary:
    'Federal Election Commission PAC and party summary, 2025–26. Search by name or FEC ID. Amounts in USD. Money sorts omit unavailable amounts.',
  input: z.strictObject({
    state: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    q: z.string().trim().max(100).optional(),
    sort: z
      .enum(['name', 'receipts', 'disbursements', 'cash', 'toCommittees', 'independent'])
      .default('name'),
    offset: z.number().int().min(0).max(100000).default(0),
  }),
  output: z.object({
    states: z.array(z.string()),
    retrieved: z.string(),
    cycle: z.literal(2026),
    total: z.number(),
    next: z.number().nullable(),
    items: z.array(committee.extend({ url: z.string() })),
  }),
  async handler(_ctx, { q, sort, offset, state }) {
    const demo = process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1';
    if (!demo)
      cache ??= committee
        .array()
        .parse(JSON.parse(gunzipSync(Buffer.from(data.records, 'base64')).toString()));
    const words = q?.toUpperCase().split(/\s+/) ?? [];
    const rows = (demo ? [] : (cache ?? [])).filter(
      (r) =>
        (!state || r.state === state) &&
        (sort === 'name' || r[sort] !== null) &&
        words.every((w) => r.id.includes(w) || r.name.toUpperCase().includes(w)),
    );
    if (sort !== 'name') rows.sort((a, b) => Number(b[sort]) - Number(a[sort]));
    return {
      states: demo
        ? []
        : [...new Set((cache ?? []).flatMap((r) => (r.state ? [r.state] : [])))].sort(),
      cycle: 2026 as const,
      retrieved: data.retrieved,
      total: rows.length,
      next: offset + 25 < rows.length ? offset + 25 : null,
      items: rows
        .slice(offset, offset + 25)
        .map((r) => ({ ...r, url: `https://www.fec.gov/data/committee/${r.id}/?cycle=2026` })),
    };
  },
});
