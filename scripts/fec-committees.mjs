import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const raw = readFileSync(process.argv[2]);
const retrieved = process.argv[3];
const master = readFileSync(process.argv[4]);
const states = new Map();
for (const line of master.toString('latin1').trimEnd().split(/\r?\n/)) {
  const fields = line.split('|');
  const id = fields[0];
  if (fields.length !== 15 || !/^C\d{8}$/.test(id) || states.has(id))
    throw Error('Unexpected FEC committee master');
  states.set(id, /^[A-Z]{2}$/.test(fields[6]) ? fields[6] : null);
}
if (
  !/^20\d\d-\d\d-\d\d$/.test(retrieved) ||
  new Date(retrieved).toISOString().slice(0, 10) !== retrieved
)
  throw Error('Expected retrieval date');
const ids = new Set();
function dollars(value) {
  if (!value) return null;
  if (!/^-?(?:\d+|\d*\.\d{1,2})$/.test(value)) throw Error('Unexpected FEC amount');
  return value.replace(/^(-?)\./, '$10.');
}
let withheld = 0;
const rows = raw
  .toString('utf8')
  .trimEnd()
  .split(/\r?\n/)
  .map((line) => {
    const f = line.split('|');
    const [id, name] = f;
    if (
      f.length !== 27 ||
      !/^C\d{8}$/.test(id) ||
      !name.trim() ||
      name.includes('�') ||
      ids.has(id)
    )
      throw Error(`Invalid or duplicate committee ${id}`);
    ids.add(id);
    const [month, day, year] = f[26].split('/');
    const through = f[26] ? `${year}-${month}-${day}` : null;
    if (through && new Date(through).toISOString().slice(0, 10) !== through)
      throw Error('Invalid coverage date');
    const future = Boolean(through && through > retrieved);
    if (future) withheld++;
    const amount = (i) => (through && !future ? dollars(f[i]) : null);
    return {
      id,
      state: states.get(id) ?? null,
      name: name.trim(),
      through,
      future,
      receipts: amount(5),
      disbursements: amount(12),
      cash: amount(19),
      toCommittees: amount(22),
      independent: amount(23),
    };
  });
if (rows.length < 10000 || rows.filter((r) => r.receipts !== null).length < 9000)
  throw Error('Incomplete summary');
rows.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
const covered = new Set(rows.filter((r) => r.receipts != null).map((r) => r.state));
const codes =
  'AK AL AR AZ CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY'.split(
    ' ',
  );
if (codes.some((s) => !covered.has(s)))
  throw Error('Missing state in FEC committee finance summary');
console.log(
  'States with reported receipts',
  codes.length,
  'Missing state',
  rows.filter((r) => !r.state).length,
  'With reports',
  rows.filter((r) => r.independent !== null).length,
);
const data = {
  retrieved,
  masterSha256: createHash('sha256').update(master).digest('hex'),
  sha256: createHash('sha256').update(raw).digest('hex'),
  records: gzipSync(JSON.stringify(rows)).toString('base64'),
};
console.log(
  rows.length,
  withheld,
  rows.filter((r) => Number(r.independent) > 0).length,
  data.records.length,
);
writeFileSync(
  process.argv[5] ?? 'packages/core/src/capabilities/committee-data.json',
  `${JSON.stringify(data, null, 2)}\n`,
);
