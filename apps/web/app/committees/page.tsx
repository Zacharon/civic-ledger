import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DEMO_BUILD, STATIC_BUILD } from '@/lib/demo';
import { readOrInvalid } from '@/server/capabilities';
export const metadata = { title: 'Federal PACs and parties' };
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const metrics = [
  ['receipts', 'Total receipts'],
  ['disbursements', 'Disbursements'],
  ['cash', 'Cash on hand'],
  ['toCommittees', 'Given to committees'],
  ['independent', 'Independent spending'],
] as const;
export default async function Committees({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (DEMO_BUILD) notFound();
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.trim() : '';
  const state = typeof params.state === 'string' ? params.state.trim() : '';
  const sort = typeof params.sort === 'string' ? params.sort : 'name';
  const offset = Number(params.offset ?? 0);
  const result = await readOrInvalid('committees.list', {
    state: state || undefined,
    q,
    offset,
    ...Object.fromEntries([['sort', sort]]),
  });
  if (!result.ok)
    return (
      <section className="page-frame py-10">
        <h1 className="page-title">Invalid search</h1>
        <Link href="/committees" className="link">
          Reset search
        </Link>
      </section>
    );
  const { items, total, next, retrieved } = result.data;
  const active = metrics.find(([key]) => key === sort);
  const largest = active ? Number(items[0]?.[active[0]]) : 0;
  const page = (n: number) =>
    `/committees?${new URLSearchParams({ q, sort, state, offset: String(n) })}`;
  return (
    <section className="page-frame records-page py-6 sm:py-10">
      <div className="grid gap-5 pb-6 lg:grid-cols-[3fr_2fr] lg:items-end">
        <div>
          <Link href="/" className="text-sm link">
            Tabulist home
          </Link>
          <h1 className="page-title mt-5">Federal PACs and parties</h1>
          <p className="mt-3 hidden sm:block text-ink-2 text-lg">
            Follow money into and out of political committees in the 2025–26 cycle.
          </p>
        </div>
        <aside className="border-l-2 pl-5 text-sm leading-relaxed">
          <strong>FEC summary · {retrieved}</strong>
          <p>
            Each committee reports through its own date. Rankings include only reported amounts.
            Totals can include transfers between committees. The state filter uses the committee’s
            FEC mailing address. Spending may occur elsewhere.
          </p>
          <Link href="/directory" className="link">
            State and local records
          </Link>{' '}
          ·{' '}
          <Link href="/races" className="link">
            Federal races
          </Link>
        </aside>
      </div>
      <form
        key={`${q}-${sort}-${state}`}
        action="/committees"
        className="grid gap-3 bg-accent-wash p-4 md:grid-cols-[2fr_1fr_1.2fr_auto] md:items-end"
      >
        <label className="font-semibold text-sm">
          Committee name or FEC ID
          <input
            name="q"
            defaultValue={q}
            type="search"
            maxLength={100}
            placeholder="Search committees"
            className="field mt-1 block h-11 w-full bg-surface text-base font-normal"
          />
        </label>
        <label className="font-semibold text-sm">
          Mailing state
          <select
            name="state"
            defaultValue={state}
            className="field mt-1 block h-11 w-full bg-surface"
          >
            <option value="">All locations</option>
            {result.data.states.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="font-semibold text-sm">
          Order by
          <select
            name="sort"
            defaultValue={sort}
            className="field mt-1 block h-11 w-full bg-surface text-base font-normal"
          >
            <option value="name">Name</option>
            {metrics.map(([k, label]) => (
              <option key={k} value={k}>
                {label} ↓
              </option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary h-11 px-6" type="submit">
          Search
        </button>
      </form>
      <div className="flex flex-wrap justify-between gap-3 border-b-2 border-ink py-4">
        <strong className="num">
          {items.length ? `${offset + 1}–${offset + items.length} of ` : ''}
          {total.toLocaleString('en-US')} {total === 1 ? 'committee' : 'committees'}
        </strong>
        <Link className="link text-sm" href="/committees">
          Clear filters
        </Link>
      </div>
      <details className="py-3 border-b border-rule text-sm">
        <summary className="cursor-pointer font-semibold">How to read these figures</summary>
        <p className="mt-2 max-w-3xl">
          Receipts include more than contributions. Cash is the balance at the end of the report.
          Contributions to committees and independent spending can already be included in
          disbursements. Adding these columns would count some money twice. A missing or future
          reporting date makes the amounts unavailable.{' '}
          <a
            className="link"
            href="https://www.fec.gov/campaign-finance-data/pac-and-party-summary-file-description/"
          >
            FEC definitions
          </a>
        </p>
      </details>
      {!items.length && (
        <p className="py-8">
          No matches on this page.{' '}
          <Link className="link" href="/committees">
            See all committees
          </Link>
        </p>
      )}
      {active && largest > 0 && (
        <p className="py-2 text-sm text-ink-2">
          Bars compare {active[1].toLowerCase()} with the highest amount on this page,{' '}
          {dollars.format(largest)}.
        </p>
      )}
      <ul>
        {items.map((r) => (
          <li
            key={r.id}
            className="grid gap-4 py-5 border-b border-rule lg:grid-cols-[2fr_3fr] lg:gap-10"
          >
            <div className="min-w-0">
              <a href={r.url} className="text-sm underline underline-offset-4">
                FEC · {r.id} ↗
              </a>
              <span className="ml-3 text-sm">{r.state ?? 'Mailing state unavailable'}</span>
              {STATIC_BUILD ? null : (
                <Link className="link ml-3 text-sm" href={`/payments?q=${r.id}`}>
                  View candidate contributions
                </Link>
              )}
              <h2 className="mt-1 text-lg font-semibold leading-tight wrap-anywhere">{r.name}</h2>
              <p className="mt-2 text-sm text-ink-2">
                {r.future
                  ? 'Future reporting date · amounts withheld'
                  : r.through
                    ? `Through ${r.through}`
                    : 'Reporting date unavailable'}
              </p>
              {active && largest > 0 && Number(r[active[0]]) >= 0 && (
                <svg className="mt-3 h-2 w-full bg-sunk" aria-hidden="true">
                  <rect
                    width={`${String((Number(r[active[0]]) / largest) * 100)}%`}
                    height="100%"
                    fill="var(--bar)"
                  />
                </svg>
              )}
            </div>
            <dl className="grid gap-x-5 text-sm sm:grid-cols-2">
              {metrics.map(([key, label]) => (
                <div
                  key={key}
                  className={`flex flex-wrap justify-between gap-1 border-b border-rule py-1.5 ${key === sort ? 'font-bold text-accent' : ''}`}
                >
                  <dt>{label}</dt>
                  <dd className="num font-semibold">
                    {r[key] === null ? 'Unavailable' : dollars.format(Number(r[key]))}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <nav aria-label="Results" className="flex justify-between py-6">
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
