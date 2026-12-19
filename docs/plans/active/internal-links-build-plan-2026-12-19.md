# Harmonic Centrality in Insights: the build plan, 19 December 2026

Status: **built on dev 19 December, not committed** (below, "Where it stands"); all of it in one go (Anthony, 19 December 2026: "is said not yet to phase 1", after "2) all" and
"have you not started the bjuild yet"). All six choices are settled and he agreed the drawing ("Happy"), with groups over
400 pages. Eye presses, commits and pushes still wait for his word.

- **Why, and what he said:** [page-reach-plan-2026-12-18.md](page-reach-plan-2026-12-18.md).
- **The drawing:** https://claude.ai/artifact/Y4fxZM3Z9Fwd7uunJmqLYD, saved in `docs/plans/assets/page-reach/`.
  Redrawn with his choices on 19 December, on his "Yes, draw it".
- **Size:** about 24 man-days. The first figure, 3, covered one part on one screen.
- **Checked:** a fresh auditor read the first draft against the code on 19 December and found 12 faults. This version
  fixes them.

## What gets built

1. **Site audit reads each page's own words** once a month and keeps which page links to which, with the menu left out. It
   works out each page's harmonic centrality from that.
2. **Insights → Harmonic Centrality**, a new page for the whole website: a 3D map that moves like the Wiki map, then a table.
3. **Insights → Pages → a page**, a new part 08, Harmonic centrality. Search Console moves to part 09.
4. **Visibility → Site audit → a page** shows the same part first, as Insights only reads what a section shows.
5. **The eye** on all three.

## His choices (19 December 2026)

| # | Choice | Answer |
|---|---|---|
| 1 | The chart on a page's own screen | "way 3", the rings round the page. Ways 1 and 2 go |
| 2 | Menu and footer links | "Yes, draw it": left out, with the links read from each page's own words. See the next part |
| 3 | The new page's name | "Harmonic Centrality" |
| 4 | Big websites | "c", a dot for each group of pages, which opens into its pages |
| 5 | One number for internal links everywhere | "yes" |
| 6 | The map's colours and filter | "yes", the client's own classifications |

## Choice 2: leave the menu out, and read each page's own words

**The first draft had this wrong.** It planned to take the links from DataForSEO's audit and remove the menu's. But that
list drops a link in a page's words when the menu links the same two pages. This repo already records it
(`convex/siteAuditPageReads.ts`, `topical-authority-plan-2026-12-06.md`). The main pages would have looked as if nothing
linked to them.

**The right source is already built.** Topical Maps reads a website's pages with Firecrawl, menu left out
(`readWebsitePages`), and keeps each page's links in `topicPageReads`. Measured on dev, 19 December, for ronins.co.uk:

- 72 of the sitemap's 142 pages are read this month. They hold 1,089 links from one page to another.
- `/ai-agency/` is linked from 15 of those 72 pages. DataForSEO's count for it is 161, the menu on every page.
- `/ux-design-agency/` has the most so far, from 48 pages. `/about-us/` has 3.
- Of the 53 pages in the menu or footer, 8 have no link yet in the words read, such as `/treasure-trails/`.

So the pages really do come apart once the menu is out. **Recommended: leave menu and footer links out.**

**What it costs**, at the $0.001 a page Hakken records (`pageReadCostUsd`), once a month, for a company with Insights on:

| Website | Pages in the sitemap | A month |
|---|---|---|
| ronins.co.uk | 142 | 14 cents. 7 cents finishes December |
| kordatackle.com | 3,354 | $3.35 |
| morehandles.co.uk | 5,000, the most Hakken keeps | $5.00 |

A page Topics has read that month isn't read again. The other answer, counting menu links, costs nothing and needs no
reading, but the main pages would all score about the same.

## How the score is worked out

1. **Read each page in the sitemap** (`siteSitemapParts`), menu left out. With no sitemap, the working pages the audit read.
2. **Follow redirects.** A link to an address that moved counts as a link to where it lands. Addresses match by path, as
   `pagePath` does, so `/shop/?page=2` counts as `/shop/`.
3. **Count each page once.** Two links from one page to another are one internal link. Links to itself don't count. A
   link on a picture counts as any other.
4. **Harmonic centrality.** For each page, take the fewest clicks from every other page and add up 1 ÷ clicks. A page with
   no way there adds 0. The pages are then ranked, 1st the easiest to get to. Pages with the same score share a place.
5. **Click depth stays DataForSEO's own**, as Site audit saves it. It counts the menu, because people click it. A page the
   audit didn't reach gets its depth from the words read, with the menu pages 1 click from home. If it wasn't read
   either, it shows a dash.
6. **The map's lines** show the way from home, the menu included: each page joined to one that links to it and is exactly
   one click nearer. A page with no such link in anyone's words is joined to home or to the menu page above it.

