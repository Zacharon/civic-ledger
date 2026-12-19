import Link from 'next/link';
import { Boundary } from '@/components/boundary';
import { DEMO_BUILD, STATIC_BUILD } from '@/lib/demo';
import { formatDate } from '@/lib/format';
import { read } from '@/server/capabilities';

export function SiteFooter() {
  return (
    <footer className="page-frame mt-24">
      <div className="rule-strong grid gap-8 pt-8 pb-12 text-sm text-ink-2 md:grid-cols-[2fr_1fr_1fr] md:gap-10">
        <div className="max-w-prose space-y-2">
          <p className="wordmark text-ink">Tabulist</p>
          <p>
            A non-partisan record of public data. Every number links to its source; every score
            names who made it and how.
          </p>
          <Boundary fallback={null}>
            <Freshness />
          </Boundary>
        </div>
        <nav aria-label="About the data">
          <ul className="md:space-y-2">
            {!DEMO_BUILD && (
              <li>
                <Link
                  className="link inline-flex min-h-11 items-center md:min-h-0"
                  href="/committees"
                >
                  Federal PACs and parties
                </Link>
              </li>
            )}
            {!DEMO_BUILD && (
              <li>
                <Link
                  className="link inline-flex min-h-11 items-center md:min-h-0"
                  href="/directory"
                >
                  State and local records
                </Link>
              </li>
            )}
            <li>
              <Link className="link inline-flex min-h-11 items-center md:min-h-0" href="/sources">
                Sources and coverage
              </Link>
            </li>
            <li>
              <Link
                className="link inline-flex min-h-11 items-center md:min-h-0"
                href="/methodology"
              >
                Methodology
              </Link>
            </li>
            <li>
              <Link
                className="link inline-flex min-h-11 items-center md:min-h-0"
                href="/frameworks"
              >
                Frameworks
              </Link>
            </li>
          </ul>
        </nav>
        {STATIC_BUILD ? null : (
          <div className="space-y-2">
            <p className="font-semibold text-ink">For agents and developers</p>
            <p>
              Every view here uses the same public capabilities available as JSON at{' '}
              <code className="text-ink">/api/v1</code> and as MCP tools.
            </p>
          </div>
        )}
      </div>
    </footer>
  );
}

async function Freshness() {
  try {
    const status = await read('sources.status', {});
    const refreshed = formatDate(status.readModelRefreshedAt);
    if (!refreshed) return <p>No data has been loaded yet.</p>;
    return (
      <p>
        Tables last rebuilt{' '}
        <time dateTime={status.readModelRefreshedAt ?? undefined}>{refreshed}</time> from{' '}
        {status.sources.length} {status.sources.length === 1 ? 'source' : 'sources'}.
      </p>
    );
  } catch {
    // The footer never takes a page down; the page itself reports data errors.
    return null;
  }
}
