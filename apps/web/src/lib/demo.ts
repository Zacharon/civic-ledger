/**
 * True only in the public demo build (`scripts/demo/build.ts`), which compiles
 * `NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1` into every server and client bundle. The demo serves the
 * fictional dev seed and must show the demo-data banner on every page.
 */
export const DEMO_BUILD = process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1';

/**
 * True only in the public snapshot build (`scripts/snapshot/build.ts`), which loads real public
 * records from the official sources at build time and compiles
 * `NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT=1` in. A build with both flags is a demo: the banner that
 * says the data is invented always wins.
 */
export const SNAPSHOT_BUILD = !DEMO_BUILD && process.env.NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT === '1';

/** When the snapshot build loaded its data (ISO 8601, UTC), compiled in by the build. */
export const SNAPSHOT_AT = process.env.NEXT_PUBLIC_CIVIC_LEDGER_SNAPSHOT_AT ?? '';

/**
 * True only in a snapshot build whose pages will be saved as files
 * (docs/DEPLOY_CLOUDFLARE_STATIC.md): pages leave out what needs a running server.
 */
export const STATIC_BUILD = process.env.NEXT_PUBLIC_CIVIC_LEDGER_STATIC === '1';

/** Which database the build ships inside itself, if any. */
export type BundledData = 'demo' | 'snapshot';
export const BUNDLED_DATA: BundledData | null = DEMO_BUILD
  ? 'demo'
  : SNAPSHOT_BUILD
    ? 'snapshot'
    : null;

/** The banner: what is invented, and that it describes no real officeholder. */
export const DEMO_HEADLINE = 'Demo data, not real officeholders.';
export const DEMO_DETAIL =
  'The members, states, dollar amounts, votes, scores and promises on this site are invented for testing and describe no real person. Their source links point to placeholder addresses at example.org.';

/** The snapshot build's notice: real records, a fixed load date, and where to check them. */
export const SNAPSHOT_HEADLINE = 'Public beta.';
export function snapshotDetail(at: string = SNAPSHOT_AT): string {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(at)?.[0];
  const loaded = day ? `were last loaded on ${day} (UTC)` : 'are loaded when the site is built';
  return `Congressional records from official public sources ${loaded}. State and local records have a separate source date. Check each figure at its source before relying on it.`;
}