**Four kinds of page with no internal links**, never mixed up:

- **Only in your menu:** other pages link to it, but only from the menu or footer.
- **Only from pages outside the sitemap:** such as `/case-study/globium/`, linked from page 2 of the case studies. Found on the
  first real read, 19 December.
- **No links found:** the audit read the whole website and nothing links to it, such as `/creative-digital-agency/`.
- **Not known:** the audit stopped at its limit, or the page couldn't be read.

On the rings, the corner now called "Can't reach it" becomes "Only through your menu", as a person can still get there.

Tests hold each step on a small made-up website worked out by hand.

## The phases

### Phase 0. Finish the drawing (2 man-days)

The name changes, Way 3 stays alone and the colours become classifications. New boards: a big website's groups, one group
opened, Site audit's page screen, its list of pages linking here, the table narrowed from a box, and the states with no
audit or no links yet. **He agrees these before any code.**

### Phase 1. Site audit reads the words (3½ man-days)

- When a month's audit is in, a run reads the pages not yet read that month, in steps that hand on, as Topical Maps' does.
  **It starts by itself each month only with his yes to choice 2.**
- A last step works out the links, the centrality and the rings. The links sit in `topicPageReads` already, so nothing is
  held between steps. They're read 40 pages at a time (`MAP_READS_AT_ONCE`), as a saved page can be 800KB.
- **New table `sitePageLinks`:** a row a page, with the pages that link to it, its internal links, its place, how many
  pages are 1, 2, 3 or 4 and more clicks away, and which kind of none it has. Newest month only.
- `siteCrawlPageHistory` gains the place and the links, for a chart over 12 months later. Nothing draws that yet.
- A page that can't be read is named as not read. The rest still show.
- The new table joins `keepRules.ts`, `websitePurge.ts`, `seoStorageMeasure.ts`, `seoTestDataReset.ts`
  and `docs/developer/convex-api-and-schema-reference.md`.
- **Finishing December for ronins.co.uk is 70 pages, about 7 cents, only on his go.**

### Phase 2. Site audit's screens, and one number (3 man-days)

- Site audit → a page gets the Harmonic centrality part, with the same chart. Its Internal links box opens **Pages linking
  here**, a new lean list in Site audit.
- The box now called Links in becomes Internal links in that part, so the top row doesn't say it twice. He sees that
  change on the drawing first.
- The same number and name go everywhere links in shows today: Topical Authority's Your pages and a page
  (`topicPageScreens.ts`, `YourPageViews.tsx`), Cannibalisation's pair (`insightsCannibalisationReads.ts`), a page's record
  (`siteRecords.ts`, which chat apps read) and what each one's eye is handed (`utils/sees/measures.ts`).

### Phase 3. One map part for both maps (2½ man-days)

- `WikiConstellation.tsx` and `constellationGeometry.ts` move into the shared kit. The screen hands in its pages, lines,
  colours, words and card.
- **The Wiki map must look and work exactly as today.** Its tests move with it and pass unchanged. Both Wiki maps are
  checked in Chrome before and after.
- New in the part: placing pages by clicks from home. Pointing at a page shows its figures. Picking it loads and lights
  its links.
- Its page in `docs/design-system/components/`, its drawing kit entry and a speed check.

### Phase 4. Insights → Harmonic Centrality (3½ man-days)

- A menu item after Pages, in English and Italian, with a front page that picks a website, as Cannibalisation has. It joins
  `SidebarNavTrees.tsx`, `usageNames.ts`, `SWITCHED_PAGES` in `src/section-gate-drift.test.ts` and the menu's snapshot.
  The Freshness plan adds a menu item too, so whichever is built second checks the order.
- Four boxes, the map, then the table: Page, Centrality, Click depth, Internal links and Google clicks. Google clicks come
  from the read behind Insights → Pages, for the last whole month in the home country. The heading's hover names the month.
- A box narrows the table to its own pages. A row or a page's card opens that page in Insights → Pages.
- Every state: no audit, links not in yet, a failed read, some pages not read, no sitemap, Visibility off.
- Every page is a link a keyboard and a screen reader can reach. Less motion gives a still map. Look tests for each state.

### Phase 5. Big websites (3 man-days)

- A website with more than 400 pages opens on its groups: a dot for each classification, bigger with more pages, placed by
  its middle click depth, joined where pages of one link to pages of another. A dot opens into its own pages.
- **A box at the top opens a list of its pages**, whatever group they're in ("1) agree"): Page, Classification, Centrality,
  Internal links and Google clicks, with a classification tick list. Its board is List.
- kordatackle.com has 8 classifications. Pages in none are a dot called Not sorted.
- A website with no classifications yet uses Hakken's own page types, as its other screens do.
- A group with more pages than the map can draw shows the easiest to get to first and says how many there are. The table has
  them all.

