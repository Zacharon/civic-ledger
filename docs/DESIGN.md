# Design system: Tabulist

Read this before any visual or UI decision in `apps/web`. Deviations need an entry in
the decisions log at the bottom. Tokens live in `apps/web/app/globals.css`; components
use tokens, never literal values.

## Product context

- **What:** a non-partisan public record of U.S. officeholders: campaign money, roll-call
  votes, independent scores, promises and platforms in one sortable table. Every number
  links to its source.
- **For:** curious voters, reporters on deadline, researchers, and agents using the same
  capabilities through `/api/v1` and MCP.
- **Peers:** newspaper data desks (graphics and elections teams), Voteview, FEC.gov,
  GovTrack. We want the clarity of the first and the rigor of the rest.
- **Type:** editorial data product. Dense where it pays (Explore, Compare), calm and
  readable everywhere else.

## Aesthetic direction: "the public ledger"

Tabulist uses white paper, navy type, blue links and a restrained red masthead. The home page pairs a congressional search with a custom, decorative line drawing of the Capitol. Tables keep their neutral rules, tabular figures and explicit sources.

Since 2026-10-20 the ledger is set in a **Swiss x Editorial** structure (approved concept
`combined-swiss-editorial-20261020`): one 1280px frame shared by masthead and content,
a 2px ink masthead rule, open sections divided by 2px ink and 1px hairline rules, square
corners, no shadows, the serif reserved for the wordmark and page / record titles, and
real source records near the top of each record. The concept's fictional records,
sample counts and inert controls (for example "Save bill") are not product behavior.

- **Decoration:** minimal. The masthead star and Capitol drawing are decorative and hidden from assistive technology.
- **Signature element: the double rule and the source mark.** Totals sit on an
  accountant's double rule (`.rule-total`), the one convention every ledger shares.
  Sourced numbers carry a small superscript source mark (`¹`, `²`) linking to the
  section's numbered **Sources** list. Nothing else on the page is allowed to be loud.
- **Risk taken:** a serif display face on a data product, and no party color in the
  page chrome at all. The serif signals "record of fact", not "dashboard"; withholding
  color keeps the page from reading as red-vs-blue.

## Typography

| Role | Face | Notes |
|---|---|---|
| Display: wordmark, page and record titles (`.wordmark`, `.page-title`), quoted statements | **Newsreader** variable (opsz 6–72, wght 200–800) | Designed for news reading; optical sizing keeps large headings refined. Never for numbers in tables. |
| UI, body, data | **Instrument Sans** variable (wght 400–700) | Crisp grotesque with proportional figures for prose and a `tnum` set whose comma and period stay narrow, so tabular money columns read as numbers, not code. |

- Self-hosted from `@fontsource-variable/*` through `next/font/local` (no CDN, no runtime
  fetch), `display: swap`, metric-adjusted fallbacks to avoid layout shift.
- Scale (ratio 1.25, base 16px): `xs 12` · `sm 14` · `base 16` · `lg 20` · `xl 25` ·
  `2xl 31` · `3xl 39` · `4xl 49`. Table cells are `sm` (14px); captions `xs` only for
  source marks and axis ticks.
- Roles: `.wordmark` 28/31px serif 500; `.page-title` 36px phone / 49px from 768px, serif
  500, 1.08; `.section-title` 22/24px **sans** 600 (section headings navigate the record,
  they are not display); `.subsection-title` 20px sans 600; `.lede` 19/20px, 1.55.
- Line height 1.5 body, 1.15 display. Measure 60–72ch for prose. `text-wrap: balance` on
  headings. Display weight 500, body 400, emphasis 600. No letterspacing on lowercase.
- `.num` = `font-variant-numeric: tabular-nums lining-nums` on every number that aligns
  (tables, axes, stat rows). Standalone hero figures use proportional figures.

## Color

