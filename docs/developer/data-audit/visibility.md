# Visibility: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit `f36115e3` plus work not yet committed. Before trusting a line
about a screen, read the code behind it again: screens change.

The menu says Visibility. The code still says `sites` (it was Sites, then Discovery): every screen lives under
`src/app/(dashboard)/app/sites/`, and every address under `/app/sites/<site id>/`. Keyword research
(`/app/keyword-research`) has its own sheet, [keyword-research.md](keyword-research.md). The menu's pages, groups and
which pages follow the dates are in `src/app/(dashboard)/app/sites/_components/sitePages.ts` (`SITE_PAGES`,
`SITE_PAGE_GROUPS`, `DATED_SEGMENTS`, `MONTHLY_CHART_SEGMENTS`). Their names are `messages/en.json` → `sites.menu`.

## Where the figures come from

**The source.** Almost every figure is bought from one supplier, DataForSEO. Client screens never name it. Local and
Reviews come from the same supplier's Google Maps, Business Profile and review requests. Hakken works out a few
figures itself: moves between checks, verdicts on tracked keywords, page classifications, the site audit's Site
health and the AI's reading of reviews.

**How it gets in.**

- **Once a month, on the website's own day** (`docs/plans/active/monthly-collection-plan-2026-11-30.md`). Each
  website is collected on a day from 1 to 28 at 00:00 UK time. A website with no day of its own follows its
  company's. The Planner's run that day queues what is due (`seoCollection.ts`). The Collector buys it over the
  following hours (`seoCollectorRun.ts`, `seoCollectionQueue.ts`, `seoCollectionActions.ts`). Each answer is filed
  as it comes back (`seoCollectionParse.ts` and the filers it calls). Collect now and the Planner's test mode were
  removed on 30 November 2026. Collection is switched on per company: on 30 November only Ronins Agency was left on.
- **A tracked website is collected with the website it's compared with**, from that website's place. One just added
  gets its own first collection two minutes later (`seoFirstCollection.ts:FIRST_COLLECTION_DELAY_MS = 2 * 60 * 1000`,
  retried every `FIRST_COLLECTION_RETRY_MS = 30 * 60 * 1000` up to `FIRST_COLLECTION_TRIES = 48` times, at most
  `WAITING_READ = 50` websites at once).
- **An answer is reused while it's fresh.** A request already answered for the same host is served instead of bought
  again while it's younger than half its cadence (`seoBuyingRules.ts`). A second company watching the same host on
  another day can be served the first company's answer.
- **The two-year history** (`backlinks_history`, `ranking_history`) is bought only by hand by a platform admin, once a
  website (`byHandOnly` in `dataForSeoRegistry.ts`). It files a row a month into `siteDaySummaries`, so a 12-month
  chart can show months from before Hakken's first check. Those months are the supplier's archive, not checks.

**What is bought, by request kind** (`operationId`, as `seoDataPulls.operationId` records it):

| What | Request kind | Cadence | Owned website | Tracked website |
|---|---|---|---|---|
| The first 100 searches by visits, and the totals | `domain_ranked_keywords` | every run | yes | yes |
| The whole keyword list, paged | `domain_ranked_keywords_list` | own 7 days, so every monthly run | yes, to `keywordsPerSite` | yes, to the compared website's `keywordsPerSite` |
| Link totals | `backlinks_summary` | every run | yes | yes |
| Linking websites | `referring_domains_list` | 30 days | yes | yes |
| One link per linking website | `backlinks_all` | 30 days | yes | no |
| Every link | `backlinks_list` | 30 days | yes | no |
| Broken links | `backlinks_broken` | 30 days | yes | no |
| Websites ranking for the same keywords | `domain_competitors` | 30 days | yes | no |
| The site crawl (Site audit) | `site_crawl` | 30 days, held 26 | yes | no |
| A tracked keyword's Google results, top 100 | `serp_google_organic` | every run | the company's list | read from the owner's list |
| Local: find a listing, the profile, posts, questions, the map check, the local market | `google_maps_find`, `google_business_profile`, `google_business_posts`, `google_business_questions`, `google_maps_check`, `local_market` | profile 7 days, market 30 days | offices | competitors near an office |
| Reviews | `google_reviews`, `trustpilot_reviews`, `tripadvisor_reviews` | every run: an office's new reviews, all of them the first time (`reviewPlanning.ts`) | yes | each competitor's newest `localRivalReviews` (fallback 50) a month |
| Two-year history | `ranking_history`, `backlinks_history` | by hand, once | by hand | by hand |
| No longer bought (kept so old answers still read) | `anchors_list`, `referring_ips_list`, `backlinks_new_lost` | retired 30 Nov 2026 | no | no |

A competitor is bought only what `seoBuyingRules.ts:BOUGHT_FOR_COMPETITORS` lists. Its keyword list is bought every
`seoBuyingRules.ts:COMPETITOR_KEYWORD_LIST_DAYS = 30` days.

**What's kept, and for how long** (`convex/keepRules.ts`):

- `seoDataPulls`: every request, kept for ever. It holds what was asked (`taskArgsJson`), the status, the cost, the
  rows returned (`rowsReturned`) and rows left off (`rowsLeftOff`). It does not hold the answer.
- `seoPullAnswers`: the answer, **kept 7 days only** (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`), then
  cleared by `seoCollectionSweep/purgeExpiredRaw`. It is slimmed before it's saved (`dataForSeoSlim.ts`), so fields
  Hakken doesn't read are gone. Only internal queries read it (`seoPullAnswers.ts:rowAnswer`). No screen shows it.
- `seoWebsiteMetrics`: each collection's totals per request kind and day, kept for ever.
- `siteDaySummaries`: a website's figures by day and place, kept for ever. Every Visibility chart reads it.
- `keywordPositionMonths`: each tracked keyword's position, every check for 90 days, each week's last to a year,
  each month's last to two years, then cleared (`positionHistory/coarsenPositions`,
  `seoCollectionPolicy.ts:DAILY_POSITIONS_RETENTION_DAYS = 90`).
- `siteKeywordRanks`, `sitePageRanks`, `siteSections`, `siteKeywordFeatures`: the newest list only.
- A tracked keyword's full Google results page: 90 days (`seoCollectionPolicy.ts:SERP_PAGE_RETENTION_DAYS = 90`).
- Lost keywords stay listed 90 days (`seoCollectionPolicy.ts:LOST_KEYWORDS_KEPT_DAYS = 90`).
- Map checks: 400 days (`localSweep.ts:MAP_CHECKS_KEPT_DAYS = 400`).
- `siteListAiDays`: a company's AI answers by day, kept for ever.

**How far behind today.** The newest figures are from the website's last collection day, so up to a month old.
The supplier's own database (`domain_ranked_keywords*`) is older still: it is not a live Google check, and the
supplier's own update date is not saved. A row's day is the day Hakken filed it.

**The place.** Every figure is for one country, the website's place (`companyWebsites.locationCode` and
`locationLabel`). The header says it: "Your website, measured from <place>". Every read is keyed by place.

**The header and the menu.** `convex/sites.ts:getMySite` (`siteId`) → `readMySite` reads `siteDaySummaries` (newest
`CHECK_DAYS = 400` rows), the company's collection lines and the list summaries. "Last checked" is
`lastCollectedAt`: when the company's collection last brought anything back for this website (`LINES_READ = 25`
newest lines read). It is not the day of the figures on screen. Each kind of figure comes from the newest day row
that carries it, among the newest `siteFigures.ts:RECENT_DAYS = 21` rows (`latestFigures`). The menu counts are:
Keywords (the supplier's total, `rankedKeywordsTotal`), Pages, Position bands (top 3), Referring domains (main
websites where known, `linkingWebsitesOf`), Broken backlinks, Local rankings, Local competitors and Reviews.

**The main reads.** `convex/sites.ts:getMySite` and `listMySites`; `convex/siteCharts.ts:siteSeries` (every
12-month chart) and `siteAndRivals`; `convex/siteFigures.ts` (`latestFigures`, `seriesFor`, `latestBands`,
`searchTotalOf`, `linkingWebsitesOf`, `checkStarts`); `convex/siteOverview.ts`; `convex/siteKeywords.ts`;
`convex/siteRecords.ts`; `convex/siteBands.ts`; `convex/siteChecks.ts`; `convex/siteLinkLists.ts`;
`convex/siteLinkRecords.ts`; `convex/siteCompetitors.ts`; `convex/siteContentGap.ts`; `convex/siteRivalMoves.ts`;
`convex/siteCrawl.ts`; `convex/localReads.ts`; `convex/localListings.ts`; `convex/siteReviews.ts`. A company's tracked
keywords and questions are read only through `convex/holdLists.ts` (`holdSearches`, `holdQuestions`).

**Named limits.** Each caps what's bought, kept, read or shown.

- Bought and kept per website: `companyDataLimits.ts:DEFAULT_DATA_LIMIT = 1_000` for `keywordsPerSite` and
  `backlinksPerSite`, `DEFAULT_EVERYDAY_KEYWORDS = 1_000`, choices `DATA_LIMIT_CHOICES` 100 to 10,000. A tracked
  website keeps as many keywords as the website it's compared with (`companyDataLimits.ts:resolveSiteDataLimits`,
  since 10 December 2026). Before that it kept its top 1,000. **There is no constant named
  `COMPETITOR_KEYWORD_ROWS`** in the code today. A tracked website's list bought before 10 December stays at 1,000 until
  its next monthly buy.
- Paging: `sitePagedLists.ts:LIST_PAGE = 1_000` rows a request, the link lists never under 1,000 (`LINK_LIST.floor`),
  `dataForSeoKeywordListOperations.ts:KEYWORD_LIST_PAGE = 1_000`. The everyday call covers the first 100 searches
  (`coveredUpTo: 100`).
- Tracked keywords: `fanOutLimits.ts` `trackedPerSite`, choices 100, 250, 500, 750 and 1,000, fallback 1,000.
  `siteTracking.ts:SEARCHES_COUNTED = 1_001`. `siteKeywordList.ts:TRACKED_SEARCHES_READ = 1_000`.
  `websiteSiteRows.ts:MAX_LIST = 1_000`.
- Tracked websites per website: `fanOutLimits.ts` `competitorsPerSite`, choices 10, 25, 50 and 100, default
  `seoCollectionPolicy.ts:SEO_COMPETITORS_PER_WEBSITE = 100`.
- Organic competitors: `siteCompetitors.ts:MAX_DISCOVERED = 300`, `COMPARED_SEARCHES = 100`;
  `websiteSiteRows.ts:RIVAL_READS = 2_500`; `siteRivalMoves.ts:RANKINGS_READ = 400`, `RANKINGS_SHARED = 24_000`.
- Content gap: `siteContentGap.ts:MAX_RIVALS = 25`, `GAP_MAX = 50_000`;
  `utils/siteShapes.ts:GAP_KEYWORDS_PER_RIVAL = 5_000`; `siteListCopies.ts:OTHER_LISTS_PARTS = 22`.
- Charts: `siteFigures.ts:SERIES_DAYS = 800` day rows a line, `LIST_AI_DAYS_READ = 800`, `FIRST_CHECK_READ = 60`,
  `RECENT_DAYS = 21`; `positionHistory.ts:MONTHS_READ = 30`; `siteChecks.ts:DAYS_READ = 800`, `METRICS_READ = 4_000`,
  `NEWEST_READ = 30`, `WHOLE_SHARE = 0.9`.
- Tables: `siteAccess.ts:SITE_PAGE_MAX = 100` rows the server sends at once (also `siteKeywords.ts:COMPARE_LIMIT`);
  `siteTableRows.ts:SITE_ROW_CHOICES = [25, 50, 75, 100]`, `SITE_DEFAULT_ROWS = 25`.
- Keywords and pages: `siteKeywords.ts:MAX_SECTIONS = 300`, `CITED_ROWS_PER_PAGE = 400`;
  `sitePageChecks.ts:MAX_PAGE_SEARCHES = 500`, `LOOKUPS_MOST = 3_800`, `RECORDS_MOST = 28_000`;
  `siteBands.ts:MOVED_KEPT = 5_000`, `DAYS_BEFORE_READ = 30`, `CLOSEST_KEPT = 10`; `siteRecords.ts:SERP_RESULTS = 100`,
  `MAX_KEYWORD = 200`, `LINKS_SHOWN = 10`, `CITED_ROWS = 400`, `FEATURE_LIST_READ = 15_000`;
  `siteGoogle.ts:DAYS_PER_SEARCH = 800`, `MAX_SITES_ACROSS = 101`; `websiteCanonical.ts:MAX_KEYWORD_LENGTH = 120`.
- Overview: `siteOverview.ts:PAGES_READ = 999`, `FEATURE_ROWS_READ = 999`, `COMPETITORS_READ = 300`;
  `sites.ts:MOVES_COUNTED = 100`, `CHECK_DAYS = 400`, `LINES_READ = 25`.
- Links: `siteLinkLists.ts:LINK_LIST_READ = 2_500`; `utils/linkListParts.ts:LINK_PART_ROWS = 1_000`,
  `LINK_PARTS_READ = 64`; `siteLinkRecords.ts:LINKS_SHOWN = 50`, `SUBDOMAIN_LINKS_READ = 256`;
  `siteLinks.ts:LIST_PAGES_READ = 30`.
- Site audit: `siteCrawl.ts:AUDITS_IN_A_YEAR = 60`; `utils/turnedAway.ts:TURNED_AWAY_PAGES = 3`;
  `siteCrawlDetail.ts:PAGES_READ = 1000`, `DETAIL_PAGE = 1000`, `MAX_DETAIL_REQUESTS = 10`;
  `seoBuyingRules.ts:CRAWL_EVERY_DAYS = 30`, `CRAWL_HELD_DAYS = 26`.
- Local and Reviews: `fanOutLimits.ts` fallbacks `localOffices` 5, `localRivalsPerOffice` 5, `localMapDepth` 20,
  `localRankingSearches` 20, `localMarketBusinesses` 100, `localMarketKm` 10, `localRivalReviews` 50;
  `localReads.ts:MAP_BOX = 3`; `localPlanning.ts:KEYWORDS_READ_FOR_MAPS = 2000`;
  `localListings.ts:ACTIVITY_KEPT = 100`; `localReviews.ts:REVIEW_PART_ROWS = 1_000`, `REVIEW_PARTS_READ = 12`;
  `siteReviews.ts:COMPETITOR_TOPIC_MENTIONS = 3`; `dataForSeoLocalOperations.ts:PROFILE_REFRESH_DAYS = 7`,
  `MARKET_REFRESH_DAYS = 30`.
- AI answers on Visibility's record screens: `siteFigures.ts:QUESTIONS_FOR_CITED_PAGES = 100`,
  `CITED_PAGES_PER_QUESTION = 200`; `siteAnswers.ts:SEARCHES_SHOWN = 25`; `siteAiApps.ts:ANSWERS_READ = 4`;
  `utils/promptLimits.ts:MAX_PROMPTS_PER_WEBSITE = 1000`.
- Verdicts: `utils/trackingVerdicts.ts:VERDICT_THRESHOLDS` (slipping 3 places, top three 3, page one 10, too new 28
  days, never ranked 56 days).
- Downloads: `siteExports.ts:EXPORT_PAGE = 1_000`, `MAX_EXPORT_BYTES = 6_000_000`.

## Screens that cost money or ask the source

Opening any Visibility screen buys nothing. A few screens ask the server to build a compact copy of a saved list when
it's missing (`siteListCopyBuilders.ensureSiteListCopy`). That reads saved rows only and asks no supplier. These do
cost, and a tester presses them only with Anthony's yes:

- **Pressing the eye**, on any screen. It writes an answer and charges the company the `sees` credit price
  (`seesAsk.ts`, `creditHooks.creditSeesPress`). A press whose answer is still kept is free.
- **VI33, Track this website.** It saves the website and books a first collection two minutes later
  (`websiteAttachments.ts` → `seoFirstCollection.ts:askFirstCollection`), when the website it's compared with has
  collection on and the company has Visibility. It buys what a monthly collection buys for a tracked website.
- **VI21, Citations → Find.** It buys one search at once (`google_maps_find`, `trustpilot_find`,
  `tripadvisor_find`) and starts the Collector's Find a listing run. About $0.002 on Google and $0.00075 on Trustpilot
  or Tripadvisor (from code comments, not checked against the supplier's prices).
- **"This is us", "Track as a competitor" (VI21) and Track (VI20).** Each buys a profile read
  (`google_business_profile`, about $0.0054) when the profile wasn't read in the last 7 days and Local is on.
- **Add a tracked keyword (VI9) and Start again (VI8).** These buy nothing at once. The keyword is first checked
  at the website's next monthly collection (`serp_google_organic`, up to $0.006 for 100 results plus $0.0006 for the
  AI Overview, from the registry's comments). Adding one still changes the company's data: test it only on his yes.
- **VI39, "Every check".** Ticking it adds the search to Tracked keywords
  (`siteFanOutTracking.trackSiteFanOutQuery`), bought at the next monthly collection.
- **Forms that change data but buy nothing**: Pause, Stop (VI8), Move (VI32), Stop tracking (VI29), the bin on
  Citations (VI21, one click, no confirm). Look at them; submit them only on his yes.

## Traps in this section

1. **The supplier's answer is gone after 7 days.** Check 1 for Visibility reads the saved answer, and `seoPullAnswers`
   is cleared 7 days after it's stored. Run check 1 for a website within 7 days of its monthly collection day. Find
   its requests in Admin → Websites → Collection, the cycle's lines (`seoCollectionReports.ts:listSeoCycleLines`),
   or `seoDataPulls` by `websiteId` and `operationId`. After 7 days only the request row and `seoWebsiteMetrics`
   totals are left, and they can't check a row of a list. The saved answer is also slimmed: a field Hakken never
   reads isn't in it. The keyword list's answer (`domain_ranked_keywords_list`) is saved packed, page titles dropped:
   read it through `expandSeoResult` before comparing fields. The site audit's page detail (VI4, VI5) is fetched
   free after the crawl and never saved at all; the supplier keeps it 30 days.
2. **The Dates menu shows on screens that mostly ignore it.** It shows on Overview, Keywords, Position bands, New and
   lost, a keyword and a page (`DATED_SEGMENTS`). On Keywords it changes nothing on screen: the chart is always the
   last 12 months and the table the newest check. On Position bands only the header line and the boxes follow it. On
   New and lost only the checks table does. Checks come monthly, so Last month usually holds one check, and a box
   says "No check before to compare". Test each part on Last month and on Last 12 months.
3. **"Last checked" is not the day of the figures.** It is when the collection last brought anything back for the
   website. Each kind of figure is its own newest day among the last 21 day rows. A month whose keyword list failed
   still says "Last checked" today, over keywords from a month before.
4. **Three keyword totals.** The menu count and the boxes are the supplier's total (`rankedKeywordsTotal`). The table
   holds at most `keywordsPerSite` rows. The download counts every row held, older ones too, and ignores the search
   and filters. Overview's Keywords box falls back to the rows held when the total is missing. A list held in part
   shows the coverage note ("X of Y").
5. **One search, two positions.** The Keywords table comes from the supplier's ranked keywords database
   (`domain_ranked_keywords_list`). Tracked keywords come from a live Google check (`serp_google_organic`, depth 100).
   They can differ on the same day. A keyword's chart takes whichever was filed later that day
   (`positionHistory.ts`). Neither request names a device, so both are the supplier's default (desktop is
   unconfirmed).
6. **Estimates.** Search volume, organic traffic, visits and traffic value are the supplier's estimates. Use them only
   to compare a website with its tracked websites, never with Google Analytics or Search Console.
7. **Bands from two lists.** Boxes and charts use the supplier's bands over every search (`allBands`). The Position
   bands grid, its squares and the Keywords links they open count only the rows held. On a list held in part they
   never agree. Overview's top 3 falls back to the list's own bands even on a list held in part
   (`OverviewPanels.tsx:158`).
8. **Moves on the first check aren't moves.** The first ranking check and the first day the whole list was held are
   kept out of new, up, down and lost (`siteFigures.ts:checkStarts`). A day whose list saved 0 rows beside a total
   above 0 is left out of the held counts (`listNotCounted`). Expect a gap there, not a zero.
9. **A month with no check.** The 12-month lines (`YearChart`) run straight across a month with no check, so a gap
   reads as a value. Bars (`YearBars`) leave it empty. Months before Hakken's first check may come from the two-year
   history bought by hand, which is the supplier's archive.
10. **Tracked websites on a chart.** A tracked website with nothing filed from this website's place is left off the
    lines and named in the hint (`siteFigures.ts:hasFiled`, `sites.ts` `rivalsNotChecked`). Every other tracked
    website gets a line since 7 December 2026.
11. **Like for like keyword lists.** Since 10 December 2026 a tracked website keeps as many keywords as the website
    it's compared with. One bought before then still holds its top 1,000 until its next monthly buy. Content gap and
    "keywords in common" read whatever is held, so a keyword past either list's end shows as a false gap.
12. **Link counts from three places.** The menu, charts and Overview use `backlinks_summary` (live linking websites,
    main websites). The "kept" line's total uses `referring_domains_list`, which includes lost ones. The table is the
    rows held, cut at `siteLinkLists.ts:LINK_LIST_READ = 2_500`. Broken backlinks splits the same way.
13. **The address carries more than the menu shows.** `period`, `from`, `to`, `step` and `compare` travel with every
    link and every website switch (`useSiteParam.ts:SITE_SHARED_KEYS`). A `step` set on a page's own screen still
    groups Position bands' boxes and New and lost's checks table, which have no step menu to undo it. A `compare` day
    from Keywords travels to another website that has no check that day.
14. **Long reads cut silently.** `seriesFor` reads at most 800 day rows upward from the first day, so the newest would
    drop past 800. A referring domain lists at most 50 backlinks. Tracked website cited pages stop at 25 rows. Check
    a total against its rows on the biggest website (morehandles.co.uk).
15. **Local's "last 30 days"** subtracts the newest reading at least 30 days old. Readings come monthly, so it can
    cover about 60 days. A local rank depends on the searcher's exact spot, so a Google Maps search from another
    street can differ.

## Controls

**The website switch** (`SiteSwitcher`, the website's name in the header). It lists the company's websites and their
tracked websites (`getMySite.holds`). Choosing one opens the same menu page on that website (`sitePages.ts:switchHref`).
On a record's screen it opens the menu page the record sits under. The dates and `compare` travel; a page's own
search, filters and table page don't. "Your sites" opens VI1. A tracked website's header leads back to the website
it's compared with, on the same page.

**The Dates menu** (`SiteDateRange`, the kit's `DatesMenu`). Shown only on `DATED_SEGMENTS`: Overview, Keywords, a
keyword, a page, Position bands and New and lost. Every other screen draws no menu and shows the newest check, the
last 12 months or last month, as its block says. Choices: This week, Last week, Last 2 weeks, This month, Last month,
Last 3 months, Last 6 months, Last 12 months and custom dates (`convex/utils/calendarPeriods.ts:CALENDAR_PERIODS`).
It opens on Last month (`OPENING_PERIOD`), or This month for a website whose first day held falls after last month
ended (`openingPeriod`, from `getMySite.heldFrom`). "Today" is the UK's date. Custom dates are offered on every dated
screen (`PERIOD_ONLY_SEGMENTS` is empty), up to today. Each period is set against the one before
(`spanBefore`): the whole period before for a whole one, the same days of it for one still going, the same length
before for a rolling one, the same number of days before for custom dates. The choice is kept in the address
(`period`, `from`, `to`).

**Daily, Weekly and Monthly** (the Step menu). Shown beside the dates on Overview, a keyword and a page only
(`offersStep`). Keywords, Position bands and New and lost are in `MONTHLY_CHART_SEGMENTS`, so it isn't offered there.
It opens on the period's own step (`stepOf`: days up to Last month, weeks for Last 3 and 6 months, months for Last 12
months; custom dates by length, `stepForDays`). A new period drops a step chosen before. Kept in the address
(`step`).

**Compare with, on a table** (`CompareControl`). Only on Keywords (VI6). Choices: "Compare with the check before"
(the default, chip "vs the check before") and "Compare with <day>" for each earlier check day in `getMySite.checkDays`
(up to `CHECK_DAYS = 400` day rows). A day adds that day's position beside each row on screen. Kept in the address
(`compare`).

**Compare, on a 12-month chart** (`YearChart`, `useYearSeries`). Used on Overview, Pages, Referring domains, Broken
backlinks, Tracked websites, a tracked website, Local and Reviews. Choices, as the menu words them:

- **Your website only** (Your profile only on Local and Reviews): the website's own figures, each line on its own
  scale. A Show tick list picks the figures.
- **Tracked websites** (Competitors on Local and Reviews): one figure for the website and every tracked website on one
  scale. A Show drop-down picks the figure and a Websites (Businesses) tick list picks who is drawn. Yours is orange
  and named "(you)". Every line is solid.
- **Last year**: January to December of this year against last year, month by month, one figure picked in Show.
  Last year's line is dashed. Months still to come are blank. It reads `siteSeries` from 1 January last year. It is
  not offered on every chart: check each block.

The months are this month and the 11 before (`YearChart.tsx:lastTwelveMonths`), whatever the dates say. This month
is drawn as a part of a month. The hint says "The last 12 months, whatever dates you choose" on a dated screen. A
month with no check runs the line straight across (trap 9).

**Tables.** Every Visibility table has, inside its box: a search, tick-list filters (`TickSelect`) where it has any,
sorting by headings over the whole list (`useSiteSort`, `useSiteSortedList`, `convex/utils/sortOrder.ts`: the best
first, again for the other way, blanks last), numbered pages with 25, 50, 75 or 100 rows (opening at 25, remembered
per page in the browser, `siteTableRows.ts`) and an exact total. A list sent whole is paged in the browser
(`useSitePager`). A long list is paged on the server (`useSitePagedTable`). Each block names which. Some older tables
still have one-choice filters, frozen in `scripts/screen-kit-allowlist.json` (`singleFilters`).

**Downloads** (`SiteDownloads`, `siteExports.ts`). A chart's CSV is its rows as drawn. A table's CSV is read again on
the server and can differ from the table (traps 4 and 12).

**Who can change things.** People who can only read don't see Add, Track, Pause, Stop or Move (`AccessLevelProvider`
with `policy="app"`). The server refuses them whatever a screen shows.

## Screens

Screens are in the menu's order: the websites list, Site, Organic search, Local, Reviews, Competitors and Backlinks.
Each record screen follows the menu page it opens from. Three record screens opened from Overview come last (VI38 to
VI40).

### VI1. Visibility → Websites (the list)

- **Address:** `/app/sites` · **Opened from:** the side menu's Visibility item and the back row ("Websites") on every website's header
- **Reads:** `convex/sites.ts:listMySites` (no arguments; the company comes from the reader) → tables `companyWebsites` (the company's holds, `siteAccess.ts:companyHolds`), `siteDaySummaries` (`siteFigures.ts:latestFigures`, newest 21 day rows), `seoCycleLines` and `seoDataPulls` (`sites.ts:lastCollectedAt`), `websiteMoves` (open moves, download only), `siteListAiDays` (an owned website's newest AI day) or `siteListAiSummary` (a tracked website's engines naming it), `websiteIcons`
- **Controls:**
  - Search box "Find a website…", inside the table's box. Matches the start of any word of the host (`wordStartMatcher`). A tracked website that matches unfolds its owned website; an owned website that doesn't match, with no matching tracked website, drops out. The box is kept in the address.
  - The fold button at the end of an owned website's row (only where it tracks any). Shows or hides its tracked websites beneath it. A company with one owned website opens with it unfolded.
  - The sort headings (below). No Dates menu: the dates in the address are only carried into the website opened.
- **Automated tests:** `src/app/(dashboard)/app/sites/page.test.tsx`, `src/app/(dashboard)/app/sites/_components/siteTablePaging.test.tsx`, `src/app/(dashboard)/app/sites/_components/useSiteSort.test.tsx`, `convex/sites.test.ts`, `convex/sitesLoad.test.ts` (runs here only, never on GitHub), `convex/websites.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI1.1 | Website column | The host and its mark. Under an owned host, one line: the place it's watched from, its cadence and the day last checked ("United Kingdom · Monthly, last checked 2 Dec 2026"), or "First check {when}", or "Not checked yet". The day is the newest READY request's `completedAt` among the company's newest 25 `seoCycleLines` for the website, else the newest `siteDaySummaries.day` | Source: none, Hakken's own · Check: for three websites, the newest `seoDataPulls` row with `status = READY` among the website's newest 25 `seoCycleLines`, its `completedAt`, against the line shown | Fetched: none · Saved: seoDataPulls.completedAt, companyWebsites.place, schedule intervalStr · Read: sites.ts:listMySites → lastCollectedAt, cadenceOf · Worked out: the largest completedAt of READY requests | VI2 |
| VI1.2 | AI mentions | "{named} of {asked}": for an owned website, the engines whose newest answers named it of the engines that answered, on its newest `siteListAiDays` row; for a tracked website, the engines whose newest answers to the owned website's questions named it, of the engines in the list's summary. A dash before any engine has answered | Source: the saved answer · Check: for each assistant's newest answers to the company's questions, whether the website's name is in the text; count the assistants with at least one, of the assistants that answered | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswers.named (seoCollectionParse.ts:fileSeoResult, findBrandMentions, websiteTrackingStats.ts:recordAnswer), then siteListAiDays.ai[] (siteListAiDays.ts:writeLines) and siteListAiSummary.engines (siteListAi.ts:writeSummary) · Read: sites.ts:listMySites → latestListAi, or enginesNamingIn(holdAiSummary) for a tracked website · Worked out: engines with named > 0, of engines with asked > 0 | VI2 |
| VI1.3 | Keywords | The supplier's count of every search the website ranks for, at its newest check (`rankedKeywordsTotal`), never the held list's count. A dash when no metrics row is in the newest 21 day rows | Source: saved supplier answer · Record: domain_ranked_keywords · Field: result[0].metrics.organic.count | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords) · Saved: seoWebsiteMetrics.metricsJson.rankedKeywords (seoCollectionParse.ts:writeSeoMetrics after dataForSeoParsers.ts:parseDomainRankedKeywords), then siteDaySummaries.rankedKeywordsTotal (siteDayFigures.ts:syncDayFigures) · Read: sites.ts:listMySites → siteFigures.ts:latestFigures, searchTotalOf · Worked out: none, the supplier's figure | VI2.1, VI6 |
| VI1.4 | Top 3 | Searches in places 1 to 3 at the newest check. From `allBands.p01_03` (the supplier's bands over everything), or the held list's bands only when the list is the whole site (`siteFigures.ts:latestBands`) | Source: saved supplier answer · Record: domain_ranked_keywords · Field: result[0].metrics.organic.pos_1 plus result[0].metrics.organic.pos_2_3 | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords) · Saved: seoWebsiteMetrics.metricsJson.bandTop3, then siteDaySummaries.allBands.p01_03 (siteDayFigures.ts:syncDayFigures) · Read: sites.ts:listMySites → siteFigures.ts:latestBands · Worked out: pos_1 plus pos_2_3 | VI2.1, VI12 |
| VI1.5 | Estimated traffic | The supplier's estimated visits a month from Google at the newest check (`estimatedTraffic`, rounded). An estimate, only for comparing websites | Source: saved supplier answer · Record: domain_ranked_keywords · Field: result[0].metrics.organic.etv | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords) · Saved: seoWebsiteMetrics.metricsJson.estimatedTraffic, then siteDaySummaries.estimatedTraffic (siteDayFigures.ts:syncDayFigures) · Read: sites.ts:listMySites → siteFigures.ts:latestFigures · Worked out: rounded | VI2.2 |
| VI1.6 | What moved | "▲ up · ▼ down" from the newest ranking day row, and under it "among the {count} held" when the list holds only part of the site. Up and down count held searches whose status that day was UP or DOWN | Source: none, Hakken's own · Check: for three searches, the position at this check against the one before (`utils/siteShapes.ts:statusFor`: a smaller number is UP), then count UP and DOWN on the ranking day | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host, 1,000 rows a request, item_types organic, featured_snippet, local_pack and ai_overview_reference (domain_ranked_keywords_list) · Saved: siteKeywordRanks.status (siteKeywordList.ts:fileRankedPositions → siteRankings.ts:fileKeywordRank), then siteDaySummaries.rankedUp and rankedDown (siteSummaries.ts:rebuildSite, writeRankingDay) · Read: sites.ts:listMySites → siteFigures.ts:latestFigures · Worked out: counts of rows with status UP and DOWN whose day is the ranking day | VI14 |
| VI1.7 | Tracked | "{count} tracked websites" on an owned row; a dash for none | Source: none, Hakken's own · Check: for three owned websites, count the company's tracked websites paired with each | Fetched: none · Saved: companyWebsites (the pair on each tracked hold) · Read: sites.ts:listMySites → siteGroups.ts:groupHolds · Worked out: count of tracked holds paired with the owned website | VI29 |
| VI1.8 | "On their own" heading | Tracked websites watched against none of the company's websites, listed last. Shown only when there is one | Source: none, Hakken's own · Check: the company's tracked websites with no pair | Fetched: none · Saved: companyWebsites · Read: sites.ts:listMySites → siteGroups.ts:groupHolds(...).alone · Worked out: tracked holds with no pair | none |
| VI1.9 | Download | Every website, sorted as on screen, with Type, Tracked beside, AI mentions, Keywords, Top 3, Estimated traffic, What moved, To do (open moves, "100+" past `sites.ts:MOVES_COUNTED = 100`), Last checked (newest day row) and Added. Rows equal the websites, not the lines on screen | As VI1.2 to VI1.7, for every website; To do: Source: none, Hakken's own · Check: open rows in `websiteMoves` for the website, counted | Fetched: none · Saved: as VI1.2 to VI1.7, plus websiteMoves · Read: sites.ts:listMySites · Worked out: open moves counted up to 100 | none |

- **Table:** columns Website, AI mentions, Keywords, Top 3, Estimated traffic, What moved, Tracked and the fold button. Opens on Website A to Z, owned websites first; each owned website's tracked websites sit beneath it in the same order. Headings that sort: Website (A to Z first), AI mentions, Keywords, Top 3 and Estimated traffic (most first). What moved and Tracked don't sort. Blanks last either way (`convex/utils/sortOrder.ts`). Pager: `useSitePager`, 25, 50, 75 or 100 rows, opening at 25, remembered under the key "list". This table is on the frozen list `scripts/table-columns-allowlist.json` ("host|ai|keywords|top3|traffic|moved|competitors|fold").
- **Links:** a website's row or a tracked website's row opens `/app/sites/<siteId>` with the dates kept. The "On their own" heading opens nothing. The fold button only folds.
- **States:** loading shows the table's loading row; no websites shows "No websites yet. Ask us to add the ones you own and the ones you want to watch."; a search with no match shows "No website matches that."; a website not checked yet shows a dash in every figure, never 0.
- **Against the source:** every figure here is the newest check's. Keywords, Top 3 and Estimated traffic come from the `domain_ranked_keywords` request: find its `seoDataPulls` row for the website (index `by_operation_submitted`, then the `websiteId`), and its saved totals in `seoWebsiteMetrics` (kept for ever). The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. AI mentions come from each answer's own request (`ai_app_*`, `ai_citation_*`). Estimated traffic and Keywords are the supplier's estimates: there is no Google screen that shows them. Search Console's clicks are real visits and will differ.
- **The eye:** not wired. The list has no `SeesStandIn` (its layout is `src/app/(dashboard)/app/sites/layout.tsx`, a `CapabilityGate` only).

### VI2. Visibility → Site → Overview

- **Address:** `/app/sites/<siteId>` · **Opened from:** a row on VI1, the menu's Overview, the website switch and old addresses that forward here
- **Dates:** follows the Dates menu (`""` is in `DATED_SEGMENTS`) with custom dates and the Daily, Weekly and Monthly menu. Only the two top cards and Branded and other searches follow it. The two charts are always the last 12 months. Ranking pages and Your tracked websites are always the newest check.
- **Reads:**
  - `convex/siteCharts.ts:siteSeries` (`siteId`, `from` and `to` from the Dates menu, `step`, no tracked websites) → `siteDaySummaries` (by `by_site_day`, up to `siteFigures.ts:SERIES_DAYS = 800` rows from `from`), `siteListAiDays` (the company's own list, up to 800 rows), `seoWebsiteMetrics` (first list day, `checkStarts`). Its `before` is the newest earlier day row, each figure from the newest of the 21 day rows before `from` that has it (`siteFigures.ts:dayBefore`).
  - `siteSeries` again for the single day `before.day` (`step: "day"`): the check before the dates, for its AI answers.
  - `siteSeries` (`from` the 1st of the month 11 months back, `to` today, `step: "month"`): the 12-month charts and the small lines.
  - `siteSeries` with `withRivals: true` (same 12 months), read only once Compare is set to Tracked websites. A tracked website with nothing filed from this place is left out (`hasFiled`).
  - `siteSeries` from 1 January last year to today by month, read only once Compare is set to Last year.
  - `convex/siteOverview.ts:overviewExtras` (`siteId`) → `sitePageRanks` (up to `siteOverview.ts:PAGES_READ = 999`, most searches first, plus the row for "/"), `siteKeywordFeatures` (feature `ai_overview_reference`, up to `siteOverview.ts:FEATURE_ROWS_READ = 999`), `siteListAiSummary` (`holdAiSummary`), `discoveredCompetitors` (up to `siteOverview.ts:COMPETITORS_READ = 300`), the tracked websites' `siteDaySummaries` (`latestFigures`), `pageKinds` (the company's own classifications)
  - `convex/sites.ts:getMySite` (`siteId`), through `useSite`, for coverage (`coverageOf`), `latestDay`, `rivalsNotChecked` and `questionsSetUp`