### Phase 6. Part 08 on a page's own screen (1½ man-days)

- Four boxes and Way 3's rings. No Dates menu changes it: it shows the newest month, and says its day.
- Each box's (i) gives a typical page's figure, as the rings have nothing to compare with.
- A dot opens that page in Insights. The Internal links box opens Harmonic Centrality with this page picked.
- The part isn't drawn for a company without Visibility, as part 07.

### Phase 7. The eye (3 man-days)

- **Code finds, the agent writes.** To start: a page with lots of conversions or Google clicks that's hard to get to, a
  page only in the menu, a page nothing links to, and the easiest pages to get to when nobody needs them.
- Writers: Insights' technical agent for Harmonic Centrality and Site audit. A page's own screen keeps the writer it has.
- Own findings (`utils/sees/own/`), screen entries, and a fixture from real figures checked with `expectEyeHolds`.
- The screens show figures only. What to change comes only from a press.
- **Three real presses, on his yes**, about 15 cents. The last two on Insights cost $0.057 and $0.038.

### Phase 8. The final checks (2 man-days)

- The page checklist, with a fresh auditor on each screen, and a fresh reader for every new line.
- Every figure checked on ronins.co.uk and kordatackle.com. conterraops.com waits for its next audit.
- Rows in `docs/developer/data-audit/insights.md` and `visibility.md`. Looked at 1,330 and 3,200 wide, in his Chrome.

## Where it stands (19 December 2026)

Phases 1 to 7 are built. Nothing is committed or pushed. Three eye presses were made on his word ("Press the ask hakken"), $0.23 in all, not the 15
cents told him: one answer was rewritten once. Their figures were right. Site audit's was thin and sent two steps to the wrong
place, and Insights' never named December. Both were fixed and pressed again for $0.12, and read right.

- **The first real read**, ronins.co.uk: all 142 pages, 1,759 links, about 7 cents. `/ux-design-agency/` is the easiest page
  to get to, with 67 internal links. `/ai-agency/` is 19th, with 23. A typical page has 8.
- **kordatackle.com's first read began on 19 December**, on his "do it all and finish it", about $3.35 for 3,354 pages. It takes a few
  hours by itself. Until it's in, groups are checked only in tests, and by eye with ronins.co.uk's pages put in groups.
- **A company without Insights** has no page reads, so Site audit → a page keeps its Links in box, the menu's links
  included, and has no Harmonic centrality part.
- **Both maps move a new way** (Anthony, 19 December: "a zoom it goes sideways and rotates", then "Change both maps", then
  "this looks like a great upgrade"). Drag slides, Shift and drag turns, a click then a scroll zooms on what's under the mouse,
  and a double-click flies to a page. So the Wiki map no longer moves exactly as it did, as phase 3 asked.
- **Audited by two fresh helpers**, and the words read by a third. Their faults are fixed. All 142 places were worked out again
  by a separate method, and all matched.
- **For him to decide:** 41 of `/ux-design-agency/`'s 67 links are the word "UX", the same tag in a block repeated on many pages.
  It's outside the menu, so it counts.
- **Changed from the drawing:** Only by menu opens nothing, as no list is behind it. Click depth says 0 for the home page. The
  table has an Internal links tick list, so each kind of page with none can be listed. Groups are joined by the links on the
  way from home. Pages with no classification say Unclassified, as the app does.

## Every limit

Numbers marked new are mine and not yet agreed.

