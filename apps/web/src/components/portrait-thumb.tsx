/**
 * A member's official portrait at list size, beside the name in Explore, Compare and the Home
 * table (DESIGN.md "Portraits"). Every row in those lists is a member of Congress, whose
 * official portraits come from one public-domain collection, so every row gets the same frame:
 * the photo, or the same empty sunk tile when none is on file. Decorative for assistive
 * technology: the name beside it is the link text, and the member record carries the credit.
 * Never on race pages, where most challengers have no official photo.
 */
export function PortraitThumb({ url, size = 'sm' }: { url: string | null; size?: 'sm' | 'md' }) {
  return (
    <span
      aria-hidden="true"
      className={size === 'md' ? 'portrait-thumb portrait-thumb-md' : 'portrait-thumb'}
      data-portrait={url ? 'present' : 'missing'}
    >
      {url ? (
        // biome-ignore lint/performance/noImgElement: files are pre-sized, same-origin and cached immutably, so next/image would only add a second hop
        <img src={url} alt="" width={225} height={275} loading="lazy" decoding="async" />
      ) : null}
    </span>
  );
}
