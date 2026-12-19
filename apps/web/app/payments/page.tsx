import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DEMO_BUILD, STATIC_BUILD } from '@/lib/demo';
import { readOrInvalid } from '@/server/capabilities';
export const metadata = { title: 'Campaign payments' };
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export default async function Payments({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (DEMO_BUILD) notFound();
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['source', 'month', 'q']) {
    const value = params[key];
    if (typeof value === 'string' && value.trim()) query.set(key, value.trim());
  }
  const offset = Number(params.offset ?? 0);
  // Federal contributions are queried from the database, which a static copy does not have.
  const unavailable = STATIC_BUILD && (query.get('source') ?? 'FEC') === 'FEC';
  const result = unavailable
    ? { ok: true as const, data: { items: [], next: null } }
    : await readOrInvalid('payments.list', { ...Object.fromEntries(query), offset });
  if (!result.ok)
    return (
      <p className="page-frame py-8">
        Invalid filters.{' '}
        <Link className="link" href="/payments">
          Reset search
        </Link>
      </p>
    );
  const { items, next } = result.data;
  const page = (n: number) => `/payments?${new URLSearchParams([...query, ['offset', String(n)]])}`;
  return (
    <section className="page-frame records-page py-8">
      <Link className="link" href="/">
        Tabulist home
      </Link>
      <h1 className="page-title mt-4">Campaign payments</h1>
      <p className="mt-3 max-w-3xl text-lg">
        Follow a reported payment from the filer to the recipient. A campaign contribution is not
        personal income or evidence of a favor.
      </p>
      <form
        key={query.toString()}
        action="/payments"
        className="grid gap-3 p-4 mt-6 bg-accent-wash md:grid-cols-[1fr_1.2fr_1fr_auto] md:items-end"
      >
        <label>
          Records
          <select
            name="source"
            defaultValue={query.get('source') ?? 'FEC'}
            className="field block w-full h-11 bg-surface"
          >
            <option value="FEC">Federal contributions</option>
            <option value="CO">Colorado</option>
            <option value="HI">Hawaii</option>
            <option value="NY">New York</option>
            <option value="WA">Washington</option>
          </select>
        </label>
        <label>
          Filer, recipient or ID
          <input
            className="field block w-full h-11 bg-surface"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={query.get('q') ?? ''}
          />
        </label>
        <label>
          Period
          <select
            className="field block w-full h-11 bg-surface"
            name="month"
            defaultValue={query.get('month') ?? ''}
          >
            <option value="">All available</option>
            <option value="2026-11">November 2026</option>
            <option value="2026-10">October 2026</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary h-11">
          Search
        </button>
      </form>
      <p className="text-sm text-ink-2 py-4 border-b-2 border-ink">
        {!query.has('source') || query.get('source') === 'FEC'
          ? '2026 cycle · Committee contributions to candidates, including in-kind entries. Negative amounts can be adjustments. The FEC submission ID identifies each record.'
          : query.get('source') === 'CO'
            ? 'October and November 2026 · Colorado TRACER 2026 archive. Search by filer, category or record ID. Amended entries remain visible alongside corrections. Recipient names are omitted.'
            : 'October and November 2026 · State campaign expenditures, including adjustments and grouped expenses. New York covers payments with a named entity. These are filing entries, not reconciled totals.'}{' '}
        <Link className="link" href="/payments">
          Reset filters
        </Link>
      </p>
      {unavailable ? (
        <p className="py-6">
          This static copy cannot search federal contributions. Choose a state above, or search at{' '}
          <a className="link" href="https://www.fec.gov/data/receipts/">
            FEC.gov
          </a>
          .
        </p>
      ) : !items.length ? (
        <p className="py-6">
          No records here. Try another period, source or name. Missing records do not establish zero
          spending.
        </p>
      ) : null}
      <ul>
        {items.map((r) => (
          <li
            key={r.feed + r.key}
            className="grid gap-3 border-b border-rule py-5 md:grid-cols-[1fr_1fr_auto]"
          >
            <div className="min-w-0 wrap-anywhere">
              <p className="text-sm text-ink-2">
                {r.feed} · {r.day ?? 'Date unavailable'}
              </p>
              <h2 className="text-lg font-semibold">{r.payer}</h2>
              <p className="text-sm">
                {r.feed === 'FEC' && r.filer ? (
                  <Link className="link" href={`/committees?q=${encodeURIComponent(r.filer)}`}>
                    {r.filer} · Committee summary
                  </Link>
                ) : (
                  r.filer
                )}
              </p>
            </div>
            <div className="min-w-0 wrap-anywhere">
              <p className="text-sm text-ink-2">
                {r.feed === 'FEC'
                  ? 'Candidate campaign'
                  : r.feed === 'CO'
                    ? 'Expenditure type'
                    : 'Reported recipient'}
              </p>
              <p className="font-semibold">
                {r.feed === 'CO' ? r.category : (r.payee ?? r.reference ?? 'Recipient unavailable')}
              </p>
              {r.memberSlug && (
                <p className="text-sm flex flex-wrap gap-3">
                  {['Promises', 'Votes', 'Platform'].map((label) => (
                    <Link
                      key={label}
                      href={`/people/${r.memberSlug}#${label.toLowerCase()}`}
                      className="link"
                    >
                      {label}
                    </Link>
                  ))}
                </p>
              )}
              <p className="text-sm">
                {r.feed === 'CO'
                  ? [r.amended && 'Amended entry', r.amendment && 'Correction']
                      .filter(Boolean)
                      .join(' · ')
                  : r.category === '24K'
                    ? 'Direct contribution'
                    : r.category === '24Z'
                      ? 'In-kind contribution'
                      : r.category}
              </p>
            </div>
            <div className="md:text-right">
              <strong className="num text-xl">{usd.format(r.amountCents / 100)}</strong>
              <p className="text-sm">
                <a className="link" href={r.url}>
                  {r.feed === 'FEC'
                    ? `FEC · ${r.reference}`
                    : r.feed === 'CO'
                      ? 'TRACER archive'
                      : 'Source record'}{' '}
                  ↗
                </a>
              </p>
              <p className="text-xs text-ink-2">Retrieved {r.retrieved}</p>
            </div>
            <p className="col-span-full text-sm text-ink-2 wrap-anywhere">
              {r.feed === 'FEC' ? 'Submission' : 'Record'} {r.key}
              {r.feed !== 'FEC' && r.reference ? ` · Reference ${r.reference}` : ''}
            </p>
          </li>
        ))}
      </ul>
      <nav aria-label="Payment results" className="flex justify-between pt-5">
        {offset > 0 && (
          <Link className="btn" href={page(Math.max(0, offset - 25))}>
            Previous
          </Link>
        )}
        {next !== null && (
          <Link className="btn btn-primary ml-auto" href={page(next)}>
            Next 25 →
          </Link>
        )}
      </nav>
    </section>
  );
}