National colors are fixed across all records. Red never indicates a negative outcome.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--paper` | `#ffffff` | `#0b1628` | Page background |
| `--surface` | `#ffffff` | `#11233d` | Tables, panels, inputs |
| `--surface-sunk` | `#eff4fa` | `#192e49` | Header rows, neutral chips, tracks |
| `--ink` | `#102850` | `#f5f8ff` | Primary text, 2px rules |
| `--ink-2` | `#354a66` | `#ced8e9` | Secondary text |
| `--ink-3` | `#50647e` | `#acbdd5` | Muted text, captions (still AA) |
| `--rule` | `#cbd6e4` | `#364b69` | Hairlines (decorative separation only) |
| `--line-control` | `#778ba5` | `#8096b7` | Input borders, chart axes (non-text 3:1) |
| `--accent` | `#124b9a` | `#97c4ff` | Links, focus ring, selected state, primary button |
| `--accent-wash` | `#edf4ff` | `#162e50` | Selected row/chip background |
| `--bar` | `#697c94` | `#95a6bb` | Neutral data bars (shares, rates, meters) |
| `--status-ink` / `-bg` / `-border` | `#234F42` on `#E9EEE5` (7.9:1) / `#B8C6B6` | `#A8D5C6` on `#1B2F2A` (8.7:1) / `#3B5A50` | Record status pill (`.record-status`): a record's state, never a vote outcome |

- Blue identifies links and controls. National red marks the masthead, section rules and home title punctuation. Neither color represents a vote.
- **Three separate semantic families** that never borrow from each other: `--vote-*`
  (roll-call positions), `--party-*` (party chips) and `--status-*` (record status).
  Generic success/error is not mapped to Yea/Nay. `test/vote-semantics.test.ts` enforces
  the separation and the no-red/no-blue vote rule in both modes.
- **Party chips** are the only place party color appears, with one owner-approved
  exception (below, the chamber seat chart): small, muted tint with the
  party name or abbreviation always in text. Known U.S. parties map to a muted tone
  (`democratic` blue-grey, `republican` brick-grey); every other party, including
  Independent, uses the neutral chip. All chip pairs are ≥ 7.8:1.
- No red/green good-bad coding anywhere. Promise statuses use icon + label in ink.
- Dark mode is designed, not inverted: surfaces step lighter with elevation, the accent is
  lightened for contrast, data colors use their own validated dark steps. The theme
  follows `prefers-color-scheme`; there is no toggle (both modes keep the identity).

## Data visualization

Hand-rolled SVG and HTML, server-rendered, no chart library (each chart is a few dozen
lines; a library would add client JS for no capability we need). Every chart:

1. Has a title that states what it shows, plus subtitle with **source and as-of date**.
2. Has a table twin or labels carrying every value (no tooltip-only values).
3. Uses `role="img"` + `aria-label` stating the key fact, or is a labeled HTML list.
4. Starts bars at zero; uses 1px solid axes in `--line-control`; thin marks (≤ 12px
   inline, ≤ 20px in charts) with 2px surface gaps between stacked segments.

Palettes (validated with the dataviz validator, OKLab ΔE, both modes):

| Slot | Light | Dark | Used for |
|---|---|---|---|
| 1 | `#0E7F5A` | `#2F9470` | Small-dollar individual gifts |
| 2 | `#B07F12` | `#B5841A` | Larger individual gifts |
| 3 | `#8A4A93` | `#A06CB2` | PACs and other committees |
| 4 | `#B5651D` | `#C9773A` | Party and the candidate's own money |
| other | `#A39E92` | `#5E5A52` | Unattributed / not coded (neutral by design) |

Light: worst adjacent CVD ΔE 9.0, normal-vision 18.6, all ≥ 3:1 on `--surface`.

**Vote positions** (owner rule: red and blue are reserved for party identification and
never encode a vote; `src/lib/vote.ts` is the only mapping):

| Token | Light | Dark | Position | Shape |
|---|---|---|---|---|
| `--vote-yea` | `#086F63` (5.6:1 on paper) | `#3AA392` (6.0:1) | Yea | solid |
| `--vote-nay` | `#AF7718` (3.5:1) | `#C4902F` (6.5:1) | Nay | solid |
| `--vote-present` | `#A3A89C` with a `--vote-not-voting` hatch | `#5E645B` with hatch | Present | hatched |
| `--vote-not-voting` | `#777D74` (3.9:1) | `#8A9086` (5.7:1) | Not voting | solid |

- **How each party voted** (`PartyBreakdown`, per roll call on the policy page and in the
  member votes table): one row per party actually present, the party as plain text, its four
  counts (Yea, Nay, Present, Not voting; never merged), a small `vote-meter-xs` in the vote
  colors, and a total row proving the party rows add up to the roll call. Party color never
  fills a vote segment and no party chip is drawn there. Party = the member's party on the
  vote date (their term then); the UI says so, and a position with no party on file is its
  own labelled row. Open on wide screens, folded behind a 44px "How each party voted"
  disclosure on phones after hydration (native `<details>`, so it works without script); in
  the member votes table it is a compact counts-only version (one text line per party and an
  "All parties" line, no meter, no client component) folded per row at every width, to keep
  the profile light (20 rows per page); every number of the full table is in those lines.