- **Controls:**
  - Dates menu (shared): This week, Last week, Last 2 weeks, This month, Last month, Last 3 months, Last 6 months, Last 12 months and custom dates. It opens on Last month, or This month for a website whose first day held falls after last month ended (`calendarPeriods.ts:openingPeriod`). It changes the top cards' check (the newest in the dates with Estimated visits or Keywords), the check they're set against (the one before the dates start), the page's description day and Branded and other searches.
  - Daily, Weekly, Monthly: changes how the dates are grouped. Visible effects: the description's day becomes the group's first day (a Monday, or the 1st), and Named by AI sums every answer in the newest group. Nothing else on the page moves.
  - Performance chart: **Compare** (Your website only, Tracked websites, Last year). Your website only adds a **Show** tick list of eight figures (Estimated visits, Keywords, Ranking pages, Linking websites, Links to you, Website strength, Named by AI, Crawled pages), opening on Estimated visits and Keywords, each line on its own scale. Tracked websites adds a **Show** menu of six figures counted the same way for every website (Estimated visits, Keywords, Linking websites, Links to you, Website strength, Named by AI) and a **Websites** tick list of every tracked website and this one, all on one scale. Last year adds a **Show** menu of the eight figures and draws this year January to December against last year, dashed.
  - Organic positions chart: **Positions** tick list (1–3, 4–10, 11–20, 21–50, 51+), all ticked to start.
  - Ranking pages: **Split by** (Classification, Visits a month) and **Show** tick list (Pages, Visits).
  - Your tracked websites: **Count** (Searches, Visits).
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/overviewLook.test.tsx`, `OverviewSections.test.tsx`, `siteCompleteness.test.tsx`, `sitesLook.test.tsx`, `clientMixLook.test.tsx`, `src/app/(dashboard)/app/sites/_components/YearChart.test.tsx`, `YearChartLines.test.tsx`, `convex/sites.test.ts`, `convex/siteFiguresUncounted.test.ts`, `convex/siteAuditFixes.test.ts`, `convex/siteBands.test.ts`, `convex/pageKinds.test.ts`, `convex/utils/sees/visibilityPeriods.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI2.1 | Search and AI answers → Keywords | The supplier's count of searches the website ranks for at the card's check, its change against the check before the dates ("▲ 5 more than September"), "N in the top 3" and a small line of the last 12 months. The figure is `rankedKeywordsTotal`, falling back to the held list's `keywords` when the total is missing. The chart and small line use the total only, so they can show a gap where the card shows a figure | As VI1.3, for the card's check day and the check before it; top 3 as VI1.4; months before Hakken's first check: Source: saved supplier answer · Record: ranking_history · Field: result[0].items[].metrics.organic.count | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords); ranking_history asks /v3/dataforseo_labs/google/historical_rank_overview/live once · Saved: siteDaySummaries.rankedKeywordsTotal (siteDayFigures.ts:syncDayFigures; siteLinkFiling.ts:fillDaySummaries for earlier months, missing fields only) · Read: siteCharts.ts:siteSeries → siteFigures.ts:seriesFor, dayBefore · Worked out: change = this check less the one before | VI1.3, VI2.6, VI6 |
| VI2.2 | Estimated visits a month | The supplier's estimated visits a month (`estimatedTraffic`), its change and its 12-month line. An estimate, only for comparing websites | As VI1.5, for the card's check day and the check before it; earlier months: Record: ranking_history · Field: result[0].items[].metrics.organic.etv | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords) · Saved: siteDaySummaries.estimatedTraffic (siteDayFigures.ts:syncDayFigures; siteLinkFiling.ts:fillDaySummaries for earlier months) · Read: siteCharts.ts:siteSeries → siteFigures.ts:seriesFor · Worked out: rounded; change = this check less the one before | VI1.5, VI2.6, VI10 |
| VI2.3 | In Google's AI Overviews | "{n} searches": the supplier's count of searches whose AI Overview cites the website (`aiOverviewRefs`), its change, "{n} pages linked" and its 12-month line. Pages linked is the distinct pages among up to 999 `siteKeywordFeatures` rows with feature `ai_overview_reference`, "999+" when capped | Source: saved supplier answer · Record: domain_ranked_keywords, or domain_ranked_keywords_list when both filed that day · Field: result[0].metrics.ai_overview_reference.count; pages: Record: domain_ranked_keywords_list · Field: result[0].items[].ranked_serp_element.serp_item.url where serp_item.type = ai_overview_reference, distinct pages counted | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords); Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host, 1,000 rows a request, item_types organic, featured_snippet, local_pack and ai_overview_reference (domain_ranked_keywords_list) · Saved: seoWebsiteMetrics.metricsJson.aiOverviewRefs, then siteDaySummaries.aiOverviewRefs (siteDayFigures.ts:syncDayFigures); siteKeywordFeatures.page (siteKeywordList.ts:writeListPage) · Read: siteCharts.ts:siteSeries; siteOverview.ts:overviewExtras · Worked out: distinct pages counted, capped at 999 | VI38 |
| VI2.4 | Named by AI | Answers naming the website, summed across every assistant, at the newest point in the dates; "Out of {n} answers"; or, with no questions set up, "Add the questions your customers ask, and this fills in." A tracked website shows a count with no "out of" | Source: the saved answer · Check: every answer in the newest step (a day, a week or a month) to the company's questions, counting those whose text names the website, of all answers | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswers.named (seoCollectionParse.ts:fileSeoResult, websiteTrackingStats.ts:recordAnswer), then siteListAiDays.ai[].named and asked (siteListAiDays.ts:writeLines) · Read: siteCharts.ts:siteSeries → siteFigures.ts:seriesFor, overlayListAi · Worked out: named and asked summed over engines and over the days of the step | VI1.2, VI2.6 |
| VI2.5 | Backlink profile | Website strength (`domainRank`, of 1,000, with change and a ring); Home page strength (`sitePageRanks.pageRank` for "/", no change); Links to you (`backlinks`, change, "{n} broken", 12-month line); Linking websites (`referringMainDomains` where filed, else `referringDomains`, change, "{n} counting each subdomain" when that differs, 12-month line) | Source: saved supplier answer · Record: backlinks_summary · Field: result[0].rank, result[0].backlinks, result[0].broken_backlinks, result[0].referring_main_domains, result[0].referring_domains; earlier months: Record: backlinks_history · Field: result[0].items[].rank, backlinks, referring_main_domains, referring_domains; Home page strength: Record: domain_ranked_keywords_list · Field: result[0].items[].ranked_serp_element.serp_item.rank_info.page_rank where serp_item.url is the home page, the largest | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/backlinks/summary/live for the host (backlinks_summary); backlinks_history asks /v3/backlinks/timeseries_summary/live · Saved: seoWebsiteMetrics.metricsJson (dataForSeoParsers.ts:parseBacklinksSummary, seoCollectionParse.ts:writeSeoMetrics), then siteDaySummaries.domainRank, backlinks, brokenBacklinks, referringMainDomains, referringDomains (siteDayFigures.ts:syncDayFigures); sitePageRanks.pageRank (siteSummaries.ts:rebuildSite, addPageFacts) · Read: siteCharts.ts:siteSeries → siteFigures.ts:linkingWebsitesOf; siteOverview.ts:overviewExtras · Worked out: page strength is the largest pageRank among the home page's searches | VI34, VI11, VI2.6 |
| VI2.6 | Performance chart | One line per figure ticked, a point a month for the last 12 months, the month still running marked as part of a month. A month's point is the last value filed that month for a level (keywords, visits, links); Named by AI is the month's answers summed; Ranking pages is the count of pages held | As VI2.1, VI2.2, VI2.4 and VI2.5, for the newest check each month; Crawled pages: Record: site_crawl · Field: result[0].crawl_status.pages_crawled; Ranking pages: Source: none, Hakken's own · Check: distinct pages among the held list's searches | Fetched: as VI2.1, VI2.2, VI2.4, VI2.5 and VI3.3 · Saved: siteDaySummaries (each figure's field) · Read: siteCharts.ts:siteSeries (month step) → siteFigures.ts:seriesFor · Worked out: the step's last value for a level, the step's sum for answers | VI2.1, VI2.2, VI2.3, VI2.4, VI2.5 |
| VI2.7 | Performance → Tracked websites | One solid line per tracked website and this one (orange, "(you)") for the figure shown. A tracked website with nothing filed from this place is left out and named in the hint | As VI2.6, for each tracked website's own requests | Fetched: as VI2.6, for each tracked website · Saved: siteDaySummaries per website · Read: siteCharts.ts:siteSeries (withRivals true, hasFiled) · Worked out: as VI2.6 | VI29 |
| VI2.8 | Performance → Last year | This year January to December beside last year, dashed, month matched by name. Months still to come are blank | As VI2.6, for this year and last year | Fetched: as VI2.6 · Saved: siteDaySummaries · Read: siteCharts.ts:siteSeries from 1 January last year · Worked out: matched by month name | VI2.6 |
| VI2.9 | Organic positions | A stacked bar a month for the last 12 months: searches in 1–3, 4–10, 11–20, 21–50 and 51+. Bands are the supplier's over everything (`allBands`), or the held list's only when today's coverage says the list is whole | Source: saved supplier answer · Record: domain_ranked_keywords · Field: result[0].metrics.organic.pos_1 plus pos_2_3; pos_4_10; pos_11_20; pos_21_30 plus pos_31_40 plus pos_41_50; pos_51_60 to pos_91_100 summed; earlier months: Record: ranking_history · Field: result[0].items[].metrics.organic, the same fields | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords) · Saved: seoWebsiteMetrics.metricsJson.bandTop3 to band51up, then siteDaySummaries.allBands (siteDayFigures.ts:syncDayFigures) · Read: siteCharts.ts:siteSeries · Worked out: the supplier's position counts added into five bands | VI12, VI1.4 |
| VI2.10 | Ranking pages | Horizontal bars, a row per classification (the company's own once it has any, else Hakken's page types) or per visits band (None, 1–100, 101–1,000, 1,001–10,000, 10,001+); each row's share of pages and share of visits. Page counts add up to the hint's total; visit shares are of the whole site's estimated visits when the list is held in part, with the rest named "outside the searches held" | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: result[0].items[].ranked_serp_element.serp_item.url, distinct pages counted; result[0].items[].ranked_serp_element.serp_item.etv, summed per page ; Source: none, Hakken's own · Check: each page's classification on three pages (`pageKinds` or `pageTypeByAddress`) | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host, 1,000 rows a request, item_types organic, featured_snippet, local_pack and ai_overview_reference (domain_ranked_keywords_list) · Saved: siteKeywordRanks (siteRankings.ts:fileKeywordRank), then sitePageRanks.traffic and pageType (siteSummaries.ts:rebuildSite) · Read: siteOverview.ts:overviewExtras (999 pages, readPageKinds) · Worked out: pages counted and visits summed per classification or band | VI10 |
| VI2.11 | Branded and other searches | A bar in parts and four figures: Brand, Commercial, Informational and Other, each a share of estimated visits with "{visits} visits from {searches} searches". Shares add to 100% with the outside part. It reads the newest check in the dates | Source: none, Hakken's own · Check: the intent judged for three searches, read by hand against the search's words ; visits: Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: result[0].items[].ranked_serp_element.serp_item.etv, summed per intent | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host, 1,000 rows a request, item_types organic, featured_snippet, local_pack and ai_overview_reference (domain_ranked_keywords_list); intents judged by AI in seoFiling.ts:judgeKeywordsLater · Saved: seoKeywordIntents.intent (seoCollectionParse.ts:writeKeywordIntents), siteKeywordRanks.intent, then siteDaySummaries.intentSplit (siteSummaries.ts:rebuildSite) · Read: siteCharts.ts:siteSeries · Worked out: searches counted and visits summed per intent | VI6 |
| VI2.12 | Your tracked websites: chart | A dot per website: searches it ranks for across, estimated visits a month up. This website labelled "(you)". A tracked website not checked yet is left off and named in the hint | As VI1.3 and VI1.5, for each website's own domain_ranked_keywords | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords), for each website · Saved: siteDaySummaries.rankedKeywordsTotal, estimatedTraffic · Read: siteOverview.ts:overviewExtras → siteFigures.ts:latestFigures · Worked out: none | VI27 |
| VI2.13 | Your tracked websites: list | Website, Overlap (a bar), In common, Of yours, Searches, Visits (Count: Searches); or Visits, Searches, In common, Of yours (Count: Visits). "{n} websites rank for the same searches as you." and "See Competitor overview →". In common is this website's discovery, else the tracked website's. Visits in common is this website's own visits on shared searches, from its own discovery only | Source: saved supplier answer · Record: domain_competitors · Field: result[0].items[].domain, result[0].items[].intersections, result[0].items[].metrics.organic.etv ; found: Source: none, Hakken's own · Check: the kind judged (COMPETITOR) for three hosts | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/competitors_domain/live (domain_competitors) · Saved: discoveredCompetitors.intersections, estimatedTraffic, kind (seoCollectionParse.ts:writeDiscoveredCompetitors after dataForSeoParsers.ts:parseDomainCompetitors and seoJudgments.ts:judgeCompetitors) · Read: siteOverview.ts:overviewExtras (300 rows) · Worked out: sorted by in common, then visits; found counts kind COMPETITOR | VI27, VI28 |

- **Charts:**
  - Performance (VI2.6 to VI2.8): x axis the 12 months, y axis each line's own scale (Your website only) or one shared scale. Hover shows every line's figure for the month. A month with no check has no point, but the line is joined across it (`connectNulls`, `YearChart.tsx` never passes `breakGaps`), so the gap looks like a value. The caption reads "Last 12 months · Monthly". Download is a CSV of the rows drawn.
  - Organic positions (VI2.9): stacked bars, hover shows each band's count. A month with no check has no bar.
  - Ranking pages (VI2.10): two bars a row, hover shows pages with share and visits with share.
  - Branded and other searches (VI2.11): the bar's parts answer the pointer with visits and searches.
  - Your tracked websites (VI2.12): scatter, hover names the website with searches and visits.
- **Table:** Your tracked websites is a `CompactList`, not a `DataTable`: no heading sorts, no search, no pager. Count: Searches orders by most in common, then most visits; Count: Visits orders by most visits, then most searches.
- **Links:** Keywords opens VI6; Estimated visits opens VI10 sorted by visits; In Google's AI Overviews opens VI38 (`ai_overview_reference`); Named by AI opens `ai/mentions`, which forwards to Generative Search → Mentions (leaves Visibility); Website strength, Links to you and Linking websites open VI34; Home page strength opens VI11 for "/"; a Ranking pages row opens VI10 filtered by `type`, or sorted by visits for a visits band; a Branded figure opens VI6 filtered by `intent` (Other opens nothing); a tracked website opens VI30; "See Competitor overview →" opens VI27.
- **States:** loading draws three grey blocks; no check in the dates says "No check to show for these dates." and the cards show dashes with "Nothing to compare with yet"; a chart with nothing drawn shows the kit's "fills in as more checks run" note; a website not checked yet shows the header's warning notice; a tracked website opened here shows the same page about it (its AI figure counts answers to the owned website's questions).
- **Against the source:** the request records are `domain_ranked_keywords` (keywords, visits, bands, AI Overview count), `domain_ranked_keywords_list` (the held list behind pages and intents), `backlinks_summary` (links, strength) and `site_crawl` (crawled pages). Months before Hakken's first check come from `ranking_history` and `backlinks_history`, bought once. Find each `seoDataPulls` row by `operationId` and `websiteId`; its totals stay in `seoWebsiteMetrics` for ever. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. The keyword list's saved answer is packed into rows of `RANKED_FIELDS` (`dataForSeoSlim.ts:packRankedResult`) with page titles dropped; read it through `expandSeoResult`. The day on screen is the collection's planned day (`runDayOf`), not the day the supplier answered. For positions, search Google in the website's place (the header's "Watched from"), signed out, in a private window: results differ by personalisation, the exact location the supplier used, the device and the day the check ran. Estimated visits and keyword totals are supplier estimates and cannot be seen on Google; Search Console's clicks and queries are real and will be lower or higher.
- **The eye:** `visibility.overview` in `convex/utils/sees/screenEntries/visibility.ts`; own findings in `convex/utils/sees/own/visibilityMarket.ts`; data built by `convex/utils/sees/eyeData/visibility.ts:overviewSeen`; fixture test `convex/utils/sees/visibilityPeriods.test.ts` (More Handles, every period).

### VI3. Visibility → Site → Site audit

- **Address:** `/app/sites/<siteId>/audit` · **Opened from:** the menu's Site audit
- **Dates:** no Dates menu. The boxes and table are the newest site audit; the chart is the last 12 months.
- **Reads:** `convex/siteCrawl.ts:siteAudit` (`siteId`) → `siteCrawls` (newest by `by_site_day`); `convex/siteCrawl.ts:siteAuditYear` (`siteId`, `from` the 1st of the month 11 months back) → `siteCrawls` from that day, up to `siteCrawl.ts:AUDITS_IN_A_YEAR = 60`
- **Controls:**
  - Search box "Find a problem…" inside the table's box: matches the start of a word of the problem's name.
  - **How serious** tick list (Error, Warning, Notice), all ticked to start, kept in the address as `severity`. Narrows the table only.
  - The Errors, Warnings and Notices boxes narrow the table to that one (`?severity=ERROR`) on the same page.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/audit/siteAuditRedo.test.tsx`, `siteAuditFixes.test.tsx`, `siteCompetitorNotCollected.test.tsx`, `sitesLook.test.tsx`, `convex/siteAuditFixes.test.ts`, `convex/siteCrawlDetail.test.ts`, `convex/seoCrawlRefund.test.ts`, `convex/sitePaidCrawl.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI3.1 | Visited line | "Visited {day}" and "Uses {cms}" where the supplier named one. The day is the collection's planned day | Source: saved supplier answer · Record: site_crawl · Field: result[0].domain_info.cms | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.cms and day (siteCrawl.ts:fileSiteCrawlPull → parseCrawlSummary → writeCrawl) · Read: siteCrawl.ts:siteAudit → readSiteAudit · Worked out: none | VI4, VI5 |
| VI3.2 | Site health | The supplier's on-page score, of 100 | Source: saved supplier answer · Record: site_crawl · Field: result[0].page_metrics.onpage_score | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.onPageScore; siteDaySummaries.onPageScore rounded (siteCrawl.ts:writeCrawl) · Read: siteCrawl.ts:siteAudit · Worked out: none | VI3.5 |
| VI3.3 | Crawled pages | Pages the audit read, with "of {found} found, as the site audit stops at its page limit", or "every page the site audit found", or "of {max} asked for". Found is pages crawled plus pages in the queue | Source: saved supplier answer · Record: site_crawl · Field: result[0].crawl_status.pages_crawled, result[0].crawl_status.pages_in_queue, result[0].crawl_status.max_crawl_pages | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.pagesCrawled, pagesInQueue, maxPages; siteDaySummaries.crawledPages · Read: siteCrawl.ts:siteAudit · Worked out: found = pagesCrawled plus pagesInQueue | VI2.6 |
| VI3.4 | Errors, Warnings, Notices | How many **kinds** of problem of that severity the audit found, not pages | Source: saved supplier answer · Record: site_crawl · Field: result[0].page_metrics.checks.<check>, the checks above 0 counted ; Source: none, Hakken's own · Check: each check's severity in `siteCrawl.ts:CRAWL_ISSUES` | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.issues[] (checks in CRAWL_ISSUES with pages > 0) · Read: siteCrawl.ts:siteAudit · Worked out: issues counted by severity | VI3.5 |
| VI3.5 | Problems found chart | A stacked bar per month: the newest audit that month, split into error, warning and notice kinds. A month with no audit has no bar | As VI3.4, for each audit in the last 12 months | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.issues[] · Read: siteCrawl.ts:siteAuditYear (60 rows) · Worked out: the last audit each month, issues counted by severity | VI3.4 |
| VI3.6 | Problem table | Problem, How serious, Pages. Pages is the supplier's count of pages with the check in the crawl summary | Source: saved supplier answer · Record: site_crawl · Field: result[0].page_metrics.checks.<check> | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.issues[].pages · Read: siteCrawl.ts:siteAudit · Worked out: none | VI4.2, VI5.4 |

- **Chart:** Problems found, no tick list (one set of parts), hover shows each part's count, x axis the 12 months, y axis kinds of problem. Hint: "Each bar is one site audit in the last 12 months." A month with two audits shows only the newest.
- **Table:** columns Problem, How serious, Pages. Opens on How serious, worst first, then most pages. Headings that sort: Problem (A to Z), How serious, Pages (most first). Pager `useSitePager`, 25/50/75/100. Download: Problem, How serious, Pages for every row matching. A row opens VI4.
- **Links:** a box (Errors, Warnings, Notices) narrows the table here; a row or a problem's name → VI4.
- **States:** no audit yet: "Not visited yet. The first site audit runs with the next collection."; no problems: "No problems found. Good."; a crawl that read 3 pages or fewer (`utils/turnedAway.ts:TURNED_AWAY_PAGES = 3`) shows a warning naming why (blocked, robots, unreachable, error page, no index, redirects) and the empty table says the audit isn't complete; a tracked website shows `CompetitorNotCollected` ("The site audit is for your own websites only…").
- **Against the source:** request `operationId = "site_crawl"` in `seoDataPulls`, bought once every 30 days (`seoBuyingRules.ts:CRAWL_EVERY_DAYS = 30`, held `CRAWL_HELD_DAYS = 26`), never for a tracked website. The crawl's summary is kept in `siteCrawls` for ever. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. The supplier's checks not in `CRAWL_ISSUES` (good news, neutral facts) are dropped by design. A crawl's pages not crawled are refunded (`seoCrawlRefund.ts`), so the request's cost can fall after the day.
- **The eye:** `visibility.audit`; own findings in `convex/utils/sees/own/visibilityMarket.ts`; data `auditSeen`; fixture test `convex/utils/sees/visibilityPeriods.test.ts`.

### VI4. Site audit → a problem

- **Address:** `/app/sites/<siteId>/audit/problem?check=<check>` · **Opened from:** a row on VI3, a row on VI5, an eye step
- **Dates:** no Dates menu. The newest site audit; the chart is the last 12 months.
- **Reads:** `convex/siteCrawl.ts:siteAudit` (`siteId`) for the severity and day; `siteCrawl.ts:siteAuditYear` (`siteId`, `from`); `convex/siteCrawlDetail.ts:crawlProblemPages` (`siteId`, `check`) → `siteCrawls` (newest), `siteCrawlPages` of its pull (up to `siteCrawlDetail.ts:PAGES_READ = 1000`, then cut), `siteCrawlLinks` of its pull (same cap) for `broken_links` and `https_to_http_links`
- **Controls:** the table's sort headings only.
- **Automated tests:** `audit/siteAuditRedo.test.tsx`, `sitesLook.test.tsx`, `siteTablePaging.test.tsx`, `convex/siteCrawlDetail.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI4.1 | Header | The problem's name, what it means, its severity and "Visited {day}" | As VI3.6, for the check; severity: Source: none, Hakken's own · Check: `siteCrawl.ts:CRAWL_ISSUES` for the check | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.issues · Read: siteCrawl.ts:siteAudit · Worked out: none | VI3.6 |
| VI4.2 | Pages with this problem | A bar per month: pages with this check in that month's newest audit. 0 when an audit didn't find it; no bar for a month with no audit | As VI3.6, for each audit in the last 12 months | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id · Saved: siteCrawls.issues[].pages · Read: siteCrawl.ts:siteAuditYear · Worked out: the last audit each month | VI3.6 |
| VI4.3 | Table | One row a page; for Broken links one row a broken link (Page, Link, Answer); for insecure links one row a link (Page, Link); for redirects, speed, size, text share, words and repeated tags a figure column. Rows come from the page detail, not the summary, so the count can differ from VI3.6 | Source: the supplier's On-Page pages and links, not saved · Record: none, on_page/pages and on_page/links for the site_crawl task · Field: items[].url where items[].checks.<check> is true; links: items[].link_from, items[].link_to, items[].page_to_status_code; figures: items[].location, items[].page_timing.duration_time, items[].size, items[].meta.content.plain_text_rate, items[].meta.content.plain_text_word_count, items[].meta.duplicate_meta_tags | Fetched: siteCrawlDetail.ts:fetchCrawlDetail, asks /v3/on_page/pages and /v3/on_page/links (broken links and links to http:) for the crawl's task, up to 10 requests of 1,000 rows · Saved: siteCrawlPages.problems and figures, siteCrawlLinks (siteCrawlDetail.ts:writeCrawlPages, writeCrawlLinks after parseCrawlPages, parseBrokenLinks, parseInsecureLinks) · Read: siteCrawlDetail.ts:crawlProblemPages → readCrawlProblemPages (1,000 rows) · Worked out: pages whose problems hold the check, sorted by page | VI5 |

- **Chart:** one part ("Pages"), no tick list, hover shows the count, hint "Each bar is one site audit in the last 12 months."
- **Table:** opens on Page A to Z. Headings that sort: Page, Link (A to Z) and the figure column (Goes to and Tags twice A to Z; Page speed, Page size, Text share and Words most first). Pager `useSitePager` 25/50/75/100, with "the list is longer" when cut. No search. A row opens VI5 for its page. A Link to this website opens VI11; a link elsewhere opens the live address in a new tab.
- **Links:** row and Page → VI5; Link opens VI11, or the outside address; back → VI3 or where it came from.
- **States:** no `check` in the address: a "nothing chosen" header ("Open a problem from the Site audit to see the pages that have it."); no rows: "The site audit doesn't list which pages have this problem."
- **Against the source:** the page detail is fetched free from the supplier's On-Page pages and links lists after the crawl (`siteCrawlDetail.ts:fetchCrawlDetail`), straight from the supplier, with **no** `seoDataPulls` row of its own. It is up to `MAX_DETAIL_REQUESTS = 10` requests of `DETAIL_PAGE = 1000` rows; if all ten come back full the crawl is marked `detailCut`. The supplier keeps that detail 30 days, and Hakken keeps no copy of its answer. The summary behind the header and chart is the `site_crawl` request: The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. To check a page, open its live address and look for the problem (a missing title, a broken link's answer).
- **The eye:** key `visibility.auditProblem`, no entry of its own in `screenEntries/visibility.ts` (it takes the `audit` prefix's writer, INSIGHTS_TECHNICAL); no own findings; no period test.

### VI5. Site audit → a page

- **Address:** `/app/sites/<siteId>/audit/page?path=<path>` · **Opened from:** a row on VI4, an eye step
- **Dates:** no Dates menu. The newest site audit; the chart is the last 12 months.
- **Reads:** `convex/siteCrawlDetail.ts:crawlPageAudit` (`siteId`, `page`, `from` the 1st of the month 11 months back) → `siteCrawls` (newest), `siteCrawlPages` (`by_site_page`, 5 rows, the newest pull's), every page of the newest pull (up to 1,000) for the typical page, `siteCrawlLinks` of the pull (up to 1,000), `siteCrawlPageHistory` (`by_site_page_day` from `from`, 60 rows)
- **Controls:** the table's sort headings only.
- **Automated tests:** `audit/siteAuditRedo.test.tsx`, `convex/siteCrawlDetail.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI5.1 | Header | The page's path, "{n} errors", "Visited {day}" and "Open the page ↗". Errors counts the page's problem kinds of severity Error | Source: the supplier's On-Page pages, not saved · Record: none, on_page/pages for the site_crawl task · Field: items[].checks, the true ones of severity Error counted | Fetched: siteCrawlDetail.ts:fetchCrawlDetail, asks /v3/on_page/pages and /v3/on_page/links (broken links and links to http:) for the crawl's task, up to 10 requests of 1,000 rows · Saved: siteCrawlPages.problems · Read: siteCrawlDetail.ts:crawlPageAudit · Worked out: problems counted by severity (CRAWL_ISSUES) | VI5.4 |
| VI5.2 | Page score, Page speed, Page size, Words (and Links in without Insights) | The page's own figure, with "Typical page {value}" under it. Typical is the middle value over every page of the audit that answered 200 | Source: the supplier's On-Page pages, not saved · Record: none, on_page/pages for the site_crawl task · Field: items[].onpage_score, items[].page_timing.duration_time, items[].size, items[].meta.content.plain_text_word_count, items[].meta.inbound_links_count | Fetched: siteCrawlDetail.ts:fetchCrawlDetail, asks /v3/on_page/pages and /v3/on_page/links (broken links and links to http:) for the crawl's task, up to 10 requests of 1,000 rows · Saved: siteCrawlPages.score, loadMs, sizeBytes, words, inboundLinks · Read: siteCrawlDetail.ts:crawlPageAudit (1,000 pages) · Worked out: typical = median of pages with status 200 | VI4.3 |
| VI5.3 | Problems on this page | A stacked bar per month: the page's error, warning and notice kinds at each audit. No bar for a month the page wasn't reached | As VI5.1, for each audit in the last 12 months, plus its warnings and notices | Fetched: siteCrawlDetail.ts:fetchCrawlDetail, asks /v3/on_page/pages and /v3/on_page/links (broken links and links to http:) for the crawl's task, up to 10 requests of 1,000 rows · Saved: siteCrawlPageHistory errors, warnings, notices (siteCrawlDetail.ts:writeCrawlPageHistory, pageProblemCounts) · Read: siteCrawlDetail.ts:crawlPageAudit (60 rows) · Worked out: problems counted by severity per audit | none |
| VI5.4 | Problem table | Problem, How serious, On this page ("Links to … · answered 404", "Loads in 3.2s", "Also on 156 other pages"). "Also on" is the summary's page count less one | As VI3.6 for the count; As VI4.3 for the page's own detail | Fetched: seoCollectionActions.ts:sendNextBatch posts /v3/on_page/task_post (site_crawl, max_crawl_pages 1,000, JavaScript on), then seoCollectionActions.ts:fetchSeoResult collects /v3/on_page/summary/$id; Fetched: siteCrawlDetail.ts:fetchCrawlDetail, asks /v3/on_page/pages and /v3/on_page/links (broken links and links to http:) for the crawl's task, up to 10 requests of 1,000 rows · Saved: siteCrawls.issues[].pages, siteCrawlPages, siteCrawlLinks · Read: siteCrawlDetail.ts:crawlPageAudit · Worked out: pages less one | VI3.6, VI4.3 |
| VI5.5 | Harmonic centrality (Insights on) | Centrality, Internal links, Click depth, Only by menu, and a ring for 1, 2 and 3 clicks with a dot a page. Without Insights the page keeps Links in, the supplier's count with the menu's links | Source: the website's own pages · Check: open three of the pages linking here and find the link in their words, not the menu or footer | Fetched: Firecrawl, menu and footer left out, once a month after the site audit (sitePageLinksRun.ts:step via readWebsitePages) · Saved: topicPageReads, then sitePageLinks and sitePageLinkers · Read: sitePageReach.ts:pageReach · Worked out: utils/harmonicCentrality.ts:reachOfPages | IN19.11, IN24.3 |
| VI5.6 | Pages linking here (`audit/page/links?path=`) | Every page that links to it: Page, Link words, Centrality, Click depth. Opened from Internal links. A row opens VI5 for that page | as VI5.5 | Saved: sitePageLinkers · Read: sitePageReach.ts:pageLinkers | IN24's card for a page |

- **Chart:** three parts, no tick list, hover shows each count. Hint "Each bar is one site audit in the last 12 months."
- **Table:** opens on How serious, worst first, then most pages. Headings that sort: Problem (A to Z), How serious. On this page doesn't sort. Pager `useSitePager`. A row opens VI4 for that problem.
- **Links:** row and Problem → VI4; "Open the page ↗" → the live page in a new tab.
- **States:** no path: "Open a problem on the Site audit, then open one of its pages."; a page the newest audit didn't reach: "The newest site audit didn't reach this page…"; no problems: "No problems found on this page."
- **Against the source:** as VI4: the page detail has no request record and no saved answer; it can be asked of the supplier again only within 30 days of the crawl. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. Open the live page to check speed, size and words; the supplier's load time is from its own crawler, so a browser's will differ.
- **The eye:** key `visibility.auditPage`, no entry of its own (the `audit` prefix's writer); no own findings; no period test.

### VI6. Visibility → Organic search → Keywords

- **Address:** `/app/sites/[siteId]/keywords` · **Opened from:** the menu (its count is the supplier's total, see VI6.9),
  VI2's search figures, and the old Google results addresses (`google/searches`, `google/questions`), which forward
  here.
- **Dates:** the screen is in `DATED_SEGMENTS` and `MONTHLY_CHART_SEGMENTS`, so the header shows the Dates menu with no
  Daily, Weekly and Monthly menu. **Nothing drawn on the screen follows the dates.** The chart is always the last 12
  months and the table is always the newest check. The dates reach only the eye: `siteCharts.siteSeries` with
  `{ siteId, from, to, step, withRivals: true }` is read for `keywordsSees` alone (`keywords/page.tsx:121`).
- **Reads:**
  - `convex/siteKeywords.ts:listKeywords` (`siteId`, `page`, `rows`, `search`, `band`, `intent`, `status` or `older`,
    `kdBand`, `sort`, `direction`) → the compact keyword copy (`siteListCopies` + `siteListCopyParts`, kind `keywords`,
    written by `siteSummaries.ts:rebuildSiteNow` from `siteKeywordRanks`), then the rows on screen read whole from
    `siteKeywordRanks` by id. Filters keep `keywordStanding(row, latestCheckDay) === "current"` unless Lost or Not in the
    latest check is chosen.
  - `convex/siteKeywords.ts:keywordsOnDay` (`siteId`, `day`, `keywords` of the rows on screen, at most
    `siteKeywords.ts:COMPARE_LIMIT = SITE_PAGE_MAX = 100`) → `siteKeywordRanks` (is it on the list) and
    `keywordPositionMonths` through `positionHistory.ts:pointOnDay`. Only when Compare with names a day.
  - `convex/siteCharts.ts:siteSeries` (`siteId`, `from` = the 1st of the month 11 months back, `to` = today, `step:
    "month"`, `withRivals: false`) → `siteDaySummaries` (`siteFigures.ts:seriesFor`) for the chart.
  - `convex/siteKeywords.ts:keywordFigures` (`siteId`) → the same keyword copy, summed for the eye.
  - `convex/sites.ts:getMySite` (`siteId`) → `siteDaySummaries` (newest 21 rows, `siteFigures.ts:RECENT_DAYS = 21`) for
    `coverage` and `checkDays` (`sites.ts:CHECK_DAYS = 400` day rows read).
  - When the copy is missing the table says it's preparing and the page calls
    `siteListCopyBuilders.ensureSiteListCopy` (`{ siteId, list: "keywords" }`). That rebuilds from saved rows. It buys
    nothing.
- **Controls:**
  - Dates menu: every period changes nothing on screen (see Dates above). Custom dates are offered.
  - Search box "Search keywords…": word starts of the keyword only, never the page (`wordStartMatcher`). Back to page 1.
  - Position (one-choice `Select`, frozen in `scripts/screen-kit-allowlist.json` `singleFilters` with the other three):
    Any position, 1–3, 4–10, 11–20, 21–50, 51+. Keeps rows whose `band` is that band.
  - Intent: Any intent, Commercial (`BUYING`), Informational (`RESEARCHING`), Brand (`BRANDED`), Irrelevant, Unknown
    (`OTHER`), Not judged yet (`UNJUDGED`). Hakken's own judgement (`seoKeywordIntents`), not the supplier's.
  - Movement: Any movement, New, Moved up, Moved down, No change (each keeps current rows with that `status`), Lost
    (rows with `status: LOST` or no position), Not in the latest check (`older: true`: rows whose `day` is before the
    copy's `latestCheckDay`; adds a Last seen column).
  - Difficulty: Any difficulty, Easy (0–10), Medium (11–30), Hard (31–70), Very hard (71–100), from the row's
    `difficulty` (`utils/siteShapes.ts:kdBandFor`). A row with no difficulty matches only Any.
  - Compare with (`CompareControl`, chip "vs the check before"): "Compare with the check before" (default) or "Compare
    with {day}" for every day in `getMySite.checkDays` but the newest. Choosing a day swaps the Change column for
    "On {day}". Kept in the address as `compare`.
  - Positions tick list on the chart: 1–3, 4–10, 11–20, 21–50, 51+, all ticked to start. Unticking a band takes its
    filled area off. It changes nothing else.
  - Download CSV (`TableDownload kind="keywords"`): built on the server (`siteExports.ts`), in the table's sort, but
    **without the screen's search or filters**, and with every `siteKeywordRanks` row with a position, older rows
    included. Its row count is not the footer's total.
  - Rows choice: 25, 50, 75, 100, opening at 25, remembered per page in the browser (`siteTableRows.ts`).
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/keywords/page.test.tsx`,
  `keywords/monthlyCharts.test.tsx`, `[siteId]/siteCompleteness.test.tsx`, `_components/siteTablePaging.test.tsx`,
  `_components/useSiteSort.test.tsx`; backend `convex/siteKeywordCopy.test.ts`, `convex/siteListCopies.test.ts`,
  `convex/siteKeywordList.test.ts`, `convex/positionHistory.test.ts`, `convex/sites.test.ts`, `convex/sitesLoad.test.ts`
  (local only).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI6.1 | Header line under the title (`HeldLine`) | "{held} of the {total} searches this website ranks for are held" when the list is held in part, or "{held} searches held" with no total. Shown only when `held` is known and below `total` | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.count (the total). The held count is Hakken's own: Source: none, Hakken's own · Check: count the current rows on VI6 with Any filters | Fetched: seoCollection.ts:planPull, ranked_keywords/live totals for the host and place, sent by seoCollectionActions.ts:sendNextBatch · Saved: seoWebsiteMetrics.metricsJson.rankedKeywords via seoCollectionParse.ts:writeSeoMetrics, then siteDaySummaries.rankedKeywordsTotal via siteDayFigures.ts:syncDayFigures; held in siteDaySummaries.keywords via siteSummaries.ts:rebuildSiteNow · Read: sites.ts:getMySite → siteFigures.ts:coverageOf · Worked out: shown when held < total | VI2, VI15.2 |
| VI6.2 | Chart: Organic positions | A filled band a month for each of 1–3, 4–10, 11–20, 21–50 and 51+, the last 12 months. A month with no check is empty, never 0. This month is drawn as a part month. The hover lists each ticked band's count for the month. Axis: the 12 months, oldest first, against a count of searches. No comparison line and no Compare menu | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.pos_1 + pos_2_3 (1–3), pos_4_10, pos_11_20, pos_21_30 + pos_31_40 + pos_41_50 (21–50), pos_51_60 to pos_91_100 summed (51+) | Fetched: as VI6.1 · Saved: seoWebsiteMetrics.metricsJson.bandTop3, band4to10, band11to20, band21to50, band51up via dataForSeoParsers.ts:parseDomainRankedKeywords and seoCollectionParse.ts:writeSeoMetrics, then siteDaySummaries.allBands via siteDayFigures.ts:bandsFrom · Read: siteCharts.ts:siteSeries → siteFigures.ts:seriesFor · Worked out: each month the last day row's allBands; the held list's own bands only when the list is the whole site (`coverage.whole`) | VI12, VI2 |
| VI6.3 | Line under the chart | "{held} of the {total} searches in {band} across everything this website ranks for are held", or the same for a movement. Only when the list is held in part and one Position, or one movement (New, Moved up, Moved down, Lost), is chosen alone. `held` is the footer total, and is never above `total` | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.pos_* for the band (as VI6.2), or metrics.organic.is_new, is_up, is_down, is_lost for a movement | Fetched: as VI6.1 · Saved: siteDaySummaries.allBands, keywordsNew, keywordsUp, keywordsDown, keywordsLost via siteDayFigures.ts:syncDayFigures · Read: sites.ts:getMySite → siteFigures.ts:coverageOf (`bands`, `moves`) · Worked out: none for `total`; `held` as VI6.4 | VI12, VI14 |
| VI6.4 | Table footer total | "of N" keywords for the filters chosen, exact, over the whole list. The six Position choices add up to Any. New, Moved up, Moved down and No change add up to Any | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword, counted over every page of the collection's list, for the filter chosen (organic rows only) | Fetched: seoCollection.ts:planPagedList, ranked_keywords/live a page of up to 1,000 rows at a time for the host and place, ordered by etv, sent by seoCollectionActions.ts:sendNextBatch · Saved: siteKeywordRanks rows via seoCollectionParse.ts:parseSeoResult → siteKeywordList.ts:fileKeywordListPull → siteRankings.ts:fileKeywordRank; the copy in siteListCopies via siteSummaries.ts:rebuildSiteNow · Read: siteKeywords.ts:readListKeywords · Worked out: count of copy rows with `keywordStanding` current that pass the filters | VI10, VI12, VI15.1 |
| VI6.5 | Column: Keyword | The search, cut to one line, whole on hover. A link to VI7 | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword | Fetched: as VI6.4 · Saved: siteKeywordRanks.keyword via siteRankings.ts:fileKeywordRank · Read: siteKeywords.ts:readListKeywords · Worked out: none | VI7 |
| VI6.6 | Column: Position | Its place on Google at the newest check, 1 the top | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group (rank_absolute is kept as pagePosition) ; Source: a Google search · Search: the keyword · Country: the website's place (the header's "from {place}") · Figure: position of the row's Page address | Fetched: as VI6.4 · Saved: siteKeywordRanks.position and .pagePosition via dataForSeoParsers.ts:placesOf and siteRankings.ts:fileKeywordRank · Read: siteKeywords.ts:readListKeywords · Worked out: none | VI7.1, VI8.2, VI11 |
| VI6.7 | Column: Change (or On {day}) | Places moved since the check before, up positive. With a day compared: its place that day and the move, "Not in that day's list" when that day has no point, "Not in the top 100" when it had a point with no position, the move only when both places count the same way (`comparable`). Work three rows by hand from VI7's chart | Source: none, Hakken's own · Check: previous position minus position on three rows, against the two checks on VI7.4. The supplier's own move (items[].ranked_serp_element.serp_item.rank_changes) is saved apart as previousPositionDfs and movementDfs and not shown | Fetched: as VI6.4 · Saved: siteKeywordRanks.change, .previousPosition via siteRankings.ts:fileKeywordRank; keywordPositionMonths via positionHistory.ts:setPoint · Read: siteKeywords.ts:readListKeywords; siteKeywords.ts:keywordsOnDay → positionHistory.ts:pointOnDay · Worked out: change = previousPosition − position; a compared day is that day's point for 90 days, then the week's last to a year, then the month's to two years | VI7.4, VI14 |
| VI6.8 | Columns: Volume, Traffic | Volume: estimated searches a month, blank when not known. Traffic: estimated visits a month this search brings ("<1" under one). Both are the supplier's estimates, for comparing with tracked websites only | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword_info.search_volume (Volume); items[].ranked_serp_element.serp_item.etv (Traffic) | Fetched: as VI6.4 · Saved: siteKeywordRanks.volume with .volumeKnown, .traffic via siteRankings.ts:fileKeywordRank · Read: siteKeywords.ts:readListKeywords · Worked out: none | VI7.2, VI7.3, VI10, VI15.5 |
| VI6.9 | Menu count beside Keywords | The supplier's count of every search the website ranks for. Not the table's total | As VI6.1, for the total | Fetched: as VI6.1 · Saved: siteDaySummaries.rankedKeywordsTotal · Read: sites.ts:getMySite → siteFigures.ts:searchTotalOf · Worked out: none | VI2 |
| VI6.10 | Column: Page | The ranking page's address in blue (`PageLinkCell`), with the page it ranked with before (`was`) when it changed, "/" for home | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.url, as its path | Fetched: as VI6.4 · Saved: siteKeywordRanks.page, .previousPage via siteRankings.ts:fileKeywordRank · Read: siteKeywords.ts:readListKeywords · Worked out: the path of the URL | VI11, VI7.5 |
| VI6.11 | Column: Last seen (Not in the latest check only) | The day the search was last seen, before the latest check day. These rows are not in VI6.4's Any total | Source: none, Hakken's own · Check: on three rows, the row's last filing day is before the copy's latest check day | Fetched: as VI6.4 · Saved: siteKeywordRanks.day; the copy's meta latestCheckDay via siteSummaries.ts:rebuildSiteNow · Read: siteKeywords.ts:readListKeywords (`older`) · Worked out: `day < latestCheckDay` | none |
| VI6.12 | Notice on a tracked website | "This list has the same limit as the list for the website you compare it with. Tracked websites are checked once a month." Shown only when the hold is `TRACKED` | Source: none, Hakken's own · Check: the compared website's keywords limit in its Limits setting | Fetched: none · Saved: websiteDataLimits, companyDataLimits · Read: sites.ts:getMySite (relationship); the limit is applied at collection by companyDataLimits.ts:resolveSiteDataLimits · Worked out: none | VI29 |

- **Table:** columns Keyword, Position, Change (On {day} when compared), Volume, Traffic and Page, plus Last seen in the Not in
  the latest check view. Opens on Position, best first. Keyword, Position, Change, Volume, Traffic and Last seen sort
  over the whole list on the server (`KEYWORD_SORTS`, `listOrder`, blanks last); Change can't sort while a day is
  compared; Page doesn't sort. Server pager (`useSiteListPage`), 25 a page to start. A row opens VI7.
- **Links:** a row or Keyword opens VI7 (`/keywords/keyword?keyword=…&back=…`); Page opens VI11
  (`/keywords/pages/page?path=…`). Back on both returns to this list with its filters, search, sort and page.
- **States:** copy not built yet: loading row while it's built ("preparing"). No rows: "No keywords yet. They fill in
  after the first check." No match: "No keyword matches that." A website never checked: the layout's "not checked yet"
  notice. A day row whose list saved 0 searches beside a supplier total above 0 is left out of the chart
  (`siteFigures.ts:listNotCounted`), not drawn as 0.
- **Against the source:** the list is DataForSEO Labs' ranked keywords (`seoDataPulls.operationId =
  "domain_ranked_keywords_list"`, `/v3/dataforseo_labs/google/ranked_keywords/live`, target the host, the website's
  place as `location_code`, up to 1,000 rows a request ordered by visits, item types organic, featured snippet, local
  pack and AI Overview reference). The totals and bands are `"domain_ranked_keywords"`. Find the request by host and
  collection day in Admin → Websites → Collection → the cycle (`seoCollectionReports.listSeoCycleLines`). The saved
  supplier answer (`seoPullAnswers`, by its request in `seoDataPulls`) is kept only 7 days
  (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and is slimmed (`dataForSeoSlim.ts`). Only an internal query
  reads it (`seoPullAnswers.rowAnswer`). So check 1 can only be run within 7 days of the collection that bought it.
  After that, what's left is the request row and the `seoWebsiteMetrics` totals (kept for ever). For a ranking, search
  Google from the same country as the header's "from {place}", signed out in a private window. Known reasons they
  differ: the Labs figure is the supplier's database, not a live search on the day, and the supplier's own update date
  is not saved (`row.day` is Hakken's filing day); personalised results; the town within the country; device
  (unconfirmed which the database uses); a place counted on the whole page (`rank_absolute`) against one among the
  normal results (`rank_group`).
- **The eye:** `visibility.keywords` in `convex/utils/sees/screenEntries/visibility.ts`; findings
  `keywordsFindings` in `convex/utils/sees/own/visibilityLinks.ts`; data `keywordsSees` in
  `convex/utils/sees/eyeData/visibilityKeywords.ts`; test `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts`.

### VI7. Keywords → a keyword

- **Address:** `/app/sites/[siteId]/keywords/keyword?keyword=<search>` · **Opened from:** a row on VI6 or VI8, a search
  on VI11 or VI13, a tracked website's row on this screen (the same search on that website), a related search on this
  screen, Ask Hakken links (`siteRecordLinks.ts`, record `keyword`).
- **Dates:** follows the Dates menu, with custom dates and the Daily, Weekly and Monthly menu (`keywords/keyword` is in
  `DATED_SEGMENTS`, not `MONTHLY_CHART_SEGMENTS`). The Position box, the chart and the tracked websites' table are the
  checks inside the dates. Visits and the ranking page are known only for the newest check, and say so on other dates.
- **Reads:**
  - `convex/siteRecords.ts:keywordRecord` (`siteId`, `keyword`, cut to `siteRecords.ts:MAX_KEYWORD = 200`) →
    `siteKeywordRanks` (this website and each tracked website, same place), `siteKeywordFeatures` (up to 20),
    `websiteKeywords` through `holdLists.ts:holdSearch` and `holdFirstCheck` (this company's list only),
    `websiteSearchStats` (`siteGoogle.ts:searchStats`, as of the list's newest check for a tracked website), the newest
    `siteSerpPages` for the search and place, and `searchVolumes` (`searchVolumeOf`) when no list knows the volume.
  - `convex/siteGoogle.ts:searchPositionsAcross` (`siteIds` = this website and every tracked website, at most
    `siteGoogle.ts:MAX_SITES_ACROSS = 1 + SEO_COMPETITORS_PER_WEBSITE = 101`, `keyword`, `from`, `to`, `step`) →
    `keywordPositionMonths` (`positionHistory.ts:pointsBetween`, `MONTHS_READ = 30`, `siteGoogle.ts:DAYS_PER_SEARCH =
    800`). A search on the company's list (or given its one first check) reads every point; any other reads only
    `LIST` points.
  - `convex/siteAngles.ts:keywordAngle` (`siteId`, `keyword`) → the search as a fan-out query, when it is one.
  - `convex/sites.ts:getMySite` for `coverage` and `rivalsNotChecked`.
- **Controls:**
  - Dates menu, every period and custom dates: moves the Position box, the chart, the "when" in its hint and the
    tracked websites' table to the checks in those dates. A period with no check: the box says "Not checked {when}".
  - Daily, Weekly, Monthly: the chart's step; each step shows its last check. Past the 90 days kept day by day,
    `weeklyBefore` marks the day before which each point is a week's last.
  - Tracked websites tick list on the chart: every tracked website with a point is ticked to start. Unticking takes its
    line off the chart and nothing else.
  - "Show all {count}" / "Show the top ten" on Google's results page.
  - No Compare with on this screen, and the chart has no comparison line.
- **Automated tests:** `keywords/keyword/page.test.tsx`, `keywords/keyword/pageWay3.test.tsx`,
  `keywords/keyword/keywordLook.test.tsx`, `_components/siteRecordLinks.test.tsx`; backend `convex/siteRecords.test.ts`,
  `convex/searchPositionsAcross.test.ts`, `convex/positionLines.test.ts`, `convex/serpPagesKept.test.ts`,
  `convex/privateLists.test.ts`, `convex/siteAuditFixes.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI7.1 | Box: Position | This website's place at the newest check in the dates, and under it the move since the first check in the dates ("N places better/worse since {day}", "No change since", "Checked once, on {day}", "New at this check"). A search not ranking says "Not ranking", or "Not in the list held" when the list is held in part | As VI6.6 for a search on the keyword list. For a tracked search: Source: saved supplier answer · Record: serp_google_organic · Field: items[].rank_group of the organic row whose domain is the website ; Source: a Google search · Search: the keyword · Country: the website's place · Figure: position of the website's page | Fetched: as VI6.4 for list points; seoCollection.ts:searchSteps, a Google check of the search from the place, sent by seoCollectionActions.ts:sendNextBatch, for tracked points · Saved: keywordPositionMonths via positionHistory.ts:setPoint, kind LIST from siteKeywordList.ts:fileRankedPositions, kind CHECK from seoKeywordChecks.ts:writeKeywordCheck · Read: siteGoogle.ts:readSearchPositionsAcross → readSearchPositions → positionHistory.ts:pointsBetween · Worked out: the last non-blank point in the dates; the move is the first point minus the last | VI6.6, VI8.2, VI7.7 |
| VI7.2 | Box: Estimated searches a month | The supplier's monthly searches, "Google's figure for an average month in the last year". An estimate. This website's row, else the first tracked website's row with one, else Google Ads' figure bought for a fan-out query | As VI6.8 for Volume. With no list row: Source: saved supplier answer · Record: keyword_search_volume · Field: search_volume | Fetched: as VI6.4; or searchVolumes.ts (keyword_search_volume) · Saved: siteKeywordRanks.volume with .volumeKnown; or searchVolumes.volume · Read: siteRecords.ts:readKeywordRecord · Worked out: none | VI6.8 |
| VI7.3 | Box: Estimated visits a month | Visits this search sends the website. An estimate. Shown only when the newest check in the dates is the keyword list's own day (`rank.day`); otherwise "–" with "Only known for the newest check, on {day}" | As VI6.8, for Traffic | Fetched: as VI6.4 · Saved: siteKeywordRanks.traffic · Read: siteRecords.ts:readKeywordRecord · Worked out: none | VI6.8 |
| VI7.4 | Chart: Position over time | This website's line (orange, "{host} · This website") and each ticked tracked website's line, all solid, on one scale, 1 at the top. One point a step, the step's last check. A step with no check stays on the axis, empty. Hover shows each line's place for the step. Axis: every step of the dates, and position, reversed | As VI7.1, for each website and each step | As VI7.1, read per website · Worked out: each step's last point (`siteFigures.ts:bucketOf`) | VI7.1, VI30 |
| VI7.5 | Table: Tracked websites on this search | This website (highlighted, not a link) and each tracked website: Website, Position, Page. Each website's newest point in the dates; with none, the keyword list's or results page's position when its day is in the dates. Page shown only for the check its row was read on. The line above says which check ("From the newest check in the dates chosen, on {day}") | As VI6.6, for each tracked website's own ranked keywords request. Or Source: saved supplier answer · Record: serp_google_organic · Field: items[].rank_group and url of the organic row whose domain is the tracked website ; Source: a Google search · Search: the keyword · Country: the website's place · Figure: position of the tracked website's page | Fetched: as VI6.4 and VI7.1, for each tracked website · Saved: siteKeywordRanks for the tracked website; siteSerpPages.results via dataForSeoParsers.ts:parseSerpPage and siteSerp.ts:fileSerpPage · Read: siteRecords.ts:readKeywordRecord; siteGoogle.ts:readSearchPositionsAcross · Worked out: the newest point in the dates per website | VI30 |
| VI7.6 | Card: About this search | Difficulty (0–100), Competition, Search intent, On Google's page (features), Trend (12 months sparkline with a hover per month and its low to high), First seen, Checks in the dates. From the website's own row, or a tracked website's when it doesn't rank. Not in any list: the results page's features and Google Ads' volume, competition, trend and "From Google Ads on {day}" | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword_properties.keyword_difficulty; items[].keyword_data.keyword_info.competition_level; items[].keyword_data.search_intent_info.main_intent; items[].keyword_data.serp_info.serp_item_types; items[].keyword_data.keyword_info.monthly_searches[].search_volume (last 12). First seen and Checks are Hakken's own: Source: none, Hakken's own · Check: the first filing day and the check days on VI7.4 | Fetched: as VI6.4; or searchVolumes.ts (keyword_search_volume) · Saved: siteKeywordRanks.difficulty, .competitionLevel, .searchIntent, .serpFeatures, .trend, .firstSeenDay via siteKeywordList.ts:rankExtrasOf and siteRankings.ts:fileKeywordRank; searchVolumes · Read: siteRecords.ts:readKeywordRecord · Worked out: low and high of the trend | none |
| VI7.7 | Card: Checked as one of your searches | Position at the last check, Best position, First checked, Last checked; "Paused: not being checked". Only when this company tracks the search | Source: saved supplier answer · Record: serp_google_organic · Field: items[].rank_group of the organic row whose domain is the website, for each check. Best position is Hakken's own: Source: none, Hakken's own · Check: the lowest place over the checks on VI7.4 | Fetched: as VI7.1, tracked points · Saved: websiteSearchStats via websiteTrackingStats.ts:recomputeSearchStats, called by seoKeywordChecks.ts:writeKeywordCheck · Read: siteRecords.ts:readKeywordRecord → siteGoogle.ts:searchStats · Worked out: best = lowest place | VI8.2, VI8.4, VI7.10 |
| VI7.8 | Card: Checked once on Google | Position at the check, Checked, "Only if you track it". For a fan-out query given its one first check and not tracked | As VI7.7, for a fan-out query's first check | As VI7.7 · Read: also holdLists.ts:holdFirstCheck | none |
| VI7.9 | What people also ask, Related searches | Google's questions (plain text) and related searches (each a link to its own VI7), from the results page in VI7.10 | Source: saved supplier answer · Record: serp_google_organic · Field: items[type=people_also_ask].items[].title (first 20); items[type=related_searches].items[] (first 20) | Fetched: as VI7.1, tracked points · Saved: siteSerpPages.questions, .related via dataForSeoParsers.ts:parseSerpPage (collectExtras) and siteSerp.ts:fileSerpPage · Read: siteRecords.ts:readKeywordRecord · Worked out: none | none |
| VI7.10 | Google's results page | "Checked on {day}", the top 10 results (all 100 on Show all): place, domain, This website or Tracked website label, the address. Shown only when this company tracks the search or gave it a first check, and the page is under 90 days old. Older: the place from the positions kept and "Google's full results page is kept for 90 days." | Source: saved supplier answer · Record: serp_google_organic · Field: items[type=organic].domain, .rank_group and .url, the best place per domain ; Source: a Google search · Search: the keyword · Country: the website's place · Figure: the top 10 results in order | Fetched: as VI7.1, tracked points · Saved: siteSerpPages.results via dataForSeoParsers.ts:parseSerpPage and siteSerp.ts:fileSerpPage · Read: siteRecords.ts:readKeywordRecord (`siteRecords.ts:SERP_RESULTS = 100`) · Worked out: labels by matching each domain to the website and the tracked websites | VI7.7, VI8.2 |
| VI7.11 | Card: from AI answers | The questions an assistant asked that ran this search, who searched it (or "Added by you"), times seen, other wordings, intent, the page that answers it, whether answers named the website; then each answer as a closed row that opens in place. Only for a search that is a fan-out query | Source: the saved answer · Check: the answer's text shows the assistant ran this search, and whether it names the website | Fetched: Generative Search's collection of AI answers and their fan-out searches (unconfirmed which function) · Saved: unconfirmed (the fan-out query and answer tables) · Read: siteAngles.ts:keywordAngle · Worked out: answers naming the website counted | none |

- **Table:** VI7.5 has columns Website, Position and Page. Opens on Position, best first; all three headings sort, blanks
  last (`useSiteSortedList`). `useSitePager`, 25 a page to start. A tracked website's row opens VI7 for this search on
  that website: `/app/sites/<its hold>/keywords/keyword?keyword=…`.
- **Links:** Back returns to the list it came from (`useRecordBack`), else VI6. A Page cell opens VI11 on that website. A
  related search opens its own VI7. Your result on Google's page opens VI11; any other result opens the real page in a
  new tab. The from-AI page opens VI11.
- **States:** no `keyword` in the address: "missing" header only. Loading: one grey block until the record and every
  website's line are in. A search the website doesn't rank for, or one outside the list held. A tracked website never
  collected: its Position hover says "Not checked". A period with no check. Google's page older than 90 days.
- **Against the source:** a search on the website's keyword list comes from DataForSEO Labs (as VI6). A tracked search is
  a live Google check: `seoDataPulls.operationId = "serp_google_organic"` (`/v3/serp/google/organic/task_post`, the
  search, the place's `location_code`, language `en`, `depth: 100`, `load_async_ai_overview: true`), filed by
  `seoKeywordChecks.ts:writeKeywordCheck` into `websiteSearchStats`, `keywordPositionMonths` (kind `CHECK`) and
  `siteSerpPages`. The saved supplier answer (`seoPullAnswers`, by its request in `seoDataPulls`) is kept only 7 days
  (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and is slimmed (`dataForSeoSlim.ts`), so check 1 can only be run
  within 7 days of the collection that bought it. After that, what's left is the request row, the `seoWebsiteMetrics`
  totals and Google's page as filed in `siteSerpPages` (kept 90 days, VI7.10). Then search Google from the same country,
  signed out. Reasons they differ: personalised results, the town, device (the check sends none, so the supplier's
  default, unconfirmed as desktop) and the day. A position is the check's day, not today. When a list sighting and a
  check land on the same day, the later one filed is the day's point (`positionHistory.ts`), so VI7.1 can show either.
- **The eye:** `visibility.keywordRecord`; findings `searchFindings` in `convex/utils/sees/own/visibilityLinks.ts`; data
  `searchSees` in `convex/utils/sees/eyeData/visibilityKeywords.ts`; test
  `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts`.

### VI8. Visibility → Organic search → Tracked keywords

- **Address:** `/app/sites/[siteId]/keywords/tracked` · **Opened from:** the menu. The same screen is copied inside the
  website's Settings (`trackingPaths.ts`), with no eye and rows that open nothing.
- **Dates:** not in `DATED_SEGMENTS`: no Dates menu. Every row is its newest check.
- **Reads:**
  - `convex/siteGoogle.ts:listSearches` (`siteId`) → `websiteKeywords` through `holdLists.ts:holdSearches` (the
    company's own list by its hold, up to `websiteSiteRows.ts:MAX_LIST = 1,000`), then `websiteSearchStats` per search
    and place. On a tracked website: the searches of the website it's compared with, and its standing as of that list's
    newest check (`siteGoogle.ts:asOfListCheck`).
  - `convex/siteTracking.ts:trackedSearchRoom` (`siteId`) → whether it's your own website, how many are tracked (up to
    `siteTracking.ts:SEARCHES_COUNTED = 1,001`), the limit `trackedPerSite`, the place and the compared website.
  - Writes: `siteTracking.pauseMySearch` (`siteId`, `search`, `paused`), `siteTracking.stopMySearch` (`siteId`,
    `search`).
- **Controls:**
  - Search box "Find a keyword…": word starts of the keyword.
  - Add a keyword (the page's one orange button): opens VI9. Hidden for read-only accounts and on a tracked website.
  - Pause (‖) / Start checking again (▶) on each row: sets `websiteKeywords.isActive`. A paused search keeps its last
    place, shows Paused and still counts towards the limit.
  - Stop checking (bin): a yes or no pop-up ("Stop checking this keyword?", Keep it / Stop checking), then removes the
    search from the list. Its rankings so far stay and show again if it's added back.
  - None of these buy anything. A search added or started again is checked at the website's next monthly collection.
- **Automated tests:** `[siteId]/clientMixLook.test.tsx`; backend `convex/siteTracking.test.ts`,
  `convex/siteGoogle.test.ts`, `convex/privateLists.test.ts`, `convex/utils/trackingVerdicts.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI8.1 | Table line | "Checked on Google from {place}. You can track up to {limit} keywords." On a tracked website: "These are the keywords you track for {host}." | Source: none, Hakken's own · Check: the website's tracked keywords limit and place in its settings | Fetched: none · Saved: fanOutLimits.trackedPerSite (choices 100, 250, 500, 750, 1,000; 1,000 unless set); the hold's place · Read: siteTracking.ts:trackedSearchRoom → fanOutLimits.ts:readFanOutLimits, siteAccess.ts:placeName · Worked out: none | VI9.1, VI9.2 |
| VI8.2 | Column: Position | The website's place at the newest check, "Not in the top 100" when checked and not found, or "–" never checked | As VI7.7, for the newest check | Fetched: as VI7.1, tracked points · Saved: websiteSearchStats.lastPosition via websiteTrackingStats.ts:recomputeSearchStats · Read: siteGoogle.ts:readListSearches → searchStandings · Worked out: on a tracked website, as of the compared list's newest check (`asOfListCheck`) | VI7.1, VI7.7, VI7.10 |
| VI8.3 | Column: Status | Top 3, Page one, Dropping, Dropped out, Below page one, Not ranking yet, Not checked yet, Paused | Source: none, Hakken's own · Check: on three rows by hand: Paused first; fell more than 3 places since the check before is Dropping, or Dropped out when it left the top 100; else by place (3 or better, 10 or better, below); no place now but one before is Dropped out; never placed is Not ranking yet | Fetched: none · Saved: websiteSearchStats.lastPosition, .previousPosition, .bestPosition; websiteKeywords.isActive · Read: siteGoogle.ts:readListSearches → utils/trackingVerdicts.ts:searchVerdict, then the page's `standingOf` · Worked out: `VERDICT_THRESHOLDS` (`slippingPlaces: 3`, `topThree: 3`, `pageOne: 10`) | none |
| VI8.4 | Column: Checked | The day it was last checked on Google | Source: saved supplier answer · Record: serp_google_organic · Field: none in the answer; the day is the request's collection day (its `seoDataPulls` row) | Fetched: as VI7.1, tracked points · Saved: websiteSearchStats.lastCheckedDay via websiteTrackingStats.ts:recomputeSearchStats · Read: siteGoogle.ts:readListSearches · Worked out: none | VI7.7, VI7.10 |
| VI8.5 | Footer total | Every search on the list, paused ones included. Equals the tracked count on your own website | Source: none, Hakken's own · Check: count the website's tracked keywords in Admin | Fetched: none · Saved: websiteKeywords rows for the hold · Read: siteGoogle.ts:readListSearches → holdLists.ts:holdSearches · Worked out: count | VI9.1 |

- **Table:** columns Keyword, Position, Status, Checked and the row's buttons. Opens on Position, best first; Keyword,
  Position and Checked sort over the whole list (blanks last); Status doesn't sort. `useSitePager`, 25 a page to start.
  A row opens VI7.
- **Links:** a row or Keyword opens VI7 (`/keywords/keyword?keyword=…`), not inside Settings.
- **States:** "You don't track any keywords yet." · "Nothing matches that search." · loading · a read-only account sees no
  buttons · a tracked website shows the compared website's list and no buttons · a search past a lowered limit: the
  list still shows it, but only the oldest `trackedPerSite` are checked (`fanOutLimits.ts` note), so it goes stale.
- **Against the source:** each search's check is `seoDataPulls.operationId = "serp_google_organic"` for the search and the
  place (as VI7). One check is bought once for every company tracking that search there, and filed for every website on
  the page. The saved supplier answer (`seoPullAnswers`, by its request in `seoDataPulls`) is kept only 7 days
  (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and is slimmed (`dataForSeoSlim.ts`), so check 1 can only be run
  within 7 days of the collection that bought it. After that, what's left is the request row and Google's page as filed
  for 90 days (VI7.10). Then a signed-out Google search from the same country. Reasons they differ: personalised
  results, the town, device and the check's day.
- **The eye:** `visibility.keywordsTracked`; findings `trackedFindings` in `convex/utils/sees/own/visibilityLinks.ts`;
  data `trackedSearchesSees` in `convex/utils/sees/eyeData/visibilityKeywords.ts`; test
  `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts`.

### VI9. Tracked keywords → Add a keyword

- **Address:** `/app/sites/[siteId]/keywords/tracked/add` · **Opened from:** Add a keyword on VI8.
- **Dates:** none.
- **Reads:** `convex/siteTracking.ts:trackedSearchRoom` (`siteId`). **Writes:** `convex/siteTracking.ts:addMySearch`
  (`siteId`, `search`) → `websiteCanonical.ts:addWebsiteKeywordCore` inserts a `websiteKeywords` row (`addedFrom:
  "HAND"`) and an `auditLogs` row.
- **Controls:** one field, Keyword (at most 120 letters, `SEARCH_MAX`, as `websiteCanonical.ts:MAX_KEYWORD_LENGTH = 120`);
  "Add the keyword" saves and returns to VI8; the back row returns without saving. Save is off with an empty field or a
  full list.
- **Automated tests:** `[siteId]/clientMixLook.test.tsx`; backend `convex/siteTracking.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI9.1 | Note | "You're tracking {count} keywords. You can track up to {limit}." Or, when full, "You're tracking {limit} keywords, the most for this website. Stop one to add another." `count` counts paused searches too | As VI8.5 for `count`, and VI8.1 for `limit` | Fetched: none · Saved: websiteKeywords rows for the hold; fanOutLimits.trackedPerSite · Read: siteTracking.ts:trackedSearchRoom → holdLists.ts:holdSearches, fanOutLimits.ts:readFanOutLimits · Worked out: count; full when count ≥ limit | VI8.1, VI8.5 |
| VI9.2 | Hint | "Checked on Google from {place}." | As VI8.1, for the place | Fetched: none · Saved: the hold's place · Read: siteTracking.ts:trackedSearchRoom → siteAccess.ts:placeName · Worked out: none | VI8.1 |
| VI9.3 | Refusals | "You already track that keyword." / the limit / "Your account can read Visibility, not change what's tracked." / on a tracked website "Keywords are added to your own websites…". Refused before anything is saved | Source: none, Hakken's own · Check: try each refusal once: a search already tracked, a full list, a read-only account and a tracked website | Fetched: none · Saved: nothing on a refusal · Read: siteTracking.ts:addMySearch, requireOwnSite, generativeAsk.ts:requireAsker · Worked out: none | none |

- **Links:** Back to VI8.
- **States:** loading the note; full list; read-only account; a tracked website (form replaced by the "not own" line); a
  failed save keeps the text and shows the error.
- **Against the source:** nothing is bought on saving. The search's first check is at the website's next monthly
  collection (`serp_google_organic`, as VI7). After that day, the new row on VI8 has a Checked day and a Position. The
  saved supplier answer for that check (`seoPullAnswers`, by its request in `seoDataPulls`) is kept only 7 days
  (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and is slimmed (`dataForSeoSlim.ts`), so check it within 7 days
  of that collection. After that, what's left is the request row.
- **The eye:** not wired with its own entry. The layout's stand-in eye uses the key `visibility.keywordsTrackedAdd`,
  which has no entry or prefix in `convex/utils/sees/screens.ts`, so it falls back to Visibility's section default.

### VI10. Visibility → Organic search → Pages

- **Address:** `/app/sites/[siteId]/keywords/pages` · **Opened from:** the menu (the count beside it is
  `sites.ts:getMySite` → `counts.pages`, the newest ranking day's `siteDaySummaries.pages`), a page's Folder link on
  VI11 (`?section=<folder>`), any link carrying `?type=<kind>` and the old address `/your-pages`, which forwards here.
- **Dates:** no Dates menu (`keywords/pages` is not in `sitePages.ts:DATED_SEGMENTS`). The table is the newest check.
  The chart is always the last 12 months.
- **Reads:**
  - `convex/siteKeywords.ts:listPages` (`siteId`, `page`, `rows`, `search`, `sections`, `pageTypes`, `sort`,
    `direction`) → the compact `pages` copy (`siteListCopies.ts`, built from `sitePageRanks` after each rebuild), then
    the `sitePageRanks` rows on screen, `siteCitedPages` for the company's own questions (AI columns, not shown) and the
    company's classifications (`pageKinds.ts:readPageKinds`).
  - `convex/siteKeywords.ts:listSections` (`siteId`) → `siteSections`, for the Folder choices.
  - `convex/siteKeywords.ts:pageFigures` (`siteId`) → the same `pages` copy, summed for the eye only.
  - `convex/siteCharts.ts:siteSeries` through `useYearSeries` (`siteId`, `from` = the 1st of the month 11 months back,
    `to` = today, `step: "month"`). With Compare on Tracked websites it adds `withRivals: true`; on Last year it reads
    from 1 January last year → `siteDaySummaries` (`pages`, `estimatedTraffic`).
  - `src/app/(dashboard)/app/_components/usePageKinds.ts` → the Type or Category choices.
  - While the copy is missing the answer is `preparing` and the screen calls
    `siteListCopyBuilders.ts:ensureSiteListCopy` (`list: "pages"`). That builds the copy from saved rows and buys
    nothing.
- **Controls:**
  - Search box "Search pages…": matches word starts of the page address only, never its keywords. Kept in `q`, settles
    after 400 ms, starts the table at page 1.
  - Folder tick list: every folder `listSections` returns, all ticked to start. Kept in `section` as a comma list.
    Narrowing sends `sections`; ticking none shows no page. Past `siteKeywords.ts:MAX_SECTIONS = 300` folders the
    rest are not offered.
  - Type tick list, called Category once the company has classifications of its own: Hakken's judged page types, or
    each classification plus Not sorted. Kept in `type`. Narrowing sends `pageTypes`.
  - Chart Compare: Your website only (a Show tick list: Ranking pages ticked to start, Estimated visits), Tracked
    websites (Estimated visits only, a line per tracked website, a Websites tick list) and Last year (this year January
    to December against last year dashed, a Show menu of the two figures).
  - Download (`TableDownload`, `kind="pages"`): the whole table in the current sort.
  - Rows: 25, 50, 75 or 100, opening at 25, remembered per page (`siteTableRows.ts:SITE_ROW_CHOICES`).
- **Automated tests:** `keywords/pages/pagesLook.test.tsx`, `keywords/monthlyCharts.test.tsx`,
  `siteTableSorting.test.tsx`, `siteClassifications.test.tsx`, `siteCompleteness.test.tsx`; backend
  `convex/sites.test.ts`, `convex/sitesLoad.test.ts`, `convex/pageKinds.test.ts`, `convex/siteListCopies.test.ts`,
  `convex/siteSorting.test.ts`, `convex/chatAppEyes/visibility.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI10.1 | Held line | On a list held in part: "{held} of the {total} searches this website ranks for are held", then "These are the pages of the searches held…". Shown only when `coverage.searches.held` is known and the list isn't whole (`SiteCoverage.tsx:isPartHeld`) | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.count (for {total}) ; Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword, organic rows only, counted over every page bought that day (for {held}) | Fetched: seoCollectionActions.ts:sendNextBatch, asks domain_ranked_keywords for the website's host and the planned domain_ranked_keywords_list pages (`sitePagedLists.ts`, a thousand rows each); fetchSeoResult takes each answer; seoCollectionParse.ts:parseSeoResult files it (dataForSeoParsers.ts:parseDomainRankedKeywords, then writeSeoMetrics or siteKeywordList.ts:fileKeywordListPull) · Saved: seoWebsiteMetrics.metricsJson.rankedKeywords → siteDaySummaries.rankedKeywordsTotal (siteDayFigures.ts:syncDayFigures); siteKeywordRanks rows (siteKeywordList.ts:fileRankedPositions) → siteDaySummaries.keywords (siteSummaries.ts:writeRankingDay) · Read: sites.ts:getMySite (coverage) · Worked out: held = the newest day's keywords (rows at the newest check, counted); total = rankedKeywordsTotal; part held when held is below total | VI6 |
| VI10.2 | Chart: Ranking pages, Your website only | A line a figure, each on its own scale: Ranking pages (the last check in each month) and Estimated visits (the supplier's estimate). Hover: the month and each figure. This month drawn lighter as a part month. A month with no check is a gap. The newest month's Ranking pages equals the table's total with nothing narrowed, when that month's last check is the copy's ranking day | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.url, organic rows only, distinct paths counted (for Ranking pages) ; Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.etv (for Estimated visits) | Fetched: as VI10.1 · Saved: siteKeywordRanks.page (siteKeywordList.ts:fileRankedPositions) → siteDaySummaries.pages (siteSummaries.ts:writeRankingDay); seoWebsiteMetrics.metricsJson.estimatedTraffic → siteDaySummaries.estimatedTraffic, rounded (siteDayFigures.ts:syncDayFigures) · Read: siteCharts.ts:siteSeries through useYearSeries, step month · Worked out: each month's last row with pages; a day with keywords = 0 and rankedKeywordsTotal above 0 is left out (siteFigures.ts:listNotCounted) | VI10.10 |
| VI10.3 | Chart: Tracked websites | Estimated visits a month for this website (orange, "(you)") and each tracked website with anything filed, every line solid, one scale. The hint names tracked websites not checked yet (`rivalsNotChecked`). Each tracked website's month equals its own `siteDaySummaries.estimatedTraffic` for that month | As VI10.2 for Estimated visits, for each tracked website's own domain_ranked_keywords request (target = its host) | Fetched: as VI10.1, for each tracked website's host · Saved: as VI10.2, estimatedTraffic on each tracked website's own siteDaySummaries rows · Read: siteCharts.ts:siteSeries with withRivals: true · Worked out: each website's last row in each month | VI29 |
| VI10.4 | Chart: Last year | One figure, this year January to December against last year dashed, month by month. Each month is matched by month, not by place in the list. Months before Hakken's first check can draw from the two-year history bought by hand, but Ranking pages has nothing there | As VI10.2 ; Source: saved supplier answer · Record: ranking_history · Field: items[].metrics.organic.etv, by items[].year and items[].month (for months before the first check) | Fetched: as VI10.2; ranking_history bought by hand · Saved: siteDaySummaries.estimatedTraffic on the 1st of each month (siteLinkFiling.ts:fileSiteLinkPull, dataForSeoLinkParsers.ts:parseRankingHistory, fillDaySummaries) · Read: siteCharts.ts:siteSeries from 1 January last year, step month · Worked out: each month's last row | VI10.2 |
| VI10.5 | Table: Page | The page's address in blue (`PageLinkCell`), cut with "…" and whole on hover. Every page in the `pages` copy appears once | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.url, its path, organic rows only | Fetched: as VI10.1 · Saved: siteKeywordRanks.page → sitePageRanks.page (siteSummaries.ts:rebuildSiteNow, writePages) → siteListCopies pages copy (siteListCopyBuilders.ts:buildPagesCopy) · Read: siteKeywords.ts:listPages · Worked out: one row per path among the rows at the newest check | VI11.1, VI13.2, VI14.5 |
| VI10.6 | Table: Type or Category | Hakken's page type, the company's classification or Not sorted. It is the same kind the Type filter matches | Source: none, Hakken's own · Check: open three pages, judge each one's kind by hand and compare with the kind shown | Fetched: none · Saved: sitePageRanks.pageType; the company's classifications · Read: pageKinds.ts:readPageKinds inside siteKeywords.ts:listPages · Worked out: the company's kind for the path (pageKinds kindOf), else sitePageRanks.pageType, else Not sorted | VI11.1 |
| VI10.7 | Table: Visits | Estimated visits a month: the sum of the supplier's traffic estimates of the page's current searches. An estimate, for comparing only. The heading doesn't say so | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.etv, summed over the organic rows whose serp_item.url is this page | Fetched: as VI10.1 · Saved: siteKeywordRanks.traffic → sitePageRanks.traffic (siteSummaries.ts:addPageFacts in rebuildSiteNow, writePages) → pages copy · Read: siteKeywords.ts:listPages · Worked out: traffic summed over the page's rows at the newest check | VI11.5 |
| VI10.8 | Table: Searches | How many current searches rank with this page | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword, organic rows whose serp_item.url is this page, counted | Fetched: as VI10.1 · Saved: siteKeywordRanks rows → sitePageRanks.keywords (siteSummaries.ts:writePages) → pages copy · Read: siteKeywords.ts:listPages · Worked out: the page's rows at the newest check, counted; the same rows siteKeywords.ts:listKeywords returns with path | VI11.3, VI6 |
| VI10.9 | Table: Best | The page's best position among its current searches | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group, lowest over the page's organic rows ; Source: a Google search · Search: the page's best search · Country: the website's place · Figure: position of the page's address | Fetched: as VI10.1 · Saved: siteKeywordRanks.position → sitePageRanks.bestPosition (siteSummaries.ts:writePages) · Read: siteKeywords.ts:listPages · Worked out: the lowest position among the page's rows at the newest check | VI11.4 |
| VI10.10 | Table footer | "Showing x–y of N", exact. N counts every page left after search and filters (`siteListPages.ts:pageOfList`). With nothing narrowed, N equals the newest month on VI10.2 and the menu count | As VI10.2 for Ranking pages, with nothing narrowed | Fetched: as VI10.1 · Saved: pages copy · Read: siteKeywords.ts:listPages (siteListPages.ts:pageOfList); siteKeywords.ts:pageFigures for the eye · Worked out: rows left after search, Folder and Type, counted | VI10.2 |

- **Table:** five columns (Page, Type or Category, Visits, Searches, Best). Opens on Searches, most first
  (`useSiteSort(SORTS, "keywords")`). Page, Visits, Searches and Best sort over the whole list on the server
  (`PAGE_SORTS`, blanks last); Type doesn't sort. Server pager (`useSiteListPage`), exact total, 25/50/75/100. A row
  opens VI11.
- **Links:** each row and its Page cell open VI11 with the way back. Nothing else on the screen is a link.
- **States:** copy not built yet: the table shows its loading row and asks for the copy. No pages: "No ranking pages
  yet." Search or filters with no match: "No page matches that." A chart with no month to draw shows the "fills in as
  more checks run" note. A website never checked shows the layout's warning.
- **Against the source:** the pages come from the keyword list, `domain_ranked_keywords_list`
  (`/v3/dataforseo_labs/google/ranked_keywords/live`, ordered by estimated visits, most first), so a list held in part
  holds the pages of the most visited searches. The saved supplier answer is in `seoPullAnswers`, found by its request
  row in `seoDataPulls` (operation, `target` host, `rowsReturned`, `costUsd`; Admin → Websites → Collection → a cycle).
  It is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), and
  no screen shows it. So check 1 can only be run within 7 days of the collection that bought it. After that, what's
  left is the request row and the supplier's totals in `seoWebsiteMetrics.metricsJson` (`rankedKeywords`,
  `returnedKeywords`, `estimatedTraffic`), kept for ever. A page's real visits are Search Console's clicks and Google
  Analytics' sessions, which will differ: the supplier's visits are a model of clicks from positions and search volumes.
- **The eye:** `visibility.keywordsPages` in `convex/utils/sees/screenEntries/visibility.ts`; own findings
  `pagesFindings` in `convex/utils/sees/own/visibilityLinks.ts`; data from
  `convex/utils/sees/eyeData/visibilityKeywords.ts:pagesSees` (the table page, `pageFigures` and the 12-month series).
  Period test `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts` (it still runs Pages on every period, though
  the screen has no Dates menu now). The box's words come from `listPages`' `seen` (`utils/sees/organic.ts:pagesSees`).

### VI11. Pages → a page

- **Address:** `/app/sites/[siteId]/keywords/pages/page?path=<path>` · **Opened from:** a row on VI10, the Page column
  on VI13 and VI14, a keyword's screen (VI7) and the Site audit's pages (VI5). Back returns to where it was opened.
- **Dates:** follows the Dates menu (`keywords/pages/page` is in `DATED_SEGMENTS`), with custom dates and the Daily,
  Weekly and Monthly menu. The chart is always the last 12 months.
- **Reads:**
  - `convex/siteRecords.ts:pageRecord` (`siteId`, `page`) → `sitePageRanks` (`by_site_page`), the newest
    `siteCrawlPages` row, `siteCitedPages` for the company's own questions, the 10 strongest `siteBacklinks`
    (`LINKS_SHOWN = 10`, not shown since the Backlinks trim) and the page's classification.
  - `convex/sitePageChecks.ts:pageChecks` (`siteId`, `page`, `from`, `to`, `step` from the dates) → the keyword copy
    (searches whose page is this one now), `siteKeywordRanks` `by_site_previous_page` (searches here at the check
    before), each search's points in `keywordPositionMonths` through `positionHistory.ts:pointsBetween` (only `LIST`
    points, the keyword list's), each tracked website's keyword copy and the website's `links` copy.
  - `pageChecks` again for the chart (`from` = the 1st of the month 11 months back, `to` = today, `step: "month"`).
- **Controls:**
  - Dates menu: This week, Last week, Last 2 weeks, This month, Last month, Last 3 months, Last 6 months, Last 12 months
    and custom dates. Changes the four boxes, the table, its "At the check on {day}" line and the Checks fact.
  - Daily, Weekly or Monthly: the steps `pageChecks` groups checks into. With monthly checks it changes little, but the
    first and last step decide every "since" line and the Up or down column.
  - Search box in the table, "Search keywords…": word starts of the keyword.
  - Chart tick list "Tracked websites": which bars show.
  - Rows: 25, 50, 75 or 100.
- **Automated tests:** `keywords/pages/page/page.test.tsx`, `keywords/pages/page/pageLook.test.tsx`; backend
  `convex/sitePageChecks.test.ts`, `convex/siteRecords.test.ts`, `convex/pageKinds.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI11.1 | Header | The path as title, "A page on {host}.", its type or classification, and "Open the page ↗" to its full address, which opens the live page | As VI10.5 ; As VI10.6, for the type | Fetched: as VI10.1 · Saved: sitePageRanks.address, www; else siteCrawlPages.url · Read: siteRecords.ts:pageRecord (readPageRecord) · Worked out: addressOf joins the host and the path | VI10.5, VI10.6 |
| VI11.2 | Notice | "This page does not rank for any search at the newest check", or on a list held in part "ranks for none of the searches held". Shown only when `pageRecord.rank` is null | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.url, no organic row with this path | Fetched: as VI10.1 · Saved: sitePageRanks, no row for the path · Read: siteRecords.ts:pageRecord · Worked out: rank is null | VI10 |
| VI11.3 | Box: Organic keywords | Searches ranking with this page at the last step in the dates (`steps.at(-1).ranking`). Under it: "▲ n more than {day}" against the first step, "Checked once, on {day}", "Not checked {when}", or "The {shown} most searched, of {total}" when cut. It equals the table's rows with the search box empty | As VI10.8, in the answer of the step's last check | Fetched: as VI10.1 · Saved: keywordPositionMonths LIST points (positionHistory.ts:setPoint inside siteKeywordList.ts:fileRankedPositions; coarsenPositions thins older ones) · Read: sitePageChecks.ts:pageChecks (readPageChecks, positionHistory.ts:pointsBetween) · Worked out: each search's last LIST point in the step whose page is this path, counted; the change is the last step minus the first | VI10.8 |
| VI11.4 | Box: Best position | The lowest position among them at the last step, with "▲ n places better than {day}" against the first step. It equals the table's lowest Position | As VI10.9, in the answer of the step's last check | Fetched: as VI10.1 · Saved: as VI11.3 · Read: as VI11.3 · Worked out: the lowest position among those points; the change is the first step's lowest minus the last step's | VI10.9 |
| VI11.5 | Box: Organic traffic | `sitePageRanks.traffic`, shown only when the last step's check is the newest ranking day (`visitsDay`). Otherwise "–" and "Only known for {day}". An estimate | As VI10.7 | Fetched: as VI10.1 · Saved: sitePageRanks.traffic · Read: siteRecords.ts:pageRecord · Worked out: shown only when visitsDay matches the last step | VI10.7 |
| VI11.6 | Box: Referring domains | Websites with a live link to this page among the website's kept links (`links` copy, status not `LOST`). Under it: "{n} backlinks", the live links. Not dated. Holds only the links kept, up to the website's Backlinks kept limit (`companyDataLimits.ts:DEFAULT_DATA_LIMIT = 1_000`, floor 1,000 in `sitePagedLists.ts`). Not the supplier's page figure `sitePageRanks.referringDomains` (from serp_item.backlinks_info.referring_domains), which no screen shows now | Source: saved supplier answer · Record: backlinks_all · Field: items[].domain_from where items[].url_to is this page and items[].is_lost is false, distinct, counted | Fetched: seoCollectionActions.ts:sendNextBatch, asks backlinks_all pages for the website's host (every link as it is, a thousand a request, strongest domains first) · Saved: siteBacklinks.domainFrom, pageTo, status (siteLinkFiling.ts:fileSiteLinkPull, fileLinkListPage, dataForSeoLinkParsers.ts:parseBacklinkList, writeBacklinks) → links copy (siteListCopyBuilders.ts:buildLinksCopy) · Read: sitePageChecks.ts:pageChecks · Worked out: distinct domainFrom among the links to the path that are not LOST; backlinks = those links, counted | none |
| VI11.7 | Chart: Keywords in the top 10 | Bars side by side a month, last 12 months. This page: how many of its searches were in positions 1 to 10 at the month's last check. A bar per tracked website: how many of those same searches it had in the top 10, counted only where this page ranked that month and only for searches in the tracked website's own list. A tracked website with no top-10 place in any month gets no bar (`rivalSteps.some(pageOne > 0)`). Hover: the month and each bar. A month with no check is empty. No comparison. At the newest month this page's bar is at most VI11.3 | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group of 10 or less, organic rows whose url is this page, counted ; Source: saved supplier answer · Record: domain_ranked_keywords_list for each tracked website's host · Field: items[].ranked_serp_element.serp_item.rank_group of 10 or less, for those same searches, counted | Fetched: as VI10.1, and each tracked website's own list · Saved: keywordPositionMonths LIST points for each website · Read: sitePageChecks.ts:pageChecks for 12 months, step month · Worked out: steps[].pageOne and tracked[].steps[].pageOne, positions up to PAGE_ONE = 10 | VI11.3 |
| VI11.8 | Table: Organic keywords | Keyword (link), Position at the last step, Up or down (position at the first step minus now; "–" with one step), Volume (monthly searches, the supplier's), Traffic (estimated visits, only when `visitsDay`; "<1" under one). Title line "At the check on {day}." Rows with no position at the last step are hidden: those moved to another page or lost | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group (Position), items[].keyword_data.keyword_info.search_volume (Volume), items[].ranked_serp_element.serp_item.etv (Traffic) ; Source: a Google search · Search: the row's keyword · Country: the website's place · Figure: position of the page's address | Fetched: as VI10.1 · Saved: keywordPositionMonths LIST points; siteKeywordRanks.volume and traffic in the keyword copy · Read: sitePageChecks.ts:pageChecks · Worked out: Up or down = the first step's position minus the last step's | VI7 |
| VI11.9 | About this page | Top keyword (link, "{n} searches a month", estimated), Folder (link), Page rank ("{value} out of 1,000", the largest the supplier gave on any of its keywords), Site audit (problems linked to VI5, "No problems found" or "Not reached yet"), First seen ranking, Checks (each step's last check day in the dates). Top keyword is the page's most searched current keyword | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword_info.search_volume, highest over the page's organic rows (Top keyword); items[].ranked_serp_element.serp_item.rank_info.page_rank, highest (Page rank) ; Source: none, Hakken's own · Check: Folder is the path's folder and First seen is the first day Hakken filed the page, worked on three pages ; As VI5, for this path (Site audit) | Fetched: as VI10.1; the Site audit's on-page pages (siteCrawlDetail.ts:fetchCrawlDetail, `/v3/on_page/pages`) · Saved: sitePageRanks.topKeyword, topKeywordVolume, pageRank, firstSeenDay, section; siteCrawlPages problems (siteCrawlDetail.ts:parseCrawlPages, writeCrawlPages) · Read: siteRecords.ts:pageRecord · Worked out: topKeyword = the row with the highest volume; pageRank = the largest (siteSummaries.ts:addPageFacts); section from utils/siteShapes.ts:sectionOf | VI5, VI7 |

- **Table:** five columns. Opens on Position, best first. Keyword, Position, Up or down (biggest rise first), Volume
  and Traffic all sort over the whole list (`useSiteSortedList`, blanks last). Search box inside the table's box.
  Browser pager (`useSitePager`), 25/50/75/100. A row opens VI7.
- **Limits:** `sitePageChecks.ts:MAX_PAGE_SEARCHES = 500` (the most searched first), `LOOKUPS_MOST = 3_800`,
  `RECORDS_MOST = 28_000` (fewer searches on long dates and many tracked websites, `searchesWithin`), `PAGE_ONE = 10`,
  `MAX_PATH = 2_000`. Past them the answer's `cut` says how many were left out.
- **Links:** keyword cells and rows open VI7; Top keyword opens VI7; Folder opens VI10 with `?section=` (one folder
  ticked); Site audit opens VI5 (`audit/page?path=`); "Open the page ↗" opens the live page in a new tab.
- **States:** no `path`: "No page chosen". Loading: one grey block until both reads answer. Not ranking: the notice
  and an empty table. Links copy still building: "–" and "Loading" in VI11.6.
- **Against the source:** positions are the keyword list's points (`keywordPositionMonths`, kind `LIST`). Points are
  kept a day each for 90 days, then each week's last to a year, then each month's last to two years
  (`coarsenPositions`), so older steps show fewer checks. The saved supplier answer (`seoPullAnswers`, by its request
  in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed
  (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's
  left is the request row and the `seoWebsiteMetrics` totals. Older steps can't be checked against an answer at all.
  For a real place, search the keyword on Google from the website's place (the header's "measured from"), signed out
  in a private window. Then find the page. It can differ: the supplier's database is read on its own schedule, not on
  our check day; Google personalises and localises results; a position here counts Google's normal results only
  (`rank_group`, kept as `position`), not the features above them (`rank_absolute`, kept as `pagePosition`).
- **The eye:** `visibility.pageRecord`; own findings `pageRecordFindings` in `convex/utils/sees/own/visibilityLinks.ts`;
  data `eyeData/visibilityKeywords.ts:pageSees` (the record, the checks and the dates); period test
  `convex/utils/sees/pageRecordFindingsPeriods.test.ts`. Box words from `utils/sees/organic.ts:pageRecordSees`.

### VI12. Visibility → Organic search → Position bands

- **Address:** `/app/sites/[siteId]/keywords/bands` · **Opened from:** the menu. The count beside it is `counts.top3`:
  the supplier's top 3 across everything the website ranks for, or the list's own only when the list is whole
  (`siteFigures.ts:latestBands`).
- **Dates:** Dates menu with custom dates, no Daily, Weekly or Monthly menu (`MONTHLY_CHART_SEGMENTS`). Only the header
  line and the three boxes follow the dates. The chart is the last 12 months. The grid and the table are the newest
  check whatever the dates.
- **Reads:**
  - `convex/siteCharts.ts:siteSeries` (`siteId`, `from`, `to`, `step` = the address's step or the period's own,
    `withRivals: true`) → `siteDaySummaries` (`allBands`, `bands`, `keywords`): the boxes. The tracked websites'
    lines feed the eye only.
  - `siteSeries` (`from` = the 1st of the month 11 months back, `to` = today, `step: "month"`, `withRivals: false`):
    the chart.
  - `convex/siteBands.ts:bandMoves` (`siteId`) → the keyword copy, `checkStarts` and the `siteDaySummaries` row before
    the ranking day: the grid.
  - `convex/siteBands.ts:listBandMoves` (`siteId`) → the keyword copy: the table.
- **Controls:**
  - Dates menu: every period and custom dates. Changes which point is "latest" (the newest point in the dates with the
    supplier's bands) and which is "before" (the one before it, inside the dates). With one check in the dates there's
    no before. Each box then says "No check before to compare".
  - A `step` carried in the address from another page (it travels in `useSiteParam.ts:SITE_SHARED_KEYS`) still
    groups the boxes' points, with no menu here to change it.
  - Chart tick list "Positions": 1–3, 4–10, 11–20, 21–50 and 51+.
  - Table: download, rows 25/50/75/100.
- **Automated tests:** `keywords/monthlyCharts.test.tsx`, `siteKeywordDesigns.test.tsx`, `siteCompleteness.test.tsx`,
  `siteAuditFixes.test.tsx`; backend `convex/siteBands.test.ts`, `convex/sitesLoad.test.ts`,
  `convex/chatAppEyes/visibility.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI12.1 | Header line | "As of {day} · {count} searches · compared with {before}", plus "· {held} of them held" on a list held in part. {count} is the five bands summed at {day}, so it equals VI12.2 + VI12.3 + VI12.4 | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.pos_1 to metrics.organic.pos_91_100, summed | Fetched: seoCollectionActions.ts:sendNextBatch, asks domain_ranked_keywords for the website's host; seoCollectionParse.ts:parseSeoResult (dataForSeoParsers.ts:parseDomainRankedKeywords) · Saved: seoWebsiteMetrics.metricsJson bandTop3, band4to10, band11to20, band21to50, band51up (seoCollectionParse.ts:writeSeoMetrics) → siteDaySummaries.allBands (siteDayFigures.ts:syncDayFigures) · Read: siteCharts.ts:siteSeries over the dates, withRivals: true · Worked out: the five bands of the latest point, summed | VI12.2, VI12.3, VI12.4 |
| VI12.2 | Box: On page one | Bands 1–3 and 4–10 added, "{share} of {total} searches", the change since {before}, a split bar (top 3 against 4 to 10, with a hover) and two links. Where no point has `allBands`, the list's own `bands` stand in, but only checks holding 90% of the newest's searches (`bands/page.tsx:WHOLE_SHARE = 0.9`) | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.pos_1 + pos_2_3 + pos_4_10 ; Source: saved supplier answer · Record: ranking_history · Field: items[].metrics.organic.pos_1 + pos_2_3 + pos_4_10 (a month before the first check) ; Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group from 1 to 10, organic rows, counted (when the list's bands stand in) | Fetched: as VI12.1; ranking_history bought by hand · Saved: siteDaySummaries.allBands.p01_03 and p04_10 (siteDayFigures.ts:syncDayFigures, siteLinkFiling.ts:fillDaySummaries); else siteDaySummaries.bands (siteSummaries.ts:writeRankingDay) · Read: siteCharts.ts:siteSeries over the dates · Worked out: p01_03 + p04_10 at the latest point; the change is latest minus before; the share is that over the five bands | VI6 |
| VI12.3 | Box: On page two | Band 11–20 and its change. Opens VI6 with `band=p11_20` | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.pos_11_20 ; As VI12.2 for the other two sources, band 11 to 20 | Fetched: as VI12.2 · Saved: siteDaySummaries.allBands.p11_20; else bands.p11_20 · Read: as VI12.2 · Worked out: p11_20 at the latest point; the change is latest minus before | VI6 |
| VI12.4 | Box: Further down | Bands 21–50 and 51+ added, with its change. Opens nothing | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.pos_21_30 to pos_91_100, summed ; As VI12.2 for the other two sources, band 21 and below | Fetched: as VI12.2 · Saved: siteDaySummaries.allBands.p21_50 and p51_up; else bands · Read: as VI12.2 · Worked out: p21_50 + p51_up at the latest point; the change is latest minus before | VI6 |
| VI12.5 | Chart: Organic positions | Five filled bands stacked, a point a month, last 12 months: the month's last `allBands`, or the list's `bands` only when `coverage.whole`. Hover: the month and each band. No comparison. A month with nothing is left empty. Months before Hakken's first check can draw from the two-year history bought by hand | As VI12.2, for all five bands, at each month's last point | Fetched: as VI12.2 · Saved: as VI12.2 · Read: siteCharts.ts:siteSeries for 12 months, step month, withRivals: false · Worked out: each month's last row with allBands | VI6 |
| VI12.6 | Grid: What moved between bands | A sentence ("Between {before} and {day}, n searches changed band…"), then from-to counts. Rows: Not ranking (new) and the five bands. Columns: the five bands. The diagonal is "stayed": the band's count now minus those moved in. Hover on a row lists where its searches went. Each square's count equals VI13's total for that square. Column totals (stayed plus moved in) equal VI6 filtered to that band (the list held), not the boxes above | Source: none, Hakken's own · Check: take three searches from one square, read their two LIST points in keywordPositionMonths, put each in its band by hand and count them | Fetched: as VI10.1 · Saved: siteKeywordRanks.status, position, change, previousPosition (siteRankings.ts:fileKeywordRank) → keyword copy (siteKeywordCopy.ts:keywordCopyTuple in siteSummaries.ts:rebuildSiteNow) · Read: siteBands.ts:bandMoves (readBandMoves) and listBandMoves · Worked out: rows checked on the ranking day with status NEW, UP or DOWN whose band before (position + change) differs from the band now; stayed = the band's count now minus those moved in; nothing drawn when the ranking day is a start (siteFigures.ts:checkStarts) | VI13.2, VI6 |
| VI12.7 | Grid sentence: top 3 | "{into} moved into the top 3 and {out} left it, so the top 3 now holds {now}, from {was}". It holds was = now − into + out | Source: none, Hakken's own · Check: work was = now − into + out by hand from the grid's 1–3 row and column | Fetched: none · Saved: as VI12.6 · Read: siteBands.ts:bandMoves · Worked out: into = the 1–3 column's moved squares; out = the 1–3 row's moved squares; was = now − into + out | VI6 |
| VI12.8 | Table: Searches that changed band | Search (link), Was, Now, Band ("11–20 → 1–3" or "new → 51+") and Searches a month. Its total equals every off-diagonal square added | Source: none, Hakken's own · Check: as VI12.6 ; Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group (Now), items[].keyword_data.keyword_info.search_volume (Searches a month) ; Source: a Google search · Search: the row's search · Country: the website's place · Figure: position of the website's address | Fetched: as VI10.1 · Saved: as VI12.6 · Read: siteBands.ts:listBandMoves (readListBandMoves), no from or to · Worked out: Was = position + change; held to MOVED_KEPT = 5_000 | VI12.6, VI14.5 |

- **Table:** five columns. Opens on Searches a month, most first. All five headings sort over the whole list in the
  browser (`useSiteSortedList`, blanks last). No search box. Browser pager, 25/50/75/100. Download of the sorted list. A
  row opens VI7. Held to `siteBands.ts:MOVED_KEPT = 5_000`, past which the footer says the list is longer.
- **Limits:** `siteBands.ts:DAYS_BEFORE_READ = 30` (day rows read back for the check before), `CLOSEST_FROM = 11`,
  `CLOSEST_TO = 13`, `CLOSEST_KEPT = 10` (the searches just off page one, read for the eye only since their table came
  off on 27 November 2026), `siteFigures.ts:SERIES_DAYS = 800`.
- **Links:** "{n} in the top 3" and "{n} at positions 4 to 10" open VI6 with `band=p01_03` or `band=p04_10`; On page two
  opens VI6 with `band=p11_20`; each off-diagonal square opens VI13 (`move=<from>.<to>`); table rows open VI7.
- **States:** no point in the dates: no boxes and no header line. The newest check was the website's first, or its
  whole list's first (`checkStarts`): the grid says so and draws no squares. The table is empty. On a list held in
  part the grid says "Counted among the {n} searches held" and its first row is "New to the list".
- **Against the source:** the boxes and chart are the supplier's own counts across everything the website ranks for,
  from the everyday `domain_ranked_keywords` answer's `metrics.organic` (`pos_1` and `pos_2_3` make 1–3, `pos_4_10`,
  `pos_11_20`, `pos_21_30` to `pos_41_50` make 21–50, `pos_51_60` to `pos_91_100` make 51+;
  `dataForSeoParsers.ts:parseDomainRankedKeywords`). The grid and table are Hakken's own comparison of the keyword list
  (`domain_ranked_keywords_list`) at two checks. The saved supplier answer (`seoPullAnswers`, by its request in
  `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed
  (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's
  left is the request row and the `seoWebsiteMetrics` totals: the bands stay there for ever in `metricsJson`
  (`bandTop3`, `band4to10`, `band11to20`, `band21to50`, `band51up`), so the boxes and chart can still be checked
  against them. The check before is usually a month old, so its answer is gone. To check one search, search it on
  Google from the website's place, signed out; see VI11 for why positions differ.
- **The eye:** `visibility.keywordsBands`; own findings `bandsFindings` in `convex/utils/sees/own/visibilityLinks.ts`;
  data `eyeData/visibilityKeywords.ts:bandsSees` (the dated lines with the tracked websites, `bandMoves`,
  `listBandMoves`); period test `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts`. Box words from `bandMoves`'
  `seen` (`utils/sees/organic.ts:bandsSees`).

### VI13. Position bands → one square

- **Address:** `/app/sites/[siteId]/keywords/bands/moved?move=<from>.<to>` · **Opened from:** an off-diagonal square on
  VI12.6. `from` is `none` or a band. `to` is a band. The two differ (`eyeData/visibilityKeywords.ts:readBandMove`).
- **Dates:** no Dates menu. Always the newest check.
- **Reads:** `convex/siteBands.ts:listBandMoves` (`siteId`, `from`, `to`) → the keyword copy; `siteBands.ts:bandMoves`
  (`siteId`) for the eye only.
- **Controls:** download (Search, Was, Now, Searches a month, Page); rows 25/50/75/100.
- **Automated tests:** backend `convex/siteBands.test.ts`; eye `convex/utils/sees/organic.test.ts`,
  `convex/utils/sees/visibilityRestPeriods.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI13.1 | Header | "From {from} to {to}" or "Newly ranking in {to}", and "The searches that moved between these bands at the newest check, {day}." {day} is the copy's ranking day | Source: none, Hakken's own · Check: {day} is the newest day the website's siteKeywordRanks rows were filed, and the bands match the address's move | Fetched: none · Saved: keyword copy meta.rankingDay (siteSummaries.ts:rebuildSiteNow) · Read: siteBands.ts:listBandMoves · Worked out: from and to named from move (readBandMove) | VI12.1, VI14.1 |
| VI13.2 | Table | Search (link), Was, Now, Searches a month, Page (blue address, `PageLinkCell`). Every row's Was falls in `from` (or is blank for new) and Now in `to`. The footer total equals the square's count on VI12.6 | As VI12.8, for one square ; As VI10.5 (Page) | Fetched: as VI10.1 · Saved: as VI12.6 · Read: siteBands.ts:listBandMoves (readListBandMoves) with from and to · Worked out: rows on the ranking day with status NEW, UP or DOWN; Was = position + change | VI12.6, VI7, VI11 |

- **Table:** five columns. Opens on Searches a month, most first. Search, Was, Now and Searches a month sort over the
  whole list; Page doesn't. No search box. Browser pager. Rows and Search cells open VI7; Page opens VI11.
- **States:** a `move` that doesn't name two bands: "Not a move between bands" with a way back. A start: "No search
  changed band at the newest check."
- **Against the source:** as VI12's grid. Was is worked out from `siteKeywordRanks.change` (places moved since the
  check before), not read from the supplier's previous position. The answer's own
  `items[].ranked_serp_element.serp_item.rank_changes.previous_rank_absolute` is parsed (`previousPositionDfs`) but no
  table keeps it, and it counts the features above the results too. The saved supplier answer (`seoPullAnswers`, by its
  request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed
  (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's
  left is the request row and the `seoWebsiteMetrics` totals, which hold no single search.
- **The eye:** `visibility.keywordsBandsMoved`; own findings `bandSquareFindings` in
  `convex/utils/sees/own/visibilityBandsAndPages.ts`; data `eyeData/visibilityKeywords.ts:bandSquareSees`; period test
  `convex/utils/sees/visibilityRestPeriods.test.ts`.

### VI14. Visibility → Organic search → New and lost

- **Address:** `/app/sites/[siteId]/keywords/new-lost` · **Opened from:** the menu; the old `/google/moves` forwards
  here. The page's title reads "New and lost keywords".
- **Dates:** Dates menu with custom dates, no Daily, Weekly or Monthly menu. Only the checks table follows the dates.
  The newest line, the four boxes and the moves table are the website's newest check whatever the dates. The chart is
  the last 12 months.
- **Reads:**
  - `convex/siteChecks.ts:siteChecks` (`siteId`, `from`, `to`, `step`) → `siteDaySummaries` (`keywords`,
    `rankedNew`, `rankedUp`, `rankedDown`, `rankedLost`, `rankedLeft`), `checkStarts` and `seoWebsiteMetrics` for
    `domain_ranked_keywords` (`returnedKeywords`) and `domain_ranked_keywords_list` (list pages).
    Its `newest` is the website's newest check, read apart from the dates.
  - `siteChecks` for 12 months, `step: "month"`: the chart.
  - `siteChecks` for the span before the dates and `siteSeries` with `withRivals: true`: the eye only.
  - `convex/siteKeywords.ts:listMoves` (`siteId`, `status`, `sort`, `direction`, `page`, `rows`) → the keyword copy,
    then the `siteKeywordRanks` rows on screen. Skipped while there's no newest check or it's a start.
- **Controls:**
  - Dates menu: every period and custom dates. Changes the checks table only.
  - A `step` carried in the address from another page groups the checks table into days, weeks or months, with no
    menu here to change it. The table's noun says checks, weeks or months.
  - Show (in the moves table's box): New, Up, Down and Lost on a whole list; New, Up, Down and Left the list on a list
    held in part. Kept in `direction`, Up to start. A link with Lost on a part-held list opens Left the list. It works the
    other way round too.
  - Downloads: the chart's months and the checks table. Rows 25/50/75/100 on each table.
- **Automated tests:** `keywords/monthlyCharts.test.tsx`, `siteAuditFixes.test.tsx` (first checks are not moves),
  `siteCompleteness.test.tsx` (left the list), `siteTableSorting.test.tsx`; backend `convex/siteBands.test.ts`,
  `convex/sites.test.ts`, `convex/siteSorting.test.ts`, `convex/siteListCopies.test.ts`, `convex/sitesLoad.test.ts`,
  `convex/lostKeywordsKept.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI14.1 | Newest line | "{day} compared with the check before", or "{day}, with nothing before it to compare"; then what it covered and how many searches: First check, Whole list, first time, Whole list, The list kept, Everyday check. {day} is the newest `siteDaySummaries` row with `keywords` | Source: saved supplier answer · Record: domain_ranked_keywords · Field: items[], organic rows, counted (an everyday check) ; Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[], organic rows, counted over every page that day (a list) ; Source: none, Hakken's own · Check: the kind of check, worked by hand from the website's first check day and first whole-list day | Fetched: as VI10.1 · Saved: seoWebsiteMetrics.metricsJson returnedKeywords, listOffset, listLimit (seoCollectionParse.ts:writeSeoMetrics, siteKeywordList.ts:fileKeywordListPull); siteDaySummaries.keywords (siteSummaries.ts:writeRankingDay) · Read: siteChecks.ts:siteChecks (readSiteChecks), its newest · Worked out: everyday: the larger of returnedKeywords and the list pages' reach; else the searches held; the kind is FIRST, FIRST_LIST, WHOLE or EVERYDAY (siteFigures.ts:checkStarts) | VI12.6, VI13.1 |
| VI14.2 | Part-held line | "Counted among the {n} searches held…" and the supplier's own counts since its previous update: new, up, down and lost. Shown only on a list held in part. These are the supplier's, counted since its own last update, so they differ from VI14.4 | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.is_new, is_up, is_down, is_lost | Fetched: as VI12.1 · Saved: seoWebsiteMetrics.metricsJson keywordsNew, keywordsUp, keywordsDown, keywordsLost (seoCollectionParse.ts:writeSeoMetrics) → siteDaySummaries (siteDayFigures.ts:syncDayFigures) · Read: siteChecks.ts:siteChecks, coverage.moves · Worked out: none, shown as kept | none |
| VI14.3 | Chart: Gained and lost each month | A bar a month, last 12 months: New and Up above the line, Down and Lost (or Left the list) below. The net sits beside each bar (`new + up − down − lost`). A month holding a start is an outline labelled "first" or "first list". A month with no check is empty. Hover: the four counts and the net. No comparison. Each month is its checks added up, starts left out | Source: none, Hakken's own · Check: take three searches counted New or Up in one month, read their LIST points before and after in keywordPositionMonths and work the move by hand | Fetched: as VI10.1 · Saved: siteKeywordRanks.status (siteRankings.ts:fileKeywordRank) → siteDaySummaries.rankedNew, rankedUp, rankedDown, rankedLost, rankedLeft (siteSummaries.ts:rebuildSiteNow, writeRankingDay) · Read: siteChecks.ts:siteChecks for 12 months, step month · Worked out: summed over the month's checks, skipping starts (siteFigures.ts:checkStarts); net = new + up − down − lost | VI14.6 |
| VI14.4 | Boxes: New, Up, Down, Lost or Left the list | The newest check's four counts. Read only, not pressed. Each equals the moves table's total for the same Show choice | Source: none, Hakken's own · Check: as VI14.3, on three searches of the newest check | Fetched: as VI10.1 · Saved: as VI14.3, the newest day's row · Read: siteChecks.ts:siteChecks, its newest · Worked out: rows on the ranking day by status (siteSummaries.ts statusRows with day = rankingDay); Left = rows held at the check before and not since | VI14.5, VI14.6 |
| VI14.5 | Table: the newest check's moves | Search (link), Was → now, Change (places), Searches a month, Page (blue address, the page before beside it). Its footer total equals VI14.4 for the Show choice | Source: none, Hakken's own · Check: as VI14.3 ; Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.rank_group (now), items[].keyword_data.keyword_info.search_volume (Searches a month), items[].ranked_serp_element.serp_item.url (Page) ; Source: a Google search · Search: the row's search · Country: the website's place · Figure: position of the page's address | Fetched: as VI10.1 · Saved: siteKeywordRanks.position, previousPosition, change, page, status (siteRankings.ts:fileKeywordRank) → keyword copy · Read: siteKeywords.ts:listMoves (MOVE_SORTS) · Worked out: rows with the chosen status on the ranking day; Change = previousPosition − position | VI12.8, VI7, VI11 |
| VI14.6 | Table: checks in the dates | Checked (the day, with what was checked under it), New, Up, Down, Lost or Left the list, Net (`new + up − down − lost − left`). A start shows "–" with a note. Each row is one step's checks added up | Source: none, Hakken's own · Check: as VI14.3, on three rows | Fetched: as VI10.1 · Saved: as VI14.3 · Read: siteChecks.ts:siteChecks over the dates, its steps · Worked out: each step's checks summed, starts shown as "–"; net = new + up − down − lost − left | VI14.3 |

- **Moves table:** five columns. Opens on Searches a month, most first. Search, Was → now (by where it stands now, best
  first), Change (the biggest move either way first) and Searches a month sort over the whole list on the server
  (`siteKeywords.ts:MOVE_SORTS`); Page doesn't. No search box on screen. Server pager (`useSiteListPage`). A row opens
  VI7; the Page cell opens VI11.
- **Checks table:** six columns. Opens on Checked, newest first. Every heading sorts (`dayTableSorts`). Browser pager
  under its own key (`table: "checks"`). Rows open nothing.
- **Limits:** `siteChecks.ts:DAYS_READ = 800`, `METRICS_READ = 4_000`, `NEWEST_READ = 30`, `WHOLE_SHARE = 0.9` (a
  day's list pages reaching 90% of the searches held count as the whole list); `seoCollectionPolicy.ts:LOST_KEYWORDS_KEPT_DAYS = 90`
  (a lost search older than this is removed and counted nowhere).
- **Links:** Search cells and rows of the moves table open VI7; Page cells open VI11. Nothing else.
- **States:** no check at all: no line, no boxes, no moves table; the checks table says "No counts recorded in these
  dates." and the chart shows its "fills in" note. Newest check a start: a notice in place of the boxes and moves
  table. No move of the chosen kind: "No search moved this way at this check."
- **Against the source:** New, Up, Down and Lost here are Hakken's own comparison of two checks of the keyword list. The
  supplier's `is_new`, `is_up`, `is_down` and `is_lost` (kept for ever in `seoWebsiteMetrics.metricsJson`,
  `keywordsNew` and the rest, shown only in VI14.2) count changes since the supplier's own previous update of its
  database, so the two differ by design. The answer's own per-search move
  (`items[].ranked_serp_element.serp_item.rank_changes`) is parsed (`movementDfs`) but no table keeps it. The saved
  supplier answer (`seoPullAnswers`, by its request in `seoDataPulls`) is kept only 7 days
  (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run
  within 7 days of the collection that bought it. After that, what's left is the request row and the
  `seoWebsiteMetrics` totals. A move needs both checks' answers, and the check before is usually older than 7 days. To
  check one move, compare `siteKeywordRanks.previousPosition` and `previousDay` with the keyword's points in
  `keywordPositionMonths`, then search it on Google from the website's place.
- **The eye:** the box speaks in Wins and losses' words (`SiteSees screen="googleMoves"`, `seen` from `listMoves`); the
  eye's key is `visibility.keywordsNewLost`; own findings `newLostFindings` in
  `convex/utils/sees/own/visibilityLinks.ts`; data `eyeData/visibilityKeywords.ts:newLostSees`; period test
  `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts`.

### VI15. Visibility → Organic search → Site structure

- **Address:** `/app/sites/[siteId]/keywords/structure` · **Opened from:** the menu.
- **Dates:** not in `DATED_SEGMENTS`: no Dates menu. The newest check only.
- **Reads:** `convex/siteKeywords.ts:listSections` (`siteId`) → `siteSections` (`by_site_keywords`, most searches first,
  up to `siteKeywords.ts:MAX_SECTIONS = 300`, read one more to know there are more). The folders are written by the
  site rebuild (`siteSummaries.ts:writeSections`) from the pages (`sitePageRanks`), which come from the current
  searches in `siteKeywordRanks`. Also `convex/sites.ts:getMySite` for `coverage`.
- **Controls:**
  - "Size the boxes by" (`SiteViewSwitch`): Visits, Searches, Pages. Kept in the address as `size`, Visits to start.
    Changes each box's size, its caption and the map's title and hint. The table doesn't change. This is the switch
    AGENTS.md names as waiting on Anthony's word.
  - Search box "Find a folder…": word starts of the folder name ("Top of the site" for "/").
  - Download CSV (`ListDownload`): every folder in the table's order, search applied, with Last checked.
  - Rows choice: 25, 50, 75, 100.
- **Automated tests:** `[siteId]/siteKeywordDesigns.test.tsx`, `[siteId]/siteCompleteness.test.tsx`; backend
  `convex/siteListCopies.test.ts` (rebuild), `convex/sites.test.ts` (unconfirmed which cover sections).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI15.1 | Header line | "{folders} folders · {pages} pages · {searches} searches · {visits} visits a month", or "of the {N} searches held" when held in part. Sums of every folder read (up to 300) | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.url, counted as distinct pages; items[].keyword_data.keyword, counted for rows with a URL; items[].ranked_serp_element.serp_item.etv, summed | Fetched: as VI6.4 · Saved: sitePageRanks via siteSummaries.ts:writePages, siteSections via siteSummaries.ts:writeSections, both from siteSummaries.ts:rebuildSiteNow · Read: siteKeywords.ts:readListSections · Worked out: sums of siteSections.pages, .keywords, .traffic over the folders | VI10, VI6.4 |
| VI15.2 | Held lines | `HeldLine`, then "Between them, these folders have {x}% of the site's searches and {y}% of its visits…". Only when held in part and the total is known. Visits are of the larger of the held sum and the supplier's estimate | As VI6.1 for searches. Visits: Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.etv | Fetched: as VI6.1 · Saved: siteDaySummaries.rankedKeywordsTotal, .estimatedTraffic via siteDayFigures.ts:syncDayFigures · Read: sites.ts:getMySite → siteFigures.ts:coverageOf · Worked out: held sum ÷ total, as a percentage | VI6.1 |
| VI15.3 | Map: Folders by {measure} | A box a folder sized by the measure, its caption the figure and its share; colour stronger the more of its searches are in the top 3 (full at 40%, `STRONG_TOP3_SHARE = 0.4`). Hover: visits a month, searches, pages and % of its searches in the top 3. Each box's figures are its table row's | As VI15.5, per folder. The colour is Hakken's own: Source: none, Hakken's own · Check: Top 3 ÷ Searches ÷ 0.4 on three folders | Fetched: as VI6.4 · Saved: siteSections · Read: siteKeywords.ts:readListSections · Worked out: shares of the supplier's total when held in part, else of the sum | VI15.5 |
| VI15.4 | Column: Folder | The first folder of the address, "Top of the site" for "/". A link that opens VI10 narrowed to it | Source: none, Hakken's own · Check: the first folder of three of the folder's pages' URLs, by hand | Fetched: as VI6.4 · Saved: siteSections.section via utils/siteShapes.ts:sectionOf · Read: siteKeywords.ts:readListSections · Worked out: the URL path's first folder | VI10 |
| VI15.5 | Columns: Pages, Searches, Top 3, Visits | Pages ranking in it, searches they rank for, those at place 3 or better and estimated visits a month (an estimate). Each equals VI10 filtered to the folder: count its rows, sum Keywords and Traffic | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].ranked_serp_element.serp_item.url, counted per folder (Pages); items[].keyword_data.keyword, counted per folder (Searches); items[].ranked_serp_element.serp_item.rank_group of 3 or better, counted (Top 3); items[].ranked_serp_element.serp_item.etv, summed (Visits) | Fetched: as VI6.4 · Saved: siteSections.pages, .keywords, .top3, .traffic via siteSummaries.ts:writeSections · Read: siteKeywords.ts:readListSections · Worked out: per folder, pages counted, their searches summed, places of 3 or better counted, visits summed | VI10, VI11 |
| VI15.6 | Column: Share | One bar, the folder's share of the visits (teal), with its %, so every row is one line (17 December 2026). A hover shows the searches and visits shares | Source: none, Hakken's own · Check: the folder's Searches and Visits over the site's totals (VI15.2), worked by hand on three folders | Fetched: as VI6.4 · Saved: siteSections · Read: siteKeywords.ts:readListSections; sites.ts:getMySite (`coverage`) · Worked out: `keywords ÷ siteTotals.keywords`, `traffic ÷ siteTotals.traffic` | none |

- **Table:** columns Folder, Pages, Searches, Top 3, Visits, Share. Opens on Visits, most first; every heading sorts (Share
  sorts by visits), blanks last. `useSitePager`; past 300 folders the footer says the list is longer (`cut`). A row
  opens VI10 narrowed to the folder.
- **Links:** a folder (row, name or map box) opens VI10 (`/keywords/pages?section=<folder>`) with the way back.
- **States:** "No folders yet." · "No folder matches that." · loading · held in part (VI15.2) · more than 300 folders.
- **Against the source:** folders are Hakken's own grouping of the Labs keyword list (VI6), so the truth is that list's
  saved answer (`domain_ranked_keywords_list`), counted and summed by folder by hand. The saved supplier answer
  (`seoPullAnswers`, by its request in `seoDataPulls`) is kept only 7 days
  (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and is slimmed (`dataForSeoSlim.ts`), so check 1 can only be run
  within 7 days of the collection that bought it. After that, what's left is the request row and the
  `seoWebsiteMetrics` totals. Visits are summed `etv` estimates.
- **The eye:** `visibility.keywordsStructure`; findings `structureFindings` in
  `convex/utils/sees/own/visibilityLinks.ts`; data `structureSees` in `convex/utils/sees/eyeData/visibilityKeywords.ts`;
  test `convex/utils/sees/visibilityLinksKeywordsPeriods.test.ts` (dated: false).

### Local and Reviews: shared notes

None of these screens follows the Dates menu. Local and Reviews aren't in `DATED_SEGMENTS`, so each shows the newest
check held and 12-month charts that end on the current month (`siteReviews.ts:monthsEnding`, `localMonths.ts`). Every
12-month chart here is `YearChart` with `businesses` (`src/app/(dashboard)/app/sites/_components/YearChart.tsx`). Its
Compare menu offers your figures or "Businesses" (the competitors tracked), and a year back only where the screen passes
`years` (VI23 alone). A month with no check is left empty, never drawn as 0, unless the block says otherwise. Ranks are
drawn `reversed`, place 1 at the top. Tables use `useSiteSortedList`, `useSitePager` (25, 50, 75 or 100 rows, opening
at 25) and a search box inside the table's box.

How Local is set up. An office is a Google Business Profile linked as OWN in `holdListings`. A competitor is a profile
linked as RIVAL, set beside one office (`againstListingId`) or every office. Both are chosen on VI21. The Collector buys
Local data for each website by `localPlanning.ts:localSteps`: each office's and competitor's profile and posts once a
week at most (`PROFILE_REFRESH_DAYS = 7`), each office's market once a month (`MARKET_REFRESH_DAYS = 30`) and each
office search from the office's map point. Reviews are bought by `reviewPlanning.ts:reviewSteps`. Opening a screen in
this block buys nothing. Answers are filed by `seoCollectionParse.ts`, which hands Local answers to
`localFiling.ts:fileLocalPull` and review answers to `localReviews.ts:fileReviewPull`.

One trap runs through every Local figure. `localListings.ts:upsertListing` writes a business's rating, review count and
photos onto `listings` from **any** answer that names it: a profile read, a map check or a market list. So
`listings.rating` is the newest of those, not always the profile read. `listingWeeks` is written only by a profile read
(`localFiling.ts:fileProfile` → `localListings.ts:writeListingWeek`). A review answer also overwrites `listings.reviews`
with its `reviews_count` (`localReviews.ts:fileReviews`).

Against the source, for every Local and Reviews figure. Each saved row carries a `pullId` (or its listing's last
reading does) to `seoDataPulls`, which keeps the request, its `operationId` and what was sent (`taskArgsJson`) for
ever. The supplier's answer sits in `seoPullAnswers` for 7 days only (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS =
7`), slimmed first (`dataForSeoSlim.ts`), and can be read only through the internal query `seoPullAnswers.ts:rowAnswer`.
So check 1 can only run within 7 days of the collection that bought it. After that, what's left is the request row in
`seoDataPulls`; `seoWebsiteMetrics` holds no Local or Reviews totals. Then hold the figure against Google itself: the
profile on Google Maps (`https://www.google.com/maps?cid=<key>`, `localListings.ts:listingAddress`) and the search typed
into Google Maps. Expect small differences: Google Maps answers from where the searcher stands, and Hakken asks from one
map point per office at zoom 14 (`dataForSeoLocalOperations.ts:MAP_ZOOM = "14z"`); the day checked differs; a signed-in
searcher sees a personalised map; counts of reviews and photos move daily.

### VI16. Visibility → Local → Google Business Profile

- **Address:** `/app/sites/[siteId]/local`, with `?office=<listingId>`, `?show=profile|also` and the table's search in
  the address. **Opened from:** the Local menu; a Google row on VI21.1; a row on VI22.2; the back links on VI21; "You"
  rows on VI18 and VI19.
- **Reads:** `convex/siteLocalProfile.ts:businessProfile` ({siteId, officeId?}) → `companyWebsites`, `holdListings`,
  `listings`, `listingWeeks`, `mapChecks`, `siteKeywordRanks`, `holdSearches` (through `localReads.ts:localSetup` and
  `localPlanning.ts:mapSearchesByOffice`). `siteLocalProfile.ts:profileMonths` ({siteId, officeId?}) → `listingWeeks`,
  `mapChecks` (`localMonths.ts:profileMonths`, `mapMonths`).
- **Controls:** Office Select (`OfficeSwitch`, hidden with fewer than two offices; its last choice, "Every office side
  by side", opens VI22). Show Select: "Your profile" or "People also look at". Search box in the table. Chart's Compare
  (your figures or Businesses) and Show (Average rating, Photos, Local pack). "Open on Google" opens the profile. A
  Citations link opens VI21.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/local/localLook.test.tsx` ("Google Business Profile");
  `convex/localFiling.test.ts`, `convex/localLoad.test.ts`, `convex/localDemoSeed.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI16.1 | Average rating box | The office's Google rating. Under it "Your competitors average X", the mean of the competitors set beside this office, or "No competitors tracked yet" | Source: saved supplier answer · Record: google_business_profile · Field: items[].rating.value (the item of type google_business_info) ; Source: Google Maps · Report: the office's Business Profile · Filters: none · Dates: fixed, the day of the read · Figure: star rating | Fetched: localPlanning.ts:localSteps, google_business_profile with businessProfileParams (keyword cid:<place number>) · Saved: listings.rating (also overwritten by map checks and market lists), listingWeeks.rating ×10 by Monday · Read: siteLocalProfile.ts:readBusinessProfile · Worked out: competitors' figure = localReads.ts:averageOf over the RIVAL listings' rating | VI22.2, VI23.1, VI26.2 |
| VI16.2 | Reviews box | Google's review count. Under it the reviews gained "in the last 30 days" | Source: saved supplier answer · Record: google_business_profile · Field: items[].rating.votes_count ; Source: Google Maps · Report: the office's Business Profile · Filters: none · Dates: fixed, the day of the read · Figure: number of reviews | Fetched: as VI16.1 · Saved: listings.reviews (also from google_reviews' reviews_count), listingWeeks.reviews · Read: siteLocalProfile.ts:readBusinessProfile · Worked out: reviewsGained = the newest weekly reading's count minus the newest reading at least 30 days older; readings come monthly, so it can span about 60 days | VI22.1, VI22.2, VI26.1, VI26.6 |
| VI16.3 | Local pack box | "{inBox} of {of}": the office's searches where its profile is in Google's top 3 on the map | Source: saved supplier answer · Record: google_maps_check · Field: items[].rank_group where items[].cid is the office's place number, counted where 3 or less ; Source: Google Maps · Report: a search for each of the office's searches · Filters: map centred on the office's point at zoom 14 · Dates: fixed, the day of the check · Figure: whether the office is in the first three places | Fetched: localPlanning.ts:localSteps, google_maps_check with mapCheckParams (keyword, location_coordinate point,14z, depth localMapDepth) · Saved: mapChecks.listingIds in the answer's order (localFiling.ts:fileMapCheck) · Read: localReads.ts:officeChecks · Worked out: place = index in listingIds + 1, not the supplier's rank_group; count of searches with place 1 to 3 (localReads.ts:MAP_BOX = 3); "of" counts only searches with a check | VI17.6, VI22.1, VI22.2 |
| VI16.4 | Photos box | The profile's photo count. Under it the competitors' average, rounded | Source: saved supplier answer · Record: google_business_profile · Field: items[].total_photos ; Source: Google Maps · Report: the office's Business Profile · Filters: none · Dates: fixed, the day of the read · Figure: photos | Fetched: as VI16.1 · Saved: listings.photos, listingWeeks.photos · Read: siteLocalProfile.ts:readBusinessProfile · Worked out: competitors' average of RIVAL listings' photos, rounded | VI22.2 |
| VI16.5 | 12-month chart | A point a month: Average rating, Photos, Local pack. Businesses draws each tracked competitor. A checked month where you're absent is 0; an unchecked month is empty | As VI16.1, VI16.3 and VI16.4, for each month's last reading | Fetched: as VI16.1 and VI16.3 · Saved: listingWeeks, mapChecks · Read: siteLocalProfile.ts:profileLines → localMonths.ts:profileMonths, mapMonths · Worked out: rating and photos from the last weekly reading in each month; Local pack from the last check in each month | VI17.1 |
| VI16.6 | Details table (Your profile) | Eleven details, Claimed by you to Replies to reviews: what Google shows and a Check. The table has no sortable heading | Source: saved supplier answer · Record: google_business_profile · Field: items[].is_claimed, category, additional_categories, description, address, phone, domain, work_time.work_hours.timetable, book_online_url, services[].title and price, total_photos ; Source: Google Maps · Report: the office's Business Profile · Filters: none · Dates: fixed, today · Figure: each detail as the profile shows it ; Source: none, Hakken's own · Check: the Check column, worked by hand on three rows (Category against the top 3's main category; Booking link "None" when any business people also look at has one; Photos "Fewer than rivals" below the competitors' average; Replies "Good" at 8 in 10 answered) | Fetched: as VI16.1 · Saved: listings.claimed, category, phone, address, websiteHost; listings.profile (description cut to 750 letters, up to 40 services) · Read: siteLocalProfile.ts:profileDetails · Worked out: verdicts with ANSWERED_ENOUGH = 0.8 and SERVICES_NAMED = 6; Replies from listings.reviewsAnswered over reviewsHeld | VI22.2 |
| VI16.7 | People also look at table | Business, Rating, Reviews, Photos, Local pack. Opens on Local pack, most first; every heading sorts. The office's own row is left out | Source: saved supplier answer · Record: google_business_profile · Field: items[].people_also_search[].cid, title, rating.value, rating.votes_count (up to 10) ; Source: Google Maps · Report: the office's Business Profile, "People also search for" · Filters: none · Dates: fixed, today · Figure: the businesses listed | Fetched: as VI16.1 · Saved: listings.profile.alsoSearched · Read: siteLocalProfile.ts:readBusinessProfile, each looked up in listings.by_source_key · Worked out: Photos and Local pack from each business's listings row and this office's newest mapChecks | VI19.4, VI19.5, VI20.2 |

- **Links:** a business in VI16.7 opens VI20 when it has a record. One without a record gets a link to `#`
  (`local/page.tsx:174`). The Reviews box opens VI23 for this office. The Local pack box opens VI17 for this office.
- **States:** loading; no office (`LocalSetupNotice` "noOffice"); Local off ("off"); not checked yet ("notChecked");
  details "Read on the next check" before the profile is read; no competitors tracked.
- **Against the source:** `google_business_profile` (my_business_info, live, $0.0054 a profile) and
  `google_maps_check` (one search from one map point, 20 deep, $0.002). The saved answer is kept 7 days and slimmed (see
  the shared notes), so check 1 only works within a week of the read. After that, compare with the profile through
  "Open on Google": rating, review count, photos, hours and category, on the same day.
- **The eye:** `visibility.localProfile` (`convex/utils/sees/screenEntries/visibility.ts:283`). Own findings
  `own/visibilityLocal.ts:VISIBILITY_LOCAL_OWN`; data `eyeData/visibilityLocal.ts:profileSees`. Period test
  `convex/utils/sees/visibilityRestPeriods.test.ts:81` (headline line 100). The entry still tells the eye the Show menu
  holds "the fixes written for it" (line 289); that view was taken off.

### VI17. Visibility → Local → Local rankings

- **Address:** `/app/sites/[siteId]/local/maps`, with `?office=`, `?pack=`, `?moved=` and search. **Opened from:** the
  Local menu; VI16.3.
- **Reads:** `convex/siteLocalMaps.ts:mapRankings` ({siteId, officeId?}) → `holdListings`, `listings`, `mapChecks`
  (newest two per search), `siteKeywordRanks`, `holdSearches`. `siteLocalMaps.ts:rankingMonths` ({siteId, officeId?}) →
  `mapChecks` by month (`localMonths.ts:mapMonths`).
- **Controls:** Office Select. Chart Compare and Show (Local pack, Average local rank). Table search; TickSelect Local
  pack (in, below, off, not checked yet); TickSelect Moved (up, down, same). No figure boxes.
- **Automated tests:** `localLook.test.tsx` ("Local rankings"); `convex/localFiling.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI17.1 | 12-month chart | Local pack count and average local rank a month. Rank reversed. Businesses adds tracked competitors. An unchecked month is empty | As VI16.3, for each month's last check; average rank is Hakken's own (Source: none, Hakken's own · Check: average the places shown in one month's checks by hand, to 0.1) | Fetched: as VI16.3 · Saved: mapChecks · Read: siteLocalMaps.ts:readRankingMonths, officeLines → localMonths.ts:mapMonths · Worked out: last check in each month; average over searches where you're among those read | VI16.5 |
| VI17.2 | Search column | The office's searches: tracked searches routed by town, then the most-searched keywords whose Google page shows a map pack | Source: none, Hakken's own · Check: for three searches, find each in the company's tracked searches or in the website's keywords with a local_pack feature, and check a search naming a town sits only under that town's office | Fetched: none (the list picks searches already held) · Saved: holdSearches; siteKeywordRanks.serpFeatures · Read: localPlanning.ts:mapSearchesByOffice · Worked out: up to localRankingSearches an office (fallback 20; 10, 20 or 40), reading at most KEYWORDS_READ_FOR_MAPS = 2000 keywords, not LOST | VI22.3 |
| VI17.3 | Monthly searches | Google's monthly volume for the search | As VI6, for the keyword's search volume (Record: domain_ranked_keywords · Field: items[].keyword_data.keyword_info.search_volume); a tracked search not among the website's keywords comes from searchVolumes | Fetched: the Keywords collection · Saved: siteKeywordRanks.volume, else searchVolumes · Read: localReads.ts:searchVolumesOf · Worked out: none | VI6, VI18, VI22.3 |
| VI17.4 | Local rank | Your place on the map for that search from the office point. "–" when not checked; 0 means not among the first localMapDepth (fallback 20) | As VI16.3, for the office's place: Field: items[].rank_group where items[].cid is the office's place number ; Source: Google Maps · Report: a search for the search's words · Filters: map centred on the office's point at zoom 14 · Dates: fixed, the day of the check · Figure: the office's place in the list | Fetched: as VI16.3 · Saved: mapChecks.listingIds · Read: siteLocalMaps.ts:readMapRankings · Worked out: index in listingIds + 1 | VI18.1, VI22.3 |
| VI17.5 | Change | Places moved since the check before. The hint names the calendar month before the check, but the move is against the previous check whatever its date | Source: none, Hakken's own · Check: on three rows, subtract the newest place from the place in the previous mapChecks row for the same point and keyword | Fetched: as VI16.3 · Saved: mapChecks (newest two) · Read: siteLocalMaps.ts:readMapRankings · Worked out: previous place minus newest, only when both are above 0 | VI18.1 |
| VI17.6 | Local pack | In pack, Below pack, Off map or Not checked, the whole words on hover | Source: none, Hakken's own · Check: on three rows, In when VI17.4 is 1 to 3, off when it's 0 | Fetched: as VI16.3 · Saved: mapChecks · Read: siteLocalMaps.ts:readMapRankings · Worked out: from VI17.4 and MAP_BOX = 3 | VI16.3, VI18 |
| VI17.7 | Google position | Your website's place in Google's normal results. In the download only since 17 December 2026 (Seven tables made lean) | As VI6, for the keyword's position ; Source: a Google search · Search: the search's words · Country: the website's country · Figure: position of the website's page | Fetched: the Keywords collection · Saved: siteKeywordRanks.position · Read: siteLocalMaps.ts:readMapRankings · Worked out: blank when LOST | VI6, VI7, VI18.2 |

- Default sort Monthly searches, most first; every heading sorts. A row opens VI18 with `keyword` and `office`.
- **States:** loading; no office ("noOffice"); a search not yet checked shows dashes and "not checked yet".
- **Against the source:** `google_maps_check` (maps SERP, live, $0.002 an office a search a month). The answer is kept
  7 days and slimmed, so check 1 only works within a week of the check. After that, search Google Maps for the keyword
  from the office's town and compare the first three places.
- **The eye:** `visibility.localMaps` (`screenEntries/visibility.ts:293`); `eyeData/visibilityLocal.ts:mapsSees`;
  `visibilityRestPeriods.test.ts:82` (headline line 101).

### VI18. Local rankings → a local search

- **Address:** `/app/sites/[siteId]/local/maps/search?keyword=…&office=…`. **Opened from:** a VI17 row; a VI22.3 row
  (no `office`, so the first office is used); VI20.5's Local rankings view (no `office`).
- **Reads:** `convex/siteLocalMaps.ts:mapSearch` ({siteId, keyword, officeId?}) → `mapChecks` (newest and the one
  before), `listings`, `holdListings`, `siteKeywordRanks`.
- **Controls:** chart Compare and Show; TickSelect Show (tracked competitors, other businesses); table search.
- **Automated tests:** `localLook.test.tsx` ("A search's own page").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI18.1 | Local rank box | Your place, its change since the check before (or "first check"), or "not in first N" with N = localMapDepth | As VI17.4 ; As VI17.5, for the change | Fetched: as VI16.3 · Saved: mapChecks · Read: siteLocalMaps.ts:readMapSearch · Worked out: index + 1; change = place before minus place now | VI17.4, VI17.5 |
| VI18.2 | Google position box | Your website's place in normal Google results | As VI17.7 | Fetched: the Keywords collection · Saved: siteKeywordRanks.position · Read: siteLocalMaps.ts:readMapSearch · Worked out: blank when LOST | VI17.7 |
| VI18.3 | Rating and Reviews boxes | Yours beside the local pack's average | Source: saved supplier answer · Record: google_maps_check · Field: items[].rating.value and items[].rating.votes_count for the first three items, averaged ; Source: Google Maps · Report: a search for the keyword · Filters: map centred on the office's point at zoom 14 · Dates: fixed, the day of the check · Figure: star rating and reviews of the first three | Fetched: as VI16.3 · Saved: listings.rating, listings.reviews (newest of any read, not the check's own figures) · Read: siteLocalMaps.ts:readMapSearch · Worked out: mean of places 1 to 3 | VI16.1, VI16.2 |
| VI18.4 | 12-month chart | Your rank a month, reversed. Businesses adds the pack's top 3 and the tracked competitors. Show (17 December 2026): Local rank, Rating or Reviews. Rating and Reviews are read only once picked (`mapSearchProfileMonths`): each month's last weekly profile reading, and the month a business was last seen takes its listing's own figures, as VI18.5 shows them. A business never read whole has only that month | As VI17.4, for each month's last check and each business | Fetched: as VI16.3 · Saved: mapChecks · Read: siteLocalMaps.ts:readMapSearch → localMonths.ts:searchRankMonths · Worked out: last check in each month | VI17.1 |
| VI18.5 | Table | Business, Local rank, Change, Rating, Reviews. Opens on Local rank, 1 first | Source: saved supplier answer · Record: google_maps_check · Field: items[] of type maps_search in order, with cid, title, rating.value, rating.votes_count, local_justifications[0].text ; Source: Google Maps · Report: a search for the keyword · Filters: map centred on the office's point at zoom 14 · Dates: fixed, the day of the check · Figure: the list of places | Fetched: as VI16.3 · Saved: mapChecks.listingIds, reasons, reasonOf; listings · Read: siteLocalMaps.ts:readMapSearch · Worked out: place = index + 1; change against the check before | VI16.7, VI19.2, VI20.5 |

- **Links:** a business row opens VI20; your row opens VI16.
- **States:** loading; a `null` answer shows the "not checked" Notice.
- **Against the source:** the request named by `mapChecks.pullId`. The answer is kept 7 days and slimmed, so check 1
  only works within a week of the check. After that, search Google Maps for the keyword from the office's town.
- **The eye:** `visibility.localMapSearch` (`screenEntries/visibility.ts:312`); `mapSearchSees`;
  `visibilityRestPeriods.test.ts:84` (headline line 103).

### VI19. Visibility → Local → Local competitors

- **Address:** `/app/sites/[siteId]/local/market`, with `?office=`, `?show=`, `?category=` and search. `local/activity`
  forwards here. **Opened from:** the Local menu.
- **Reads:** `convex/siteLocalMarket.ts:localMarket` ({siteId, officeId?}) → `localMarketParts` (the office's first
  category, its point, `localMarketKm`), `listings`, `mapChecks`. `siteLocalMarket.ts:competitorMonths` →
  `listingActivityParts`, `listingWeeks`.
- **Controls:** Office Select; Citations link (opens VI21); chart Compare and Show (Posts, Changes); TickSelect Show
  (tracked, other); TickSelect Category (a row with no category always shows); search.
- **Automated tests:** `localLook.test.tsx` ("Local competitors").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI19.1 | 12-month chart | Posts and profile changes a month per business. Posts are 0 in months before the newest posts kept | Source: saved supplier answer · Record: google_business_posts · Field: items[].timestamp, counted by month ; Source: Google Maps · Report: the business's profile, Updates · Filters: none · Dates: the last 12 months · Figure: posts ; Source: none, Hakken's own · Check: for changes, compare two weekly readings of rating and photos by hand | Fetched: localPlanning.ts:localSteps, google_business_posts with businessPostsParams (newest ten) · Saved: listingActivityParts (newest ACTIVITY_KEPT = 100 lines, via localFiling.ts:filePosts and fileProfile's profile changes), listingWeeks · Read: siteLocalMarket.ts:activityLines, weekLines → localMonths.ts:activityMonths · Worked out: a change counts a rating move or photos added between weekly readings; QUESTION lines skipped | VI20.4, VI20.5 |
| VI19.2 | Table rows | Businesses of the office's kind within localMarketKm (fallback 10 km). Your office is added on top when the list lacks it, so rows can be the total plus one | Source: saved supplier answer · Record: local_market · Field: items[].cid and title; total_count for the "of" figure ; Source: Google Maps · Report: a search for the office's main category · Filters: near the office's point · Dates: fixed, today · Figure: the businesses listed | Fetched: localPlanning.ts:localSteps, local_market with localMarketParams (categories [first category], location_coordinate point,km, limit localMarketBusinesses, fallback 100) · Saved: localMarketParts.listingIds, sorted nearest first (up to MARKET_KEPT = 250), total (at least the rows kept) via localFiling.ts:fileMarket · Read: siteLocalMarket.ts:readLocalMarket · Worked out: your row added when missing | VI16.7 |
| VI19.3 | Distance | Kilometres from the office point | Source: saved supplier answer · Record: local_market · Field: items[].latitude and longitude, set against the point asked ; Source: Google Maps · Report: directions from the office · Filters: as the crow flies · Dates: fixed · Figure: distance | Fetched: as VI19.2 · Saved: localMarketParts.metres · Read: siteLocalMarket.ts:readLocalMarket · Worked out: localParse.ts:metresBetween, in metres, shown as km | none |
| VI19.4 | Rating and Reviews | Google's figures | Source: saved supplier answer · Record: local_market · Field: items[].rating.value and rating.votes_count ; Source: Google Maps · Report: the business's profile · Filters: none · Dates: fixed, today · Figure: star rating and reviews | Fetched: as VI19.2 · Saved: listings.rating, listings.reviews (newest of any read) · Read: siteLocalMarket.ts:readLocalMarket · Worked out: none | VI16.7, VI20.1, VI20.2, VI26.6 |
| VI19.5 | Local pack | How many of this office's searches show the business in the top 3. 0 shows as "–" | As VI16.3, for this business's place number | Fetched: as VI16.3 · Saved: mapChecks · Read: siteLocalMarket.ts:readLocalMarket · Worked out: count of the office's newest checks with the business at place 1 to 3 | VI16.7, VI20.2 |

- Default sort Reviews, most first; every heading sorts. A row opens VI20; your row opens VI16.
- **States:** loading; no office; not checked yet (`total` null).
- **Against the source:** `local_market` (business listings search, live, about $0.012 a request plus $0.0004 a
  business, again after `MARKET_REFRESH_DAYS = 30`). The answer is kept 7 days and slimmed, so check 1 only works within
  a week of the purchase. After that, search Google Maps for the category near the office.
- **The eye:** `visibility.localMarket` (`screenEntries/visibility.ts:322`); `nearbySees`;
  `visibilityRestPeriods.test.ts:85` (headline line 104).

### VI20. Local competitors → a business

- **Address:** `/app/sites/[siteId]/local/market/business?business=listing:<id>` or `?business=<host>`, `?show=`.
  **Opened from:** VI16.7, VI18.5, VI19, VI21.2 and VI26.6.
- **Reads:** `convex/siteBusinessDetail.ts:businessDetail` ({siteId, business}) → `listings`, `listingWeeks`,
  `listingReviewParts`, `listingActivityParts`, `mapChecks`, `localMarketParts`, Brand radar readings, ChatGPT app
  answers, web mentions (only for a tracked website). By host it searches tracked competitors, the first office's market
  and map checks only (`findBusiness`).
- **Controls:** Track (`PagePrimaryAction`, shown when not tracked) → `siteLocalListings.ts:linkListing` role RIVAL;
  visit links; bar chart Show Select (Reviews, Average rating, New reviews); Show Select for the table (Reviews, Posts and
  changes, Local rankings, AI visibility, Brand mentions; opens on the first with rows).
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/detailLook.test.tsx`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI20.1 | Boxes (tracked) | Rating, Reviews, New reviews (12 months), Review responses %, each with "Yours: …". Yours is always the first office, whatever office was open | As VI16.1 and VI16.2, for this business ; As VI26.3 and VI26.4, for this business | Fetched: as VI16.1; google_reviews by reviewPlanning.ts:reviewSteps · Saved: listings, listingReviewParts · Read: siteBusinessDetail.ts:businessDetail → siteReviews.ts:reviewFiguresOf · Worked out: new = held reviews in 12 months; responses = replied over held | VI26.6, VI19.4 |
| VI20.2 | Boxes (not tracked) | Rating, Reviews, Local pack "x of y" over the first office's searches | As VI19.4 ; As VI16.3, for this business's place number | Fetched: as VI19.2 and VI16.3 · Saved: listings, mapChecks · Read: siteBusinessDetail.ts:businessDetail · Worked out: count of the first office's newest checks with it at place 1 to 3 | VI19.4, VI19.5 |
| VI20.3 | Bar chart | It, you and each competitor, it highlighted. Show: Reviews, Average rating or New reviews | As VI20.1, for each business | Fetched: as VI20.1 · Saved: listings, listingReviewParts · Read: siteBusinessDetail.ts:businessDetail · Worked out: as VI20.1 | VI26.6 |
| VI20.4 | 12-month chart | Tracked: posts, reviews, new reviews, rating, photos. Not tracked: local pack, average rank. Shown only with more than one line | As VI19.1, VI16.1, VI16.4 and VI23.5, for this business ; As VI17.1 when not tracked | Fetched: as above · Saved: listingActivityParts, listingWeeks, listingReviewParts, mapChecks · Read: siteBusinessDetail.ts:businessLines · Worked out: non-tracked businesses get null posts, reviews, rating and photos | VI19.1, VI26.5 |
| VI20.5 | Table views | Reviews (Date, Stars, Reply; no search; rows don't open), Posts and changes, Local rankings (Search, Monthly searches, It, You), AI visibility, Brand mentions | Source: saved supplier answer · Record: google_reviews · Field: items[].timestamp, rating.value, owner_timestamp, owner_answer, responses[].timestamp ; As VI19.1 for posts ; As VI17.4 for the map ; the AI and Brand mentions views are as their own Visibility screens | Fetched: google_reviews with googleReviewsParams (cid, sort_by newest, depth localRivalReviews, fallback 50) · Saved: listingReviewParts (no words or names for a competitor) via localReviews.ts:fileReviews · Read: siteBusinessDetail.ts:businessDetail · Worked out: reply day from owner_timestamp, never before the review | VI18.5, VI39 |

- **Links:** Local rankings rows open VI18 without `office`. AI rows open the question's page (VI39 for an answer).
  Brand mentions rows open the page in a new tab. Posts rows open the Google profile.
- **States:** loading; business not found; not tracked ("Read only for the competitor websites you track" on the AI
  and Brand mentions views; "Track it as a competitor" on Reviews); nothing on the map for your searches.
- **Against the source:** Track buys `google_business_profile` ($0.0054) when the profile wasn't read this week and Local
  is on. Reviews come from `google_reviews` ($0.00075 per ten). Each answer is kept 7 days and slimmed, so check 1 only
  works within a week of the purchase. After that, open the business on Google Maps.
- **The eye:** `visibility.business` (`screenEntries/visibility.ts:331`); `businessSees`;
  `visibilityRestPeriods.test.ts:86` (headline line 105) and 128.

### VI21. Visibility → Local → Citations

- **Address:** `/app/sites/[siteId]/local/listings`, `?show=offices|competitors|found`. Left the menu. **Opened from:**
  the Citations link on VI16 and VI19.
- **Reads:** `convex/siteLocalListings.ts:localListings` ({siteId}) → `holdListings` (`LINKS_READ = 200`), `listings`,
  `listingFinds` (newest 3). Writes: `findListing`, `linkListing`, `unlinkListing`.
- **Controls:** Find box ("Business name and town", 2 to 120 letters), Where to look Select (Google, Trustpilot,
  Tripadvisor), Find button; Show Select (Your offices, Competitors you track, Found on Google); search; This is us;
  Track as a competitor; a bin icon to take a profile off (no yes or no first).
- **Automated tests:** `localLook.test.tsx` ("Citations"); `convex/siteLocalListings.test.ts`,
  `convex/seoCitations.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI21.1 | Your offices | Office, Where, Reviews, Rating, Added. Opens on Office, A to Z | As VI16.1 and VI16.2, for each office's rating and reviews ; Source: none, Hakken's own · Check: Added is the day a person pressed This is us (holdListings.linkedAt) | Fetched: as VI16.1 · Saved: holdListings role OWN; listings · Read: siteLocalListings.ts:readLocalListings · Worked out: none | VI22.2, VI16 |
| VI21.2 | Competitors you track | Business, Office it's set beside, Reviews, Rating. Opens on Reviews. A Google profile and its pages elsewhere are joined by website | As VI19.4, for each competitor ; Source: none, Hakken's own · Check: on three rows, the office named is the one the link was set against | Fetched: as VI16.1 · Saved: holdListings role RIVAL, againstListingId; listings · Read: siteLocalListings.ts:readLocalListings · Worked out: rows joined by listings.websiteHost on the screen | VI26.6 |
| VI21.3 | Found on Google | Business, Category, Rating, Reviews and This is us or Track (or "Already yours", "Tracked") | Source: saved supplier answer · Record: google_maps_find (or trustpilot_find, tripadvisor_find) · Field: items[].cid, title, category, rating.value, rating.votes_count (Trustpilot: domain, reviews_count; Tripadvisor: url_path, reviews_count) ; Source: Google Maps · Report: a search for the typed name and town · Filters: United Kingdom · Dates: fixed, the day of the find · Figure: the businesses listed | Fetched: siteLocalListings.ts:findListing → buyNow, listingFindParams (keyword, United Kingdom, depth 20) · Saved: listingFinds rows via localFiling.ts:fileFound; listings · Read: siteLocalListings.ts:readLocalListings · Worked out: linkedAs from holdListings | none |

- **Limits:** `localOffices` (fallback 5) and `localRivalsPerOffice` (fallback 5) in `fanOutLimits.ts`.
- **Links:** a Google office row opens VI16 for that office; another site's row opens its page in a new tab. A
  competitor row opens VI20. Found rows don't open.
- **States:** not your own website (Notice); Local off; looking; nothing found; nothing looked up yet.
- **Buys:** Find buys one search at once (`buyNow`, starts the Collector "Find a listing"): `google_maps_find` about
  $0.002, or `trustpilot_find` / `tripadvisor_find` $0.00075. This is us and Track buy `google_business_profile`
  ($0.0054) when not read this week.
- **Against the source:** the find's answer is kept 7 days and slimmed, so check 1 only works within a week of Find.
  After that, search Google Maps for the same name and town.
- **The eye:** none, by design (page comment). A key would fall to `visibility.localListings`.

### VI22. Visibility → Local → offices (Every office side by side)

- **Address:** `/app/sites/[siteId]/local/offices`. **Opened from:** "Every office side by side" in VI16's Office Select.
- **Reads:** `siteLocalProfile.ts:everyOffice` ({siteId}) and `businessProfile` ({siteId}) for the Select.
- **Controls:** Office Select; two tables, each sortable, with no search.
- **Automated tests:** `localLook.test.tsx` ("Business profile, every office").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI22.1 | Boxes | Offices; Reviews summed, with gained in 30 days; In the local pack summed; To fix summed. Each box is the sum of VI22.2's rows | As VI16.2 and VI16.3, for each office, summed ; As VI16.6's Check, counted | Fetched: as VI16.1 and VI16.3 · Saved: listings, listingWeeks, mapChecks · Read: siteLocalProfile.ts:readEveryOffice · Worked out: sums on the screen; gained is blank when no office has two readings | VI16.2, VI16.3 |
| VI22.2 | Your offices table | Office, Rating, Reviews, Local pack, Profile check. Answered and Photos are in the download only since 17 December 2026 (Seven tables made lean) | As VI16.1, VI16.2, VI16.3 and VI16.4, for each office ; Source: none, Hakken's own · Check: Answered and Profile check, worked as VI16.6 on three offices | Fetched: as VI16.1 · Saved: listings, listingWeeks, mapChecks · Read: siteLocalProfile.ts:readEveryOffice · Worked out: Answered = reviewsAnswered over reviewsHeld; Profile check = details to fix from profileDetails | VI16.1, VI16.2, VI16.3, VI16.4, VI21.1 |
| VI22.3 | Searches table | Search, Volume, Best rank (the best place any office has), Best from (that office), Local pack ("{count} of {of}" offices in the top 3, of those it's checked from) and Top of the map, lean since 17 December 2026. "Off map" when checked but on no map, a dash when not checked. A row opens VI18 for the search from its best office. The download keeps each office's place | As VI17.4, for each office ; As VI17.3 for Volume ; As VI18.5 for Top of the map, the first businesses named | Fetched: as VI16.3 · Saved: mapChecks · Read: siteLocalProfile.ts:readEveryOffice · Worked out: index + 1 per office's newest check | VI17.2, VI17.3, VI17.4 |

- **Tables:** both open sorted (offices by Office A to Z, searches by Volume, most first) with every heading sortable,
  and neither has a search box or filters. Two tables on one page, and the offices table has seven columns: it is on the
  frozen list (`scripts/table-columns-allowlist.json:22`). The searches table grows a column an office, up to 13 with
  ten offices; past three offices it breaks the table rule, and its Top of the map cell isn't cut to one line.
- **Links:** an office row opens VI16. A search row opens VI18 without `office`.
- **States:** loading; no office linked ("noOffice" notice, "No office linked yet."); no searches checked.
- **Against the source:** as VI16 and VI17, office by office, with the same 7-day limit on the saved answer. A search
  that names a town is checked only from that town's office, so its other columns show a dash, not a miss.
- **The eye:** `visibility.localOffices` (`screenEntries/visibility.ts:302`); `eyeData/visibilityLocal.ts:officesSees`;
  `visibilityRestPeriods.test.ts:83` (headline line 102).

### VI23. Visibility → Reviews → Reviews

- **Address:** `/app/sites/[siteId]/reviews`, with `?office=`, `?stars=`, `?reply=`, `?topic=`, `?site=` and the
  search in the address. **Opened from:** the Reviews menu; VI16.2's box (with `office`); a topic row on VI25.6 (with
  `topic` ticked).
- **Reads:** `convex/siteReviews.ts:yourReviews` ({siteId, officeId?}) → `holdListings` (OWN), `listings`,
  `listingReviewParts` (1,000 reviews a record, `localReviews.ts:REVIEW_PART_ROWS = 1_000`, at most
  `REVIEW_PARTS_READ = 12` records a listing). `siteReviews.ts:competitorReviewMonths` ({siteId, officeId?}) → the
  tracked competitors' `listings` and `listingReviewParts`, read on its own so Reviews stays in budget.
- **Controls:** Office Select, opening on "Every office". Chart Compare (your figures, Businesses, a year back) and
  Show (New reviews, Reviews). TickSelects inside the table: Stars (5 to 1), Reply (Replied, No reply yet), Topic (only
  once the AI has read topics), Review sites (only with more than one of Google, Trustpilot and Tripadvisor). Search
  finds words in the review or the reviewer's name. A download of the list.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/reviews/reviewsLook.test.tsx` ("Reviews");
  `convex/reviews.test.ts`, `convex/reviewsLoad.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI23.1 | Average rating | Your Google rating. Under it the competitors' range ("{low} to {high}") or "Track a competitor to compare". With every office, each Google office's rating weighted by its review count; Trustpilot and Tripadvisor left out | As VI16.1, for each Google office ; Source: none, Hakken's own · Check: weight each office's rating by its review count by hand | Fetched: as VI16.1 · Saved: listings.rating, listings.reviews · Read: siteReviews.ts:readYourReviews · Worked out: googleRating = sum of rating × reviews over sum of reviews | VI16.1, VI24.2, VI26.2 |
| VI23.2 | New reviews | Held reviews dated in the last 12 months. "Your competitors got N" beside, only when every competitor's held reviews reach 12 months back | Source: saved supplier answer · Record: google_reviews (and trustpilot_reviews, tripadvisor_reviews) · Field: items[].timestamp, counted in the last 12 months ; Source: Google Maps · Report: the office's reviews, sorted Newest · Filters: none · Dates: the last 12 months · Figure: reviews in that time | Fetched: reviewPlanning.ts:reviewSteps, google_reviews with googleReviewsParams (cid, sort_by newest, depth from ownReviewDepth) · Saved: listingReviewParts.day via localReviews.ts:fileReviews (merged with those held) · Read: siteReviews.ts:readYourReviews, readCompetitorReviewMonths · Worked out: count of held reviews with a day in the last 12 months | VI26.3, VI20.1 |
| VI23.3 | Review responses | "{replied} of {total}" reviews held. Under it the competitor who replies most | Source: saved supplier answer · Record: google_reviews · Field: items[].owner_timestamp, owner_answer, responses[].timestamp, counted where present ; Source: Google Maps · Report: the office's reviews · Filters: none · Dates: all held · Figure: reviews with a response from the owner | Fetched: as VI23.2 · Saved: listingReviewParts.replyDay; listings.reviewsAnswered, reviewsHeld · Read: siteReviews.ts:readYourReviews · Worked out: replied count over held; competitor share = reviewsAnswered over reviewsHeld | VI26.4, VI20.1 |
| VI23.4 | 5-star reviews | Share of your held reviews with 5 stars; competitors' share beside. Two bases: yours from held reviews, theirs from Google's star split | Source: saved supplier answer · Record: google_reviews · Field: items[].rating.value, counted where 5 ; Source: saved supplier answer · Record: google_business_profile · Field: items[].rating_distribution, for competitors | Fetched: as VI23.2 and VI16.1 · Saved: listingReviewParts.stars; listings.profile.starCounts · Read: siteReviews.ts:readYourReviews · Worked out: 5-star count over held; competitors' 5-star count over their split's total | VI26.7 |
| VI23.5 | 12-month chart | New reviews and Reviews a month; Businesses adds each competitor; a year back offered (the only chart in this block that offers one). A month older than the reviews held is empty | As VI23.2, by month ; As VI16.2, for the total at each month's end | Fetched: as VI23.2 · Saved: listingReviewParts, listings.reviews · Read: siteReviews.ts:monthlyReviews, twoYearsTo, reviewsAtEnds · Worked out: total at a month's end = today's Google count minus held reviews after it; summed across Google profiles only when every one is known | VI26.5, VI20.4 |
| VI23.6 | Table | Review (cut to one line), Stars, Reviewer (Office instead when every office is shown and there's more than one), Date, Reply. Opens on Date, newest first; Stars, Date and Reply sort | Source: saved supplier answer · Record: google_reviews (trustpilot_reviews, tripadvisor_reviews) · Field: items[].review_id, timestamp, rating.value, review_text, profile_name, owner_timestamp ; Source: Google Maps · Report: the office's reviews, sorted Newest · Filters: none · Dates: fixed · Figure: each review | Fetched: as VI23.2 · Saved: listingReviewParts (words cut to 1,500 letters, names only for own listings) · Read: localReviews.ts:readReviews via siteReviews.ts:readYourReviews · Worked out: newest first; reply day never before the review | VI24.1, VI24.5 |

- **Links:** every row opens VI24.
- **States:** loading; no office ("noOffice" notice); "No reviews to show yet"; "No review matches this"; a review
  with stars only shows "Stars only, no words".
- **Against the source:** `google_reviews` ($0.00075 per ten), `trustpilot_reviews` ($0.00075 per twenty) and
  `tripadvisor_reviews` ($0.0015 per ten); the request is on each listing's last review pull in `seoDataPulls`. The
  answer is kept 7 days and slimmed, so check 1 only works within a week of the purchase. After that, sort the profile's
  reviews by newest on Google and check the newest ten against the table: stars, day and reply. Google dates older
  reviews and replies roughly ("a year ago"), so old days are approximate.
- **The eye:** `visibility.reviews` (`screenEntries/visibility.ts:182`); own findings `own/visibilityMarket.ts:705`
  (`yourReviewsFindings`); data `reviewsSeen`; period test `convex/utils/sees/visibilityPeriods.test.ts:326` (one
  answer, whatever the dates).

### VI24. Reviews → a review

- **Address:** `/app/sites/[siteId]/reviews/review?review=<listingId>:<reviewId>`. **Opened from:** a VI23.6 row.
- **Reads:** `convex/siteReviews.ts:reviewRecord` ({siteId, review}) → `holdListings`, `listings`,
  `listingReviewParts`. Only a review on the company's own listing is found.
- **Controls:** back link; "Open on Google" (Google reviews only, `profileUrl`). No table.
- **Automated tests:** `reviewsLook.test.tsx` ("A review's own page"); `convex/seesAdviceReview.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI24.1 | Title and description | The reviewer's name (or the review site's), and the office or site it's on | As VI23.6, for the reviewer's name (Field: items[].profile_name) | Fetched: as VI23.2 · Saved: listingReviewParts.name; listings · Read: siteReviews.ts:reviewRecord · Worked out: office named by town for Google | VI23.6 |
| VI24.2 | Stars box | The review's stars. "Your average is X": listings.rating, else the mean of held stars | As VI23.6, for items[].rating.value ; As VI16.1, for the average | Fetched: as VI23.2 · Saved: listingReviewParts.stars; listings.rating · Read: siteReviews.ts:reviewRecord · Worked out: mean of held stars only when the listing has no rating | VI23.1 |
| VI24.3 | Reply or Waiting box | The reply day, "Google doesn't say which day", or how long it has waited (days, then months, then years, to today in the UK) | Source: saved supplier answer · Record: google_reviews · Field: items[].owner_timestamp, owner_time_ago, owner_answer ; Source: Google Maps · Report: the review · Filters: none · Dates: fixed · Figure: the owner's response and its date | Fetched: as VI23.2 · Saved: listingReviewParts.replyDay, replyRough · Read: siteReviews.ts:reviewRecord · Worked out: rough when owner_time_ago says months or years; wait = days from the review to today | VI23.6 |
| VI24.4 | Topic box | The topic this review praises most, "Praised in N of your reviews". Shown only when the AI found praise | Source: none, Hakken's own · Check: read three reviews and see each praises the topic named; the topics come from Google's own list for the profile (items[].place_topics) | Fetched: reviewJudging.ts:readNewReviews asks the decision discovery.review-topic once a review and topic · Saved: listingReviewParts topics ("topic+", "topic-") via writeReviewTopics · Read: siteReviews.ts:reviewRecord · Worked out: praisedIn = own reviews praising the topic | VI25.6 |
| VI24.5 | The review | Its words in full, or "Stars only, no words" | As VI23.6, for items[].review_text (a Trustpilot or Tripadvisor title joined in front) | Fetched: as VI23.2 · Saved: listingReviewParts.text (cut to 1,500 letters) · Read: siteReviews.ts:reviewRecord · Worked out: none | VI23.6 |

- **Links:** "Open on Google"; the eye may point to VI23, VI25 and VI26.
- **States:** loading; no `review` in the address; review not found (not yours, or gone).
- **Against the source:** the listing's review pull; its answer is kept 7 days and slimmed, so check 1 only works within
  a week of the purchase. After that, open the profile on Google and find the review by day and stars.
- **The eye:** `visibility.review` (`screenEntries/visibility.ts:194`); `own/visibility.ts:26` →
  `visibilityReview.ts:reviewFindings`; data `eyeData/visibilityReview.ts` (figures only, never the reviewer's name or
  words); test `convex/utils/sees/visibilityReview.test.ts`. A reply in your voice is written only on an eye press for a
  review still waiting.

### VI25. Visibility → Reviews → Review sentiment

- **Address:** `/app/sites/[siteId]/reviews/say`, with `?office=` and search. **Opened from:** the Reviews menu.
- **Reads:** `convex/siteReviews.ts:whatCustomersSay` ({siteId, officeId?}) → own `listingReviewParts` (AI topics,
  "topic+" praise and "topic-" complaint) and competitors' `listings.profile.topics` (Google's own topic counts).
- **Controls:** Office Select with "Every office"; search in the table; a download. No filters.
- **Automated tests:** `reviewsLook.test.tsx` ("Review sentiment").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI25.1 | Praised most | The topic (or tied topics) praised in most of your reviews, out of reviews held | As VI24.4, counted over your reviews | Fetched: as VI24.4 · Saved: listingReviewParts topics · Read: siteReviews.ts:readWhatCustomersSay · Worked out: the highest Praise in VI25.6 | VI24.4 |
| VI25.2 | Complaints | Complaints summed over topics, and the topic with most. A review complaining of two topics counts twice | As VI24.4, for "topic-" marks | Fetched: as VI24.4 · Saved: listingReviewParts topics · Read: siteReviews.ts:readWhatCustomersSay · Worked out: sum of VI25.6's Complaints column | none |
| VI25.3 | Competitors' top topic | The topic in the most reviews of one competitor, and who | Source: saved supplier answer · Record: google_business_profile · Field: items[].place_topics (topic and its review count, up to 20) ; Source: Google Maps · Report: the competitor's reviews, topic chips · Filters: none · Dates: fixed · Figure: "mentioned in N reviews" | Fetched: as VI16.1 · Saved: listings.profile.topics · Read: siteReviews.ts:readWhatCustomersSay · Worked out: the largest count over competitors | none |
| VI25.4 | Reviews read | "{withWords} of {reviews}". Reviews with stars only can't be read | As VI23.6, for items[].review_text, counted where present | Fetched: as VI23.2 · Saved: listingReviewParts.text · Read: siteReviews.ts:readWhatCustomersSay · Worked out: count with words over count held | VI23.6 |
| VI25.5 | Bar chart | The 8 topics mentioned most (`CHART_TOPICS = 8`): your Praise beside the competitors' mentions. Yours counts praise only, not complaints | As VI25.6 | Fetched: as VI24.4 and VI16.1 · Saved: listingReviewParts topics; listings.profile.topics · Read: siteReviews.ts:readWhatCustomersSay · Worked out: sorted by the larger of Praise and Competitor, then A to Z | none |
| VI25.6 | Table | Topic, Praise, Complaints, Competitor, Newest. Opens on Praise, most first; every heading sorts. A competitor topic is listed only at 3 mentions or more, or when yours has it | As VI24.4 for Praise, Complaints and Newest ; As VI25.3 for Competitor | Fetched: as VI24.4 and VI16.1 · Saved: listingReviewParts topics; listings.profile.topics · Read: siteReviews.ts:readWhatCustomersSay · Worked out: COMPETITOR_TOPIC_MENTIONS = 3 | VI23, VI24.4 |

- **Links:** a topic your reviews mention opens VI23 with that topic ticked (and the office kept). A topic only
  competitors mention is plain text and doesn't open.
- **States:** loading; reviews still being read (Notice with the count); no topics; no competitor tracked; Google shows
  no topics for competitors.
- **Against the source:** own topics are Hakken's AI reading, so check a handful of reviews by hand. Competitors'
  counts are Google's topic chips; the profile answer is kept 7 days and slimmed, so check 1 only works within a week of
  the read. After that, look at the chips on Google Maps.
- **The eye:** `visibility.reviewsSay` (`screenEntries/visibility.ts:210`); `own/visibilityMarket.ts:706`
  (`reviewSentimentFindings`); `visibilityPeriods.test.ts:328`.

### VI26. Visibility → Reviews → Competitor reviews

- **Address:** `/app/sites/[siteId]/reviews/rivals`, with `?office=`, `?show=reviews|stars` and search. **Opened
  from:** the Reviews menu.
- **Reads:** `convex/siteReviews.ts:reviewsAgainstRivals` ({siteId, officeId?}) → `holdListings`, `listings`,
  `listingReviewParts`. Businesses: the office, the competitors set beside it, your pages on other review sites and the
  competitors' pages there, joined by website.
- **Controls:** Office Select (no "Every office"; opens on the first office). Chart Compare and Show (Reviews, New
  reviews), opening on Businesses. Show Select for the table (Reviews or Stars); search; download.
- **Automated tests:** `reviewsLook.test.tsx` ("Competitor reviews").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI26.1 | Reviews box | Your Google count, your place among the Google rows and the leader | As VI16.2, for each Google row | Fetched: as VI16.1 · Saved: listings.reviews · Read: siteReviews.ts:readReviewsAgainstRivals · Worked out: place by count among Google rows | VI16.2 |
| VI26.2 | Average rating box | Your rating and the best competitor's | As VI16.1, for each Google row | Fetched: as VI16.1 · Saved: listings.rating · Read: siteReviews.ts:readReviewsAgainstRivals · Worked out: highest rating among the others | VI16.1, VI23.1 |
| VI26.3 | New reviews box | Your held reviews in 12 months, and the competitor with most. A competitor's figure is "–" when its held reviews (localRivalReviews, fallback 50) don't reach 12 months back | As VI23.2, for each business | Fetched: reviewPlanning.ts:reviewSteps, google_reviews (depth localRivalReviews for a competitor) · Saved: listingReviewParts · Read: siteReviews.ts:reviewFiguresOf · Worked out: count in the last 12 months, null when incomplete | VI23.2, VI20.1 |
| VI26.4 | Review responses box | Your share replied, and the two competitors who reply most | As VI23.3, for each business | Fetched: as VI26.3 · Saved: listingReviewParts.replyDay · Read: siteReviews.ts:reviewFiguresOf · Worked out: replied over held | VI23.3, VI20.1 |
| VI26.5 | 12-month chart | Google reviews and new reviews a month per business; no year back | As VI23.5, for each Google business | Fetched: as VI26.3 · Saved: listingReviewParts, listings.reviews · Read: siteReviews.ts:reviewsAtEnds · Worked out: total at a month's end = today's count minus held reviews after it; empty when held reviews don't reach it | VI23.5, VI20.4 |
| VI26.6 | Table, Reviews view | Business, Rating, Reviews, New, Replied, Newest. Opens on Reviews, most first. Trustpilot and Tripadvisor rows show their own site's count, though the heading's hover says "Reviews on Google" | As VI16.1 and VI16.2 for Google rows ; Source: saved supplier answer · Record: trustpilot_reviews, tripadvisor_reviews · Field: reviews_count for the others ; As VI23.2 and VI23.3 for New and Replied | Fetched: as VI16.1 and VI26.3 · Saved: listings, listingReviewParts · Read: siteReviews.ts:readReviewsAgainstRivals · Worked out: as VI26.3 and VI26.4; Newest = newest held review's day | VI20.1, VI21.2, VI19.4 |
| VI26.7 | Table, Stars view | 5 to 1 stars. Opens on 5 stars. Other review sites show "–" | Source: saved supplier answer · Record: google_business_profile · Field: items[].rating_distribution ; Source: Google Maps · Report: the business's reviews summary · Filters: none · Dates: fixed · Figure: the bar for each star | Fetched: as VI16.1 · Saved: listings.profile.starCounts · Read: siteReviews.ts:readReviewsAgainstRivals · Worked out: none | VI23.4 |

- **Links:** a competitor row opens VI20. Your own rows are plain text and don't open.
- **States:** loading; no office ("noOffice"); no competitor tracked; no match.
- **Against the source:** `google_business_profile` for counts and the star split; `google_reviews` for each
  competitor's newest `localRivalReviews` reviews. Each answer is kept 7 days and slimmed, so check 1 only works within a
  week of the purchase. After that, compare each competitor's count and stars on Google Maps.
- **The eye:** `visibility.reviewsRivals` (`screenEntries/visibility.ts:220`); `own/visibilityMarket.ts:707`
  (`reviewsRivalsFindings`); `reviewsRivalsSeen`; `visibilityPeriods.test.ts:327`.

### VI27. Visibility → Competitors → Competitor overview

- **Address:** `/app/sites/[siteId]/competitors/map` · **Opened from:** the menu. The old addresses `competitors/organic`, `competitors/suggested` and `google/above` forward here.
- **Period:** no Dates menu (`competitors/map` is not in `DATED_SEGMENTS`). Every figure is each website's newest check. Your website and your tracked websites: the newest `siteDaySummaries` row with the figure. Organic competitors: the day discovery last found them.
- **Reads:** `convex/siteCompetitors.ts:marketMap` (`{ siteId }`) → `readMarketMap`: `discoveredCompetitors` by `by_company_website` (this hold only, `.take(MAX_DISCOVERED)`), the group from `siteAccess.ts:myRivals` (`companyWebsites`) and each held website's newest figures from `siteFigures.ts:latestFigures` (`siteDaySummaries`, newest `RECENT_DAYS = 21` rows). The layout's `sites.getSite` gives `site.rivals` (where a tracked row leads) and `rivalsNotChecked` (the chart's hint).
- **Controls:**
  - **Show** (the chart's chip, address `?all=1`): "Competitors only" (opens) shows your website, your tracked websites and the organic competitors judged a competitor or not judged yet. "Every website" adds those judged a directory, publisher, supplier or other. It changes the chart's dots, the table's rows and the eye.
  - **Who** (tick list inside the table's box, address `?who=`): Your website, Tracked websites and Organic competitors, all ticked to start ("Everyone"). It narrows the table only. The chart keeps every website Show allows.
  - **Search** "Find a website…" (address `?q=`, waits 400 ms): matches the start of a word in the host. Table only.
  - **Rows:** 25 (opens), 50, 75 or 100, remembered per page. The list is sent whole and paged in the browser (`useSitePager`), so the total is exact.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/siteAuditFixes.test.tsx` (renders `SiteMarketMapPage`), `convex/sites.test.ts` (`marketMap`), `convex/seoDiscoveredCompetitors.test.ts`, `convex/utils/sees/competitors.test.ts`, `convex/utils/sees/visibilityPeriods.test.ts`, `convex/chatAppEyes/visibility.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI27.1 | Chart: Competitive map | One dot a website. Across: organic keywords. Up: organic traffic. Both axes are logarithmic. Orange your website, blue tracked websites, grey organic competitors. Hover names the website with its organic keywords and organic traffic. No comparison and no time axis. A row with a blank or a 0 is left off (a log axis can't place it), yet stays in the table. A tracked website with nothing filed is off the chart and named in the hint. | As VI27.2, for Keywords and Traffic | Fetched: as VI27.2 · Saved: as VI27.2 · Read: `siteCompetitors.ts:marketMap` → `readMarketMap` · Worked out: the rows Show keeps whose `keywords` and `traffic` are both above 0, one dot each at those two figures | VI27.2 |
| VI27.2 | Table: Website, Who, Keywords, Traffic, In common | Each website, its role, organic keywords, organic traffic and the keywords it shares with you. Opens on Traffic, most first. Website, Keywords, Traffic and In common sort (blanks last). Who doesn't. The download adds Kind and Last checked. For you and tracked websites, Keywords counts everything the website ranks for, not the kept list. In common is blank for you, and blank for a tracked website this website's discovery never found. It can differ from VI2 and VI30.8's line: those fall back to the tracked website's own discovery, this doesn't. | Source: saved supplier answer · Record: domain_ranked_keywords (you and each tracked website) · Field: metrics.organic.count (Keywords) and metrics.organic.etv (Traffic) ; Source: saved supplier answer · Record: domain_competitors (your website's) · Field: items[].full_domain_metrics.organic.count (Keywords), items[].full_domain_metrics.organic.etv (Traffic) and items[].intersections (In common), found by items[].domain | Fetched: `seoCollection.ts:planPull` (params `dataForSeoRegistry.ts:seoSiteOperationParams`, sent by `seoCollectorRun.ts:continueCollecting`), asks `domain_ranked_keywords` for each website and `domain_competitors` for yours · Saved: `seoWebsiteMetrics.metricsJson` (`rankedKeywords`, `estimatedTraffic`) by `seoCollectionParse.ts:writeSeoMetrics`, copied to `siteDaySummaries.rankedKeywordsTotal` and `siteDaySummaries.estimatedTraffic` (rounded) by `siteDayFigures.ts:syncDayFigures`; `discoveredCompetitors.domainKeywords`, `.domainTraffic` and `.intersections` by `seoCollectionParse.ts:fileSeoResult` → `writeDiscoveredCompetitors` · Read: `siteCompetitors.ts:marketMap` → `readMarketMap`, `siteFigures.ts:latestFigures` (the newest of 21 rows carrying each figure) · Worked out: an organic competitor's Traffic rounded. Nothing summed. | VI27.1, VI28.2, VI28.3, VI28.4, VI29.2, VI30.2, VI30.3, VI2 |

- **Links:** a tracked website's row or name opens VI30 (`competitors/rival?rival=<its hold>`). An organic competitor's opens VI28 (`competitors/map/website?website=<host>`). Your own row opens nothing. Every link carries the way back.
- **States:** loading rows; "No figures yet. The map fills in after the first check."; "No website matches that." when the search or Who leaves none; the chart's empty state when no dot can be placed. A tracked website added since the last collection shows in the table with blanks, is left off the chart and is named in the chart's hint. On a tracked website's own Visibility the group shows, but discovery is bought only for a company's own websites, so organic competitors are usually none (unconfirmed for a hold with older discovery rows).
- **Against the source:** discovery is the `domain_competitors` request (DataForSEO Labs `competitors_domain/live`, `dataForSeoRegistry.ts`: refresh every 30 days, `limit` 50, `location_code` 2826 unless set), bought for a company's own websites only (`seoBuyingRules.ts:BOUGHT_FOR_COMPETITORS` leaves it out). Each answer files at most `sharedLimits.ts:newWebsitesPerPurchase` (choices 25, 50 or 100, fallback 50) websites, each judged by AI for its kind (`seoCollectionParse.ts:judgeCompetitors`) and written per hold (`writeDiscoveredCompetitors`). A row is never removed by a later discovery: a website found once stays, with the `lastSeenDay` it was last found. In `seoDataPulls` find the READY row with `operationId` `domain_competitors` and the website as `target`. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals: `competitorsFound` and `competitorsTotal` for discovery, `rankedKeywords` and `estimatedTraffic` for each `domain_ranked_keywords` answer. Traffic is the supplier's estimate (volume times an expected click rate for the place), only for comparing websites. It is never Search Console's clicks, and for your own website the two can be far apart. Requests are read in Admin → Websites → Collection → a collection (`/admin/websites/collection/[cycleId]`, super admin only).
- **The eye:** screen entry `visibility.competitorsMap` (`convex/utils/sees/screenEntries/visibility.ts`, writer INSIGHTS_MARKET). Own findings `convex/utils/sees/own/visibilityMarket.ts:marketMapFindings`. Fixture test `convex/utils/sees/visibilityPeriods.test.ts` (More Handles, one period: the page has no dates). Box words `convex/utils/sees/competitors.ts:marketMapSees`; data `convex/utils/sees/eyeData/visibility.ts:marketMapRows` and `marketSeen`.

### VI28. Competitor overview → an organic competitor

- **Address:** `/app/sites/[siteId]/competitors/map/website?website=<host>` · **Opened from:** an Organic competitor row on VI27, and the eye's steps.
- **Period:** no Dates menu. The day discovery last found the website.
- **Reads:** `convex/siteCompetitors.ts:organicCompetitorRecord` (`{ siteId, host }`, host trimmed and lower-cased) → `discoveredCompetitors` by `by_company_website_host`, and `readMarketMap` as on VI27 for `beside`: your website, your tracked websites and this website. "Yours" under each box is your row in `beside`.
- **Controls:** **Show** (the chart's chip, address `?by=`): Organic traffic (opens), Organic keywords or Common keywords. It changes the bars and the hint.
- **Automated tests:** `convex/sites.test.ts` (`organicCompetitorRecord`, host trimmed, an unknown host answers null), `convex/utils/sees/visibilityPeriods.test.ts`. No screen test of its own (unconfirmed).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI28.1 | Line under the title | "Organic competitor", then what kind it might be and how sure ("A competitor", "Looks like a directory", "Might be a supplier", "Can't tell what kind of website"), then "Last checked {day}". The day is the day discovery last found it, not a check of the website itself. | Source: none, Hakken's own · Check: open the website and judge its kind by hand on three rows against `kind` and `kindCertainty`; the day equals the run day of the newest READY `domain_competitors` request whose answer lists the host | Fetched: `seoCollection.ts:planPull`, asks `domain_competitors` for your website · Saved: `discoveredCompetitors.kind`, `.kindCertainty` and `.lastSeenDay` by `seoCollectionParse.ts:judgeCompetitors` (AI) → `writeDiscoveredCompetitors` · Read: `siteCompetitors.ts:organicCompetitorRecord` · Worked out: none | VI27.2 |
| VI28.2 | Box: Organic traffic | Its estimated visits a month from Google, "Yours: n" under it | As VI27.2, for this host's Traffic and yours | Fetched: as VI27.2 · Saved: `discoveredCompetitors.domainTraffic`; yours `siteDaySummaries.estimatedTraffic` · Read: `siteCompetitors.ts:organicCompetitorRecord` (`beside` from `readMarketMap` for yours) · Worked out: rounded | VI27.2, VI28.6 |
| VI28.3 | Box: Organic keywords | Keywords it ranks for, yours under it | As VI27.2, for this host's Keywords and yours | Fetched: as VI27.2 · Saved: `discoveredCompetitors.domainKeywords`; yours `siteDaySummaries.rankedKeywordsTotal` · Read: `siteCompetitors.ts:organicCompetitorRecord` · Worked out: none | VI27.2, VI28.6 |
| VI28.4 | Box: Common keywords | Keywords you both rank for. Which keywords isn't kept, only how many, so the box opens nothing. | As VI27.2, for this host's In common | Fetched: as VI27.2 · Saved: `discoveredCompetitors.intersections` · Read: `siteCompetitors.ts:organicCompetitorRecord` · Worked out: none | VI27.2, VI28.6 |
| VI28.5 | Box: Average position | Where it ranks on those common keywords, one decimal, "–" when unknown | Source: saved supplier answer · Record: domain_competitors (your website's) · Field: items[].avg_position, found by items[].domain | Fetched: as VI28.1 · Saved: `discoveredCompetitors.averagePosition` · Read: `siteCompetitors.ts:organicCompetitorRecord` · Worked out: one decimal | none |
| VI28.6 | Chart: Against you and your tracked websites | Horizontal bars, one a website in `beside`, biggest first, with the value written on each bar and a hover. This website in orange, the rest blue. No comparison and no time. On Common keywords your bar is missing (you share nothing with yourself) and a tracked website shows only if this website's discovery found it. | As VI27.2, for each website in `beside` and the figure Show picks | Fetched: as VI27.2 · Saved: as VI27.2 · Read: `siteCompetitors.ts:organicCompetitorRecord` (`beside`) · Worked out: sorted by the chosen figure, biggest first | VI27.2 |

- **Links:** "Open the website →" opens `https://<host>` in a new tab. Back returns to VI27, or where it came from. The eye's steps lead to VI27 and VI29.
- **States:** no `?website=`: "No website chosen". A host this hold's discovery never found: "This website isn't in your market." Loading: a grey block.
- **Against the source:** the `domain_competitors` answer for your website, as on VI27: find the host among the items and read `intersections`, `avg_position` and `full_domain_metrics.organic`. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals (`competitorsFound`, `competitorsTotal`), which hold nothing about one host. A ranking can't be checked on Google here, as the common keywords aren't kept.
- **The eye:** `visibility.competitorsWebsite`. Own findings `own/visibilityMarket.ts:organicCompetitorFindings`. Fixture test `visibilityPeriods.test.ts` (screwfix.com, handles4homes.co.uk). Box `competitors.ts:organicCompetitorSees`; data `eyeData/visibility.ts:organicCompetitorSeen`.

### VI29. Visibility → Competitors → Tracked websites

- **Address:** `/app/sites/[siteId]/competitors` · **Opened from:** the menu ("Tracked websites"; Competitor comparison until 4 December 2026, Side by side before), and Back from VI30, VI32 and VI33. A copy sits in the website's Settings as Tracked websites (`trackingPaths.ts`, `paths.inSettings`): no eye there, and its rows open nothing.
- **Period:** no Dates menu. The chart is the last 12 months, this month and the 11 before (January to December 2026 on 16 December 2026). Where you stand is each website's newest check. Last month is the calendar month before this one (November 2026 on 16 December).
- **Reads:**
  - `convex/siteCharts.ts:siteAndRivals` (`{ siteId }`) → `siteDaySummaries` through `latestFigures`: you and every tracked website.
  - `convex/siteCharts.ts:siteSeries` (`{ siteId, from: first day of the first month, to: today, step: "month", withRivals: true }`), read twice: by `useYearSeries` for the chart and as `lines` for Up or down and the eye. `siteDaySummaries` (at most `siteFigures.ts:SERIES_DAYS = 800` rows a website) with `siteListAiDays` laid on.
  - `convex/siteCompetitors.ts:listRivals` (`{ siteId }`), for the eye only.
  - `convex/siteRivalMoves.ts:rivalMoves` (`{ siteId, period: "lastMonth" }`) → `siteKeywordRanks` by `by_site_volume`, most searched first, `RANKINGS_READ = 400` a tracked website, shared out of `RANKINGS_SHARED = 24,000`; and `siteDaySummaries` through `seriesFor` and `latestFigures`.
  - `convex/siteTracking.ts:trackedWebsiteRoom` (`{ siteId }`) → `companyWebsites` and `fanOutLimits`.
- **Controls:**
  - **Compare** (the chart): Tracked websites (opens), Your website only, or Last year.
    - Tracked websites: **Show** picks one of Organic traffic (opens), Organic keywords, Referring domains or Domain rank, and **Websites** ticks which websites draw (all to start, "Every website"). One shared scale.
    - Your website only: **Show** is a tick list of the four, Organic traffic ticked. Each line has its own scale.
    - Last year: **Show** picks one figure. Your website's January to December this year, solid, against last year's, dashed.
  - **Show** (inside the table's box, address `?show=`): Where you stand (opens) or Last month. It is a row of buttons (`SiteViewSwitch`), on AGENTS.md's list of switches left until Anthony says.
  - **Traffic** (tick list, address `?traffic=`): Up and Down, both ticked ("Up and down"). With one unticked, only rows whose Up or down is above 0 (Up) or below 0 (Down) stay. A row with no change, or 0, goes. It applies to both tables.
  - **Search:** "Find a website…" (Where you stand) or "Find a tracked website…" (Last month), word start on the host.
  - **Rows:** 25, 50, 75 or 100. The Last month table pages apart (`table: "moves"`). Both are sent whole (`useSitePager`).
  - **Track a website** (the page's orange button), the move icon and the bin: only on one of the company's own websites, for someone who can write. The move icon shows only when the company has more than one of its own websites.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/clientMixLook.test.tsx`, `src/app/(dashboard)/app/sites/[siteId]/siteAuditFixes.test.tsx`, `src/app/(dashboard)/app/sites/_components/YearChartLines.test.tsx`, `convex/sites.test.ts` (`siteAndRivals`), `convex/siteTracking.test.ts`, `convex/utils/sees/visibilityPeriods.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI29.1 | Chart: You and your tracked websites | A line a website (or a figure), a point a month: the last value filed in that month. Yours orange and named "(you)", tracked websites in their own colours, all solid. Hover: the month and each line's figure. Every one of the 12 months stays on the axis. A month with no check has no point and the line joins across it. This month is drawn lighter as a month in part. A tracked website with nothing filed is left off and named in the hint. | Source: saved supplier answer · Record: domain_ranked_keywords · Field: metrics.organic.etv (Organic traffic) and metrics.organic.count (Organic keywords), the month's last answer ; Source: saved supplier answer · Record: backlinks_summary · Field: referring_main_domains, else referring_domains (Referring domains) and rank (Domain rank), the month's last answer ; Source: saved supplier answer · Record: ranking_history (historical_rank_overview) · Field: items[].metrics.organic.etv and items[].metrics.organic.count by items[].year and items[].month, for a month no own check filled ; Source: saved supplier answer · Record: backlinks_history (timeseries_summary) · Field: items[].referring_main_domains, items[].referring_domains and items[].rank by items[].date, for a month no own check filled | Fetched: `seoCollection.ts:planPull`, asks `domain_ranked_keywords` and `backlinks_summary` each collection; `ranking_history` and `backlinks_history` only by hand, once a website (`seoTools.ts:requestSeoPull`) · Saved: `siteDaySummaries.estimatedTraffic`, `.rankedKeywordsTotal`, `.referringMainDomains`, `.referringDomains` and `.domainRank` by `siteDayFigures.ts:syncDayFigures` (from `seoWebsiteMetrics`), and by `siteLinkFiling.ts:fillDaySummaries` from the histories, never over a figure a collection saved · Read: `siteCharts.ts:siteSeries` (`step: "month"`, `withRivals`) → `siteFigures.ts:seriesFor` · Worked out: a month's point is its last row carrying the figure; Referring domains is main domains where known | VI30.6, VI2 |
| VI29.2 | Table: Where you stand (Website, Traffic, Up or down, Keywords, Ref. domains) | You and every tracked website at the newest check. Opens on Traffic, most first. All five headings sort. A tracked website not checked yet shows blanks. Up or down's heading hover names the month before the newest day across all websites. Your Ref. domains should match VI34.1, the menu count: both are `siteFigures.ts:linkingWebsitesOf` on the newest day row with links. | As VI27.2, for Traffic and Keywords ; Source: saved supplier answer · Record: backlinks_summary · Field: referring_main_domains, else referring_domains (Ref. domains) ; Source: none, Hakken's own · Check: Up or down is Traffic less VI29.1's point for the month before the month of that website's newest row of any kind, worked by hand on three rows | Fetched: as VI29.1 · Saved: `siteDaySummaries.estimatedTraffic`, `.rankedKeywordsTotal`, `.referringMainDomains` and `.referringDomains` · Read: `siteCharts.ts:siteAndRivals` → `siteFigures.ts:latestFigures` (each figure from the newest row carrying it); `siteCharts.ts:siteSeries` for Up or down · Worked out: Ref. domains by `linkingWebsitesOf`; Up or down a subtraction | VI27.2, VI30.2, VI30.3, VI30.4, VI2, VI34 |
| VI29.3 | Table: Last month (Website, New, Climbed, Fell, Up or down) | Each tracked website (not you). Opens on New, most first. All five sort. New counts rows in its 400 most searched keywords (`by_site_volume`, fewer when many websites share `RANKINGS_SHARED`) not LOST, first seen during last month and after its first check. Climbed counts status UP. Fell counts DOWN or LOST. Climbed and Fell are the newest check's statuses, whatever month it fell in. Up or down is last month's last monthly `estimatedTraffic` less the month before's, rounded. | Source: none, Hakken's own · Check: the statuses compare a keyword's place with its place at the check before (`utils/siteShapes.ts:statusFor`; LOST by `siteSummaries.ts:markLost`), worked by hand on three rows from two kept lists a month apart; Up or down as VI29.1's two months ; Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: items[].keyword_data.keyword and items[].ranked_serp_element.serp_item.rank_group, in the two answers the statuses compare | Fetched: `seoCollection.ts:planPagedList` with `sitePagedLists.ts:pagedListParams`, asks `domain_ranked_keywords_list` in pages of 1,000, monthly for a tracked website · Saved: `siteKeywordRanks.status`, `.firstSeenDay`, `.position` and `.volume` by `siteKeywordList.ts:fileKeywordListPull` → `siteRankings.ts:fileKeywordRank`; LOST by `siteSummaries.ts:markLost` · Read: `siteRivalMoves.ts:rivalMoves` (`period: "lastMonth"`) · Worked out: counts by status and first-seen day; Up or down from `siteFigures.ts:seriesFor` months | VI30.7 |

- **Links:** a tracked website's name or row opens VI30 (`competitors/rival?rival=<hold>`). Your row opens nothing. Track a website opens VI33. The move icon opens VI32 (`competitors/move?website=<hold>`). The bin asks "Stop tracking {host}?" and on Stop tracking runs `siteTracking.ts:stopTrackingMine` (`{ siteId: <hold> }`).
- **States:** loading rows; "No websites to show yet."; "You don't track any websites yet." (Last month); "No website matches that."; "Tracked websites are checked once a month. They were last checked on {day}." above Last month when no tracked website has a row in last month. Someone who can only read sees no Track, move or bin. On a tracked website's own page there are none.
- **Stop tracking buys nothing.** It removes the company's hold and what belongs to it (`holdRemoval.ts:removeHoldCore`: moves, limits, classifications, profile, key topics, maps, local, lists and the Google connection). The website's collected figures stay with the shared website record, and show again if it's tracked again.
- **Against the source:** per website, the `seoDataPulls` rows of its collection day: `domain_ranked_keywords` for Traffic and Keywords (`metrics.organic.etv`, `metrics.organic.count`) and `backlinks_summary` for Ref. domains and Domain rank (`referring_main_domains`, `rank`). Domain rank is the supplier's 0 to 1,000 rank: no `rank_scale` is sent. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`; a keyword list is packed as a table by `packRankedResult`, its weakest rows left off if too big), so check 1 can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals (`rankedKeywords`, `estimatedTraffic`, `referringMainDomains`, `referringDomains`, `rank`), kept forever. Traffic is an estimate, only for comparing with tracked websites. Last month's New, Climbed and Fell are Hakken's own statuses from the kept keyword list's rows (`domain_ranked_keywords_list`). The supplier's own move (`rank_changes`) is kept as `movementDfs` and not read here.
- **The eye:** `visibility.competitors` (writer INSIGHTS_MARKET). Own findings `own/visibilityMarket.ts:sideBySideFindings`. Fixture test `visibilityPeriods.test.ts` (undated, and every period). Box `competitors.ts:sideBySideSees`; data `eyeData/visibility.ts:sideBySideSeen`. Not on the Settings copy.

### VI30. Tracked websites → a tracked website

- **Address:** `/app/sites/[siteId]/competitors/rival?rival=<tracked hold id>` · **Opened from:** VI29's rows, VI27's tracked rows and the eye.
- **Period:** no Dates menu. Boxes: the newest check. Chart: the last 12 months. Month boxes: last calendar month, as VI29.3. Table: both websites' kept keyword lists at their latest check.
- **Reads:**
  - `siteCharts.ts:siteAndRivals` (`{ siteId }`), `siteCompetitors.ts:listRivals` (`{ siteId }`) and `siteRivalMoves.ts:rivalMoves` (`{ siteId, period: "lastMonth" }`), as VI29.
  - `convex/siteDiscovery.ts:sharedWithRival` (`{ siteId, rivalId }`) → `discoveredCompetitors`: this website's discovery first, then the tracked website's own.
  - `convex/siteRecords.ts:sharedSearches` (`{ siteId, rivalId, lead?, search?, sort, direction, page, rows }`), paged on the server (`useSiteListPage`) → both websites' keyword copies (`siteKeywordCopy.ts:readKeywordCopy`; `siteListCopies`, `siteListCopyParts`), each row then read from `siteKeywordRanks`.
  - `siteCharts.ts:siteSeries` (`{ siteId, …, withRivals: true, rival: rivalId }`).
  - `convex/siteRivalCited.ts:rivalCitedPages` (`{ siteId, rivalId }`) → `siteFigures.ts:askedQuestions` (the company's questions through `holdLists`) and `siteCitedPages`.
- **Controls:**
  - **Compare** (the chart): Tracked websites (opens: you and this website only) or Your website only. No Last year. **Show** as on VI29.
  - **Show** (the table's row of buttons, address `?lead=`): It ranks above you (opens), You rank above it, Every keyword you share or Its pages AI answers cite. A `SiteViewSwitch`, on AGENTS.md's list left until Anthony says.
  - **Search:** "Find a keyword…" on the keyword tables (server, word start). "Find a page or prompt…" on the pages table (browser, address `citedq`).
  - **Cited by** (pages table only): every AI platform found in its rows, all ticked ("Every AI platform").
  - **Rows:** 25, 50, 75 or 100.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/siteAuditFixes.test.tsx` (renders `SiteRivalPage`), `convex/siteRecords.test.ts` (`sharedSearches`), `convex/sites.test.ts`, `convex/chatAppEyes/visibility.test.ts`, `convex/utils/sees/visibilityPeriods.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI30.1 | Under the title | A verdict ("Ranks above you", "Level with you", "Ranks below you", "No longer showing up", "Not showing up yet", "Too early to tell") and "Last checked {day}". The day is the newest day it held a place on your tracked keywords, or was named in an AI answer. It is not its collection day. | Source: none, Hakken's own · Check: the rule (`utils/trackingVerdicts.ts:rivalVerdict`; too early under 28 days tracked, no longer showing up after 56 days unseen, `VERDICT_THRESHOLDS`) worked by hand on three tracked websites from `beatsYouOn`, `youBeatOn`, `lastSeenDay` and the day tracking began ; Source: saved supplier answer · Record: serp_google_organic · Field: items[].rank_group where items[].domain ends with the host and items[].type is organic ; Source: a Google search · Search: each of your tracked keywords · Country: your website's place · Figure: position of the tracked website's host and of yours | Fetched: `seoCollection.ts:planSharedPull`, asks `serp_google_organic` for each of your tracked keywords · Saved: `websiteSearchStats.lastPosition` and `.lastCheckedDay`, filed by `seoCollectionParse.ts:fileSeoResult` and summed by `websiteTrackingStats.ts:recomputeSearchStats` · Read: `siteCompetitors.ts:listRivals` · Worked out: counts of keywords where it beats you and you beat it, over your active tracked keywords, at most `siteCompetitors.ts:COMPARED_SEARCHES = 100` each, fewer when `websiteSiteRows.ts:RIVAL_READS = 2,500` is shared by many; then `rivalVerdict` | VI8 |
| VI30.2 | Box: Organic traffic | Its figure, "Yours: n" under it | As VI29.2, for Traffic | Fetched: as VI29.1 · Saved: `siteDaySummaries.estimatedTraffic` · Read: `siteCharts.ts:siteAndRivals` → `siteFigures.ts:latestFigures` · Worked out: none | VI29.2, VI27.2 |
| VI30.3 | Box: Organic keywords | As above | As VI29.2, for Keywords | Fetched: as VI29.1 · Saved: `siteDaySummaries.rankedKeywordsTotal` · Read: as VI30.2 · Worked out: none | VI29.2, VI27.2 |
| VI30.4 | Box: Referring domains | As above | As VI29.2, for Ref. domains | Fetched: as VI29.1 · Saved: `siteDaySummaries.referringMainDomains` and `.referringDomains` · Read: as VI30.2 · Worked out: main domains where known (`linkingWebsitesOf`) | VI29.2 |
| VI30.5 | Box: Domain rank | As above, 0 to 1,000 | Source: saved supplier answer · Record: backlinks_summary · Field: rank (no rank_scale sent) | Fetched: `seoCollection.ts:planPull`, asks `backlinks_summary` · Saved: `seoWebsiteMetrics.metricsJson` (`rank`), copied to `siteDaySummaries.domainRank` by `siteDayFigures.ts:syncDayFigures` · Read: as VI30.2 · Worked out: none | VI29.1 |
| VI30.6 | Chart: {website} and you | As VI29.1, two websites. A tracked website with nothing filed is left off and named in the hint. | As VI29.1, for you and this website | As VI29.1, with `rival: rivalId` | VI29.1 |
| VI30.7 | Month boxes: New keywords last month, Keywords that climbed last month, Keywords that fell last month, Biggest new keyword | Its counts, each with "Your tracked websites average n". The biggest new keyword with its position and monthly searches. Shown only when `rivalMoves` has its row. | As VI29.3 ; Source: none, Hakken's own · Check: the average is the rounded mean of every tracked website's VI29.3 row; the biggest new keyword is the most searched of its new rows, worked by hand | Fetched: as VI29.3 · Saved: as VI29.3 · Read: `siteRivalMoves.ts:rivalMoves` · Worked out: VI29.3's counts for this website; a rounded mean over every tracked website's row | VI29.3 |
| VI30.8 | Table: Common keywords (Keyword, Position, Yours, Apart, Volume, Traffic) | Keywords both websites rank for at their latest check. It ranks above you: its position smaller. You rank above it: yours smaller. Every keyword you share: all, ties too. A row's keyword stands "current" in both copies (`keywordStanding`). Volume and Traffic are the tracked website's row. Opens on Traffic, most first. All six sort; Apart sorts by places apart, most first. The table's total is every match, exact. The line above says "You share N keywords" from discovery (`intersections`, across everything both rank for), or "The table shows X of the N keywords you share" on Every keyword when the table holds fewer. | Source: saved supplier answer · Record: domain_ranked_keywords_list (each website's) · Field: items[].keyword_data.keyword (joined), items[].ranked_serp_element.serp_item.rank_group (Position, Yours), items[].keyword_data.keyword_info.search_volume (Volume) and items[].ranked_serp_element.serp_item.etv (Traffic) ; Source: a Google search · Search: the keyword · Country: your website's place · Figure: position of the tracked website's host and of yours ; Source: saved supplier answer · Record: domain_competitors · Field: items[].intersections (the line's N), this website's discovery first, then the tracked website's own | Fetched: `seoCollection.ts:planPagedList` with `sitePagedLists.ts:pagedListParams`, asks `domain_ranked_keywords_list` for both websites · Saved: `siteKeywordRanks.position`, `.volume` and `.traffic` by `siteKeywordList.ts:fileKeywordListPull` → `siteRankings.ts:fileKeywordRank`, copied to `siteListCopyParts` by `siteListCopyBuilders.ensureSiteListCopy` · Read: `siteRecords.ts:sharedSearches` → `siteKeywordCopy.ts:readKeywordCopy`; N from `siteDiscovery.ts:sharedWithRival` · Worked out: rows current in both copies, joined by keyword; Apart is the difference of the two places | VI6, VI7 |
| VI30.9 | Table: Its pages AI answers cite (Page, Prompt, Platforms, Citations) | Its pages cited in AI answers to your tracked questions. Opens on Citations, most first. Page, Platforms and Citations sort. Prompt shows the first question, up to three on hover. The footer's total never passes 25 and says nothing of the cut. | Source: the saved answer · Check: each answer to your tracked questions lists the page's address among its sources; count the answers by page and engine | Fetched: `seoCollection.ts:planSharedPull`, asks each AI engine each of your tracked questions · Saved: `aiCitations` (kind SOURCE) by `seoCollectionParse.ts:writeAiCitations`, counted into `siteCitedPages` by `siteRankings.ts:recountCitedPage` · Read: `siteRivalCited.ts:rivalCitedPages` (`siteCitedPages` by `by_site_question`) · Worked out: summed by page over at most `QUESTIONS_READ = 60` questions, `PAGES_PER_QUESTION = 30` pages each and `MOST_ROWS = 25` rows | VI40 |

- **Links:** "See everything about it →" opens the tracked website's own Visibility Overview (`/app/sites/<hold>`, VI2 for it). A keyword row opens VI7 for this website (`keywords/keyword?keyword=`). A page row opens Generative Search → Your pages → a page for the tracked website (`/app/generative-search/<hold>/your-pages/page?page=`), which leaves Visibility. The boxes open nothing.
- **States:** no `?rival=`: "No tracked website chosen". A website not tracked beside this one: "Tracked website not found". A keyword copy not built yet: the table shows its loading row and asks for the copies once (`siteListCopyBuilders.ensureSiteListCopy`, no purchase). "No keywords you share here yet."; "No AI answer cites its pages yet."; "No keyword matches that." A tracked website not checked yet: boxes "–", chart hint names it, no month boxes.
- **Against the source:** positions, Volume and Traffic come from each website's kept keyword list, `domain_ranked_keywords_list` requests (DataForSEO Labs `ranked_keywords/live`, 1,000 rows a request, ordered by estimated visits). The place is `rank_group` (organic results only), with `rank_absolute` kept as the place on the page. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`; the list is packed as a table by `packRankedResult`, read back with `expandSeoResult`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals, which hold no single keyword. To check on Google, search the keyword signed out, in a private window, set to the website's country (its place, `location_code` 2826 for the UK unless set). Known reasons they differ: personalised results, the town searched from, the device, the day the supplier's database last saw the page (Labs data is not a live check) and AI Overviews, maps and other features above the organic results. The verdict (VI30.1) comes from Hakken's own Google checks of your tracked keywords (`serp_google_organic`), a different source from the table. The cited pages come from the saved AI answers, kept 7 days too.
- **The eye:** `visibility.competitorsRival`. Own findings `own/visibilityMarket.ts:rivalFindings`. Fixture test `visibilityPeriods.test.ts` (ironmongerydirect.co.uk, handles4u.co.uk). Box from `sharedSearches`' `seen`; data `eyeData/visibility.ts:rivalSeen`.

### VI31. Visibility → Competitors → Content gap

- **Address:** `/app/sites/[siteId]/competitors/gap` · **Opened from:** the menu.
- **Period:** no Dates menu. Each kept keyword list at its latest check.
- **Reads:** `convex/siteCompetitors.ts:listContentGap` (`{ siteId, search?, intent?, minRivals?, sort, rivalId?, direction, page, rows }`), paged on the server → `convex/siteContentGap.ts:contentGapOf`: your keyword copy whole, and each tracked website's most searched parts (`siteListCopies.ts:partsEach`, `OTHER_LISTS_PARTS = 22` shared by all), up to `MAX_RIVALS = 25` tracked websites. Nothing is stored: the gap is worked out on each read.
- **Controls:**
  - **Search** "Search keywords…": word start, on the server.
  - **Intent** (one-choice drop-down, address `?intent=`): Any intent (opens), Commercial, Informational, Brand, Irrelevant, Unknown or Not judged yet.
  - **Tracked websites ranking** (one-choice drop-down, address `?rivals=`): At least one (opens), then At least 2 up to the number of tracked websites.
  - Both drop-downs are frozen in `scripts/screen-kit-allowlist.json` `singleFilters` (2), against the tick-list rule.
  - **Headings** sort over the whole gap. **Rows:** 25, 50, 75 or 100. **Download** asks the server for the whole list (`TableDownload kind="gap"`).
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/competitors/gap/page.test.tsx`, `.../competitors/gap/contentGapLook.test.tsx`, `convex/sites.test.ts`, `convex/siteSorting.test.ts`, `convex/siteListCopies.test.ts`, `convex/siteAuditFixes.test.ts`, `convex/trackedListsLoad.test.ts`, `convex/utils/sees/competitors.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI31.1 | Line under the title | Says the gap reads each tracked website's kept searches, those bringing it the most visits, and that a search outside your own kept list can show as a gap | Source: none, Hakken's own · Check: the `domain_ranked_keywords_list` requests sent for tracked websites still ask `order_by` etv (read `seoDataPulls.taskArgsJson` on three requests) | Fetched: none · Saved: none · Read: `messages/en.json` `sites.gap` · Worked out: none | none |
| VI31.2 | Table: Keyword, Volume, KD, Websites (how many tracked websites rank), Best position (the best of them). Since 17 December 2026 each website's Position and Traffic are on the keyword's page and in the download | Searches your tracked websites rank for and you don't. A keyword is a gap when it stands current in at least one tracked website's copy, inside its `utils/siteShapes.ts:GAP_KEYWORDS_PER_RIVAL = 5,000` most searched, and not current in yours. Volume is the most any tracked website's row says. KD is the first known. Traffic under one shows "<1". Opens on Volume, most first. Keyword, Volume, KD and every Position (top first) and Traffic (most first) sort; a website that doesn't rank is "–" and last either way. What they want doesn't sort. The footer's total is exact; past `siteContentGap.ts:GAP_MAX = 50,000` the list is cut and the footer says so. Wide by design: at least 1,100 px, the keyword held while it scrolls sideways (frozen in `scripts/table-columns-allowlist.json`). | Source: saved supplier answer · Record: domain_ranked_keywords_list (each tracked website's, and yours) · Field: items[].keyword_data.keyword (in theirs, not in yours), items[].keyword_data.keyword_info.search_volume (Volume), items[].keyword_data.keyword_properties.keyword_difficulty (KD), items[].ranked_serp_element.serp_item.rank_group (Position) and items[].ranked_serp_element.serp_item.etv (Traffic) ; Source: a Google search · Search: the keyword · Country: your website's place · Figure: position of each tracked website's host, and no place for yours ; Source: none, Hakken's own · Check: What they want is the AI's judgement of the keyword (`seoKeywordIntents`), read by hand on three rows | Fetched: `seoCollection.ts:planPagedList` with `sitePagedLists.ts:pagedListParams`, asks `domain_ranked_keywords_list` 1,000 rows a page, monthly for a tracked website · Saved: `siteKeywordRanks.position`, `.volume`, `.difficulty`, `.traffic` and `.intent` by `siteKeywordList.ts:fileKeywordListPull` → `siteRankings.ts:fileKeywordRank` (intent from `seoCollectionParse.ts:writeKeywordIntents`), copied to `siteListCopyParts` by `siteListCopyBuilders.ensureSiteListCopy` · Read: `siteCompetitors.ts:listContentGap` → `siteContentGap.ts:contentGapOf` → `siteKeywordCopy.ts:readKeywordCopy` · Worked out: tracked websites' current rows in their top 5,000 by volume, less your current keywords (`keywordStanding`), up to `MAX_RIVALS = 25` websites, cut at 50,000 | VI6, VI7 |

- **Links:** a row opens VI7 for your website (`keywords/keyword?keyword=`), a keyword you don't rank for (what VI7 shows then is unconfirmed). A tracked website's name above its two columns opens its own Visibility Overview (`/app/sites/<hold>`, VI2 for it).
- **States:** on a tracked website: "Content gap is for your own websites only." with a link to the gap of the website it's compared with. Your copy not built yet: the loading row, and the copy is asked for (no purchase). A tracked website with no copy yet adds nothing and nothing says so. "No gap found yet. It fills in once this website and its tracked websites have been checked." "No keyword matches that."
- **Against the source:** each tracked website's `domain_ranked_keywords_list` requests in `seoDataPulls` (offset pages of `sitePagedLists.ts:LIST_PAGE = 1,000` rows). Since 10 December 2026 a tracked website keeps as many keywords as the website it's compared with (`companyDataLimits.ts:resolveSiteDataLimits`, your `keywordsPerSite`: `DEFAULT_DATA_LIMIT = 1,000`, choices up to 10,000). Before that its top 1,000. Its list is bought once a month (`seoBuyingRules.ts:COMPETITOR_KEYWORD_LIST_DAYS = 30`), so a list bought before 10 December stays at 1,000 until its next monthly buy. No constant named `COMPETITOR_KEYWORD_ROWS` exists in the code today. Your own list is cut at your limit too, so a keyword you rank for past it shows here as a gap. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`, packed as a table by `packRankedResult`), so check 1 can only be run within 7 days of the collection that bought it. A tracked website's list is bought monthly, so most days no answer is left to check. After that, what's left is the request row and the `seoWebsiteMetrics` totals. A real Google search checks a Position as on VI30, with the same reasons to differ.
- **The eye:** the box comes from `competitors.ts:contentGapSees` (`SiteSees screen="competitorsGap"`). There is no `visibility.competitorsGap` entry in `screenEntries/visibility.ts`: it falls back to the "competitors" prefix (`screens.ts:VISIBILITY_PREFIXES`, writer INSIGHTS_MARKET). No own-findings rule in `own/visibilityMarket.ts:VISIBILITY_MARKET_OWN` and no period fixture test. Partly wired.

### VI32. Tracked websites → Compare it with another of your websites

- **Address:** `/app/sites/[siteId]/competitors/move?website=<tracked hold id>` · **Opened from:** the move icon on VI29 (one of the company's own websites, someone who can write, two or more own websites).
- **Period:** none. A form.
- **Reads:** `convex/siteTracking.ts:trackedWebsiteRoom` (`{ siteId: <tracked hold> }`) → `companyWebsites`, `fanOutLimits`. **Writes** `convex/siteTracking.ts:moveMyTracked` (`{ siteId: <tracked hold>, toSiteId }`) → `websiteAttachments.ts:pairTrackedCore`.
- **Controls:** **Your website** (drop-down): the company's own websites except the one it's compared with now, the first chosen to start. **Save changes**.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/clientMixLook.test.tsx`, `convex/siteTracking.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI32.1 | Title and hint | "Compare {host} with another of your websites instead", and that it's then checked on the chosen website's searches and questions, on its day and from its place | Source: none, Hakken's own · Check: the hint matches `websiteAttachments.ts:pairTrackedCore`, which clears the tracked website's own day and place and keeps its collection switch | Fetched: none · Saved: none · Read: `siteTracking.ts:trackedWebsiteRoom` · Worked out: none | none |
| VI32.2 | Save | Moves it, then back to VI29. Refused when the chosen website already tracks its most. | Source: none, Hakken's own · Check: after a test move, the tracked website leaves the old website's VI29 and joins the chosen one's; a move past `fanOutLimits` `competitorsPerSite` is refused; an audit row `SET_TRACKED_PAIRING` from "SITES" is written | Fetched: none · Saved: `companyWebsites.againstWebsiteId` (and `refreshIntervalStr` and `locationCode` cleared) by `siteTracking.ts:moveMyTracked` → `websiteAttachments.ts:pairTrackedCore` · Read: `siteTracking.ts:trackedWebsiteRoom` · Worked out: the limit check | VI29 |

- **Links:** Back to VI29.
- **States:** "That website isn't tracked beside {host} any more."; "You have no other website to compare it with."; a read-only line for someone who can only read; the refusal's own words on a failed save.
- **Cost:** none. Move buys nothing. The tracked website's next figures come with the chosen website's monthly collection. If that website is checked from another country, the figures filed from the old place stop showing (every read is by the website's place) until then.
- **Against the source:** nothing here comes from the supplier. The figures VI29 shows after a move are checked as on VI29: the saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals.
- **The eye:** none of its own: the layout's stand-in, keyed by the "competitors" prefix.

### VI33. Tracked websites → Track a website

- **Address:** `/app/sites/[siteId]/competitors/track` · **Opened from:** Track a website on VI29 (one of the company's own websites, someone who can write).
- **Period:** none. A form.
- **Reads:** `convex/siteTracking.ts:trackedWebsiteRoom` (`{ siteId }`). **Writes** `convex/siteTracking.ts:trackMyWebsite` (`{ siteId, address }`) → `websiteAttachments.ts:trackCompetitorCore` → `trackWebsiteCore`.
- **Controls:** **Website address** (a field). Its hint says the host it's saved as ("It's tracked as {host} once you save.", from `readWebsiteHost`). **Track this website**, which waits until the address reads as a website and the limit isn't reached.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/clientMixLook.test.tsx`, `convex/siteTracking.test.ts`, `convex/seoFirstCollection.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI33.1 | Note | "You're tracking N websites for {host}. You can track up to {limit}." or, when full, that it's the most it can have | Source: none, Hakken's own · Check: N counts the `companyWebsites` rows TRACKED against this website; the limit is `fanOutLimits.ts` `competitorsPerSite` for this website (choices 10, 25, 50 or 100; fallback `seoCollectionPolicy.ts:SEO_COMPETITORS_PER_WEBSITE = 100`) | Fetched: none · Saved: `companyWebsites.againstWebsiteId` · Read: `siteTracking.ts:trackedWebsiteRoom` · Worked out: a count | VI29.2 |
| VI33.2 | Description | "Add a website to compare with {host}. It's first collected on {host}'s next collection day." It is not true today: the first collection is bought a few minutes after saving (Cost, below). | Source: none, Hakken's own · Check: against `seoFirstCollection.ts:askFirstCollection` and `FIRST_COLLECTION_DELAY_MS` | Fetched: none · Saved: none · Read: `messages/en.json` `sites.sideBySide.trackForm.description` · Worked out: none | none |
| VI33.3 | Save | Tracks it, then back to VI29. Refused for a website the company already holds, for this website itself and at the limit. | Source: none, Hakken's own · Check: after a test save, a new `companyWebsites` row, TRACKED, against this website; the three refusals each tried once | Fetched: none on save; the first collection follows (`seoFirstCollection.ts:askFirstCollection`) · Saved: `companyWebsites` by `siteTracking.ts:trackMyWebsite` → `websiteAttachments.ts:trackCompetitorCore` → `trackWebsiteCore` · Read: `siteTracking.ts:trackedWebsiteRoom` · Worked out: none | VI29 |

- **Links:** Back to VI29.
- **States:** "Websites are tracked beside your own. Open one of yours to track a website." on a tracked website; a read-only line; the refusal's own words.
- **Cost: this buys data.** `trackWebsiteCore` asks for a first collection (`seoFirstCollection.ts:askFirstCollection`). It opens `FIRST_COLLECTION_DELAY_MS` (2 minutes) after saving and buys what the monthly collection buys for a tracked website, if the website it's compared with is collected at all. While the company's collection is still sending it tries again every `FIRST_COLLECTION_RETRY_MS` (30 minutes), up to `FIRST_COLLECTION_TRIES = 48` times, then waits for the monthly day. At most `WAITING_READ = 50` websites go in one first collection. A tester tracks a website only with Anthony's yes.
- **Against the source:** the form shows no supplier figure. The first collection's answers are checked as on VI29 and VI30: the saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of that first collection. After that, what's left is the request row and the `seoWebsiteMetrics` totals.
- **The eye:** none of its own: the layout's stand-in, keyed by the "competitors" prefix.

### VI34. Visibility → Backlinks → Referring domains

- **Address:** `/app/sites/[siteId]/backlinks/domains` · **Opened from:** the menu (Backlinks group), the Overview's Backlink profile panel (Website strength, Backlinks and Linking websites all link here, `OverviewPanels.tsx` lines 216 to 232), the eye's step "Referring domains: Lost" (`?status=LOST`, `useBacklinkStepLinks.ts`) and every old Backlinks address (see Forwards).
- **Dates:** not dated. `backlinks/domains` is not in `DATED_SEGMENTS`, so the header draws no Dates menu. The table is the newest referring domains list. Both charts are always the last 12 months, this month and the 11 before (`YearChart.tsx:lastTwelveMonths`).
- **Reads:**
  - `convex/siteLinkLists.ts:listReferringDomains` (`siteId`, `page`, `rows`, `search?`, `status?` LIVE or LOST, `follow?` "NOFOLLOW", `dofollow?` true, `sort` domain, rank, backlinks, spam or firstSeen, `direction`) → `siteReferringDomainParts` (each list packed 1,000 rows a record) through `siteReferringDomainParts.ts:readReferringDomains`.
  - `convex/siteLinks.ts:linkListTotals` (`siteId`) → `seoWebsiteMetrics`, the newest day's `metricsJson.listTotal` for each list's request (`referring_domains_list` for this page).
  - `convex/siteCharts.ts:siteSeries` through `useYearSeries` (`siteId`, `from` the 1st of the month 11 months back, `to` today, `step` "month"; plus `withRivals: true` once Compare is Tracked websites; plus `from` 1 January last year when Compare is Last year) → `siteDaySummaries` (`by_site_day`), folded by `siteFigures.ts:seriesFor`.
  - `convex/siteLinkLists.ts:referringDomainMonths` (`siteId`, `from` and `to` as `YYYY-MM`, the chart's first and last months) → `siteReferringDomainParts`.
  - The menu count: `convex/sites.ts:getMySite` → `counts.referringDomains` = `siteFigures.ts:linkingWebsitesOf(latest.links)` from the newest `siteDaySummaries` row carrying links.
- **Limits:** `siteLinkLists.ts:LINK_LIST_READ = 2_500` (rows read, strongest first, before the newest-per-website step; past it the table says it is cut); `utils/linkListParts.ts:LINK_PART_ROWS = 1_000` and `LINK_PARTS_READ = 64` (records read, oldest day first); `sitePagedLists.ts:LIST_PAGE = 1_000` (rows a request) and the link lists' floor of 1,000 rows (`LINK_LIST`, `floor: 1_000`); `companyDataLimits.ts:DEFAULT_DATA_LIMIT = 1_000` for `backlinksPerSite`, choices `DATA_LIMIT_CHOICES = [100, 250, 500, 750, 1_000, 2_500, 5_000, 7_500, 10_000]` (the list never goes under the 1,000 floor); `siteLinks.ts:LIST_PAGES_READ = 30`; `siteFigures.ts:SERIES_DAYS = 800` (day rows a chart line reads) and `RECENT_DAYS = 21` (day rows the menu count reads); the list is bought every 30 days (`dataForSeoLinkOperations.ts`, `refresh: { everyDays: 30 }`), the totals behind the chart every run (`backlinks_summary`, no refresh of its own).
- **Controls:**
  - Chart Compare (`YearChart`, a Select): Your website only (opens here), Tracked websites, Last year. Your website only shows the Show tick list with Referring domains (ticked to start), Backlinks and Domain rank, each line on its own scale. Tracked websites swaps the tick list for a Show Select (one of the three figures, on one shared scale) and a Websites tick list of this website (shown as "host (you)") and every tracked website with something filed. Last year draws January to December of this year beside last year (dashed) for the one figure in its Show Select.
  - New and lost chart: a Show tick list, New and Lost, both ticked to start.
  - Table search box ("Find a website…", address key `q`): word starts of the domain, server side.
  - Status tick list (address key `status`): Live and Lost. One ticked filters to it; both or neither is every row.
  - Link attribute tick list (address key `follow`): Dofollow and Nofollow. Nofollow keeps websites with at least one nofollow page (`nofollowPages > 0`). Dofollow keeps websites with more referring pages than nofollow pages. A website with both kinds counts under each, so the two filtered totals can add up to more than the whole.
  - Headings sort over the whole list (`sort`, `dir` in the address): Domain A to Z first, Domain rank, Backlinks, Spam score and First seen largest or newest first. Status does not sort. Opens on Domain rank, strongest first. Blanks last (`siteListPages.ts:listOrder`).
  - Pager: numbered pages, 25, 50, 75 or 100 rows (`siteTableRows.ts:SITE_ROW_CHOICES`), opening at 25, page and rows kept in the address (`p`, `rows`). Server pager (`useSiteListPage`).
  - Download all (CSV): `siteExports.ts:exportSiteTable` (`kind` "domains", the table's sort). It ignores the search and both filters.
- **Automated tests:** `convex/siteLinks.test.ts` ("linking websites, and what each list is of", "link lists", "referring domains by month, and by link attribute", "exact pages of the link lists", "one company never sees another's links"), `convex/siteReferringDomainParts.test.ts`, `convex/siteAuditFixes.test.ts` ("nofollow linking websites (4.13)"), `src/app/(dashboard)/app/sites/_components/YearChart.test.tsx` and `YearChartLines.test.tsx` (the chart part), `convex/chatAppEyes/visibility.test.ts` (the chat's read). No screen test renders this page, so the table rule (`src/ui/components/screens/tableRule.ts`) is not run on it.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI34.1 | Menu count beside Referring domains | Linking websites at the newest check that counted links | Source: saved supplier answer · Record: backlinks_summary · Field: result[0].referring_main_domains (result[0].referring_domains where the answer has no main count) | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_summary for the host (dataForSeoRegistry.ts:seoSiteOperationParams), every run · Saved: seoWebsiteMetrics.metricsJson (seoCollectionParse.ts:writeSeoMetrics after dataForSeoParsers.ts:parseBacklinksSummary), copied to siteDaySummaries by siteDayFigures.ts:syncDayFigures.referringMainDomains · Read: sites.ts:getMySite → siteFigures.ts:latestFigures · Worked out: siteFigures.ts:linkingWebsitesOf on the newest of the last 21 day rows with a link figure | VI2, VI34.2 |
| VI34.2 | Chart: Referring domains over time | A point a month for 12 months: Referring domains (main websites where known), Backlinks and Domain rank (0 to 1,000). Each month's point is the month's last value | Source: saved supplier answer · Record: backlinks_summary, each run · Field: result[0].referring_main_domains, result[0].backlinks, result[0].rank. Months before Hakken's own collection: Record: backlinks_history, bought by hand · Field: items[].referring_main_domains, items[].backlinks, items[].rank by items[].date | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_summary for the host (dataForSeoRegistry.ts:seoSiteOperationParams), every run; backlinks_history by hand (siteLinkFiling.ts:fillDaySummaries, never over a saved figure) · Saved: seoWebsiteMetrics.metricsJson (seoCollectionParse.ts:writeSeoMetrics after dataForSeoParsers.ts:parseBacklinksSummary), copied to siteDaySummaries by siteDayFigures.ts:syncDayFigures.referringMainDomains, .backlinks, .domainRank · Read: siteCharts.ts:siteSeries → siteFigures.ts:seriesFor · Worked out: the latest row of each month (levels take the step's last value); asLinkingWebsites puts referringMainDomains in place of referringDomains | VI2, VI29, VI30, VI34.1 |
| VI34.2a | Its hover | The month, and each drawn line's figure. The month still running says it is part of a month (monthRow, part) | As VI34.2 | As VI34.2 · Worked out: none, the point's own figures | none |
| VI34.2b | Its axis and gaps | All 12 months along the bottom. Your website only: each line on its own scale. Tracked websites and Last year: one shared scale. A month with no figure is left empty, the line runs straight through it (SiteLineChart, no breakGaps) and the hover leaves that line out. No figure in any month shows the "fills in as more checks run" note | As VI34.2, for a month with no request answered | Fetched: as VI34.2 · Saved: as VI34.2 · Read: siteFigures.ts:seriesFor · Worked out: no siteDaySummaries row in the month for the website and place | none |
| VI34.2c | Its comparison | Tracked websites: one solid line a website, yours orange and named "host (you)". Last year: this year solid, last year dashed, January to December. A tracked website with nothing filed from this place is left out and named in the hint | As VI34.2, for each tracked website's own backlinks_summary request | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_summary for the host (dataForSeoRegistry.ts:seoSiteOperationParams), every run, for each tracked website · Read: siteCharts.ts:siteSeries with withRivals (siteAccess.ts:myRivals, siteFigures.ts:hasFiled) · Worked out: as VI34.2 | VI29, VI30 |
| VI34.3 | Chart: New and lost referring domains | Bars side by side a month: websites first seen in that month (New) and websites lost in that month (Lost). Every month answers, a month with none as 0. Only websites in today's held list count, so this is not a monthly check | Source: saved supplier answer · Record: referring_domains_list · Field: items[].first_seen and items[].lost_date, counted by month | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).firstSeen, .lostDate · Read: siteLinkLists.ts:referringDomainMonths → readReferringDomains · Worked out: cut to 2,500 rows, newest row per domain (newestPerKey), then siteLinkLists.ts:domainMonths counts firstSeen and lostDate by YYYY-MM | none |
| VI34.3a | Its hover | The month, New and Lost, 0 for a month with none | As VI34.3 | As VI34.3 | none |
| VI34.4 | Held line ("N of the M in this list are kept…") | How many websites the kept list holds against the supplier's count. Shown only with no search and no filter, and only when held is under the total (SiteCoverage.tsx:ListHeldLine) | Source: saved supplier answer · Record: referring_domains_list · Field: result[0].total_count (the total); items[], counted over every page (held) | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: seoWebsiteMetrics.metricsJson.listTotal (siteLinkFiling.ts:recordLinkListPage) and siteReferringDomainParts · Read: siteLinks.ts:linkListTotals (the newest day's largest listTotal) and listReferringDomains (total) · Worked out: held is the table's total; the line is hidden when held is at or over the total | VI34.5 |
| VI34.5 | Table count and footer | "N referring domains", the range shown and the page count. N is the distinct domains after search and filters. Past 2,500 rows read the footer uses the cut wording (showingRangeCut) | Source: saved supplier answer · Record: referring_domains_list · Field: items[].domain, counted over every page | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).domains · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: heldTo 2,500 rows strongest first, newestPerKey by domain, then the status, follow, dofollow and search filters, counted | VI34.4 |
| VI34.6 | Table: Domain | The linking website's domain, lowercased, cut to one line, whole on hover, at least 160 pixels | Source: saved supplier answer · Record: referring_domains_list · Field: items[].domain | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).domains · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: lowercased on filing | VI35.1 |
| VI34.7 | Table: Domain rank | The supplier's rank of the whole linking website, 0 to 1,000, "–" for none | Source: saved supplier answer · Record: referring_domains_list · Field: items[].rank | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).rank · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: none | VI35.2, VI35.3, VI37.9 |
| VI34.8 | Table: Backlinks | Links from that website to this one, as the supplier counted them, not the links held | Source: saved supplier answer · Record: referring_domains_list · Field: items[].backlinks | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).backlinks · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: none | VI35.2, VI35.4 |
| VI34.9 | Table: Spam score | The supplier's spam score for that website's links here, 0 to 100, "–" when none | Source: saved supplier answer · Record: referring_domains_list · Field: items[].backlinks_spam_score | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).spamScore · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: none | VI35.2 |
| VI34.10 | First seen (download, and under the website's own title, since 17 December 2026) | The day the supplier first saw it linking, "–" when none | Source: saved supplier answer · Record: referring_domains_list · Field: items[].first_seen | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).firstSeen · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: the first 10 characters as a day (dataForSeoLinkParsers.ts:dayOf) | VI35.1 |
| VI34.11 | Table: Status | Live or Lost (this list never says New) | Source: saved supplier answer · Record: referring_domains_list · Field: items[].lost_date | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).status · Read: siteLinkLists.ts:listReferringDomains → siteReferringDomainParts.ts:readReferringDomains · Worked out: LOST when lost_date is a day, else LIVE (dataForSeoLinkParsers.ts:groupFigures) | VI35.1 |
| VI34.12 | Download all (CSV) | Every row of every standing list, strongest first, in the table's order: website, rank, links, pages linking, spam score, first seen, lost, status, last checked. Up to the shared rowsPerDownload and siteExports.ts:MAX_EXPORT_BYTES = 6_000_000, a toast when cut. No newest-per-domain step, no 2,500 cut, no search or filters, so its rows can outnumber VI34.5 | As VI34.6 to VI34.11, every column | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains) · Read: siteExports.ts:exportSiteTable, case "domains" (readReferringDomains, paged) · Worked out: the table's sort only | none |

- **Links:** a row or its Domain cell opens VI35 (`backlinks/domains/domain?domain=…&back=…`). The eye's steps open VI34 filtered to Lost, VI37 and VI29. No figure on this page is a link.
- **States:** loading (table loading row; charts wait for their reads); no list yet ("No referring domains collected yet."); search or filter with no match ("No website matches that."); a chart with no month to draw (the "fills in" note); a website not checked yet (the layout's warning notice); a tracked website open here (its list is bought, so the table fills; its rows open VI35 with no backlinks, see VI35 States).
- **Against the source:**
  - The list: Admin → Websites → Collection (`/admin/websites/collection`, a cycle's lines at `/admin/websites/collection/[cycleId]`, super admin only, `seoCollectionReports.ts:listSeoPulls` and `listSeoCycleLines`) for the `referring_domains_list` request: its `taskArgsJson` (`backlinks_status_type: "all"`, `order_by: ["rank,desc"]`, its `limit` and `offset`), `status`, `rowsReturned`, `costUsd` and day. Each page of the list is its own request, 1,000 rows each.
  - The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed to the fields Hakken reads (`dataForSeoSlim.ts`), so the first check can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals. The answer is read by the internal `seoPullAnswers.ts:rowAnswer`.
  - The chart and menu count: the `backlinks_summary` request each run, its figures in `seoWebsiteMetrics` (`backlinks`, `referringDomains`, `referringMainDomains`, `rank`, `brokenBacklinks`), copied into `siteDaySummaries`.
  - By hand: open a few linking websites and find the link. Known reasons they differ: the supplier's crawler sees a page days or weeks after it changes; a link can have gone since the day checked; the list counts main websites where the summary also counts subdomains apart (`linkingDomains`); lost websites stay in the list while the summary's count is live only; Google Search Console's Links report counts differently again and is not this source.
- **The eye:** screen entry `visibility.backlinksDomains` in `convex/utils/sees/screenEntries/visibility.ts`; own findings `linkingWebsitesFindings` in `convex/utils/sees/own/visibilityLinkLists.ts`; page data `linkingWebsitesSees` in `convex/utils/sees/eyeData/visibilityLinkLists.ts`; the box's codes `domainsSees` in `convex/utils/sees/backlinks.ts` (tested in `convex/utils/sees/backlinks.test.ts`); period test `convex/utils/sees/visibilityRestPeriods.test.ts` on `src/test/fixtures/roninsVisibilityRest.json` (Ronins, 22 November 2026), headline "Websites linking to you now holds 9x% of the list's linking websites."

### VI35. Referring domains → a referring domain

- **Address:** `/app/sites/[siteId]/backlinks/domains/domain?domain=<domain>` (plus `back`, `by`, `status`, `follow` and `q`, with the table's `sort`, `dir`, `p` and `rows` keyed to the table "links") · **Opened from:** a row on VI34, and the eye's "winBack" and "seeStrongest" steps (`convex/utils/sees/backlinks.ts` lines 129 and 130).
- **Dates:** not dated. The header has no Dates menu; the page shows the newest list that names the domain.
- **Reads:**
  - `convex/siteLinkRecords.ts:linkingWebsiteRecord` (`siteId`, `domain`) → `siteReferringDomainParts` (through `referringDomainNamed`, the domain or the nearest parent domain, newest record first) and `siteBacklinks` (`by_site_pass_domain` for pass ALL, and the `search_text` search index for subdomains; pass ONE_PER_DOMAIN only when ALL holds none for this domain).
  - `convex/siteLinks.ts:linkListTotals` (`siteId`), for the eye.
  - `convex/siteLinkLists.ts:listReferringDomains` (`siteId`, `page: 1`, `rows: 10`, `status: "LIVE"`, `sort` rank or backlinks), the ten for the chart.
- **Limits:** `siteLinkRecords.ts:LINKS_SHOWN = 50` (backlinks listed at most), `SUBDOMAIN_LINKS_READ = 256`, `MAX_KEY = 500` (characters of the domain asked).
- **Controls:**
  - Chart Show (Select, address key `by`): Domain rank (opens here) or Backlinks. It changes the ten bars and which figure each bar is.
  - Table search ("Find a page…", address key `q`): any part of the linking page's address, in the browser.
  - Status tick list (`status`): Live and Lost. Live keeps every link that isn't Lost, so New links count as Live.
  - Link attribute tick list (`follow`): Dofollow and Nofollow, by each link's own `dofollow`.
  - Headings sort over the whole list (`useSiteSortedList`, table "links"): Page A to Z first, First seen newest first. Opens on First seen, newest first. Links to and Status do not sort.
  - Pager: `useSitePager` over the links held, 25, 50, 75 or 100 rows.
  - Download (CSV): `ListDownload` of every filtered and sorted row: referring page, links to, status, first seen.
- **Automated tests:** `convex/siteRecords.test.ts` ("a linking website's and an anchor's own screens"), `convex/chatAppEyes/visibility.test.ts`. No screen test renders this page.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI35.1 | Header | The domain, its status label (Live or Lost) and one line: First seen, Lost (when lost), pages with nofollow links, broken backlinks. Each piece is left out when the list has none | Source: saved supplier answer · Record: referring_domains_list · Field: items[].domain, items[].first_seen, items[].lost_date, items[].referring_pages_nofollow, items[].broken_backlinks | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).firstSeen, .lostDate, .nofollowPages, .brokenBacklinks, .status · Read: siteLinkRecords.ts:linkingWebsiteRecord → siteReferringDomainParts.ts:referringDomainNamed (the domain, else its nearest parent domain, newest record first) · Worked out: status as VI34.11 | VI34.6, VI34.10, VI34.11 |
| VI35.2 | Boxes: Domain rank, Backlinks, Referring pages, Spam score | The linking website's figures as the list holds them. Hidden, with "This website is not in the newest list of linking websites.", when no record names the domain or a parent | Source: saved supplier answer · Record: referring_domains_list · Field: items[].rank, items[].backlinks, items[].referring_pages, items[].backlinks_spam_score | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).rank, .backlinks, .referringPages, .spamScore · Read: siteLinkRecords.ts:linkingWebsiteRecord · Worked out: none | VI34.7, VI34.8, VI34.9 |
| VI35.3 | Chart: Against your other referring domains | Ten horizontal bars: the ten live websites linking here with the highest Domain rank, or the most backlinks, this one in orange. When this website isn't among the ten it takes the tenth's place with its own figure, even when it is Lost | Source: saved supplier answer · Record: referring_domains_list · Field: items[].rank or items[].backlinks, items[] without lost_date, the ten largest | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).rank, .backlinks · Read: siteLinkLists.ts:listReferringDomains (page 1, rows 10, status LIVE, sort by the Show choice) and linkingWebsiteRecord · Worked out: this website swapped into the tenth place when missing | VI34.7, VI34.8 |
| VI35.3a | Its hover and caption | A bar's website and figure; caption "Newest check · <day>", the list's day (website.day), not the header's Last checked | Source: saved supplier answer · Record: referring_domains_list · Field: the request's day (seoDataPulls, the collection's planned day) | Fetched: seoCollectionActions.ts:sendNextBatch, referring_domains_list (limit 1,000 a page, backlinks_status_type all, order_by rank,desc), every 30 days · Saved: siteReferringDomainParts (seoCollectionParse.ts:parseSeoResult → siteLinkFiling.ts:fileSiteLinkPull → writeReferringDomains, after dataForSeoLinkParsers.ts:parseReferringDomains).day (sitePagedLists.ts:listPageOf) · Read: linkingWebsiteRecord · Worked out: none | none |
| VI35.4 | Table: Backlinks, and its count | "N of M backlinks": N rows held after filters, at most 50 (siteLinkRecords.ts:LINKS_SHOWN), M the supplier's backlinks from this website. "50 of 1,958" is normal | Source: saved supplier answer · Record: backlinks_all (else backlinks_list) · Field: items[] with domain_from equal to the domain or under it, counted (N); Record: referring_domains_list · Field: items[].backlinks (M) | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList) · Read: siteLinkRecords.ts:linkingWebsiteRecord (by_site_pass_domain, the search_text index for subdomains, linksBy) · Worked out: ALL first, ONE_PER_DOMAIN only when ALL holds none for the domain, cut to 50, strongest first | VI34.8 |
| VI35.5 | Table columns | Page (the linking page's address, blue, opens VI36), Links to (the page here, opens VI11), Status (Live, New or Lost), First seen. Pages on http:// keep "http://" and show as their own row | Source: saved supplier answer · Record: backlinks_all (else backlinks_list) · Field: items[].url_from, items[].url_to, items[].is_lost, items[].is_new, items[].first_seen | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).urlFrom, .pageTo, .status, .firstSeen · Read: siteLinkRecords.ts:linkingWebsiteRecord · Worked out: pageTo is url_to's path; status LOST when is_lost, NEW when is_new, else LIVE | VI36.1, VI36.2, VI36.3, VI36.6 |

- **Links:** a row and its Page cell open VI36 (`backlinks/domains/domain/link?link=<id>`); Links to opens VI11 (`keywords/pages/page?path=`); Back returns to the address it came from, or to VI34.
- **States:** no `domain` in the address ("No website chosen", whose line still names All backlinks, a page removed on 30 November 2026); loading; the domain in no list (the notice, no boxes, no chart, the table may still list links); no links held ("None of these links are among the ones kept for this website: its strongest links, up to its limit."); a search or filter with no match ("No backlink matches that."); a tracked website open here: its links (`siteBacklinks`) are never bought (`seoBuyingRules.ts`), so the table is always empty while the boxes fill.
- **Against the source:** The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed to the fields Hakken reads (`dataForSeoSlim.ts`), so the first check can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals. The referring domains request as in VI34, and the every-link requests (`backlinks_all`, `mode: "as_is"`, strongest linking website first, 1,000 a request up to `backlinksPerSite`) or the one-per-website request (`backlinks_list`) for the links. Open the linking website and find the links listed. Known reasons they differ: the 50 shown are the strongest kept, not all M; the list and the links may come from different days, so the header's status and the links' statuses can disagree; a lost website keeps its row until the supplier drops it.
- **The eye:** `visibility.backlinksDomain` (screen entries file as above); own findings `linkingWebsiteFindings` in `own/visibilityLinkLists.ts`; page data `linkingWebsiteSees`; box codes `domainRecordSees` (`utils/sees/backlinks.ts`); period test `visibilityRestPeriods.test.ts`, headline "mei.org.uk holds 28.1% of the list's links."

### VI36. A referring domain → a backlink

- **Address:** `/app/sites/[siteId]/backlinks/domains/domain/link?link=<siteBacklinks id>` · **Opened from:** a row on VI35.
- **Dates:** not dated; one link as the newest list holds it.
- **Reads:** `convex/siteLinkRecords.ts:backlinkRecord` (`siteId`, `link`) → `siteBacklinks` by id, answered only when the row is this website's; `linkingWebsiteRecord` (`siteId`, `domain` = the link's `domainFrom`) for the eye.
- **Controls:** none.
- **Automated tests:** `convex/siteRecords.test.ts` (another company's id and a bad id answer null), `convex/siteLinks.test.ts` ("one company never sees another's links"), `convex/chatAppEyes/visibility.test.ts`. No screen test renders this page.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI36.1 | Header | "A backlink from <domain>" and its status (Live, New or Lost) | Source: saved supplier answer · Record: backlinks_all (else backlinks_list) · Field: items[].domain_from, items[].is_lost, items[].is_new | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).domainFrom, .status · Read: siteLinkRecords.ts:backlinkRecord (by id, this website's rows only) · Worked out: status as VI35.5 (dataForSeoLinkParsers.ts line 131) | VI35.5 |
| VI36.2 | Referring page | The linking page's address, opening the real page in a new tab (nofollow), one line, whole on hover | Source: saved supplier answer · Record: backlinks_all · Field: items[].url_from | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).urlFrom · Read: siteLinkRecords.ts:backlinkRecord · Worked out: shown as its address (pageAddress) | VI35.5 |
| VI36.3 | Links to | The page here, blue, opening VI11; "/" for the home page | Source: saved supplier answer · Record: backlinks_all · Field: items[].url_to | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).pageTo · Read: siteLinkRecords.ts:backlinkRecord · Worked out: the path of url_to | VI35.5, VI11 |
| VI36.4 | Anchor text, Link attribute, Where on the page | The link's words ("Empty anchor" for none), Dofollow or Nofollow, and Menu, Header, Footer, Main text or Sidebar (any other place as sent) | Source: saved supplier answer · Record: backlinks_all · Field: items[].anchor, items[].dofollow, items[].semantic_location | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).anchor (trimmed, at most 300 characters), .dofollow, .location · Read: siteLinkRecords.ts:backlinkRecord · Worked out: the place named from five known words | none |
| VI36.5 | Spam score, Page rank, Backlinks from this page | The link's spam score; "Page rank", which shows linkRank, the link's own rank, not pageRank; the supplier's links count | Source: saved supplier answer · Record: backlinks_all · Field: items[].backlink_spam_score, items[].rank (shown as Page rank; the page's own rank is items[].page_from_rank), items[].links_count | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).spamScore, .linkRank, .linksOnPage · Read: siteLinkRecords.ts:backlinkRecord · Worked out: none | none |
| VI36.6 | First seen, Last seen | The supplier's first and last days seeing the link, "–" for none | Source: saved supplier answer · Record: backlinks_all · Field: items[].first_seen, items[].last_seen | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_all (mode as_is, 1,000 a page up to backlinksPerSite) or backlinks_list (one per domain) · Saved: siteBacklinks (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, pass ALL or ONE_PER_DOMAIN, after dataForSeoLinkParsers.ts:parseBacklinkList).firstSeen, .lastSeen · Read: siteLinkRecords.ts:backlinkRecord · Worked out: the first 10 characters as a day | VI35.5 |

- **Links:** Referring page opens the other website; Links to opens VI11; Back returns to VI35.
- **States:** no `link` ("No backlink chosen"); loading; an id that is another company's, not an id, or a link a newer list has replaced (each refile writes new rows and clears the old, so an old bookmark goes blank): "This backlink isn't in the newest check any more."
- **Against the source:** The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed to the fields Hakken reads (`dataForSeoSlim.ts`), so the first check can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals. The `backlinks_all` (or `backlinks_list`) request for this website. By hand: open the referring page, view its source, find the link to the page here, its `rel` (nofollow, sponsored, ugc) and where it sits. Known reasons they differ: the page may have changed since the supplier's last visit (Last seen); the supplier's "where on the page" is its own reading of the page's parts.
- **The eye:** `visibility.backlinksLink`; own findings `backlinkFindings` in `own/visibilityLinkLists.ts`; page data `backlinkSees`; box codes `backlinkRecordSees`; period test `visibilityRestPeriods.test.ts`, headline starting "This backlink: page rank".

### VI37. Visibility → Backlinks → Broken backlinks

- **Address:** `/app/sites/[siteId]/backlinks/broken` · **Opened from:** the menu and the eye's step on every Backlinks page.
- **Dates:** not dated. The table is the newest broken links list; the chart is the last 12 months.
- **Reads:**
  - `convex/siteLinkLists.ts:listBrokenBacklinks` (`siteId`, `page`, `rows`, `search?`, `sort` from, code or domainRank, `direction`) → `siteBacklinks` by `by_site_pass_rank` with pass BROKEN, strongest linking website first, `take(2_501)`, then the newest row per page, target and anchor (`newestPerKey`).
  - `convex/siteLinks.ts:linkListTotals` (`siteId`) → `seoWebsiteMetrics` `listTotal` for `backlinks_broken`.
  - `convex/siteCharts.ts:siteSeries` through `useYearSeries` (as VI34) → `siteDaySummaries.brokenBacklinks`.
  - The menu count: `getMySite` → `counts.brokenBacklinks` = the newest link row's `brokenBacklinks` in `siteDaySummaries`.
- **Limits:** `siteLinkLists.ts:LINK_LIST_READ = 2_500`; the list is bought every 30 days, 1,000 rows a request up to `backlinksPerSite` and never under 1,000 (`sitePagedLists.ts`, `backlinks_broken`); `siteFigures.ts:SERIES_DAYS = 800`.
- **Controls:**
  - Chart Compare: Your website only (opens here) and Tracked websites only. No Last year: the chart is given no `years`. One figure, Broken backlinks, so Show has one choice.
  - Table search ("Find a website, page or anchor text…", `q`): word starts of the linking website, linking page, anchor text and the broken page, server side.
  - Headings sort over the whole list: Page (the linking website A to Z first, then its page), Status code (largest first, so server errors before 404s) and Domain rank (strongest first). Opens on Domain rank. Broken page and Anchor text do not sort.
  - Pager: server pager, 25, 50, 75 or 100 rows.
  - Download all (CSV): `exportSiteTable` `kind` "broken": linking website, linking page, broken page, answer, anchor, domain rank, first seen, last checked. Ignores the search.
- **Automated tests:** `convex/siteLinks.test.ts` ("link lists", "one company never sees another's links"), `convex/siteSorting.test.ts` ("Broken backlinks and one link per website"), `src/app/(dashboard)/app/sites/[siteId]/siteCompetitorNotCollected.test.tsx` (the tracked website notice), `YearChart.test.tsx`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI37.1 | Menu count beside Broken backlinks | Broken backlinks at the newest check, as the supplier's summary counts them | Source: saved supplier answer · Record: backlinks_summary · Field: result[0].broken_backlinks | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_summary for the host (dataForSeoRegistry.ts:seoSiteOperationParams), every run · Saved: seoWebsiteMetrics.metricsJson (seoCollectionParse.ts:writeSeoMetrics after dataForSeoParsers.ts:parseBacklinksSummary), copied to siteDaySummaries by siteDayFigures.ts:syncDayFigures.brokenBacklinks · Read: sites.ts:getMySite → siteFigures.ts:latestFigures · Worked out: the newest of the last 21 day rows with a link figure | VI2, VI37.2 |
| VI37.2 | Chart: Broken backlinks over time | A point a month for 12 months, the month's last value. Counted from Hakken's own collection only, since 23 September 2026: the bought link history carries no broken count, so earlier months are empty | Source: saved supplier answer · Record: backlinks_summary, each run · Field: result[0].broken_backlinks | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_summary for the host (dataForSeoRegistry.ts:seoSiteOperationParams), every run · Saved: seoWebsiteMetrics.metricsJson (seoCollectionParse.ts:writeSeoMetrics after dataForSeoParsers.ts:parseBacklinksSummary), copied to siteDaySummaries by siteDayFigures.ts:syncDayFigures.brokenBacklinks · Read: siteCharts.ts:siteSeries → siteFigures.ts:seriesFor · Worked out: the latest row of each month | VI37.1 |
| VI37.2a | Hover, axis, gaps, comparison | Month and figure; all 12 months along the bottom; a month with none left empty, the line drawn through it. Tracked websites draws each tracked website's summary count, yours orange: backlinks_summary is bought for them, though their broken list isn't | As VI37.2, for each tracked website's own backlinks_summary request | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_summary for the host (dataForSeoRegistry.ts:seoSiteOperationParams), every run, for each tracked website · Read: siteCharts.ts:siteSeries with withRivals · Worked out: as VI37.2 | none |
| VI37.3 | Held line | "N of the M in this list are kept…", only with no search, and only when held is under the total | Source: saved supplier answer · Record: backlinks_broken · Field: result[0].total_count (the total); items[], counted over every page (held) | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: seoWebsiteMetrics.metricsJson.listTotal (siteLinkFiling.ts:recordLinkListPage) and siteBacklinks pass BROKEN · Read: siteLinks.ts:linkListTotals and listBrokenBacklinks (total) · Worked out: held is the table's total | VI37.4 |
| VI37.4 | Table count and footer | Broken links held after the search; cut wording past 2,500 rows read. Not the menu count: the list and the summary are separate requests and can disagree | Source: saved supplier answer · Record: backlinks_broken · Field: items[], counted over every page | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: siteBacklinks with pass BROKEN (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, after dataForSeoLinkParsers.ts:parseBacklinkList) · Read: siteLinkLists.ts:listBrokenBacklinks · Worked out: heldTo 2,500 strongest first, newestPerKey by url_from, url_to and anchor, then the search, counted | VI37.3 |
| VI37.5 | Table: Page | The linking page's address (its website too), opening the other website, one line, cut, whole on hover | Source: saved supplier answer · Record: backlinks_broken · Field: items[].url_from | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: siteBacklinks with pass BROKEN (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, after dataForSeoLinkParsers.ts:parseBacklinkList).urlFrom · Read: siteLinkLists.ts:listBrokenBacklinks · Worked out: shown as its address (pageAddress) | none |
| VI37.6 | Table: Broken page | The page here the link points at, blue, "/" for the home page | Source: saved supplier answer · Record: backlinks_broken · Field: items[].url_to | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: siteBacklinks with pass BROKEN (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, after dataForSeoLinkParsers.ts:parseBacklinkList).pageTo · Read: siteLinkLists.ts:listBrokenBacklinks · Worked out: the path of url_to | VI11 |
| VI37.7 | Table: Status code | What the supplier got for the broken page, such as 404, "–" for none | Source: saved supplier answer · Record: backlinks_broken · Field: items[].url_to_status_code | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: siteBacklinks with pass BROKEN (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, after dataForSeoLinkParsers.ts:parseBacklinkList).statusCode · Read: siteLinkLists.ts:listBrokenBacklinks · Worked out: none | none |
| VI37.8 | Table: Anchor text | The link's words, cut at 28 characters, whole on hover, "–" for none | Source: saved supplier answer · Record: backlinks_broken · Field: items[].anchor | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: siteBacklinks with pass BROKEN (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, after dataForSeoLinkParsers.ts:parseBacklinkList).anchor (trimmed, at most 300 characters) · Read: siteLinkLists.ts:listBrokenBacklinks · Worked out: none | none |
| VI37.9 | Table: Domain rank | The linking website's rank, 0 to 1,000 | Source: saved supplier answer · Record: backlinks_broken · Field: items[].domain_from_rank | Fetched: seoCollectionActions.ts:sendNextBatch, backlinks_broken (mode as_is, filters is_broken = true, order_by domain_from_rank,desc), every 30 days · Saved: siteBacklinks with pass BROKEN (siteLinkFiling.ts:fileSiteLinkPull → writeBacklinks, after dataForSeoLinkParsers.ts:parseBacklinkList).domainRank · Read: siteLinkLists.ts:listBrokenBacklinks · Worked out: none | VI34.7 |

- **Links:** a row opens VI11 for the broken page (`kind: "page"`); the Broken page cell opens the same; the Page cell opens the linking page on its website in a new tab. The eye's steps as on VI34.
- **States:** loading; none found ("No broken backlinks found. Good."); no match ("No backlink matches that."); no month to draw; a tracked website open here: the page shows only its header and "Broken backlinks are found for your own websites only, since only you can fix them." with a link to the same page of the website it is measured against (`CompetitorNotCollected`). Its queries still run underneath and answer empty.
- **Against the source:** the `backlinks_broken` request (`mode: "as_is"`, `filters: ["is_broken", "=", true]`, strongest first; it sets no `backlinks_status_type`, so the supplier's default applies, unconfirmed which) in Admin → Websites → Collection. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed to the fields Hakken reads (`dataForSeoSlim.ts`), so the first check can only be run within 7 days of the collection that bought it. After that, what's left is the request row and the `seoWebsiteMetrics` totals. By hand: open the broken page on the website and read its status; open the linking page and find the link. Known reasons they differ: the page may have been fixed or redirected since the check; the supplier saw the status on its own visit; the summary's `broken_backlinks` (menu and chart) and the list's rows are counted apart.
- **The eye:** `visibility.backlinksBroken`; own findings `brokenLinksFindings` in `own/visibilityLinkLists.ts`; page data `brokenLinksSees`; box codes `brokenSees`; period test `visibilityRestPeriods.test.ts`, headline "Broken links: 1 of all 6972 links, 0.01%."

### VI38. Overview → a feature's searches

- **Address:** `/app/sites/<siteId>/google/features/feature?feature=<feature>` · **Opened from:** VI2.3 (In Google's AI Overviews) only. `featured_snippet` and `local_pack` are reachable only by typing the address or from an eye step.
- **Dates:** no Dates menu. Each search's newest feature row.
- **Reads:** `convex/siteRecords.ts:featureKeywords` (`siteId`, `feature`, `sort`, `direction`, `page`, `rows`) → `siteKeywordFeatures` (`by_site_feature_keyword`, up to `siteRecords.ts:FEATURE_LIST_READ = 15000`, then cut), the keyword list's compact copy (`readKeywordCopy`, built by `siteListCopyBuilders.ensureSiteListCopy` if missing) for organic position and searches a month; `getMySite.coverage.features` for the note
- **Controls:** sort headings; the server pager.
- **Automated tests:** `src/app/(dashboard)/app/sites/_components/siteRecordLinks.test.tsx`, `convex/siteListCopies.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI38.1 | Title | "Linked in the AI Overview", "In the answer box at the top" or "In the map of local businesses", from the `feature` in the address | Source: none, Hakken's own · Check: the address's feature against the title | Fetched: none · Saved: none · Read: the address · Worked out: none | none |
| VI38.2 | Held-of note | "{held} of the {total} searches showing this website here, across everything it ranks for, are in the keyword list held." Shown only when the list is held in part and the table's total is below the supplier's count | Source: saved supplier answer · Record: domain_ranked_keywords · Field: result[0].metrics.ai_overview_reference.count, featured_snippet.count or local_pack.count | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host (domain_ranked_keywords) · Saved: seoWebsiteMetrics.metricsJson.aiOverviewRefs, featuredSnippets, localPacks; siteDaySummaries · Read: sites.ts:getMySite → coverageOf (coverage.features) · Worked out: held is the table's rows | VI2.3 |
| VI38.3 | Table | Search, Place in the feature, Ranking below it, Searches a month, Page. One row per search (the newest row when two lists hold it). Ranking below is blank when the search is LOST | Source: saved supplier answer · Record: domain_ranked_keywords_list · Field: result[0].items[].keyword_data.keyword and result[0].items[].ranked_serp_element.serp_item.rank_absolute and serp_item.url where serp_item.type is the feature; ranking below: serp_item.rank_group where serp_item.type = organic; searches: keyword_data.keyword_info.search_volume ; Source: a Google search · Search: the row's search · Country: the website's place · Figure: position of the row's page in the feature | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/dataforseo_labs/google/ranked_keywords/live for the host, 1,000 rows a request, item_types organic, featured_snippet, local_pack and ai_overview_reference (domain_ranked_keywords_list) · Saved: siteKeywordFeatures.position and page (siteKeywordList.ts:writeListPage); siteKeywordRanks.position and volume (siteRankings.ts:fileKeywordRank) · Read: siteRecords.ts:featureKeywords → readFeatureKeywords (15,000 rows), readKeywordCopy · Worked out: the newest row per search | VI2.3, VI7 |

- **Table:** opens on Searches a month, most first. Headings that sort: Search (A to Z), Place in the feature, Ranking below it (top first), Searches a month. Page doesn't sort. Server pager (`useSiteListPage`), 25/50/75/100 with an exact total; "preparing" shows the loading row while the copy is built. No search box.
- **Links:** a row or a search opens VI7; Page opens VI11.
- **States:** an unknown feature: a "nothing chosen" header (its body still says "Open a figure on Search features", a page that was removed); no rows: "No search in this website's keyword list shows it here yet."
- **Against the source:** the rows come from the keyword list request `domain_ranked_keywords_list` (`seoDataPulls`), each search's SERP features. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. To check one, search it on Google in the website's place and look for the AI Overview citing the page; AI Overviews change from one search to the next and by location, so a miss on one search proves little.
- **The eye:** key `visibility.googleFeature`, no entry of its own (the `google` prefix's writer, INSIGHTS_SEARCH); seen built by `featureRecordSees`; no own findings; no period test.

### VI39. One AI answer

- **Address:** `/app/sites/<siteId>/ai/answers/answer?answer=<id>` · **Opened from:** VI40's "Answers that read it" table, VI20 (its answers table), an eye step. Back goes to Generative Search → Mentions when opened from nowhere (`siteRecordLinks.ts`, `elsewhere`).
- **Dates:** no Dates menu. One answer.
- **Reads:** `convex/siteAnswers.ts:answerRecord` (`siteId`, `answerId`) → `aiAnswerTexts` (kept 90 days) or `aiAnswers`, the company's question through `holdLists.ts:holdQuestion`, `aiCitations` (sources once the text is gone), `promptFanOutQueries` (newest `siteAnswers.ts:SEARCHES_SHOWN = 25` for the question and engine), brand names; `convex/siteAnswerShown.ts:answerShown` (`siteId`, `answerId`) → `seoDataPulls` (its `operationId` says app, model or Google AI Mode page), `aiAnswerIndex` (the other assistants' answers that day), `aiAnswerExtras` (businesses, pages read, searches), `siteKeywordRanks`, `websiteKeywords`
- **Controls:**
  - Where it was asked: a row of buttons, one per assistant that answered the same question the same day. Choosing one replaces the address with that answer.
  - Tracked tick ("Every check") on each search an app ran. Ticking adds it to the website's tracked keywords (`siteFanOutTracking.ts:trackSiteFanOutQuery`); unticking takes it off and queues a first check.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/siteAuditFixes.test.tsx`, `ai/aiAppsLook.test.tsx`, `convex/siteAnswersKept.test.ts`, `convex/siteRecords.test.ts`, `convex/siteFanOut.test.ts`, `convex/aiAppsLoad.test.ts`, `convex/siteAuditFixes.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI39.1 | Header | The question, "What {engine} said, word for word, when asked this on {day}." and how it treated the website (Recommended, Named, Warned against, Not named). The stance reads warned first, then recommended, then named (`siteShapes.ts:answerStance`) | Source: the saved answer · Check: whether the text names the website, and whether it recommends it or warns against it, read by hand | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswers.named, recommended, warnedAgainst (seoCollectionParse.ts:fileSeoResult, findBrandMentions, seoJudgments.ts:judgeStances, websiteTrackingStats.ts:recordAnswer) · Read: siteAnswers.ts:answerRecord · Worked out: siteShapes.ts:answerStance | none |
| VI39.2 | Where you came | "{place} of {n}" or "Not named"; for an app answer with cards, the website's place among the businesses shown | Source: the saved answer · Check: the order in which the businesses' names first appear in the text, or the order of the cards | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswers.named (in order found) · Read: siteAnswerShown.ts:answerShown · Worked out: the website's place in named, of named's length | none |
| VI39.3 | App figures | Businesses it showed, Pages it read ("It cited {n} of them"), Searches it ran | Source: saved supplier answer · Record: ai_app_chatgpt or ai_app_gemini · Field: result[0].items[] of type chat_gpt_local_businesses, their items[].title counted; result[0].search_results[].url, counted; result[0].fan_out_queries[], counted | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswerExtras.businesses (20 kept), read (50 kept), searches (aiAnswerExtras.ts:writeAnswerExtras after aiShownParse.ts:parseShownAnswer) · Read: siteAnswerShown.ts:answerShown · Worked out: counted | VI40.2 |
| VI39.4 | Model and page figures | Sources it cited ("{n} of them yours"), Searches it ran, How it was asked; on Google AI Mode, Your Google position and Your map place always show a dash. Searches falls back to the question's 25 newest fan-out queries when the answer kept none | Source: saved supplier answer · Record: ai_citation_claude, ai_citation_perplexity or ai_citation_ai_mode · Field: models: result[0].items[].sections[].annotations[].direct_url (else url), counted; result[0].fan_out_queries[], counted; AI Mode: result[0].items[] of type ai_overview, references[].url not on google.com, counted | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswerTexts.sources (siteAnswers.ts:fileAnswerText), aiCitations (seoCollectionParse.ts:writeAiCitations), promptFanOutQueries (seoCollectionParse.ts:writeFanOutQueries) · Read: siteAnswers.ts:answerRecord (25 searches) · Worked out: counted; yours by host | none |
| VI39.5 | The answer | The words, with the brand's names marked; past 90 days, a note that the wording isn't kept | Source: the saved answer · Check: the text against result[0].items[] whose type ends _text, their markdown (apps); items[].sections[].text (models); items[] of type ai_overview, markdown (AI Mode) | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswerTexts.text (siteAnswers.ts:fileAnswerText, cleared after 90 days) · Read: siteAnswers.ts:answerRecord · Worked out: brand names marked | none |
| VI39.6 | Tables | App: Businesses (Place, Business, Rating, Reviews, On Google Maps for this search), Pages it read (Page, Whose, In the answer), Searches it ran (Search, Position, Tracked). Otherwise: Sources (Page, Whose). "On Google Maps" always says not tracked | As VI39.3 and VI39.4; rating: Field: chat_gpt_local_businesses items[].rating.value; reviews: items[].reviews_count or rating.votes_count; position: As VI38.3, for the search's organic place ; Source: a Google search · Search: the row's search · Country: the website's place · Figure: position of the website | Fetched: seoCollectionActions.ts:sendNextBatch, asks each assistant the company's questions (ai_app_chatgpt, ai_app_gemini, ai_citation_claude, ai_citation_perplexity, ai_citation_ai_mode) · Saved: aiAnswerExtras; siteKeywordRanks.position (read directly, LOST rows included) · Read: siteAnswerShown.ts:answerShown · Worked out: whose by host against the website and its tracked websites | VI40.6, VI7 |

- **Tables:** Businesses opens on Place (top first); Place, Rating and Reviews sort. Pages it read doesn't sort. Searches opens on Position (top first); only Position sorts. Sources doesn't sort. Each uses `useSitePager` and shows a pager footer only past one page. No search boxes. Up to three tables on one page.
- **Links:** a business: your own opens Local (unconfirmed which screen), another opens VI20; a page read opens VI40; a search opens VI7; a source on this website opens VI11; another website's source → its live address, and its "Whose" → `radar/sources/website`, which forwards to Generative Search → Brand radar → a website.
- **States:** a bad id: a "nothing chosen" header (its body still says "Open an answer from Full answers", a page that was removed); not this company's question or another place: "not found" header; past 90 days the words, businesses, pages read and other assistants are gone, the stance and sources stay.
- **Against the source:** the answer's request is its `pullId` row in `seoDataPulls`: `ai_app_chatgpt` or `ai_app_gemini` for an app, `ai_citation_ai_mode` for Google's page, `ai_citation_claude` or `ai_citation_perplexity` for a model. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. Its words are kept 90 days (`keepRules.ts`: `aiAnswerTexts`, `aiAnswerExtras`, `aiAnswerIndex`), who it named for ever (`aiAnswers`). Asking the assistant again won't give the same words: answers change with each run, the model version, location and signed-in history.
- **The eye:** key `visibility.aiAnswer`, no entry of its own (the `ai` prefix's writer, INSIGHTS_AI_VISIBILITY); seen built by `answerSees`; no own findings; no period test.

### VI40. A page AI answers read

- **Address:** `/app/sites/<siteId>/ai/read/page?url=<address>` · **Opened from:** VI39's "Pages it read", its own "Cited instead" rows. Back goes to Generative Search → Your pages when opened from nowhere.
- **Dates:** no Dates menu. The newest four ChatGPT app answers to each question, plus Brand radar's readings.
- **Reads:** `convex/siteAiPageDetail.ts:aiPageDetail` (`siteId`, `url`) → `siteAiApps.ts:appAnswers` (the company's active questions through `holdLists`, up to the smaller of `utils/promptLimits.ts:MAX_PROMPTS_PER_WEBSITE = 1000` and the company's `promptsPerSite`; per question the newest `siteAiApps.ts:ANSWERS_READ = 4` ChatGPT app answers in `aiAnswerIndex`, with `aiAnswerExtras`), `aiCitations` (`citedSourcesOf`), Brand radar readings (`readings`) for the questions Google's AI quotes it for, the tracked websites (`myRivals`)
- **Controls:**
  - View buttons, kept in the address as `view`: "Answers that read it · {n}", "Cited instead · {n}", "Google's AI · {n}". Each shows its own table.
  - Search box inside the table: matches a question's words, or a page's address or host.
- **Automated tests:** `src/app/(dashboard)/app/sites/[siteId]/detailLook.test.tsx`, `src/hakken-sees-drift.test.ts`, `convex/siteAiPageDetail.test.ts`, `convex/aiAppsLoad.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| VI40.1 | Header | The page's address, whose it is (your page, a tracked website's, a page on another host), "read {n}, cited {n}" | As VI40.2; whose: Source: none, Hakken's own · Check: the page's host against the website and its tracked websites | Fetched: as VI40.2 · Saved: aiAnswerExtras.read · Read: siteAiPageDetail.ts:aiPageDetail → readAiPageDetail · Worked out: whose by host | VI40.2 |
| VI40.2 | Read by ChatGPT | Answers that read it, and how many cited it. Read counts each answer once | Source: saved supplier answer · Record: ai_app_chatgpt · Field: result[0].search_results[].url holding the page, answers counted; cited: result[0].sources[].url holding the page, answers counted | Fetched: seoCollectionActions.ts:sendNextBatch, asks the ChatGPT app the company's questions (ai_app_chatgpt) · Saved: aiAnswerExtras.read (aiAnswerExtras.ts:writeAnswerExtras), aiCitations (seoCollectionParse.ts:writeAiCitations) · Read: siteAiPageDetail.ts:aiPageDetail → siteAiApps.ts:appAnswers (4 newest answers a question), siteAnswers.ts:citedSourcesOf · Worked out: answers counted by pageKeyOfUrl | VI39.3 |
| VI40.3 | How often it wins | Cited over read as a percent; under it the top page cited instead and its own rate. A dash when never read | As VI40.2, cited over read | Fetched: as VI40.2 · Saved: as VI40.2 · Read: siteAiPageDetail.ts:aiPageDetail · Worked out: cited ÷ read | none |
| VI40.4 | Cited instead | The host most often cited when this page was read and left out, and how many times | Source: saved supplier answer · Record: ai_app_chatgpt · Field: result[0].sources[].url of answers whose search_results hold the page and whose sources don't, counted by page | Fetched: as VI40.2 · Saved: aiCitations · Read: siteAiPageDetail.ts:aiPageDetail · Worked out: counted by page, most first | VI40.6 |
| VI40.5 | Quoted by Google's AI | Brand radar questions whose AI Overview quotes the page | Source: saved supplier answer · Record: radar_mentions · Field: result[0].items[].question where result[0].items[].sources[].url holds the page, counted | Fetched: seoCollectionActions.ts:sendNextBatch, asks /v3/ai_optimization/llm_mentions/search/live for the website (radar_mentions) · Saved: brandRadarQuestionParts.questions and pages (brandRadar.ts:fileRadarPull → parseRadar → writeRadar, 10 sources a question) · Read: siteAiPageDetail.ts:aiPageDetail → siteBrandRadar.ts:readings, questionsOf · Worked out: questions holding the page counted | VI40.6 |
| VI40.6 | Tables | Answers (Question, Asked, In the answer); Cited instead (Page, Whose, Times cited instead); Google's AI (Question, Asked a month, You came). "You came" is the website's order among those named | As VI40.2, VI40.4 and VI40.5; asked a month: Record: radar_mentions · Field: result[0].items[].ai_search_volume; you came: Source: the saved answer · Check: the order the businesses' names first appear in result[0].items[].answer | Fetched: as VI40.2 and VI40.5 · Saved: as VI40.2 and VI40.5, plus brandRadarQuestionParts.firstAt · Read: siteAiPageDetail.ts:aiPageDetail · Worked out: you came = place by firstAt | VI39 |

- **Tables:** Answers opens on Asked, newest first; Question and Asked sort. Cited instead opens on Times, most first; Page, Whose and Times sort. Google's AI opens on Asked a month, most first; Question and Asked a month sort. Each uses `useSitePager` 25/50/75/100 and has a download.
- **Links:** an answer → VI39; a page cited instead → VI40 for that page; its Whose opens VI20 keyed by host for a tracked website, else `radar/sources/website`, which forwards to Generative Search → Brand radar; a question → `radar/question`, which forwards to Generative Search → Brand radar → a question; "Visit" → the live page.
- **States:** no `url`: a "nothing chosen" header; loading block; each table's empty line ("noMatch" when searching).
- **Against the source:** each answer's `seoDataPulls` row (`ai_app_chatgpt`); the questions' row is `radar_mentions`. The saved supplier answer (`seoPullAnswers`, by the request in `seoDataPulls`) is kept only 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and slimmed (`dataForSeoSlim.ts`), so check 1 can only be run within 7 days of the collection that bought it; after that, what's left is the request row and `seoWebsiteMetrics` totals. Only answers inside 90 days count, as `aiAnswerExtras` is cleared then. Asking ChatGPT again won't reproduce which pages it reads.
- **The eye:** key `visibility.aiPage`, no entry of its own (the `ai` prefix's writer); seen built in `readAiPageDetail`; no own findings; no period test.

## Forwards

Each of these addresses opens nothing of its own. It replaces itself with the address below, the whole query kept
(`?period=…` and the rest), so a bookmark keeps its dates. Paths are under `/app/sites/<site id>/` unless they start
with `/app/generative-search/<site id>/`. Most use `src/app/(dashboard)/app/sites/_components/SiteForward.tsx`; the
ones into Generative Search build their address with `convex/utils/generativeSearchPaths.ts`.

| Old address | Lands on | Why it forwards |
|---|---|---|
| `assets` | Overview (VI2) | Your assets came off, 30 Nov 2026 |
| `your-pages` | `keywords/pages` (VI10) | Your pages came off, 30 Nov 2026 |
| `ai/demand` | Overview (VI2) | AI demand came off, 24 Nov 2026 |
| `ai/mentions` | `/app/generative-search/<site id>/mentions` | Mentions moved, 24 Nov 2026 |
| `ai/answers` | Generative Search Mentions, or `…/mentions/question` when the address has `?question=` | Full answers came off, 30 Nov 2026 |
| `ai/share-of-voice` | `/app/generative-search/<site id>/businesses` | Share of voice moved into Businesses, 25 Nov 2026 |
| `ai/businesses` | `/app/generative-search/<site id>/businesses` | Businesses recommended moved, 25 Nov 2026 |
| `ai/sources` | `/app/generative-search/<site id>/your-pages` | Sources cited moved, 25 Nov 2026 |
| `ai/read` | `/app/generative-search/<site id>/your-pages` | Read but not cited moved, 25 Nov 2026 |
| `ai/searched` | `/app/generative-search/<site id>/fan-out` | Fan-out queries moved, 24 Nov 2026 |
| `radar` | `/app/generative-search/<site id>/brand-radar` | Brand radar moved, 26 Nov 2026 |
| `radar/sources` | `/app/generative-search/<site id>/brand-radar/websites` | As above |
| `radar/gaps` | `/app/generative-search/<site id>/brand-radar/gaps` | As above |
| `radar/question` | `/app/generative-search/<site id>/brand-radar/question` | As above |
| `radar/sources/website` | `/app/generative-search/<site id>/brand-radar/website` | As above |
| `google/searches` | `keywords` (VI6) | Google results came off, 30 Nov 2026 |
| `google/questions` | `keywords` (VI6) | As above |
| `google/moves` | `keywords/new-lost` (VI14) | As above |
| `google/above` | `competitors/map` (VI27) | As above |
| `google/features` | Overview (VI2) | As above. One feature's searches (`google/features/feature`, VI38) stays |
| `google/fan-out` | `/app/generative-search/<site id>/fan-out` | As above |
| `paid`, `paid/keywords` | Overview (VI2) | Paid search came off, 30 Nov 2026 |
| `mentions`, `mentions/listed`, `mentions/rivals` | Overview (VI2) | Web mentions came off, 30 Nov 2026 |
| `competitors/organic`, `competitors/suggested` | `competitors/map` (VI27) | Organic and Suggested competitors came off, 1 Dec 2026 |
| `local/activity` | `local/market` (VI19) | Rival activity joined Local competitors, 1 Dec 2026 |
| `drafts/<draft id>` | `local` (VI16) | A drafted fix's page went with Insights, 4 Dec 2026 |
| `backlinks` (Summary), `backlinks/all`, `backlinks/anchors`, `backlinks/anchors/anchor`, `backlinks/compared`, `backlinks/ips`, `backlinks/new-lost`, `backlinks/quality`, `backlinks/where` | `backlinks/domains` (VI34) | Backlinks trimmed to two pages, 30 Nov 2026 |

Test each once: open the old address with `?period=last3Months` and check the page it lands on keeps that period.
