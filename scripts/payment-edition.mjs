import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const feeds = [
  [
    'WA',
    'data.wa.gov',
    'tijg-9zyp',
    'expenditure_date',
    'id,filer_name,amount,recipient_name,code,report_number,filer_id',
  ],
  [
    'NY',
    'data.ny.gov',
    'ajsb-8pni',
    'sched_date',
    'trans_number,org_amt,cand_comm_name,flng_ent_name,filer_id,filing_sched_desc,purpose_code_desc',
  ],
  [
    'HI',
    'hicscdata.hawaii.gov',
    '3maa-4fgr',
    'date',
    'candidate_name,amount,vendor_name,reg_no,expenditure_category',
  ],
  [
    'HI-PAC',
    'hicscdata.hawaii.gov',
    'riiu-7d4b',
    'date',
    'noncandidate_committee_name,amount,vendor_name,reg_no,expenditure_category',
  ],
];
const [period, destination, local, retrieved = new Date().toISOString().slice(0, 10)] =
  process.argv.slice(2);
if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period) || !destination || period >= retrieved.slice(0, 7))
  throw Error('Supply a completed YYYY-MM and output folder');
const start = `${period}-01`;
const end = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5)), 1))
  .toISOString()
  .slice(0, 10);
const rows = [];
const sources = [];
const seen = new Set();
for (const [feed, host, id, date, fields] of feeds) {
  const url = new URL(`https://${host}/resource/${id}.json`);
  const filter =
    date +
    " >= '" +
    start +
    "' AND " +
    date +
    " < '" +
    end +
    "'" +
    (feed === 'NY'
      ? " AND filing_sched_desc='Expenditures/ Payments' AND flng_ent_name IS NOT NULL"
      : '');
  url.search = new URLSearchParams({
    $select: `:id,${date},${fields}`,
    $where: filter,
    $order: ':id',
    $limit: '50000',
  }).toString();
  let raw;
  if (local) raw = readFileSync(join('data/raw/expansion', `${feed}-${local}.json`));
  else {
    const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw Error(`${feed} returned ${response.status}`);
    raw = Buffer.from(await response.arrayBuffer());
  }
  const input = JSON.parse(raw.toString());
  if (!Array.isArray(input) || !input.length || input.length >= 50000)
    throw Error(`Empty or possibly truncated ${feed}`);
  sources.push({
    feed,
    url: url.href,
    count: input.length,
    sha256: createHash('sha256').update(raw).digest('hex'),
  });
  for (const x of input) {
    const key = x[':id'];
    const payer =
      x.filer_name ?? x.cand_comm_name ?? x.candidate_name ?? x.noncandidate_committee_name;
    const payee = x.recipient_name ?? x.flng_ent_name ?? x.vendor_name;
    const amount = x.amount ?? x.org_amt;
    const day = x[date]?.slice(0, 10);
    if (
      !key ||
      seen.has(feed + key) ||
      !payer ||
      !day?.startsWith(`${period}-`) ||
      !/^-?\d+(\.\d{1,2})?$/.test(amount)
    )
      throw Error(`Verify ${feed} record ${key}`);
    seen.add(feed + key);
    rows.push({
      feed,
      key,
      day,
      payer,
      payee: payee ?? null,
      amountCents: Math.round(Number(amount) * 100),
      category: x.code ?? x.purpose_code_desc ?? x.expenditure_category ?? null,
      filer: x.filer_id ?? x.reg_no ?? null,
      reference: x.report_number ?? x.trans_number ?? null,
    });
  }
}
rows.sort(
  (a, b) =>
    b.day.localeCompare(a.day) || a.feed.localeCompare(b.feed) || a.key.localeCompare(b.key),
);
const edition = {
  period,
  retrieved,
  sources,
  records: gzipSync(JSON.stringify(rows)).toString('base64'),
};
mkdirSync(destination, { recursive: true });
writeFileSync(join(destination, `${period}.json`), `${JSON.stringify(edition, null, 2)}\n`, {
  flag: 'wx',
});
console.log(period, rows.length, edition.records.length);
