import { gunzipSync } from 'node:zlib';
import { candidate, committee, person, committeeContribution as tx } from '@civic-ledger/db';
import { and, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { defineCapability } from '../capability';
import oct from '../payments/2026-10.json';
import nov from '../payments/2026-11.json';
import { ProvenanceSchema } from '../schemas/common';
import { provenanceFields, withProvenance } from '../schemas/provenance';
import filingEditions from './filing-editions.json';
import { containsPattern } from './person-card';

const payment = z.object({
  feed: z.string(),
  key: z.string(),
  day: z.string().nullable(),
  payer: z.string(),
  payee: z.string().nullable(),
  amountCents: z.int(),
  category: z.string().nullable(),
  filer: z.string().nullable(),
  reference: z.string().nullable(),
});
const output = payment.extend({
  amended: z.boolean().optional(),
  amendment: z.boolean().optional(),
  retrieved: z.string(),
  url: z.string(),
  provenance: ProvenanceSchema.optional(),
  memberSlug: z.string().nullish(),
});
const editions = { '2026-10': oct, '2026-11': nov };
let colorado: z.infer<typeof output>[] | undefined;
function coloradoPayments() {
  if (colorado) return colorado;
  const { records, retrieved } = filingEditions.payments;
  const raw: unknown[] = JSON.parse(gunzipSync(Buffer.from(records, 'base64')).toString());
  colorado = raw.map((row) =>
    output.parse({
      ...(row as Record<string, unknown>),
      feed: 'CO',
      payee: null,
      retrieved,
      url: 'https://tracer.sos.colorado.gov/PublicSite/DataDownload.aspx',
    }),
  );
  return colorado;
}
const cache = new Map<string, z.infer<typeof payment>[]>();
function load(period: keyof typeof editions) {
  const existing = cache.get(period);
  if (existing) return existing;
  const rows = payment
    .array()
    .parse(JSON.parse(gunzipSync(Buffer.from(editions[period].records, 'base64')).toString()));
  cache.set(period, rows);
  return rows;
}
export const paymentsList = defineCapability({
  name: 'payments.list',
  version: 1,
  kind: 'read',
  audience: 'public',
  summary:
    'Reported federal committee contributions to candidates in the 2026 cycle, or individual campaign expenditures in WA, CO (filer and category), NY (named entities) and HI in October and November 2026. Amounts are signed cents.',
  input: z.strictObject({
    source: z.enum(['FEC', 'WA', 'NY', 'HI', 'CO']).default('FEC'),
    month: z.enum(['2026-10', '2026-11']).optional(),
    q: z.string().trim().max(100).optional(),
    offset: z.int().min(0).max(1000000).default(0),
  }),
  output: z.object({ items: z.array(output), next: z.number().nullable() }),
  async handler({ db }, { source, month, q, offset }) {
    if (process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1') return { items: [], next: null };
    const end = offset + 25;
    if (source === 'FEC') {
      const pattern = containsPattern(q ?? '');
      const records = await db
        .select({
          memberSlug: person.slug,
          key: tx.fecSubId,
          day: tx.transactionDate,
          payer: committee.name,
          filer: committee.fecCommitteeId,
          payee: candidate.nameAsFiled,
          reference: tx.recipientFecCandidateId,
          amountCents: tx.amountCents,
          category: tx.transactionType,
          ...provenanceFields(tx),
        })
        .from(tx)
        .leftJoin(person, eq(tx.personId, person.id))
        .innerJoin(committee, eq(tx.committeeId, committee.id))
        .leftJoin(
          candidate,
          and(
            eq(candidate.fecCandidateId, tx.recipientFecCandidateId),
            eq(candidate.cycle, tx.cycle),
          ),
        )
        .where(
          and(
            eq(tx.cycle, 2026),
            month ? sql`to_char(${tx.transactionDate},'YYYY-MM')=${month}` : undefined,
            q && /^C[0-9]{8}$/i.test(q)
              ? eq(committee.fecCommitteeId, q.toUpperCase())
              : q && /^[HSP][0-9A-Z]{8}$/i.test(q) && /\d/.test(q)
                ? eq(tx.recipientFecCandidateId, q.toUpperCase())
                : q
                  ? or(
                      ilike(committee.name, pattern),
                      ilike(committee.fecCommitteeId, pattern),
                      ilike(candidate.nameAsFiled, pattern),
                      ilike(tx.recipientFecCandidateId, pattern),
                    )
                  : undefined,
          ),
        )
        .orderBy(sql`${tx.transactionDate} desc nulls last`, tx.fecSubId)
        .limit(26)
        .offset(offset);
      return {
        items: records.slice(0, 25).map((r) => ({
          ...withProvenance(r),
          feed: 'FEC',
          retrieved: r.retrievedAt.toISOString().slice(0, 10),
          url:
            'https://www.fec.gov/data/candidate/' +
            encodeURIComponent(r.reference) +
            '/?cycle=2026',
        })),
        next: records.length > 25 ? end : null,
      };
    }
    const items: z.infer<typeof output>[] = [];
    const term = q?.toLowerCase();
    if (source === 'CO') {
      const rows = coloradoPayments().filter(
        (r) =>
          (!month || r.day?.startsWith(month)) &&
          (!term ||
            [r.payer, r.filer, r.key, r.category].some((v) => v?.toLowerCase().includes(term))),
      );
      return { items: rows.slice(offset, end), next: rows.length > end ? end : null };
    }
    let index = 0;
    for (const period of ['2026-11', '2026-10'] as const) {
      if (month && period !== month) continue;
      const edition = editions[period];
      for (const row of load(period)) {
        if (
          !row.feed.startsWith(source) ||
          (term &&
            ![row.payer, row.payee, row.reference, row.filer].some((v) =>
              v?.toLowerCase().includes(term),
            ))
        )
          continue;
        if (index++ < offset) continue;
        if (items.length === 25) return { items, next: end };
        const feed = edition.sources.find((s) => s.feed === row.feed);
        if (!feed) throw Error('Missing source');
        const url = new URL(feed.url);
        url.searchParams.set('$where', `:id='${row.key}'`);
        items.push({ ...row, retrieved: edition.retrieved, url: url.href });
      }
    }
    return { items, next: null };
  },
});
