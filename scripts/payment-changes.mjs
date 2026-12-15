import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [previous, current, output] = process.argv.slice(2);
function read(path) {
  const { period, records, retrieved } = JSON.parse(readFileSync(path, 'utf8'));
  const items = JSON.parse(gunzipSync(Buffer.from(records, 'base64')).toString());
  const rows = new Map(items.map((row) => [`${row.feed}/${row.key}`, row]));
  if (rows.size !== items.length || !rows.size) throw Error('Duplicate or empty edition');
  return { period, retrieved, rows };
}
const after = read(current);
const before = existsSync(previous) ? read(previous) : null;
if (before && before.period !== after.period) throw Error('Only compare the same reporting month');
const added = [],
  removed = [],
  changed = [];
if (before) {
  for (const [key, row] of after.rows) {
    const old = before.rows.get(key);
    if (!old) added.push(key);
    else if (JSON.stringify(row) !== JSON.stringify(old))
      changed.push({ key, before: old, after: row });
  }
  for (const key of before.rows.keys()) if (!after.rows.has(key)) removed.push(key);
}
const result = {
  period: after.period,
  retrieved: after.retrieved,
  previous: before?.retrieved ?? null,
  rows: after.rows.size,
  differences: before ? { added, removed, changed } : null,
};
writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx' });
console.log(
  result.period,
  result.rows,
  before
    ? { added: added.length, removed: removed.length, changed: changed.length }
    : 'No earlier edition',
);
