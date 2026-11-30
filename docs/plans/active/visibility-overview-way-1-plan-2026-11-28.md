# Visibility Overview, Way 1: build plan

**Status:** Building. Anthony, 28 November 2026: "i think this page is good to build now".
**Drawn on:** the canvas "Visibility Overview, three ways" (https://claude.ai/artifact/MafFYSYfywhNDr315ajFjU), board "Overview · Way 1 · The whole page", version 6.
**The approved look:** `docs/plans/assets/visibility-overview-way-1/` holds the board, its source and its pictures (`look/overview-way-1-1600.png`, `look/overview-way-1-1330.png`). The look is binding: a change to it is drawn and approved again first. `data.json` there holds Ronins' real figures, so it stays out of commits unless Anthony says.

## How it came about

On 28 November Anthony said of the Overview: "I don't like the hero boxes. We need to rethink the charts if we are only going to get them once a month. Perhaps we have a chart that does not respect the time box on the page and shows the last 12 months ... on the performance graph there are too many ticks that should be in a multi-select drop down."

Three ways were drawn. He picked Way 1 and asked for the whole page. Then he commented on it:

- "when did I ask to drop information from the current page". Every figure stays unless he names it.
- "wanted what we had but better laid out with more charts and graphs". So the top keeps today's cards, each full width, with a small 12-month line for each figure.
- "remove paid keyword and replace with AI answers". Then "remove this panel AI answers". Then "remove this ai assistants block".
- "make this a drop down too please", about the Performance chart's switch.
- "i like this charts lets keep it and make it a standard chart we can reuse", about Performance. He said the same about Organic positions.
- "pages by search and classification can we merged into one chart with drop down selectors".
- "can we add a multi select position drop down here please too", about Organic positions.

## The page, top to bottom

| # | Part | Follows | Built from |
|---|---|---|---|
| 1 | Title and description: "How you're doing on Google and in AI answers. The top cards show the check on {day}. Each small line is the last 12 months." | the dates | `PageHeader` |
| 2 | **Search and AI answers** card: Keywords (and "{n} in the top 3"), Estimated visits a month, In Google's AI Overviews ("{n} searches", "{n} pages linked"), Named by AI ("Out of {n} answers"). Each has its change since the check before the dates ("▲ 5 more than September") and a small 12-month line under it. | the dates; lines the last 12 months | `ChartCard`, `Figure` with `foot`, `Sparkline` |
| 3 | **Backlink profile** card: Website strength and Home page strength (each "of 1,000", with today's ring at its foot), Links to you ("{n} broken"), Linking websites ("{n} counting each subdomain"), lines under the last two. | the dates; lines the last 12 months | as above, the ring made a shared `StrengthRing` |
| 4 | **Performance**: the last 12 months whatever the dates, a point a month. A **Lines** menu (Your website, Tracked websites, Years) and a **Show** tick list of the eight figures. For Tracked websites, Show picks one figure and a **Websites** tick list picks the lines. | always the last 12 months | new shared **`YearChart`** |
| 5 | **Organic positions**: a stacked bar a month for the last 12 months, and a **Positions** tick list (1–3 to 51+). | always the last 12 months | new shared **`YearBars`** |
| 6 | **Ranking pages**: today's Pages by classification and Pages by visits as one chart. **Split by** (Classification, Visits a month) and a **Show** tick list (Pages, Visits). | the newest check, as today | `KindBars` |
| 7 | **Branded and other searches**: as today, new words. | the newest check in the dates, as today | as today |
| 8 | **Your tracked websites** (today's Competitors card): a **Count** menu (Searches, Visits), columns Overlap, In common, Of yours, Searches, Visits. | the newest check, as today | as today |

Left out at his word: paid searches and paid visits, the AI answers card and each AI assistant's list.

Names: Estimated traffic becomes Estimated visits, Domain rank becomes Website strength, Metrics becomes Your website, Competitors becomes Tracked websites (the Lines menu) and Your tracked websites (the card).

## States

- **No check in the dates**: the cards show "–" and the description says "No check to show for these dates."
- **Nothing before the dates**: the change line says "Nothing to compare with yet".
- **A tracked website's own Overview**: the same page for that website. Named by AI says how many of your answers named it, never "1 of 0" (today's rule, `siteAuditFixes.test.tsx`).
- **A list held in part**: Ranking pages and Branded keep today's "outside the searches held" notes.

## What it doesn't change

The reads stay as they are (`siteCharts.siteSeries`, `siteOverview.overviewExtras`). The 12-month parts ask `siteSeries` for the last 12 months by month. The eye and Ask Hakken read the same figures as today, so `convex/utils/sees/**` isn't touched. Another session is working there.

## Checks

Focused tests while building (`OverviewSections.test.tsx`, `siteClassifications.test.tsx`, `siteAuditFixes.test.tsx`, new tests for `YearChart` and `YearBars`), a look test for the approved look, then the full local gate (AGENTS.md). The page is seen in Anthony's Chrome at 1,330 and 3,200 wide. Words go in `messages/en.json` and `messages/it.json`, pass `check:words` and `check:reading`, and get a fresh read. Nothing is committed or pushed without his say-so.

## Size

About 2 agent days: the two shared parts 0.5, the top cards 0.5, the lower cards 0.5, words and Italian 0.25, tests and the gate 0.25.

## Build log (28 November 2026, uncommitted on `dev`)

- New shared parts in `src/app/(dashboard)/app/sites/_components/`: `YearChart` (with `lastTwelveMonths`) and `YearBars`, tested in `YearChart.test.tsx`, in the drawing kit (`scripts/drawing-kit/parts.tsx`, ids `year-chart` and `year-bars`). Their words are `sites.yearChart`.
- `OverviewPanels.tsx`: the two cards. The ring stays inside it as `StrengthFigure`, the figure's foot, rather than a part of its own: nothing else draws it.
- `page.tsx`: the 12-month reads (`siteSeries` by month from the first of 11 months back), the tracked websites' and the two years' only once the Lines menu draws them. Named by AI's change needs the AI answers of the check before the dates, which the point before them doesn't carry, so the page reads that check's own day too. The eye and Ask Hakken read what they read before: `convex/utils/sees/**` is untouched.
- `OverviewSections.tsx`: Ranking pages (one chart, Split by and Show), Branded and other searches (new words), Your tracked websites (Count menu, new headings with hovers). Shares are whole percentages, "under 1%" for a sliver.
- Words: `sites.overview` restructured in English and Italian; `positions` and `positionsHint` left as they were, as the Keywords page uses them. Eight frozen lines came off `scripts/word-style-allowlist.json` and `scripts/reading-age-allowlist.json` as they're fixed.
- Tests: `OverviewSections.test.tsx`, `siteClassifications.test.tsx` and `siteAuditFixes.test.tsx` updated; the look test `overviewLook.test.tsx` saves `look/OverviewWay1.txt`.
- Seen in Anthony's Chrome on ronins.co.uk: every card draws, Tracked websites draws the 4 tracked websites, no console errors.
- The fresh reader's fixes: the eye names the middle website "A typical tracked website", as the other Visibility eyes do (Ask Hakken reads the same key, so `convex/chatAppEyes/visibility.test.ts` expects it); Show says "Links to you", as the card does; the small line's hidden name is "{name}, last 12 months"; the tracked websites' hint counts one website right; the note under a list held in part says "{share} of your visits come from searches that aren't held."
- The board's real figures (`data.json`) stay out of the repository: a drift test refuses Ronins' domain and the AI engines' names in it.

Known and left: `siteSeries` by month adds up a month's AI answers across its checks, so a month's point on the Named by AI line can be two checks' answers together, while the box shows the newest check's.