- **Attendance by month** (`AttendanceStrip`, member profile): one cell per month of the
  Congress. A served month states its denominator ("Of N eligible votes"), draws the missed
  share as the `--vote-not-voting` grey on a sunk track, and prints Not voting and Present
  (hatched key) counts. "No votes held" is a dashed top rule, "Not yet serving" / "No longer
  serving" a sunk fill, "No record on file" a dotted top rule (cells are ruled, not boxed); none of them is drawn as a zero.
  Greys only: no red, no party color, no Yea or Nay color. Cell state is visible text (no
  colour-only cue), and the same numbers, plus roll calls held, sit in a table behind a
  keyboard-reachable disclosure.
- Known overlap: the money palette's slot 1 green and slot 2 amber sit near Yea and Nay.
  They are separate, labeled charts in different sections (Money vs Votes) and neither is
  red or blue; retuning the validated money palette is a separate decision.
- Fills only. Amber and grey are below 4.5:1, so vote labels and counts are always ink
  text beside a key (`.vote-key`), never colored text.
- Present and Not voting are distinct official positions: separate counts, columns,
  keys and labels everywhere (the policy party table no longer folds them into "Other").
  "No record" (no position on file) and "Not a member at the time" also stay separate.
- `TallyBar` and its legend come from one `summarizeTally()`: every category's count is
  printed, the denominator is stated ("Of N recorded positions"), zero totals render a
  sentence instead of a meter, and tiny categories are never inflated.
Dark: worst adjacent CVD ΔE 8.9, normal-vision 16.5, all ≥ 3:1 on dark `--surface`.

**Chamber seat chart** (home, "Who serves now"; `SeatChart`): the one chart where party color
fills a mark, approved by the owner on 2026-10-20 for this chart only. A waffle, not a
hemicycle: a Swiss grid of squares (House 29 x 15 = 435, Senate 10 x 10 = 100), one square per
voting member, filled left to right and row by row. Democrat and Republican squares use the
chip inks (`--party-dem-ink`, `--party-rep-ink`) at 70% over the surface so large areas stay
muted (3:1 or better on the surface in both modes, tested). Independent is neutral `--bar`
grey; every other party is a neutral pattern (hatch, counter-hatch, dots), so parties are
told apart by pattern and by the printed legend, never by hue. Vacancies are hollow squares
and are drawn only when the roster on file is near complete (the capability returns `null`
otherwise, and the UI says vacancies are not shown). Non-voting delegates and Puerto Rico's
Resident Commissioner are drawn and counted apart from the 435. **Order rule:** Democrat,
Independent, Republican (alphabetical among themselves), then every other party
alphabetically by name; the order is never by size or ideology and the page says it is not a
ranking. Labels and counts are always printed in a legend and in the grid's accessible name;
the grid itself is `role="img"`. Vote tokens are never used here, and the seat colors are
never used for votes.

**Neutrality rules for charts** (acceptance criteria, ARCHITECTURE §1, §6):

- Ideology is shown by **position, never color**: an ink dot on a hairline axis with
  labeled poles exactly as the method defines them, e.g. DW-NOMINATE: "← more liberal ·
  more conservative →", with the method named ("DW-NOMINATE, academic, roll-call based").
- Scatter plots of members use one neutral ink for everyone; the person of interest gets
  a ring and a label, never a party color.
- Scorecards are drawn on the publisher's own scale with the publisher's name,
  self-described orientation, year and methodology link beside the number. No color.
- Shares (PAC share, small-dollar share, missed votes, kept rate) use the neutral `--bar`
  on a `--surface-sunk` track.
- Missing data is never zero: tables print **No data**; industry coding prints **Not
  coded** with its dollar share; unrated promises print **Not yet rated**.

## Spacing, layout, shape

- Base unit 4px. Scale: `1 4` · `2 8` · `3 12` · `4 16` · `6 24` · `8 32` · `12 48` ·
  `16 64` (Tailwind defaults on a 4px grid; no arbitrary values).
- Frame: `.page-frame` on every route and the masthead, 1360px outer (1280 usable),
  gutters 20px on phones, 28px from 768px, 40px from 1050px. Reading pages narrow their
  children with `max-w-5xl`; wide tables scroll inside their own labeled region rather
  than widening the frame. Record pages use a 12-column grid: 8 main / 4 evidence.
