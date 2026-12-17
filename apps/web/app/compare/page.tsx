import { CapabilityError } from '@civic-ledger/core';
import { X } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { CSSProperties } from 'react';
import { ShareBar } from '@/components/charts/share-bar';
import { MetricCell, metricValue } from '@/components/explore/cell';
import { PartyChip } from '@/components/party-chip';
import { PortraitThumb } from '@/components/portrait-thumb';
import {
  compareHref,
  exploreHref,
  COMPARE_MAX as MAX,
  parseCompareIds as parseIds,
  profileHref,
} from '@/lib/compare-list';
import { allColumns, COLUMN_GROUPS, type ColumnDef } from '@/lib/explore-columns';
import { chamberLabel, formatNumber, formerLabel, seatLabel } from '@/lib/format';
import { read } from '@/server/capabilities';

export const metadata: Metadata = {
  title: 'Compare',
  description: 'Two to four members of Congress side by side, with how often they voted alike.',
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function ComparePage({ searchParams }: PageProps<'/compare'>) {
  const query = await searchParams;
  const ids = parseIds(first(query.ids));
  const add = first(query.add)?.trim().slice(0, 100) ?? '';

  // "Add a member": one match goes straight in; several become a choice list.
  const matches =
    add && ids.length < MAX ? await read('people.search', { q: add, limit: 8 }) : null;
  const candidates = matches?.items.filter((m) => !ids.includes(m.slug)) ?? [];
  if (matches && candidates.length === 1 && candidates[0]) {
    redirect(compareHref([...ids, candidates[0].slug]));
  }

  const comparison = ids.length >= 2 ? await compare(ids) : null;
  const scorecards = (await read('explore.table', { limit: 1 })).scorecardColumns;
  const columns = allColumns(scorecards);
  const single = ids.length === 1 && ids[0] ? await profileName(ids[0]) : null;

  return (
    <div className="page-frame pt-8 sm:pt-10">
      <header className="max-w-3xl">
        <h1 className="page-title">Compare members</h1>
        <p className="mt-3 text-ink-2">
          Two to four members in aligned columns, every row from the same table. Vote agreement
          counts only roll calls where both voted yea or nay.
        </p>
      </header>

      <form action="/compare" className="mt-8 flex max-w-xl flex-col gap-1.5">
        <label htmlFor="compare-add" className="text-sm font-semibold">
          Add a member{ids.length > 0 ? ` (${ids.length} of ${MAX} chosen)` : ''}
        </label>
        <div className="flex gap-2">
          <input type="hidden" name="ids" value={ids.join(',')} />
          <input
            id="compare-add"
            name="add"
            type="search"
            required
            maxLength={100}
            defaultValue={add}
            disabled={ids.length >= MAX}
            placeholder={ids.length >= MAX ? 'Remove a member to add another' : 'Name'}
            autoComplete="off"
            className="field flex-1"
          />
          <button type="submit" className="btn btn-primary" disabled={ids.length >= MAX}>
            Add
          </button>
        </div>
        {ids.length > 0 && ids.length < MAX ? (
          <p className="text-sm text-ink-2">
            Or{' '}
            <Link href={exploreHref(ids)} className="link">
              pick from the table
            </Link>
            : open any member’s profile and choose “Add to comparison”. Your choices stay in the
            link.
          </p>
        ) : null}
      </form>

      {matches ? (
        <div className="mt-4 max-w-xl" role="status">
          {candidates.length === 0 ? (
            <p className="text-ink-2">
              No member matches “{add}”. Check the spelling or try a last name.
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-2">Several members match “{add}”. Choose one:</p>
              <ul className="mt-2 divide-y divide-rule border-y border-rule">
                {candidates.map((m) => (
                  <li key={m.slug}>
                    <Link
                      href={compareHref([...ids, m.slug])}
                      className="flex min-h-11 items-center justify-between gap-3 py-2 hover:text-accent"
                    >
                      <span className="font-medium">{m.fullName}</span>
                      <span className="flex items-center gap-2 text-sm text-ink-2">
                        <PartyChip party={m.party} />
                        {seatLabel(m.chamber, m.state, m.district)}
                        {m.isCurrent ? null : (
                          <span className="text-ink-3">{formerLabel(m, 'Former')}</span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}

      {ids.length < 2 ? (
        <div className="mt-10 grid gap-x-10 gap-y-4 border-t-2 border-ink border-b border-b-rule py-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 className="subsection-title">
              {ids.length === 0 ? 'Choose two to four members' : 'Add one more member to compare'}
            </h2>
            <p className="mt-2 max-w-prose text-ink-2">
              Search by name above, or browse the table, open a profile and choose “Add to
              comparison”.
              {single ? (
                <>
                  {' '}
                  Chosen so far: <span className="font-semibold text-ink">{single}</span>.
                </>
              ) : null}
            </p>
          </div>
          <Link href={exploreHref(ids)} className="btn btn-secondary justify-self-start">
            Browse the table
          </Link>
        </div>
      ) : comparison && 'missing' in comparison ? (
        <div role="alert" className="mt-10 rounded-panel border border-control bg-surface p-6">
          <h2 className="subsection-title">A member in this link was not found</h2>
          <p className="mt-2 text-ink-2">{comparison.missing}</p>
          <Link href="/compare" className="btn btn-secondary mt-4">
            Start over
          </Link>
        </div>
      ) : comparison ? (
        <>
          <ComparePhone
            people={comparison.people}
            ids={ids}
            groups={COLUMN_GROUPS.map((group) => ({
              id: group.id,
              label: group.label,
              rows: columns.filter((c) => c.group === group.id),
            }))}
          />

          <section
            // Four members need about 1140px; until 1280px they keep the stacked layout instead of scrolling sideways.
            className={`relative mt-10 hidden overflow-x-auto bg-paper ${comparison.people.length > 3 ? 'xl:block' : 'lg:block'}`}
            aria-label="Comparison table"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard reachable
            tabIndex={0}
          >
            <table className="w-full min-w-[40rem] border-separate border-spacing-0 text-sm">
              <caption className="sr-only">
                Side-by-side comparison of {comparison.people.map((p) => p.fullName).join(', ')}
              </caption>
              <thead>
                <tr>
                  <td className="sticky left-0 z-[1] w-48 border-b-2 border-ink bg-paper" />
                  {comparison.people.map((p) => (
                    <th
                      key={p.slug}
                      scope="col"
                      className="border-b-2 border-ink px-4 pt-3 pb-4 text-left align-top font-normal"
                    >
                      <PortraitThumb url={p.portraitUrl} size="md" />
                      <Link
                        href={profileHref(p.slug, ids)}
                        className="link-quiet compare-name mt-2 block"
                      >
                        {p.fullName}
                      </Link>
                      <span className="mt-1.5 flex items-center gap-2 text-ink-2">
                        <PartyChip party={p.party} />
                        {chamberLabel(p.chamber)} · {seatLabel(p.chamber, p.state, p.district)}
                      </span>
                      {p.isCurrent ? null : (
                        <span className="mt-1 block text-sm text-ink-3">{formerLabel(p)}</span>
                      )}
                      <Link
                        href={compareHref(ids.filter((id) => id !== p.slug))}
                        className="mt-2 inline-flex min-h-9 items-center gap-1 text-ink-3 hover:text-ink"
                      >
                        <X aria-hidden="true" strokeWidth={1.75} className="size-3.5" />
                        Remove<span className="sr-only"> {p.fullName}</span>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              {COLUMN_GROUPS.map((group) => {
                const rows = columns.filter((c) => c.group === group.id);
                if (rows.length === 0) return null;
                return (
                  <tbody key={group.id}>
                    <tr>
                      <th
                        scope="colgroup"
                        colSpan={comparison.people.length + 1}
                        className="sticky left-0 border-b border-rule bg-sunk px-4 pt-5 pb-1.5 text-left text-xs font-semibold tracking-wide text-ink-2 uppercase"
                      >
                        {group.label}
                      </th>
                    </tr>
                    {rows.map((c) => (
                      <tr key={c.id}>
                        <th
                          scope="row"
                          className="sticky left-0 z-[1] border-b border-rule bg-paper px-4 py-2.5 text-left font-normal text-ink-2"
                        >
                          {c.label}
                          {c.scorecard ? (
                            <span className="block text-xs text-ink-3">
                              Self-described: {c.scorecard.selfDescribedOrientation}
                            </span>
                          ) : null}
                        </th>
                        {comparison.people.map((p) => (
                          <td
                            key={p.slug}
                            className="border-b border-rule px-4 py-2.5 [&>span]:justify-start"
                            data-slug={p.slug}
                            data-column={c.id}
                            data-value={metricValue(c, p)}
                          >
                            <MetricCell column={c} row={p} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </section>

          <section aria-labelledby="agreement" className="mt-12 max-w-3xl">
            <h2 id="agreement" className="section-title">
              How often they voted alike
            </h2>
            <p className="mt-1.5 text-sm text-ink-2">
              Share of roll calls where both cast a yea or nay and the positions matched.
            </p>
            <ul className="mt-4 divide-y divide-rule border-y border-rule">
              {comparison.voteAgreement.map((pair) => {
                const find = (slug: string) => comparison.people.find((p) => p.slug === slug);
                const name = (slug: string) => find(slug)?.fullName ?? slug;
                const crossChamber = find(pair.a)?.chamber !== find(pair.b)?.chamber;
                return (
                  <li
                    key={`${pair.a}-${pair.b}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                    data-pair={`${pair.a},${pair.b}`}
                    data-value={JSON.stringify([pair.agreed, pair.sharedVotes, pair.rate])}
                  >
                    <span>
                      {name(pair.a)} <span className="text-ink-3">and</span> {name(pair.b)}
                    </span>
                    <span className="flex items-center gap-4 text-sm text-ink-2">
                      {pair.sharedVotes === 0 ? (
                        crossChamber ? (
                          'Different chambers, so no shared roll calls'
                        ) : (
                          'No shared roll calls'
                        )
                      ) : (
                        <>
                          <span className="num">
                            {formatNumber(pair.agreed)} of {formatNumber(pair.sharedVotes)}
                          </span>
                          <ShareBar share={pair.rate} />
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}

type ComparedPerson = Awaited<ReturnType<typeof read<'people.compare'>>>['people'][number];

/**
 * Phones: every member stays on screen. Names stick to the top of the window, each metric's
 * label takes a full row, and its values sit beneath in equal columns, so comparing never
 * needs sideways scrolling. Same cells as the table, rendered once for each layout.
 */
function ComparePhone({
  people,
  ids,
  groups,
}: {
  people: ComparedPerson[];
  ids: string[];
  groups: { id: string; label: string; rows: ColumnDef[] }[];
}) {
  const columnsStyle = {
    gridTemplateColumns: `repeat(${people.length}, minmax(0, 1fr))`,
  } as CSSProperties;
  return (
    <section
      aria-label="Comparison"
      className={`mt-8 border-b border-rule ${people.length > 3 ? 'xl:hidden' : 'lg:hidden'}`}
    >
      <ul
        className="sticky top-0 z-[2] grid gap-x-2 border-y-2 border-y-ink bg-paper px-0"
        style={columnsStyle}
      >
        {people.map((p) => (
          <li key={p.slug} className="min-w-0">
            <Link
              href={profileHref(p.slug, ids)}
              className="link-quiet flex min-h-11 items-center py-1 text-sm leading-tight font-semibold wrap-anywhere"
            >
              {p.fullName}
            </Link>
          </li>
        ))}
      </ul>
      <div className="grid gap-x-2 border-b border-rule px-0 py-2" style={columnsStyle}>
        {people.map((p) => (
          <div key={p.slug} className="min-w-0 text-xs text-ink-2">
            <PortraitThumb url={p.portraitUrl} size="md" />
            <span className="mt-2 block">
              <PartyChip party={p.party} />
            </span>
            <span className="mt-1 block">
              {chamberLabel(p.chamber)} · {seatLabel(p.chamber, p.state, p.district)}
            </span>
            {p.isCurrent ? null : <span className="mt-1 block text-ink-3">{formerLabel(p)}</span>}
            <Link
              href={compareHref(ids.filter((id) => id !== p.slug))}
              className="flex min-h-11 items-center text-xs wrap-anywhere text-ink-2 hover:text-ink"
            >
              Remove<span className="sr-only"> {p.fullName}</span>
            </Link>
          </div>
        ))}
      </div>
      {groups.map((group) =>
        group.rows.length === 0 ? null : (
          <div key={group.id}>
            <p className="border-b border-rule px-0 pt-5 pb-1.5 text-xs font-semibold tracking-wide text-ink-2 uppercase">
              {group.label}
            </p>
            <dl>
              {group.rows.map((c) => (
                <div
                  key={c.id}
                  className="grid gap-x-2 gap-y-1 border-b border-rule px-0 py-2.5 last:border-b-0"
                  style={columnsStyle}
                >
                  <dt className="col-span-full text-xs text-ink-2">
                    {c.label}
                    {c.scorecard ? (
                      <span className="block text-ink-3">
                        Self-described: {c.scorecard.selfDescribedOrientation}
                      </span>
                    ) : null}
                  </dt>
                  {people.map((p) => (
                    <dd key={p.slug} className="cmp-value min-w-0 text-sm break-words">
                      <span className="sr-only">{p.fullName}: </span>
                      <MetricCell column={c} row={p} />
                    </dd>
                  ))}
                </div>
              ))}
            </dl>
          </div>
        ),
      )}
    </section>
  );
}

async function profileName(slug: string): Promise<string | null> {
  try {
    return (await read('people.get', { slug })).person.fullName;
  } catch (error) {
    if (error instanceof CapabilityError && error.code === 'not_found') return null;
    throw error;
  }
}

async function compare(ids: string[]) {
  try {
    return await read('people.compare', { slugs: ids });
  } catch (error) {
    if (error instanceof CapabilityError && error.code === 'not_found') {
      return { missing: error.message };
    }
    throw error;
  }
}
