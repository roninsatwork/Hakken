# Topical Maps: the build plan, 10 December 2026

Anthony, 10 December 2026, late: "can you also make the topical maps into a stored plan as i need to sleep soon".

This is the plan to pick up from. **Nothing here is built, and nothing is spent.** The points agreed one at a time are in
[topical-map-2026-12-10.md](topical-map-2026-12-10.md), and this plan follows them. The drawing is the canvas "Topical Maps in
Insights" (https://claude.ai/artifact/Fw9J7fvwjrTFssLHtd3j8A), and its sources and pictures are in
`docs/plans/assets/topical-maps/`. It's a wireframe: only Ronins' nine key topics are real.

## What it is

A map of the pages each key topic needs on the business's own website, with no tracked websites anywhere. Each page on the map is
marked "You have this" or "To write", with Google's searches a month beside it.

- **Level 1:** the key topic's main page (Mobile apps).
- **Level 2:** the pages under it that sell (iPhone app development, App developers London).
- **Level 3:** guides and case studies under a selling page. A guide is there only where people search for it. A case study is
  always there.

## Before building: three things for Anthony

Ask these first, one at a time, the way AGENTS.md says (one real example, short reply words).

1. **"Parts right"** on the canvas. He has seen the mind maps (drawn after "this needs the an interactive and expandable mindmap
   with detail pages") but hasn't said yes to the parts yet.
2. **The price of a map.** Measure it before asking (see "What it should cost"). No run is made before his yes and a price.
3. **The mind map is a new part.** It was named to him on the canvas note. Confirm he's happy for `PageMindMap` to join the kit,
   built from Topics' `MindMap`, which is shared rather than copied.

## The pages (as drawn)

All under Insights → Topical Maps, at `/app/insights/[siteId]/topical-maps`.

| Page | What's on it | Opens |
|---|---|---|
| Topical Maps | Four figure boxes (pages on your maps, you have, to write, changed by you). The website's mind map: the website in the middle, the nine key topics round it, each opening its selling pages. The table "Your key topics" (Key topic, Pages, You have, To write, Searches). | A key topic's map, every page, a page |
| A key topic's map | Four figure boxes. Its mind map: the key topic in the middle, the selling pages and guides round it, a selling page opening its guides and case studies. The table "Every page on the map": the main page and the pages that sell, most searched first, each opening to show its guides and case studies (11 December 2026, below). Show and Kind tick lists. | A page |
| A page to write / a page you have | Three figure boxes (searches a month, searches you show for, your page). "Why it's on your map". "Is this right?" with a Select (your page or "It needs writing") and Save. The table of its searches with your place. | A search |
| Every page on your maps | The figure boxes' list: every page, the same table, guides and case studies folded under their page. Show and Kind tick lists. Opens with `?show=have`, `write` or `changed`. | A page |

**How the pages under a key topic are listed** (Anthony, 11 December 2026). On the Mobile apps board: "i dont like the how
the sub topics are presetned here - what can we do". Three ways were drawn, then "can we make the third level an accordain",
then "go with way 2". Both tables hold the main page and the pages that sell, levels 1 and 2, the most searched first, with
no indents. Each row opens to show its guides and case studies, level 3, the most searched first, lined up with the table's
columns. A row stays while it, or a page under it, fits the search and the tick lists. The title counts the pages in the
folds too. Folds start closed in the app, as every opening row does; the boards draw them open.
| A search | Its searches a month, your place and your page for it. | The page it's for |

Rules that bind every page: one table a page (a mind map is a chart, so it counts as one), tables lean (name plus at most five
columns), filters are tick lists, every name opens its detail, every chart has a hover, the eye and Ask Hakken on every Insights
page (AGENTS.md, "Insights is the service firm").

## How a map is made

Monthly, beside the topic build (`topicMap.afterCompanyCollection`, switched on again on 10 December 2026), and once by hand when
a key topic is added or changed.

1. **The pages a key topic needs: the Topical Authority specialist** (`TOPICS_ROLE`), from the wiki's method and what the key
   topic covers (`keyTopics.covers`). It proposes the pages as JSON: name, kind (sells, guide, case study), parent, and the searches
   it's for. Its answer is checked in code: three levels, a guide only with searches, names under 60 characters.
2. **Searches a month: from what Visibility and Search Console already saved.** A proposed search we hold no figure for shows
   "None yet". Whether to buy figures for the rest is a question for Anthony with a price. Insights never asks Google or the
   supplier itself: the section the figure comes from collects it ("if we need more data we strengthen the pillar it comes from").
3. **Whether the website has the page: code finds the nearest page, Jev decides.**
   - Code ranks the website's pages by Search Console searches shared with the proposed page, then by address and title words.
   - Jev answers one question a page: "Is `page` the page for `proposed.name`?" with its Search Console searches as state.
     `askTexts`, as `topicTeamAdvice.shortList` asks, with the answers kept in `insightStepAnswers` (a new kind, `MAP_PAGE`), so
     a month that hasn't changed asks nothing.
   - A yes at `LIKELY_YES` or above is "You have this".
4. **The person's word wins.** A page marked on the map ("We have it at …" or "It needs writing") is kept per website and page
   name, and every later build uses it in place of Jev's answer.

## What's saved (new tables in `insightsSchema.ts` or `topicMapSchema.ts`)

- `insightMapPages`: `buildId`, `companyWebsiteId`, `groupKey`, `key`, `parentKey`, `depth` (1 to 3), `kind`
  (`SELLS`, `GUIDE`, `CASE_STUDY`), `name`, `why`, `searches` (keyword list), `volume` (or none), `page` (or none), `status`
  (`HAVE`, `WRITE`), `from` (`HAKKEN`, `PERSON`). Index by build and group, and by build and status.
- `insightMapChoices`: `companyWebsiteId`, `pageKey` (the page name, lower case), `page` (or none for "It needs writing"),
  `by`, `at`. Index by website and key.
- Tenant isolation: every read is scoped by the company's hold, as `holdLists.ts` does.

## The build, in order

1. **Share the mind map.** Move `MindMap`'s layout (`layoutMind`, `leafTop`, `curve`) into a part both Topics and Topical Maps
   use. Topics' look must not change: its look tests hold it. Add `PageMindMap` beside it, as drawn
   (`docs/plans/assets/topical-maps/main.tsx.txt`).

   **The hover stays on screen** (Anthony, 11 December 2026, with a picture of Topics' map: "the hover state should not go
   off the screen"). Pointing at Software on Topics' map opened its figures for every tracked website, and the box ran
   past the right edge of the window, cutting off its Top 3 column. The cause is in `HoverArea`
   (`src/app/(dashboard)/app/sites/_components/HoverReadout.tsx`). It turns the box to the pointer's left only when the
   pointer is within 260 pixels of the area's right edge (`FLIP_WITHIN`), however wide the box is, and it never moves the
   box up near the bottom. Topics' box is a table, far wider than 260 pixels. The fix goes in `HoverArea`, so every map and
   chart that shares it gets it: measure the box, turn it left when it would pass the window's right edge, and move it
   up when it would pass the bottom, so it's always whole on screen. Seven built screens share it today: Topics' mind map
   and bubble map, a website's Overview, Position bands, `KindBars`, the governance activity list and Admin's collection
   runs. `PageMindMap` uses it too.

   **Built on 11 December 2026, on Anthony's go** ("can you build this"), ahead of the rest of the build. `HoverArea` now
   measures its box before it's painted (`placeReadout`). It opens below and right of the pointer, turns left when it
   would pass the area's or the window's right edge, moves up when it would pass the window's bottom, and slides in from
   the edge when it fits no side. `HoverReadout.test.tsx` holds it at 1,330 and 3,200 wide. Checked in Anthony's Chrome
   on Topics' map: Software and Software development agency now open to the left, whole. With the pointer's place sent
   as the window's bottom edge, Marketing's opens above it, whole. His window wouldn't resize, so 1,330 wide was checked
   by the test only. Committed on dev on 11 December 2026, not pushed.
2. **Menu.** Add "Topical Maps" under Insights as the second item: SEO Reports, Topical Maps, Topics Compared (Anthony, 10
   December 2026, on the canvas: "make this the second menu option"). Reports and Topics were renamed the same night.
3. **Backend: the map build.** `convex/topicalMaps.ts` (the specialist's ask and Jev's questions) and
   `convex/topicalMapsRun.ts` (steps that hand on to themselves, as `teamStep` does, with a watch and three tries).
   Started from the monthly topic build's end and by hand. Its own spend cap per website, said in the plan.
4. **Screen reads.** `convex/topicalMapScreens.ts`: the website's map, a key topic's map, a page, every page (paged with
   `useSitePager` rules), a search. Each read loads at real scale (More Handles: 12 groups, 461 topics).
5. **Screens.** The five pages above, from the kit: `PageHeader`/`DetailHeader`, `Figure` with `href`, `SiteChartCard` round
   the map, `DataTable` with `TickSelect` filters, `Select` + `Button` to save "Is this right?" (the save writes
   `insightMapChoices`). The page lists use `DataTable`'s `rowDetail` for the folds. The lines inside a fold, lined up with
   the table's columns, are new: a shared part beside `DataTable`, named to Anthony, with its tests (as drawn in
   `PagesUnder`, `docs/plans/assets/topical-maps/main.tsx.txt`).
6. **The eye and Ask Hakken.** Each page's own findings (`pageOwnFindings`), tested on every period, and the Ask Hakken read
   updated in the same build (wire every page).
7. **Words.** Every new line in `messages/en.json` and `it.json`, reading age 12, `check:words`, `check:reading` and a fresh
   reader before Anthony sees it.
8. **Tests.** Backend (the build on saved data, the person's word kept, tenant reads, a stopped build carrying on), look tests for
   each page (links, hovers, the map opening and closing), and drift tests (table rule, chart hover, chart size). A test
   on `HoverArea` holds the hover on screen: a wide box opened near the right edge and near the bottom sits whole inside
   the window, at 1,330 and 3,200 wide. Point at the right-hand branches of both maps by hand as well.
9. **One real map on Ronins**, after Anthony's yes and a price. Read every page it proposes before calling it good.

## What it should cost (to measure before asking)

Not measured yet. To work out from saved runs, never from new paid runs:

- The specialist: one ask a key topic. The nearest saved ask is a What to do write, about 10 to 17 cents. Nine key topics: about
  $0.90 to $1.50 the first time. After that only a changed key topic is asked again.
- Jev: one question a proposed page, about $0.00004 each (10 December 2026). A hundred pages cost under a cent.
- Searches: none bought. Any figure we don't hold is a separate question with its own price.

## Open questions

- Whether to buy searches a month for proposed pages we hold no figure for, and from which section. Anthony asked the price
  on 11 December 2026: DataForSEO charges $0.06 a request of up to 1,000 searches (Ronins' purchases on dev, 26 November to
  4 December 2026, each $0.06). Ronins' map should need one request, two at most, bought again every 30 days: $0.06 a month,
  $0.12 at most. No yes yet.

## Answered on 11 December 2026

- **The two extra guides go on the map** ("yes"): "Do I need a website for my business?" under Web design (13 searches, about
  1,050 a month) and "Off-the-shelf vs custom software" under Software (11 searches, about 1,000 a month). Figures from
  `src/test/fixtures/roninsTopicPlaces.json`.
- **Ronins' map is made now** ("now"): once by hand as soon as the build is done and he has said yes to its price, not left for
  the monthly build on 2 January 2027. Build step 9 is that run.

## Where things stand on 10 December 2026, end of day

- Topics: stage 4 ran on Ecommerce ($0.147). "Where you stand" is built and showing on Ronins' Ecommerce page. The other eight key
  topics get theirs at the next monthly build.
- The monthly topic build is switched on again (`seoCollectionQueue.ts`, Anthony: "Switch it on"). Only Ronins' monthly collection
  is on, on the 2nd, so Ronins is the only website built on 2 January 2027.
- Nothing from 10 December is committed, and nothing is pushed.