- Rules: `.rule-strong` (2px ink) opens each section and the masthead; 1px `--rule`
  hairlines separate rows. Rules are never the only cue for a control.
- **Shape lock:** controls, chips and buttons `2px` radius; panels square; tables and
  charts square. Elevation is a hairline border; the only shadow is a soft ink-tinted
  one on popovers (the column picker), plus edge shadows that appear on wide tables
  only when more columns are scrolled out of view (`.scroll-cue`).
- Breakpoints: Tailwind defaults. Every multi-column layout collapses below `md` (768px);
  Explore swaps its table for a phone layout below `md`, and Compare (aligned member columns)
  and the race candidate table (records) swap below `lg` (Compare with four members: below `xl`, because the four-column table does not fit until about 1280px). **A phone never hides a key figure behind a sideways scroll:** a wide table folds its
  secondary columns into a line under the row's name below `sm`, and the figure the reader
  came for (amount, position, score) stays in view.
- The masthead is not sticky (no glass, no blur). The member record's section nav is the one
  sticky bar on a long page, plus the Compare names row below `lg` (`xl` with four members); `scroll-padding-top: 4rem`
  keeps every anchor and focused element clear of it.
- Z-index scale (only these): `sticky cells 1`, `sticky header and section nav 2`,
  `site header 10`, `popover and navigation progress 20`, `skip link 30`.

## Portraits

The official portrait of a member (public domain, from the unitedstates/images collection, mainly the
GPO Member Guide; stored by `member-photos`, DECISIONS A81) appears in the header of a member record
(`app/people/[slug]/page.tsx`, component `MemberPortrait`) and, at list size, beside the member's
name in lists of members (component `PortraitThumb`).

- **Where, and where not.** The member record header, and since 2026-12-16 (owner request) the
  Explore table and phone cards, the Home "Congress at a glance" table and Compare headers. Every row
  in those lists is a member of Congress whose official portrait comes from the same public-domain
  collection, so no row gains weight others cannot have; a member with no file gets the same empty
  frame. **Never on race pages**: most challengers have no official photo, so showing only
  incumbents' photos would tilt those pages.
- **List size.** `PortraitThumb`: the same 4:5 frame, 1px `--rule` border and `--surface-sunk`
  tile, 32px wide in tables and 48px in cards and Compare headers, `object-fit: contain`, lazy
  loading, the 1x file (`portraitUrl` on every member row). Decorative (`aria-hidden`, empty `alt`):
  the name beside it is the link text, and the member record carries the credit and its source. A
  member without a file gets the empty tile with no text, so rows stay the same height.
- **Frame.** 4:5, at the left of the eyebrow, name, status and actions; 168px wide from 640px, 104px
  on phones. 1px `--rule` border, square corners, no shadow, `--surface-sunk` behind the image. The
  facts list below uses the full width under it.
- **Reading order.** The figure comes after the `h1` in the DOM, so assistive technology reads the
  name first; CSS grid (`.profile-header`: a portrait column, text in the second column, the last
  portrait row `1fr` so a tall portrait never stretches the text rows) places it at the left. Below
  640px the eyebrow and the name take the full width and the portrait sits beside the lines under the
  name, so a long single-word surname never scrolls the page sideways at 320px. Upstream fits each photo into a 225x275 box keeping its proportions
  (most are 9:11, about 1 in 8 are narrower such as 183x275), so the image is shown with
  `object-fit: contain` on the sunk surface: never cropped, stretched, filtered or recolored.
- **Image.** Explicit `width`/`height` of the file (225x275, so no layout shift), `srcset` 1x (225)
  and 2x (450), `alt="Official portrait of {name}"`, same origin only. It is the top of the page, so
  it loads eagerly with high priority; the component takes `lazy` for any lower placement.
- **Credit.** Directly under the image, in the caption size and `--ink-3`:
  "Official portrait · public domain · via unitedstates/images", with a source mark to the header's
  Sources list (retrieval date, run). The words are true of every file: most come from the GPO Member
  Guide, but the collection also accepts other official public-domain photos (O000172 is credited to
  the House Office of Photography), so the line names the collection. Same words for every member.
- **Missing.** A tile of the same frame: `--surface-sunk`, the text "No official portrait on file"
  centered in `--ink-2` at 14px, nothing else. "On file" stays true whatever the reason (never
  published, a former member, a file we rejected). No initials, no silhouette, no generated avatar, no
  visible credit line; an invisible (`visibility: hidden`, `aria-hidden`) copy of the credit gives the
  figure the same caption height, so the rest of the header lines up with or without a photo.
