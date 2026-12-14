/**
 * True only in the public demo build (`scripts/demo/build.ts`), which compiles
 * `NEXT_PUBLIC_CIVIC_LEDGER_DEMO=1` into every server and client bundle. The demo serves the
 * fictional dev seed and must show the demo-data banner on every page.
 */
export const DEMO_BUILD = process.env.NEXT_PUBLIC_CIVIC_LEDGER_DEMO === '1';

/** The banner: what is invented, and that it describes no real officeholder. */
export const DEMO_HEADLINE = 'Demo data, not real officeholders.';
export const DEMO_DETAIL =
  'Every member, party, state, dollar amount, vote, score and promise on this site is invented for testing. None of it describes a real person, and its source links point to placeholder addresses at example.org.';