| Limit | Constant | Number | Example |
|---|---|---|---|
| Pages an audit reads | `max_crawl_pages` | 1,000, as today | kordatackle.com's other 2,956 get their click depth from the words read |
| Pages read for their words | `LINK_PAGES_MOST` | 5,000 a website a month, new | More Handles' whole saved sitemap, $5 |
| How long a step reads before handing on | `LINK_READ_STEP_MS` | 6 minutes, as Topical Maps | kordatackle.com takes several steps |
| Saved pages looked up at once | `MAP_READS_AT_ONCE` | 40, as today | 84 lookups for kordatackle.com |
| Rows saved at once | `LINK_ROWS_PER_WRITE` | 100, new | 2 saves for ronins.co.uk |
| A page is in the menu or footer | `MENU_SHARE` | Linked from half or more of the pages opened, new | 53 pages on ronins.co.uk |
| Pages' links read at once for a screen | `LINK_ROWS_READ` | 500, new | 1 read for ronins.co.uk. Every page is read |
| Audited pages read at once | `CRAWL_PAGES_READ` | 500, new | 2 reads for kordatackle.com |
| What an audit reads when it doesn't say | `AUDIT_READS` | 1,000, as today | |
| Waiting for a busy page reader | `LINK_WAIT_MS` | 15 minutes, as Site audit's own retry | |
| A step taken for lost, then started again | `LINK_WATCH_MS` | 12 minutes, new | No step can live past 10 |
| Waits, lost steps and errors in a row before it stops | `LINK_WAITS_MOST` | 4, new | Counted afresh once it reads another page |
| Pages linking to one page, saved in one record | `LINKERS_CHARS_MOST` | 900,000 characters, new | Past it, link words are cut shorter. No page is left out |
| Saved in one change | `SAVE_CHARS_MOST` | 4 million characters, new | ronins.co.uk takes 2 changes |
| Pages whose links are read at once for the rings | `RING_ROWS_READ` | 20, new | It stops once it has the 400 it draws |
| Pages linking to a page looked up one by one | `LINKERS_LOOKED_UP` | 500, new | Past it, every page's row is read instead. All are listed |
| Old addresses followed for one link | `REDIRECTS_FOLLOWED` | 5, new | A link to a page that has moved twice still counts |
| Letters kept of a link's words | `LINK_WORDS_KEPT` | 80, new | "AI Adoption" is 11 |
| Scores counted as the same place | `SAME_SCORE` | A billionth apart, new | Two pages are 6th on ronins.co.uk |
| Clicks shown one by one | `CLICKS_SHOWN` | 1 to 3, then 4 or more, new | A page 5 clicks away is in 4 or more |
| Pages before the map opens on groups | `MAP_GROUPS_OVER` | 400, agreed 19 December | ronins.co.uk opens on its 142 pages, kordatackle.com on groups |
| Pages drawn in one opened group | `MAP_PAGES_MOST` | 400, new | A group of 900 draws its easiest 400. The table has 900 |
| Names on the map at once | `MAP_NAMES` | 14, new | The Wiki map keeps its 12 |
| Letters in a name on the map | `MAP_NAME_LETTERS` | 34, new | The whole address shows on hover |
| Zoom | `MIN_DISTANCE`, `MAX_DISTANCE` | 24 to 1,800, as the Wiki map | |
| Dots drawn in all | `MAP_DOT_BUDGET` | 30,000, as the Wiki map | |
| Rows in the table | the kit's pager | 25, 50, 75 or 100 | As Insights → Pages |

Pages linking to a page have no limit.

**The eye's own limits**, new on 19 December. They choose what's worth saying. None hides a figure on a screen.

| Limit | Constant | Number | Example |
|---|---|---|---|
| A page's links differ enough to say | `LINKS_GAP_LEAST` | A quarter more or fewer than a typical page | /ai-agency/ has 23, a typical page 8 |
| Pages Google sends people to, named one by one | `WANTED_NAMED` | 3 | The 3 with the most clicks that are hard to get to |
| Google clicks before a page counts as wanted | `WANTED_CLICKS_LEAST` | 5 in the month | /web-design-london/ had 19 in November |
| Easiest pages looked at for Google clicks | `EASIEST_LOOKED_AT` | 20 | 9 of ronins.co.uk's 20 had none in November |
| Easiest pages a website needs before that's said | `EASIEST_LEAST` | 10 | A website of 8 pages isn't told it |
| Rows of each list handed to the eye | `CENTRALITY_ROWS_HANDED` | 10 | Its counts are of every page |
| Pages linking to a page handed to the eye | `LINKERS_HANDED` | 15 | /ai-agency/'s first 15 of 23 |
| Problems on a page named one by one | `PROBLEMS_NAMED` | 3, the worst first | /ai-agency/ has 4. The page lists them all |
| Times link words are used before they're named | `WORDS_LEAST` | 2 | "AI" is used by 5 of /ai-agency/'s 23 |
| Broken links on a page handed to the eye | `WRONG_LINKS_HANDED` | 10 | /ai-agency/ has none |

## What it costs to run

- **Firecrawl:** the table under choice 2.
- **DataForSEO:** nothing more. **AI:** nothing, until someone presses the eye.
- **Convex:** ronins.co.uk's links and places take about 0.2MB, newest read only, so kordatackle.com's would take about 5MB.
  Its saved pages are the bigger part: about 24KB each, so about 80MB a month for kordatackle.com, kept two months.

## Man-days

| Phase | Man-days |
|---|---|
| 0. Finish the drawing | 2 |
| 1. Site audit reads the words | 3½ |
| 2. Site audit's screens, and one number | 3 |
| 3. One map part for both maps | 2½ |
| 4. Insights → Harmonic Centrality | 3½ |
| 5. Big websites | 3 |
| 6. Part 08 on a page's own screen | 1½ |
| 7. The eye | 3 |
| 8. The final checks | 2 |
| **Total** | **24** |

A smaller first piece of about 12, without the map, was offered and turned down.

## What could go wrong

- **The reader takes a menu for words, or misses some.** Phase 1 compares ten pages by eye with the live website.
- **The Wiki map changing by accident.** Phase 3's before and after check is there for that.
- **A website that turns the reader away.** Its pages say not read, never "no links".