- **Contrast.** The credit is `--ink-3` on `--paper` (5.6:1 light, 7.1:1 dark); the tile text is
  `--ink-2` on `--surface-sunk` (axe checks both modes on a member with and one without a portrait).

## Motion

Minimal-functional. Three motions exist: 120–150ms color/opacity transitions on
interactive elements, a 150ms opacity dim on the Explore results while a server update is
pending (the previous table stays readable; no skeleton flash), and a 2px accent line at the
top of the window when a page takes longer than 150ms to arrive (`NavigationProgress`).
`prefers-reduced-motion: reduce` removes the movement. Nothing animates on load.

## Data-dense primitives

Explore renders up to 100 rows × ~15 cells twice (table and mobile cards) plus the RSC
payload, so repeated cells use short CSS classes (`.xt-cell`, `.chip`, `.share`, `.pos`,
`.nodata` in `globals.css`) and meters are drawn with CSS from one custom property
(`style="--v:27%"`) instead of inline SVG. This halved the page weight and keeps LCP
under 2 s with 600 members.

## Components

| Component | File | Notes |
|---|---|---|
| Site header / footer | `src/components/site-header.tsx`, `nav-links.tsx`, `site-footer.tsx` | Serif wordmark with a teal dot, nav and member search on a 2px ink rule. From 1024px the wordmark and search share the first row and the nav has its own row under them (eight destinations and the search no longer fit one line). Nav is one line from 768px; below that a native `<details>` Menu lists all eight destinations in the page flow (works without JavaScript, closes on navigation and Escape). Search is always visible (its own full-width row on phones) and submits `GET /explore?q=` (the `explore.table` name filter), except on Home below 1024px, where the page's own name search sits directly beneath it. Footer carries data freshness. |
| Phone fold | `.fold-toggle`, `.fold-label`, `.fold-body` | A checkbox, label and body that fold long controls on phones with no script, so it works before hydration. Explore's filters and the attendance months use it; from 768px the body always shows and the checkbox leaves the tab order. |
| Navigation progress | `src/components/navigation-progress.tsx` | The 2px accent line described under Motion. Decorative for assistive technology; gives up after 15 seconds. |
| Member portrait | `src/components/member-portrait.tsx` | 4:5 official portrait (or the neutral tile) floated left of the identity lines in the record header; see "Portraits". |
| Portrait thumbnail | `src/components/portrait-thumb.tsx` | List-size portrait beside a member's name in Explore, the Home table and Compare, and (`md`) beside state officeholders in the directory; decorative; see "Portraits". Never on race pages. |
| Record header + evidence | `app/people/[slug]/page.tsx` | Identity, status pill, party chip, seat, actions and summary facts in 8 columns; **Source records** aside in 4 (external identifiers + header footnotes). Each summary figure's label links to the section that explains it. From 1024px a "Jump to" list of the sections ends the header; below 1024px the external record links are folded below the district map ("Show record links", the same no-script fold, `.evidence-fold-*` classes) so the sticky section nav follows the header closely. The header footnotes stay outside the fold, so every source mark in the header reaches a visible entry at every width. |
| District locator | `components/district-locator.tsx` (+ `components/profile/member-district-map.tsx`) | Below 640px the map sits beside its caption. Inline-SVG map of a state with one district or the whole state highlighted (`districts.shape@1`). State `--surface-sunk` + `--line-control` outline, highlight `--ink-2` + `--ink` outline: never party or vote colour. `role="img"` named "Map of Georgia with congressional district 10 highlighted"; caption states publisher, vintage and as-of date; intrinsic `width`/`height` (no layout shift), scales down with `max-width: 100%`, outline stays 1 px (`vector-effect`); no animation. First item of the Source records panel; reusable by other pages. Which seats get a map is decided in core (`districts.shape` member mode, A80); the wrapper renders nothing for a seat without one and for any failure. |
| Section nav | `.section-nav` | Horizontal anchor links under a record header (all widths; fades while scrolled). Sticks to the top of the window so a long record stays navigable. Anchors, not tabs. |
| Record status | `.record-status` | Current (tint) / Former (`.record-status-plain`). Text always present. |
| Vote key / meter | `.vote-key`, `.vote-meter`, `src/lib/vote.ts` | Only consumers of `--vote-*`. |
| Skip link | `apps/web/app/layout.tsx` | First focusable element; jumps to `#main`. |
| Party chip | `components/party-chip.tsx` | Tint + text, title shows full party name. |
| No data | `components/no-data.tsx` | Explicit "No data" / "Not coded" text in `--ink-3`. |
| Source mark + Sources list | `components/sources.tsx` | Numbered marks and the per-section footnote list (source, record key, retrieved date, run id). |
| Share bar | `components/charts/share-bar.tsx` | Inline 0–100% meter + tabular label (`.share`). |
| Position strip | `components/charts/position-strip.tsx` | Neutral ideology axis (`.pos`); poles labeled by the caller. |
| Receipts stack | `components/charts/receipts-stack.tsx` | Stacked part-to-whole bar + legend table. |
| Bar list | `components/charts/bar-list.tsx` | Ranked horizontal bars (industries, outside spending). |
| Member scatter | `components/charts/member-scatter.tsx` | DW-NOMINATE dim1 × dim2, neutral dots, focus ring. |
| Career timeline | `components/charts/career-timeline.tsx` | Terms as bars, campaigns as marks on a year axis. |
| Explore table / cards | `components/explore/*` | Sticky header + first column, `aria-sort`, URL state. Phone cards set short figures three to a row and scorecards, with publisher and self-described orientation, two to a row below them. |
| Compare (phone) | `ComparePhone` in `app/compare/page.tsx` | Below `lg` (below `xl` with four members): member names stick to the top, each metric's label takes a full row and its values sit beneath in equal columns, so nobody scrolls sideways to compare. Same `MetricCell` values as the table. |
| Filters, column picker, sort select | `components/explore/*` (client) | nuqs URL state, server re-render on change. |
| Framework builder | `components/frameworks/*` (client) | Spec lives in the URL. |
| Tally bar | `components/charts/tally-bar.tsx` | Yea / Nay / Present / Not voting meter from `summarizeTally`, every count and the denominator printed. |
| Party breakdown | `components/charts/party-breakdown.tsx`, `party-disclosure.tsx` (client, only the phone fold), `lib/party-breakdown.ts` | "How each party voted": per-party counts and vote meters from `votes.list` `byParty`, total row, basis note. |
| Attendance strip | `components/charts/attendance-strip.tsx`, `lib/attendance.ts` | Month cells plus table twin from `votes.attendance`; greys only. |
| Seat chart | `components/charts/seat-chart.tsx`, `lib/seat-grid.ts` | House and Senate waffle from `chamber.composition`; the only party-colored fill. |
| Scroll region | `components/scroll-region.tsx` | Named, focusable wrapper for wide tables. |
| Pagination | `components/pagination.tsx` | Links, work without JavaScript. |
| Race notice | `app/races/**` (`role="note"`, left ink rule on `--surface-sunk`) | The fixed sentence that FEC registration is not a ballot; on every race view. |
| Money bar (shared scale) | `.share .share-wide` | Raised as text plus a 96px neutral `--bar` meter; the scale is the largest receipts in that race, so bars compare within one race only. No party or vote color. |
| Candidate cards (phone, tablet) | `CandidateCards` in `app/races/[cycle]/[seat]/page.tsx` | Below `lg`, where the full table no longer fits: one record per candidate with raised, cash on hand, report date and outside spending in view, each with its source mark. Same order and wording as the table, including "No report on file". No photos. |
| Candidate table | `app/races/[cycle]/[seat]/page.tsx` | One table, names alphabetical by default (opt-in amount order); party through `PartyChip`; negative cash printed with "as filed"; a registration with no money report is a row reading "No report on file" (nobody is collapsed by money); duplicate-registration notes under the name; bars omit shared-committee rows. No photos. |
| Seat table | `app/races/page.tsx` | Default: Senate table plus one line per state for the House (about 60 KB); `?state=XX` shows that state's seat tables and registrations that match no seat; the state and chamber filter is a GET form. |

