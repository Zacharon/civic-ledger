import { PORTRAIT_CREDIT, type Portrait } from '@civic-ledger/core';
import { SourceMark, type SourceNotes } from '@/components/sources';
import { DEMO_BUILD } from '@/lib/demo';

/**
 * Same words for every member without a portrait; no initials, no silhouette. "On file" is
 * true whatever the reason (never published, a former member, a file we rejected).
 */
export const NO_PORTRAIT_TEXT = 'No official portrait on file';

interface MemberPortraitProps {
  /** `people.get` `portrait`: facts only, the image is served from our own origin. */
  portrait: Portrait;
  /** Used in the alt text: "Official portrait of {name}". */
  name: string;
  /** Header footnotes, so the file's source is listed with the other sources. */
  notes: SourceNotes;
  /** Footnote number from `notes.cite(portrait.provenance)`. */
  mark: number | null;
  /**
   * Defer loading until near the viewport. Off by default: the profile portrait is at the
   * top of the page, where lazy loading would only delay the largest element.
   */
  lazy?: boolean;
}

/**
 * The official portrait in a member record header (DESIGN.md "Portraits"): a 4:5 frame with an
 * explicit file size (no layout shift), 1x/2x sources, a fixed credit line, or a neutral tile
 * of the same size when none is published. Every member's header carries the same weight.
 * Member records only: never on race pages.
 */
export function MemberPortrait({
  portrait,
  name,
  notes,
  mark,
  lazy = false,
}: Omit<MemberPortraitProps, 'portrait'> & { portrait: Portrait | null }) {
  if (!portrait) {
    return (
      <figure className="member-portrait" data-portrait="missing">
        <div className="member-portrait-frame member-portrait-empty">
          <p>{NO_PORTRAIT_TEXT}</p>
        </div>
        {/* Invisible copy of the credit line: the same caption height keeps headers aligned. */}
        <figcaption aria-hidden="true" className="member-portrait-spacer">
          {PORTRAIT_CREDIT}
        </figcaption>
      </figure>
    );
  }
  const retina = portrait.variants.find((v) => v.size === 450);
  return (
    <figure className="member-portrait" data-portrait="present" data-portrait-asof={portrait.asOf}>
      <div className="member-portrait-frame">
        {/* biome-ignore lint/performance/noImgElement: files are pre-sized, same-origin and cached immutably, so next/image would only add a second hop */}
        <img
          src={portrait.url}
          srcSet={retina ? `${portrait.url} 1x, ${retina.url} 2x` : undefined}
          width={portrait.width}
          height={portrait.height}
          alt={DEMO_BUILD ? `Placeholder image for ${name}` : `Official portrait of ${name}`}
          loading={lazy ? 'lazy' : 'eager'}
          fetchPriority={lazy ? 'auto' : 'high'}
          decoding="async"
        />
      </div>
      <figcaption>
        {/* The demo seed's images are generated placeholders, not official portraits. */}
        {DEMO_BUILD ? 'Generated placeholder image (demo data)' : portrait.credit}
        <SourceMark notes={notes} n={mark} />
      </figcaption>
    </figure>
  );
}
