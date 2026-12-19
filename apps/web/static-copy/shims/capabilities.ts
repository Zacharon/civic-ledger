/**
 * The static copy's `@/server/capabilities`: the same page components call `read`, answered in
 * the browser. Directory, committee and state payment records ship with the code and run the
 * real capability handlers; member records come from JSON the build wrote.
 */
import type { CapabilityName } from '@civic-ledger/core';
import { CapabilityError } from '../../../../packages/core/src/errors';
import { exploreTable } from '../explore';

// biome-ignore lint/suspicious/noExplicitAny: one dispatcher for several capability shapes.
type Any = any;

const files = new Map<string, Promise<Any>>();
function data(name: string): Promise<Any> {
  let file = files.get(name);
  if (!file) {
    file = fetch(`/_data/${name}.json`).then((res) => {
      if (!res.ok) throw new Error(`Could not load ${name}`);
      return res.json();
    });
    files.set(name, file);
    file.catch(() => files.delete(name));
  }
  return file;
}

// Loaded on first use: the directory and payment editions are megabytes each.
const local: Partial<Record<CapabilityName, () => Promise<Any>>> = {
  'committees.list': async () =>
    (await import('../../../../packages/core/src/capabilities/committees')).committeesList,
  'directory.list': async () =>
    (await import('../../../../packages/core/src/capabilities/directory')).directoryList,
  'payments.list': async () =>
    (await import('../../../../packages/core/src/capabilities/payments')).paymentsList,
};

const notFound = (message: string) => new CapabilityError('not_found', message);

async function run(name: CapabilityName, input: Any): Promise<Any> {
  // The server's input rule; the in-browser table has no schema to enforce it.
  if (name === 'explore.table' && input.filters?.district !== undefined && !input.filters.state)
    throw new CapabilityError('invalid_input', 'district needs state', {
      issues: [{ path: 'district', message: 'district needs state' }],
    });
  const loader = local[name];
  if (loader) {
    const capability = await loader();
    const parsed = capability.input.safeParse(input);
    if (!parsed.success) throw new CapabilityError('invalid_input', 'Invalid filters');
    return capability.handler({}, parsed.data);
  }
  if (name === 'sources.status') return data('sources');
  if (name === 'explore.facets') return data(`facets-${input.scope ?? 'current'}`);
  const { rows, scorecardColumns } = await data('members');
  if (name === 'explore.table') return exploreTable(rows, scorecardColumns, input);
  const bySlug = new Map<string, Any>(rows.map((r: Any) => [r.slug, r]));
  const member = (slug: string) => {
    const row = bySlug.get(slug);
    if (!row) throw notFound(`No person with slug: ${slug}`);
    return row;
  };
  if (name === 'people.get') return { person: { fullName: member(input.slug).fullName } };
  if (name === 'people.search') {
    const needle = String(input.q).toLowerCase();
    const found = rows
      .filter((r: Any) => r.fullName.toLowerCase().includes(needle))
      .sort((a: Any, b: Any) => Number(b.isCurrent) - Number(a.isCurrent));
    return { items: found.slice(0, input.limit ?? 50), total: found.length };
  }
  if (name === 'people.compare') {
    const slugs: string[] = input.slugs;
    const people = slugs.map(member);
    // Not `not_found`: the page would say a member who exists was not found.
    if (people.some((p) => !p.isCurrent))
      throw new Error('This static copy compares current members only');
    const agreement = await data('agreement');
    return {
      people,
      voteAgreement: slugs.flatMap((a, i) =>
        slugs.slice(i + 1).map((b) => {
          const pair = agreement[[a, b].sort().join(' ')] ?? { sharedVotes: 0, agreed: 0 };
          const rate = pair.sharedVotes > 0 ? pair.agreed / pair.sharedVotes : null;
          return { a, b, ...pair, rate };
        }),
      ),
    };
  }
  throw new Error(`The static copy cannot answer ${name}`);
}

export const read = (name: CapabilityName, input: unknown): Promise<Any> => run(name, input);

export async function readOrInvalid(name: CapabilityName, input: unknown): Promise<Any> {
  try {
    return { ok: true, data: await run(name, input) };
  } catch (error) {
    if (error instanceof CapabilityError && error.code === 'invalid_input')
      return { ok: false, error };
    throw error;
  }
}