Component paths are relative to `apps/web/src/`.

States: every data component renders loading, empty (explains what is missing and offers
the next action), error (`error.tsx`, says what failed, offers retry) and populated. Loading
is the navigation progress line between pages and `SectionFallback` inside a member record.
There is deliberately no route `loading.tsx`: a streamed fallback would leave readers without
JavaScript on the fallback, and would turn a missing member's 404 into a 200.

## Voice and microcopy

- **Plain, exact, neutral.** Say what the number is and where it came from. Never
  characterize a person ("top fundraiser", "extreme"). Describe methods, not motives.
- Sentence case everywhere. Numbers with units: `$1.2M`, `34%`, `12 of 15`.
- Name controls by what they do: "Show columns", "Clear filters", "Compare", "Evaluate".
- Errors state what happened and what to do: "That page of results does not exist. Go
  to page 1."
- Empty states invite the next step: "No members match these filters. Clear filters".
- Terminology: **member** (not politician) for officeholders; **roll call** (two words)
  in prose, `rollcall` only in code; **outside spending** (not "dark money"); **PACs and
  other committees** (FEC's own grouping); **framework** for user or curated alignment
  rule sets, always paired with "one framework's view, not a neutral score".

## Decisions log

| Date | Decision | Rationale |
|---|---|---|
| 2026-10-16 | Newsreader + Instrument Sans, self-hosted via next/font/local | Libre Franklin's build has no `tnum`; Schibsted Grotesk's `tnum` widens commas and periods to figure width (`$1 ,154 ,000`), seen in the first screenshots. Instrument Sans keeps punctuation narrow. |
| 2026-10-16 | Ledger green accent `#1D6B50` | Not red or blue; ties to ledger paper; AA on paper in both modes. |
| 2026-10-16 | No theme toggle; follow the OS | Both modes keep the identity; avoids client JS and a flash of wrong theme. |
| 2026-10-16 | Hand-rolled SVG charts, no chart library | Server-rendered, zero client JS, full control over neutrality rules. |
| 2026-10-16 | Server-rendered table, TanStack Table removed | Sort and paging are server-side (`explore.table`); column visibility is URL state; a client table model would add JS without capability. |
| 2026-10-16 | Long official titles cut at ~160 characters with a "Full official title" disclosure | House rules run to 300+ words; the full text stays one click away, unedited. |
| 2026-10-16 | Ranked lists fold: 10 industries, 12 outside spenders, then a muted summary row and a disclosure | Real members have 45 industries and 30+ spenders; the fold keeps the figure readable without hiding totals. |
| 2026-10-16 | "Former member" chip (neutral, outlined) plus service years; Explore's "Members" control (Current / Include former) with counts | Scope is a fact, not a judgment: no color, counts on both options. |
| 2026-10-16 | Scroll containers are `position: relative`; pagination compacts below `sm` | Visually hidden text inside a scroller must not widen the page. |
| 2026-10-20 | Swiss x Editorial restyle: concept palette (paper `#F7F5EF`, ink `#20251F`, teal accent `#086F63`), shared 1280px frame, 2px ink rules, square panels, non-sticky masthead with member search, sans section titles | Owner-approved concept; a calmer research tool. Same two fonts, so no new dependency. Muted text keeps a separately tested `--ink-3` (5.6:1) instead of the concept's single muted grey. |
| 2026-10-20 | Vote colors: Yea teal, Nay amber, Not voting grey, Present hatched grey; never red or blue; `--vote-*` separate from `--party-*` and `--status-*` | Owner rule. The previous tally borrowed the money palette (amber Yea, purple Nay). |
| 2026-10-20 | Concept weaknesses not copied: 11-12px table text, search hidden below 900px, one color name for both absent and not voting | Readability (data stays 14px+), usable mobile search, and Present is not Not voting. |
| 2026-10-20 | Race pages: no photos, neutral money bar on one scale per race, name order by default, party only on chips | Most challengers have no official photo; incumbent-only photos would tilt the page (DECISIONS A90). |
| 2026-10-20 | Explore and Compare share the 1280px frame (was 1440px) | Masthead and content align; their tables already scroll in labeled regions. |
| 2026-10-20 | Owner approved party colour in the chamber seat chart | The seat chart is the one place party color fills a mark: Democrat and Republican squares use the muted chip inks, Independent and other parties are neutral. Everywhere else party stays a chip, and party color never encodes a vote. The test suite pins this. |
| 2026-10-20 | Seat chart order: Democrat, Independent, Republican, then other parties alphabetically | A neutral, documented rule (alphabetical, not size or ideology); one function (`compareSeatParties` in core) so the UI, API and MCP agree. Printed on the page. |
| 2026-10-20 | Seat chart is a waffle (29 x 15 and 10 x 10), not a hemicycle | A hemicycle implies a left-to-right political spectrum; a grid with a stated order does not. |
| 2026-10-20 | Vacancies are drawn only when at least 90% of voting seats have a member on file | A near-complete roster makes "seats minus members" a vacancy count; a partial load would invent hundreds of empty seats. Otherwise the page says vacancies are not shown. |
| 2026-10-20 | Party breakdown rows use party text, vote-colored meters and a reconciling total; party color never fills a vote segment | Owner rule: red and blue never encode a vote. The total row makes the sum-equals-roll-call check visible. |
| 2026-10-20 | Party in a roll call = the member's party on the vote date | The term data carries the party per term, so a member who switched party is counted with the party they held then. A position with no term in force takes the latest earlier term (end dates can precede a member's last recorded vote). Amended 2026-11-18: only a term in the roll call's chamber counts, the fallback is bounded to 2 days after a recorded end, and a vote with no eligible term is "Party not on file at the vote date" (DECISIONS A98). |
| 2026-10-20 | Attendance uses the Explore definitions: eligible = recorded positions in the Congress, missed = Not voting, Present separate | One number everywhere; the month strip totals equal the profile's missed-vote rate (tested for every seeded member). |
| 2026-10-20 | District locator map in the Source records panel, neutral ink and surface tokens only, captioned with publisher, vintage and as-of date | A seat's geography is a sourced fact, not a judgment; no party or vote colour, no hover or animation, and the caption says what the vintage does not show (A75-A79). |
| 2026-10-20 | Official portrait in the member record header only; neutral same-size tile when none; never on race pages | Owner rule (A84): most challengers have no official photo, so photos on race pages would tilt them toward incumbents. The tile keeps every header the same size. |
| 2026-11-18 | Human design pass: the ledger identity, tokens, type and neutrality rules are unchanged; phone layouts and navigation changed | A walkthrough found the design sound and the phone experience poor: filters filled the first screen, race money and vote positions sat behind sideways scrolls, and three nav destinations were hidden. |
| 2026-11-18 | Phone masthead uses a Menu; Home drops the duplicate masthead search below 1024px | Seven links (eight since 2026-12-16) never fit a scroll row, and the fade hid Frameworks, Sources and Methodology. Replaces "a scroll row below 1024px". |
| 2026-11-18 | The member record's section nav is sticky | A record runs to many phone screens; the only way back to Money or Votes was scrolling. Replaces the rule that nothing sticks. The masthead still does not. |
| 2026-11-18 | Compare and the race candidates get phone layouts instead of a scrolling table | Comparing is the job of Compare, and money is the job of a race page; neither may depend on finding a hidden sideways scroll. Candidate order and wording are unchanged, so no candidate gains weight. |
| 2026-11-18 | Source marks in page titles are 36% of the title size | At the inherited 70% the mark competed with the member's name; the signature element is meant to be small. |
| 2026-12-01 | Refine pass: grouping by rule and tint instead of a box around everything | Compare's matrix lost its outer box and cell grid (2px ink rule under the member names, 1px hairlines between rows, tinted group bands) and names its members in the display face; Compare's empty state is a ruled starting row; the Home preview table sits under a 2px ink rule instead of a card; attendance months are ruled cells (data months under a 2px rule, "No votes held" under a dashed rule in muted text, out-of-service months on a sunk tint); the policy-area filter on a record is underlined text links. Data, order, wording and tokens are unchanged. |
| 2026-12-14 | Owner requested a red, white and blue national identity | Navy display type, star masthead, white fields, red rules and an original Capitol drawing. Party and vote tokens remain independent. Federal money bars compare nonnegative reported values on the displayed page only. |
| 2026-12-16 | Owner request: portraits beside names in member lists (Explore, Home table, Compare); still never on race pages | Readers recognise faces faster than names. Every row in those lists is a member of Congress from one public-domain portrait collection, and a missing file gets the same empty frame, so no row gains weight. Race pages keep the A84 rule because most challengers have no official photo. Replaces "member records only". |
| 2026-12-16 | Owner request: Wikipedia lead photos beside state officeholders in the directory, each with a credit line (author, licence, file page); no photos on candidate, filing or election rows; served same-origin through `/directory/photo/<person>` | Every officeholder row gets the same frame, empty when no free photo exists, so a photo adds no weight. Candidate rows stay without photos for the reason in A84. A same-origin route keeps `img-src 'self'` and sends no reader request to Wikimedia. |
| 2026-12-16 | The directory opens on a state chooser ("Officials by state") instead of the first page of 70,641 records | A reader looking for one person starts from their state; the unfiltered first page was an arbitrary slice. |
| 2026-12-16 | Easier navigation on a member record: figure labels link to their sections, a "Jump to" list ends the header from 1024px, Source records fold below 1024px; "State and local" joins the main nav, which takes its own masthead row from 1024px | The record runs to many screens and its section links sat below the full Source records panel. The state and local directory had no place in the main navigation. |
