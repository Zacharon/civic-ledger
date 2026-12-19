import { directoryPhotoCoverage } from '@civic-ledger/core';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PortraitThumb } from '@/components/portrait-thumb';
import { DEMO_BUILD, STATIC_BUILD } from '@/lib/demo';
import { STATE_NAMES } from '@/lib/states';
import { readOrInvalid } from '@/server/capabilities';

export const metadata = { title: 'State and local records' };
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
function money(value?: string | null) {
  return value == null ? 'Unavailable' : usd.format(Number(value));
}
const fields = ['q', 'state', 'kind', 'level', 'year', 'sort', 'district', 'place'] as const;
export default async function Directory({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (DEMO_BUILD) notFound();
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of fields) {
    const v = params[key];
    if (typeof v === 'string' && v.trim()) query.set(key, v.trim());
  }
  const offset = Number(params.offset ?? 0);
  const result = await readOrInvalid('directory.list', { ...Object.fromEntries(query), offset });
  if (!result.ok)
    return (
      <section className="page-frame py-10">
        <h1 className="page-title">Invalid directory filters</h1>
        <Link href="/directory" className="underline">
          Clear filters
        </Link>
      </section>
    );
  const { total, retrieved, states } = result.data;
  // With no filter the full list is tens of thousands of mixed records in name order, which
  // helps nobody find a person: the page offers the states and the search instead.
  const browsing = query.size > 0;
  const items = browsing ? result.data.items : [];
  const next = browsing ? result.data.next : null;
  function page(n: number) {
    const url = new URLSearchParams(query);
    url.set('offset', String(n));
    return `/directory?${url}`;
  }
  return (
    <section className="page-frame records-page py-4 sm:py-8">
      <div className="grid gap-3 pb-4 sm:gap-5 sm:pb-7 lg:grid-cols-[3fr_2fr] lg:items-end">
        <div>
          <Link href="/" className="text-sm font-semibold text-accent underline">
            Tabulist home
          </Link>
          <h1 className="page-title mt-4">State and local records</h1>
          <p className="mt-3 hidden sm:block max-w-xl text-lg text-ink-2">
            Find your state legislators, local officials and campaign filings.
          </p>
        </div>
        <aside className="border-l-2 border-accent pl-5 text-sm leading-relaxed">
          <strong>Base records · {retrieved}</strong>
          <p>
            All 50 state rosters, selected mayors, councils, county boards and school boards. Denver
            and San Francisco appear under both city and county filters. This directory includes
            Washington filings for 2025 and 2026. Choose Filing to search additional state and local
            indexes.
          </p>
          <p className="mt-2">
            <Link href="/explore" className="link-quiet underline">
              Congress
            </Link>{' '}
            ·{' '}
            <Link href="/races" className="link-quiet underline">
              Federal races
            </Link>{' '}
            ·{' '}
            <Link className="underline" href="/committees">
              PACs and parties
            </Link>{' '}
            ·{' '}
            <Link className="link" href="/payments?source=WA">
              Campaign payments
            </Link>
          </p>
        </aside>
      </div>
      <form
        key={query.toString()}
        action="/directory"
        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-3 border-t-2 border-ink bg-accent-wash p-3 sm:p-4 lg:grid-cols-[2fr_1fr_1.25fr_1fr_1.5fr_auto] lg:items-end"
      >
        {query.has('place') && (
          <label className="col-span-full">
            Exact jurisdiction{' '}
            <input className="field" name="place" defaultValue={query.get('place') ?? ''} />
          </label>
        )}
        {query.has('district') && (
          <label className="col-span-full">
            District{' '}
            <input className="field" name="district" defaultValue={query.get('district') ?? ''} />
          </label>
        )}
        <label className="col-span-2 text-sm font-semibold lg:col-span-1">
          Name, place or office
          <input
            type="search"
            name="q"
            maxLength={100}
            defaultValue={query.get('q') ?? ''}
            placeholder="Try King County"
            className="field mt-1 block h-11 w-full bg-surface text-base font-normal"
          />
        </label>
        {(
          [
            ['state', 'State', states],
            [
              'kind',
              'Record',
              ['Officeholder', 'Candidate', 'Committee', 'Filing', 'Election', 'Historical'],
            ],
            ['year', 'Year or cycle', ['2026', '2025', '2024', '2022']],
            [
              'level',
              'Government',
              ['State', 'County', 'City', 'City and county', 'School board', 'Other'],
            ],
          ] as const
        ).map(([key, label, choices]) => (
          <label key={key} className="min-w-0 text-sm font-semibold">
            {label}
            <select
              name={key}
              defaultValue={query.get(key) ?? ''}
              className="field mt-1 block h-11 w-full bg-surface px-1 text-base font-normal"
            >
              <option value="">All</option>
              {choices.map((v) => (
                <option key={v} value={v}>
                  {v === 'City and county' ? 'City-county' : v}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="submit"
          className="btn btn-primary order-last lg:order-none col-span-2 h-11 px-5 lg:col-span-1"
        >
          Search
        </button>
        <label className="col-span-full flex flex-wrap items-center gap-2 text-sm font-semibold">
          Order by
          <select
            name="sort"
            defaultValue={query.get('sort') ?? ''}
            className="field max-w-full bg-surface text-base font-normal"
          >
            <option value="">Name</option>
            <option value="received">Most contributions ($)</option>
            <option value="spent">Most expenditures ($)</option>
          </select>
          <span className="font-normal text-ink-2">
            Only reported amounts appear in money rankings.
          </span>
        </label>
      </form>
      <div className="mt-4 border-l-2 border-accent pl-4 text-sm leading-relaxed">
        <p>
          <Link
            className="link"
            href={`/directory?kind=Election&state=${query.get('state') ?? ''}`}
          >
            State candidates
          </Link>{' '}
          · 2026 except New Jersey (2025). A listing does not establish victory or campaign income.
        </p>
        <p>
          Names and contests adapted from{' '}
          <a className="link" href="https://www.callthemap.com/results">
            Call the Map
          </a>{' '}
          (
          <a className="link" href="https://creativecommons.org/licenses/by/4.0/">
            CC BY 4.0
          </a>
          ) and{' '}
          <a className="link" href="https://civicapi.org">
            civicAPI
          </a>
          , with official lists from Vermont and New Jersey.
        </p>
        <p>
          <Link
            className="link"
            href={`/directory?kind=Historical&state=${query.get('state') ?? ''}`}
          >
            Historical legislative candidates
          </Link>{' '}
          · 2022 or 2024 cycle from Adam Bonica’s{' '}
          <a className="link" href="https://data.stanford.edu/dime">
            DIME 4.0, Stanford University Libraries
          </a>
          .
        </p>
        {query.has('state') && (
          <Link className="link" href={`/committees?state=${query.get('state')}`}>
            Federal committees with a {query.get('state')} mailing address
          </Link>
        )}
      </div>
      {result.data.filingPortals.length > 0 && (
        <details className="border-b border-rule py-4 text-sm" open={query.has('state')}>
          <summary className="font-semibold cursor-pointer text-accent">
            Campaign records by state ({result.data.filingPortals.length})
          </summary>
          <p className="mt-2 max-w-3xl">
            State websites link to original reports. Indexed records come from the sources linked in
            each row. Arizona, Oregon and Wisconsin cover selected cities. Michigan, North Carolina
            and Ohio show candidate or ballot listings, with Ohio limited to Franklin County. Idaho
            entries are spending chart labels and may include surnames alone.
          </p>
          <ul className="grid gap-3 mt-4 md:grid-cols-2">
            {result.data.filingPortals.map((p) => (
              <li key={p.state}>
                <a href={p.url} className="link">
                  {p.state} · {p.publisher} ↗
                </a>
                {result.data.filingCounts[p.state] ? (
                  <p>
                    <Link className="link" href={`/directory?kind=Filing&state=${p.state}`}>
                      Browse {result.data.filingCounts[p.state]?.toLocaleString('en-US')} indexed
                      records
                    </Link>
                  </p>
                ) : (
                  <p className="text-ink-2 text-xs">
                    {p.checked} ·{' '}
                    {p.evidence === 'search index'
                      ? 'Found via search. Direct access unconfirmed.'
                      : p.evidence === 'application shell'
                        ? 'Requires JavaScript'
                        : 'Publisher page checked'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {query.size === 0 ? (
        <section aria-labelledby="by-state" className="mt-6 border-t-2 border-ink pt-5">
          <h2 id="by-state" className="section-title">
            Officials by state
          </h2>
          <p className="mt-1 max-w-3xl text-ink-2">
            Choose a state to see its legislators, statewide officials and the local officials on
            file, or search by name above.
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-5">
            {states
              .filter((code) => STATE_NAMES[code])
              .map((code) => (
                <li key={code} className="border-b border-rule">
                  <Link
                    className="link-quiet flex min-h-11 items-center"
                    href={`/directory?${new URLSearchParams({ state: code, kind: 'Officeholder' })}`}
                  >
                    {STATE_NAMES[code]}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink py-4">
        <strong className="num">
          {items.length ? `${offset + 1}–${offset + items.length} of ` : ''}
          {total.toLocaleString('en-US')} records
          {browsing ? '' : ' on file. Choose a state or search to list them.'}
        </strong>
        {browsing ? (
          <Link className="text-sm underline" href="/directory">
            Clear filters
          </Link>
        ) : null}
      </div>
      <details className="border-b border-rule py-3 text-sm text-ink-2">
        <summary className="cursor-pointer font-semibold">What counts as a record?</summary>
        <p className="mt-2 max-w-3xl">
          Filing indexes show publisher records, which may include historical registrations. Filing
          year filters apply only to dated filings. Rosters may lag office changes. A filing can
          include a withdrawn candidate and does not establish who won. Contributions and
          expenditures are reported by campaigns or committees, not personal income. Unavailable
          means a report or amount is missing.
        </p>
        <p className="mt-2 max-w-3xl">
          A combined government appears once and matches both city and county filters where
          identified. Other includes special districts and filings without a clear level. Filing
          year excludes officeholders. Missing places have no confirmed coverage here.
        </p>
        {STATIC_BUILD ? (
          <p className="mt-2 max-w-3xl">This static copy leaves out state officeholder photos.</p>
        ) : DEMO_BUILD ? null : (
          <PhotoCoverage />
        )}
      </details>
      {browsing && !items.length && (
        <p className="py-10">
          No records on this page. Try fewer filters or{' '}
          <Link href="/directory" className="underline">
            browse all records
          </Link>
          .
        </p>
      )}
      <ul>
        {items.map((r) => (
          <li
            key={r.id}
            className="grid gap-3 border-b border-rule py-5 hover:bg-surface md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-6"
          >
            <div className={r.kind === 'Officeholder' ? 'flex min-w-0 gap-4' : 'min-w-0'}>
              {r.kind === 'Officeholder' ? (
                <PortraitThumb url={r.photo?.url ?? null} size="md" />
              ) : null}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-accent">
                  {r.kind} {r.year} · {r.state}
                </div>
                <h2 className="mt-1 text-xl leading-tight font-semibold wrap-anywhere">{r.name}</h2>
                <a
                  href={r.url}
                  className="mt-2 inline-block text-sm text-ink-2 underline underline-offset-4"
                >
                  {r.source === 'pdc'
                    ? `WA disclosure · ${r.id}`
                    : r.source === 'king'
                      ? 'King County Council'
                      : r.kind === 'Historical' || r.kind === 'Election'
                        ? `Candidate source · ${r.retrieved}`
                        : r.kind === 'Filing'
                          ? `${/\.(zip|xlsx|txt|csv)$/i.test(r.url) ? 'Download source file' : 'Publisher'} · ${r.retrieved}`
                          : r.retrieved
                            ? `Official roster · ${r.retrieved}`
                            : 'Open States'}{' '}
                  ↗
                </a>
                {r.photo ? (
                  <p className="mt-1 text-xs text-ink-3" data-photo-credit>
                    Photo: {r.photo.credit ?? 'author not stated'} ·{' '}
                    {r.photo.licenceUrl ? (
                      <a className="underline underline-offset-2" href={r.photo.licenceUrl}>
                        {r.photo.licence}
                      </a>
                    ) : (
                      r.photo.licence
                    )}{' '}
                    ·{' '}
                    <a className="underline underline-offset-2" href={r.photo.file}>
                      file page
                    </a>{' '}
                    via Wikipedia
                  </p>
                ) : null}
              </div>
            </div>
            <div>
              <div className="font-medium">{r.office}</div>
              <p className="text-sm text-ink-2">
                {r.level}
                {r.place !== r.state && (
                  <>
                    {' '}
                    ·{' '}
                    <Link
                      className="link"
                      href={`/directory?${new URLSearchParams({ state: r.state, place: r.place })}`}
                    >
                      {r.place}
                    </Link>
                  </>
                )}
              </p>
              {r.status && <p className="mt-1 text-sm text-ink-2">{r.status}</p>}
            </div>
            {r.kind === 'Election' || r.kind === 'Historical' ? (
              <p className="text-sm">
                {r.kind === 'Historical' ? 'Historical cycle' : 'Election listing'} · {r.year}
              </p>
            ) : r.kind === 'Filing' ? (
              <div className="text-sm wrap-anywhere">
                {r.publisherId && <>Source ID · {r.publisherId}</>}
                {r.state === 'CO' && (
                  <p>
                    <Link
                      className="link"
                      href={`/payments?source=CO&q=${encodeURIComponent(r.publisherId ?? '')}`}
                    >
                      Search October and November expenditures
                    </Link>
                  </p>
                )}
              </div>
            ) : r.kind === 'Officeholder' ? (
              <p className="text-sm text-ink-2">
                {r.term ? `Listed term ends ${r.term}` : 'Roster entry'}
              </p>
            ) : (
              <dl className="text-sm">
                {[
                  ['Contributions', r.received],
                  ['Expenditures', r.spent],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex flex-wrap justify-between gap-2 border-b border-rule py-1"
                  >
                    <dt>{label}</dt>
                    <dd className="num font-semibold">{money(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
      <nav aria-label="Results" className="flex justify-between py-6">
        {offset > 0 && (
          <Link className="btn" href={page(Math.max(offset - 25, 0))}>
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

/** Photos follow what Wikipedia has, so how many officeholders have one is stated, not implied. */
function PhotoCoverage() {
  const { photos, linked } = directoryPhotoCoverage();
  return (
    <p className="mt-2 max-w-3xl" data-photo-coverage>
      Photos: {photos.toLocaleString('en-US')} of the {linked.toLocaleString('en-US')} state
      officeholders whose Open States record links a Wikipedia article have a freely licensed lead
      photo there. A blank frame means none was found, not that anything is wrong with the record.
      Candidates and filings never show photos.
    </p>
  );
}
