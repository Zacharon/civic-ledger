import {
  DEMO_BUILD,
  DEMO_DETAIL,
  DEMO_HEADLINE,
  SNAPSHOT_BUILD,
  SNAPSHOT_HEADLINE,
  snapshotDetail,
} from '@/lib/demo';

/**
 * The data notice at the top of every page of a public bundled-data build. Not dismissible.
 * The demo build says the data is invented; the snapshot build says the records are real,
 * when they were loaded, and to check each figure at its linked source. Renders nothing in a
 * normal build.
 */
export function DemoBanner() {
  if (DEMO_BUILD) {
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
  if (SNAPSHOT_BUILD) {
    return (
      <section
        aria-label="Public beta notice"
        data-snapshot-banner
        className="border-b border-rule bg-surface-sunk"
      >
        <p className="page-frame py-2 text-sm text-ink">
          <strong className="font-semibold">{SNAPSHOT_HEADLINE}</strong> {snapshotDetail()}
        </p>
      </section>
    );
  }
  return null;
}
