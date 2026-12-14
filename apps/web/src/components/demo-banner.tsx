import { DEMO_BUILD, DEMO_DETAIL, DEMO_HEADLINE } from '@/lib/demo';

/**
 * The demo-data notice at the top of every page of the public demo build. Not dismissible:
 * every view, including a deep link to one record, states that the data is invented.
 * Renders nothing in a normal build.
 */
export function DemoBanner() {
  if (!DEMO_BUILD) return null;
  return (
    <section
      aria-label="Demo data notice"
      data-demo-banner
      className="border-b-2 border-ink bg-surface-sunk"
    >
      <p className="page-frame py-3 text-sm text-ink">
        <strong className="font-semibold">{DEMO_HEADLINE}</strong> {DEMO_DETAIL}
      </p>
    </section>
  );
}
