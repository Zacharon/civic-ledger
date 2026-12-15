import type { Capability } from '../capability';
import { addressLookup } from './address';
import { votesAttendance } from './attendance';
import { chamberComposition } from './chamber';
import { committeesList } from './committees';
import { curatedValidate } from './curated';
import { directoryList } from './directory';
import { districtsShape } from './districts';
import { explainersList } from './explainers';
import { exploreTable } from './explore';
import { exploreFacets } from './facets';
import { frameworksEvaluate, frameworksList } from './frameworks';
import { peopleGlance } from './glance';
import { moneySummary } from './money';
import { paymentsList } from './payments';
import { peopleCompare, peopleGet, peopleSearch } from './people';
import { policyAreas } from './policy';
import { peoplePortrait } from './portraits';
import { promisesList } from './promises';
import { racesGet, racesList } from './races';
import { scoresList } from './scores';
import { sourcesStatus } from './sources';
import { votesList } from './votes';

/**
 * The single list of capabilities. The web UI, `/api/v1` and MCP dispatch through it;
 * adapters must expose only `audience: 'public'` entries (see `publicCapabilities`).
 * `ingest.run@1` is operator-only and lives in packages/ingest (contract in contracts/ingest).
 */
export const registry = {
  'address.lookup': addressLookup,
  'payments.list': paymentsList,
  'committees.list': committeesList,
  'directory.list': directoryList,
  'people.search': peopleSearch,
  'people.get': peopleGet,
  'people.compare': peopleCompare,
  'people.glance': peopleGlance,
  'districts.shape': districtsShape,
  'people.portrait': peoplePortrait,
  'explore.table': exploreTable,
  'explore.facets': exploreFacets,
  'money.summary': moneySummary,
  'votes.list': votesList,
  'votes.attendance': votesAttendance,
  'chamber.composition': chamberComposition,
  'scores.list': scoresList,
  'promises.list': promisesList,
  'policy.areas': policyAreas,
  'races.list': racesList,
  'races.get': racesGet,
  'frameworks.list': frameworksList,
  'frameworks.evaluate': frameworksEvaluate,
  'sources.status': sourcesStatus,
  'explainers.list': explainersList,
  'curated.validate': curatedValidate,
} as const;

export type Registry = typeof registry;
export type CapabilityName = keyof Registry;

export function isCapabilityName(name: string): name is CapabilityName {
  return Object.hasOwn(registry, name);
}

/** Capabilities an anonymous reader (human or agent) may call. */
export function publicCapabilities(): Capability[] {
  return Object.values(registry).filter((c) => c.audience === 'public');
}
