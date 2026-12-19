# Insights: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit f36115e3 plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

## Where the figures come from

Insights asks no source for its screens. Every figure is either read from another section's saved lists, or made by a
paid run and saved once (a topic build, a topical map, an SEO report).

**Check Insights last**, after the sections it reads (README, "The whole app"). A figure's truth is the section screen
in its "Also shown on", once that screen has passed against the source on the same website, dates and day. The
"Truth from the source" column says where the section's own truth is, for when no section screen shows the figure:
a list only Insights reads, a different country or different days, two sources side by side, or what Insights works
out itself. Check those against the source, or by hand.

**Pages and Cannibalisation** read the sections' own saved lists through the sections' own reads.

- **Search Console.** Day lines are fetched each night by `convex/searchConsoleSync.ts:runStep` (Search Analytics, one
  day, one dimension per list) and saved in `searchConsoleLists` as DAY parts. They are kept for at least 90 days
  (`convex/utils/searchConsolePacks.ts:DAYS_KEPT = 90`), read from where a website's lines begin
  (`convex/searchConsoleRollups.ts:dayLineOf`). The period lists (`countryPage`, `query`, `competing`, `pair`) are built
  by the nightly build in `convex/searchConsolePeriods.ts`, read with `convex/searchConsoleLists.ts:readPeriod`. Lists
  with no country are the website's main home country, except the `page` day list, which is every country since
  17 November 2026. `countryPage` is the home country's own pages, as Search Console → Pages reads them. A page's months
  are kept in `searchConsolePageMonths`, every country, 16 of them
  (`convex/searchConsolePageMonths.ts:PAGE_MONTHS_KEPT = 16`), filled by the nightly build (`keepPageMonthsOf`).
  Tracked pages' days are kept on each tracked page's record (`searchConsoleTracked`, kind page), read with
  `convex/searchConsoleTrackedDays.ts:trackedPageDays`, every country, up to
  `convex/utils/analyticsHistory.ts:TRACKED_PAGE_DAYS_KEPT = 550` days. Search Console's newest day is 2 to 3 days
  behind Google Analytics and Clarity.
- **Google Analytics.** Fetched by `convex/googleAnalyticsPageLists.ts:collectPageLists` (Data API runReport) and kept
  in `googleAnalyticsPeriodSlots` per period, now (`NOW`) and before (`BEFORE`). `landing` is visits that began on a page
  (dimension landingPage). `page` is events and conversions on a page. Day lines are kept
  `convex/utils/analyticsHistory.ts:ANALYTICS_DAYS_KEPT = 92` days, a page's months for
  `HISTORY_REACH_DAYS = 730` days. Read with `convex/googleAnalyticsRows.ts:eachSlotRow` and `readPageSeries`.
- **Microsoft Clarity.** Fetched by `convex/clarity.ts:askClarity` (Data Export API, 1 to 3 days an ask), saved in
  `clarityFigures`, read with `convex/clarity.ts:readClarityPeriod`. A period is Hakken's own sum of saved days.
- **Generative Search.** Cited pages are saved in `siteCitedPages.days` by `convex/siteRankings.ts` from the AI answers
  checks, read with `convex/siteFigures.ts:citedBetween` over the first
  `convex/siteFigures.ts:QUESTIONS_FOR_CITED_PAGES = 100` questions. An answer's sources are read with `citedSourcesOf`
  (first 40, `MAX_TEXT_SOURCES`).
- **Index checks.** Search Console's URL Inspection, saved in `pageIndexChecks` by
  `convex/searchConsolePageChecks.ts:saveChecks`.
- **Visibility.** Google's first pages bought for a keyword (`siteSerpPages`), each website's ranked keywords
  (`siteKeywordRanks`) and the site audit (`siteCrawls`, `siteCrawlPages`).

**SEO Reports** are written once by the Insights team's SEO Report run (`convex/seoReportRun.ts`) and never change.
The body is saved on `reports`, long lists in `reportRows` (`convex/seoReports.ts:ROWS_A_WRITE = 400`). A report covers
the 30 days to the day before the run, against the 30 before. Search Console's parts end on Google's newest day
(`convex/utils/seoReportShape.ts:SEARCH_CONSOLE_ENDS_ON_NEWEST = true`). Reports are kept two years
(`convex/seoReports.ts:KEPT_MS`, 2 × 366 days), failed runs 31 days.

**Topics Compared** reads the website's newest finished topic build (`insightTopicBuilds`, `insightTopics`,
`insightTopicGroups`, `insightTopicKeywords`), made by the Insights team's Topical Authority run once a month
(`convex/topicMap.ts`, `convex/topicAdviceRun.ts`). Its places come from Visibility's ranked keywords for the website
and every tracked website (`siteKeywordRanks`, read `RANK_PAGE = 2,000` at a time). The AI sorts keywords into topics.

**Topical Maps** reads the newest finished map (`insightMapBuilds`, `insightMapPages`, `insightMapLinks`,
`insightMapCovers`, `insightMapPlaces`), made straight after each topic build (`topicAdviceRun.ts:finishBuild` →
`topicalMaps.startMapInternal`). A page's place is Search Console's `query` list for the last 3 months, home country,
read when the map was made (`convex/topicalMaps.ts:searchConsolePagesInternal`). Cover is the share of the map's
searches a month where a bought Google first page shows the website (`convex/topicalMapsFullRun.ts`).

### Every limit that caps what's read, kept or shown

| Limit | What it caps | In a plan's "Every limit"? |
|---|---|---|
| `convex/insightsPages.ts:MOST_TICKED = 5` | pages drawn on the Pages chart | yes, Pages plan |
| `src/app/(dashboard)/app/insights/[siteId]/pages/page.tsx:OPENING_TICKED = 3` | pages ticked to start | no (screen code, not checked) |
| `convex/insightsPages.ts:PAGE_KEYWORDS_MOST = 8_000` | keywords on a page's table | yes, Pages plan |
| `convex/insightsPagesRead.ts:INDEX_CHECKS_READ = 10_000` | index checks read for In Google | yes, Pages plan |
| `convex/insightsPagesRead.ts:ADDRESS_RECORDS_READ` (400) | a page's address records read | yes, Pages plan |
| `convex/generativePages.ts:ANSWERS_A_PAIR = 60` | answers read for each question and page | yes, Pages plan |
| `convex/siteFigures.ts:QUESTIONS_FOR_CITED_PAGES = 100` | questions counted for Cited | yes, Pages plan |
| `convex/insightsPageMonths.ts:PAGE_MONTHS_SHOWN = 16`, `YEAR_MONTHS = 12` | bars on a page's month chart | yes, Pages plan |
| `convex/searchConsolePageMonths.ts:MONTH_SETTLE_DAYS = 4`, `PARTS_READ = 64` | a month counted only 4 days after it ends | yes, Pages plan |
| `src/app/(dashboard)/app/insights/_components/pages/pagesHrefs.ts:BACK_MOST = 1_800` | characters of the back address | yes, Pages plan |
| `convex/insightsCannibalisation.ts:MOST_PAIRS_SENT = 5_000` | pairs sent to the list | yes, Cannibalisation plan |
| `convex/insightsCannibalisation.ts:PAIR_KEYWORDS_MOST = 8_000` | keywords on a pair | yes, Cannibalisation plan |
| `convex/insightsCannibalisation.ts:MOST_KEYWORDS_TICKED = 5` | keywords drawn on the pair's chart | yes, Cannibalisation plan |
| `convex/utils/cannibalisationPairs.ts:PAGE_ONE = 10`, `FEW_CONVERSIONS = 5` | page one; conversions too few to compare | yes, Cannibalisation plan |
| `convex/insightsCannibalisationReads.ts:VISIBILITY_KEYWORDS_READ = 500` | keywords checked for a tracked website above you | yes, Cannibalisation plan |
| `convex/insightsCannibalisationReads.ts:READS_AT_ONCE = 20`, `LINK_WORDS_NAMED = 3` | a page's reads looked up, and its link words named | yes, Cannibalisation plan |
| `src/.../cannibalisation/_components/WhichPageChart.tsx:DAY_STEP_MOST = 45` | days drawn before the chart steps by week | yes, Cannibalisation plan |
| `convex/seoReportReads.ts:MOST_REPORTS = 60`, `MOST_UPDATES = 30` | reports listed, updates read | no, frozen in `scripts/insights-limits-allowlist.json` |
| `convex/utils/seoReportShape.ts:MOST_PART_ROWS = 8_000` | rows a report keeps for each list | no, frozen |
| `convex/seoReportGatherSearch.ts:LINES_EACH_WAY = 5`, `TRACKED_READ = 500` | pages drawn rising and falling, tracked pages read | no, frozen |
| `convex/seoReportGatherHealth.ts:AUDITS = 3`, `UPDATE_REACH_DAYS = 45`, `UPDATES_READ = 60`, `SHAPES = 8` | audits, updates and reading shapes | no, frozen |
| `convex/seoReportGatherMarket.ts:CHECK_DAYS_READ = 60`, `CHECKS = 3`, `QUESTIONS_A_READ = 10`, `ANSWERS_BEFORE = 5` | AI answers checks read | no, frozen |
| `convex/topicMap.ts:MOST_GROUPS = 200` | groups read from a build | no, frozen |
| `convex/utils/topicCounts.ts:MOST_TRACKED = 20` | tracked websites compared | no, frozen |
| `convex/siteAccess.ts:MAX_HOLDS = 200` | websites read for the website pickers | outside Insights code |
| `convex/topicPageScreens.ts:KEYWORDS_SHARE` (8,000 rows, 3.5MB), `AUDIT_SHARE` (5,000 rows, 2.5MB) | Your pages' keywords and audit pages | `AUDIT_SHARE` frozen; `KEYWORDS_SHARE` is an object, which the check can't see |
| `convex/topicalMapScreens.ts:CHART_MONTHS = 12` | months on cover and place charts | yes, full map plan |
| `src/.../topical-maps/topic/[groupKey]/page/[pageKey]/page.tsx:LINKS_A_SIDE = 10` | links drawn each side of a page | no (screen code) |
| `src/.../insights/_components/map/MindMap.tsx:TOP_TOPICS = 15` (`DRAWN`) | topics drawn on the bubble map | no (screen code) |

## Screens that cost money or ask the source

No Insights screen buys data or asks Google when it's opened. These cost money:

- **The eye on any Insights screen** charges credits and an AI call when pressed, then keeps the answer. A Pages press on
  /ai-agency/ cost $0.052 and 8 credits (Pages plan). A report's eye cost $0.061 to $0.115 (SEO Report plan).
- **SEO Reports** are written by a paid run on an Admin schedule, about $0.034 to $0.054 a report, no credits.
- **Topics Compared** is a monthly paid build (keyword sorting by AI, Visibility's checks). It charges no credits since
  12 December 2026.
- **Topical Maps** is a paid build after each topic build: about $18 to $23 for a first map, $3 to $5 a month after
  (topical-maps-full-map-plan-2026-12-11.md, "What it costs to run"), caps `FIRST_MAP_MOST_USD` $50 and
  `MONTH_MAP_MOST_USD` $15. No credits.

Two map screens let a company admin change saved data, at no cost: **Is this right?** on a map page
(`convex/topicalMapScreens.ts:chooseMapPage`) and the pace menu on a plan (`setMapPace`). Each makes the plan again and
writes an audit log line. A tester presses them only with Anthony's yes, and puts the old choice back after.

## Traps in this section

1. **Home country beside every country.** Pages' table Clicks, a page's Clicks box and its month bars are the home
   country (`countryPage`, and `searchConsolePageMonths` since 16 December 2026). The day chart's clicks and
   impressions and the report's Pages up and down are every country. They never add up to each other. Check each
   against Search Console with and without the country filter.
2. **Each source to its own newest day.** A box is its section's period to that section's newest day. Search Console
   ends 2 or 3 days before Google Analytics and Clarity. Cited is counted over the newest day of any section. Side by
   side, the dates differ. The pair screen says "It runs to {day}" when they do; the Pages boxes don't say.
3. **Kept lines, not Google live.** A page's keywords table reads the kept `pair` days (home country, 90 days). Search
   Console's own page screen asks Google live. Rows Google drops for privacy differ, and so do days outside the 90.
4. **Cited counts two ways.** The Pages list counts questions from `siteCitedPages.days` (every source). The page's
   answers table reads each answer's first 40 sources. A page cited 41st or later is counted but has no row.
5. **The month bars ignore the Dates menu.** They always end on the last whole month of the newest data, and a month
   isn't counted until 4 days after it ends.
   Google Analytics' visits and conversions for a month more than 11 months back were built from weeks, a week counted
   in the month it starts in, until that month was asked whole (`wholeMonthsDue`, 16 December 2026). A website not yet
   caught up (`googleAnalyticsWholeMonths:wholeMonthsPlan` lists its months) shows such a month a few days short or
   over. Check it against Google Analytics for the calendar month.
6. **A pair's clicks are its shared keywords only.** The pair list's Clicks and Impressions add up only the keywords
   both pages were shown for. Position is the website's own average for each keyword (the `query` list), not either
   page's. The pair screen's "Each page's figures" are the pages' whole totals. Expect them to differ.
7. **URL changes only inside 90 days.** On Last 3, 6 and 12 months the column and filter go and the box shows "–".
8. **Above you only for Visibility's keywords.** "A tracked website ranks above you" is checked only for keywords on the
   company's Visibility list, the first 500 of a pair.
9. **Reports are frozen.** Compare a report with the source for the report's own 30 days, never today's.
10. **Topics and maps are a month old.** They show the build's month and Visibility's check days ("Checked between").
    Compare with the source on those days.
11. **Map places are 3 months of Search Console, home country,** at the day the map was made. Search Console →
    Keywords on Last 3 months today will differ by the days since.
12. **Year back may be missing on purpose.** Pages' "same dates last year" needs every ticked page tracked in Search
    Console. Google Analytics' line needs its months for a coarse step. Each missing line has its own note. A missing line with
    no note is a fault.

## Controls

- **Website.** Topics Compared, Topical Maps and SEO Reports have a website menu when the company has two or more of its
  own websites (`TopicsWebsitePicker`, `MapsWebsitePicker`, the reports list's Select). Pages and Cannibalisation have
  none: their menu fronts open the first website, and another is reached only by its address. Tracked websites and
  websites with Insights off show "Website not found".
- **Dates** (`DatesMenu`, `custom={false}`), on Pages, a page and Cannibalisation (list, pair, keyword): This week, Last
  week, Last 2 weeks, This month, Last month, Last 3 months, Last 6 months and Last 12 months. Opens on Last month
  (`OPENING_PERIOD`). No custom dates. Weeks run Monday to Sunday. Rolling periods run back from the newest day held.
  Step: day up to Last month, week for 3 and 6 months, month for 12 months. This week on a Monday has no days.
- **Compare with,** on Pages' chart only (`useAgainst`, address `compare`): No comparison, the period before (named by
  its dates) and the same dates a year back (named by their dates). Year back: weeks 364 days back, months the same
  month, 3 and 6 months the same dates 12 months back. A page's own day chart and boxes have no comparison since
  16 December 2026. SEO report charts offer only the 30 or 90 days before, or nothing.
- **Tick lists** filter tables, every choice ticked to start unless a link opens them narrowed. Each is listed under
  its screen.
- **Show menus** pick the figure a chart draws. Each is listed under its screen.

## Screens

### IN1. Insights → SEO Reports

- **Address:** `/app/insights/<siteId>/reports` · **Opened from:** the menu (`/app/insights/reports` opens the first
  website, those with a written report first)
- **Reads:** `convex/seoReportReads.ts:reportWebsites` () and `listReports` (siteId) → `reports` (status WRITTEN,
  newest first, up to 60)
- **Controls:** Website menu (only with two or more websites). Search box over the report's type. Type tick list. Sort
  by Written (newest first to start) or Report. Pager 25, 50, 75 or 100. Search, ticks and sort live in the screen,
  not the address.
- **Automated tests:** `src/app/(dashboard)/app/insights/reportsLook.test.tsx`, `convex/seoReportReads.test.ts`,
  `convex/seoReports.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN1.1 | Table: Written | When each report was written, London time | Source: none, Hakken's own · Check: `reports.writtenAt` of three rows against Admin's run log for the SEO Report Agent | Fetched: none · Saved: `reports.writtenAt` · Read: `seoReportReads.ts:listReports` · Worked out: sorted newest first, first 60 | none |
| IN1.2 | Table: Report | The report's type (SEO only today) | Source: none, Hakken's own · Check: `reports.type` | Fetched: none · Saved: `reports.type` · Read: `listReports` · Worked out: named from `insights.reports.types` | none |

- **Links:** Written opens IN2 for that report. The website menu opens the same screen for the other website.
- **States:** no website ("No websites yet"), no report yet, a website not the company's ("Website not found"), loading.
- **Against the source:** Admin → Schedules and the run log say which runs finished. A run that finished must be here.
- **The eye:** not wired. The stand-in from `InsightsWebsite` opens Ask Hakken only.

### IN2. Insights → SEO Reports → a report

- **Address:** `/app/insights/<siteId>/reports/<reportId>` · **Opened from:** a row on IN1
- **Reads:** `convex/seoReportReads.ts:report` (reportId) → `reports.body`; `reportPartRows` (reportId, part) →
  `reportRows` (up to `MOST_PART_ROWS` + 1, then "cut"); `reportUpdates` (reportId, language) → saved `updateFacts` or
  the Reading room's items; `news.getNewsItem` for the lead update
- **Controls:** each in its part. Volatility: Show tick list (Score, Up, Down). Performance: From (Google Analytics,
  Search Console), Show (Visits, Views, Pages a visit, Visit length, Stayed, Left, then Conversions for a shop, else
  Events and Events rate; Search Console: Clicks, Impressions, Click rate, Position), Compare with (the 90 days before,
  nothing). Conversions: Count, Columns (Classification, Channel, Device, Country), Compare (the 30 days before, none).
  Pages up and down: Show. Leads: channel tick list. Tracked pages: From, Count (Visits, Conversions), page tick list.
  Each detail list: search, one tick filter where it has one, sortable headings, pager. All held in the screen only.
- **Automated tests:** `reportsLook.test.tsx`, `convex/seoReportGatherSearch.test.ts`,
  `seoReportGatherAnalytics.test.ts`, `seoReportGatherHealth.test.ts`, `seoReportGatherMarket.test.ts`,
  `seoReportRun.test.ts`, `seoReportJudge.test.ts`, `convex/utils/seoReportShape.test.ts`, `seoReportPoints.test.ts`,
  `seoReportFair.test.ts`, `seoReportSummary.test.ts`
- **Checked against the source:** never.

Every figure below was saved on the day of the run. "Dates" means the report's 30 days (`body.dates.from` to `to`),
or Search Console's 30 days ending on its newest day (`searchConsoleDates`).

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN2.1 | Summary words | Four AI paragraphs about the figures | Source: the saved answer · Check: every number in the words is one of the report's own figures | Fetched: `seoReportRun.ts` summary ask (`SUMMARY_TOKENS = 6,000`) · Saved: `reports.body.summary.paragraphs` · Read: `seoReportReads.ts:report` · Worked out: none | none |
| IN2.2 | Box: Organic visits | Visits from organic search, against the 30 before | Source: Google Analytics website · Report: Traffic acquisition · Filters: Session default channel group = Organic Search · Dates: the report's 30 days · Figure: Sessions | Fetched: GA collection · Saved: `googleAnalyticsDays` → `body.summary.organicVisits` · Read: `report` · Worked out: `seoReportGatherAnalytics.ts:analyticsFigures` sums the days | GA2 (organic channel) |
| IN2.3 | Box: Conversions | Conversions in the 30 days | Source: Google Analytics website · Report: Key events · Filters: the events the website counts · Dates: the report's 30 days · Figure: Key events | Fetched: GA collection · Saved: `googleAnalyticsDays` → `body.summary.conversions` · Read: `report` · Worked out: sum of days | GA10 |
| IN2.4 | Box: Clicks | Clicks from Google, Search Console's 30 days | Source: Search Console website · Report: Performance · Filters: Search type Web · Dates: Search Console's 30 days · Figure: Total clicks | Fetched: `searchConsoleSync.ts:runStep` (dimension date) · Saved: `searchConsoleDays.clicks` → `body.summary.clicks` · Read: `report` · Worked out: sum of days, before only when all 30 are held | SC4 |
| IN2.5 | Box: Named in AI answers | Answers that named the website in the newest check, against the check before | Source: the saved answer · Check: count answers whose text names the website in the newest check | Fetched: Generative Search checks · Saved: `aiAnswers` → `body.aiAnswers.checks` · Read: `report` · Worked out: `utils/seoReportFair.ts:fairNamedInAi` | GS2 |
| IN2.6 | Google core updates | Core updates that ran in the 30 days, the newest as the lead | Source: Google's Search Status Dashboard · Report: ranking incidents · Filters: core updates · Dates: the report's 30 days · Figure: start and end days | Fetched: the Reading room's news run · Saved: `body.coreUpdates`, `updateFacts` · Read: `reportUpdates`, `news.getNewsItem` · Worked out: none | SC18 |
| IN2.7 | Chart: Volatility | Search Console's score, up and down, 90 days | Source: none, Hakken's own · Check: the score rule in Search Console's Volatility, worked by hand on three days | Fetched: Search Console day lines · Saved: `body.volatility` · Read: `report` · Worked out: `seoReportGatherSearch.ts:volatilityDays` | SC17 |
| IN2.8 | Leaderboards (4 tables) | Domain rank, estimated traffic, keywords in the top 3, AI Overview count, for the website and each tracked one | Source: saved supplier answer · Record: domain rank overview for each website · Field: rank, estimated traffic, top-3 count and AI Overview count (field names unconfirmed) | Fetched: Visibility's collection · Saved: `body.leaderboards` · Read: `report` · Worked out: `siteCharts.ts:readSiteAndRivals`, sorted best first, places only when 2+ have a figure | VI2 |
| IN2.9 | Chart: Performance | One figure a day for 90 days to the part's last day, the 90 before dashed | Source: Google Analytics website · Report: Overview, or Search Console Performance · Filters: none · Dates: 90 days to the report's last day (Search Console's newest for Search Console) · Figure: Sessions, Views, Clicks and the rest as picked | Fetched: GA and Search Console collections · Saved: `body.performance.analytics`, `body.performance.searchConsole` · Read: `report` · Worked out: rates from the day's sums | GA2, SC4 |
| IN2.10 | Conversions map | Each conversion by Classification, Channel, Device or Country | Source: Google Analytics website · Report: Key events, explored by landing page group, channel, device or country · Dates: the report's 30 days · Figure: Sessions with the event, or event count | Fetched: GA collection · Saved: `body.conversionsMap` · Read: `report` · Worked out: `seoReportGatherAnalytics.ts:conversionsGridFigures` | GA10 (the map) |
| IN2.11 | Pages up and down | Pages whose clicks rose or fell, biggest rise, weekly lines for 5 each way, list | Source: Search Console website · Report: Performance → Pages · Filters: none (every country) · Dates: Search Console's 30 days against the 30 before · Figure: Clicks | Fetched: `searchConsoleSync.ts:runStep` (dimension page) · Saved: `searchConsoleLists` page DAY parts → `reportRows` part pages · Read: `reportPartRows` · Worked out: `seoReportGatherSearch.ts:sidesOf`, clicks now minus before | SC8 (home country) |
| IN2.12 | Keywords won and lost | Keywords gained and lost, by week | Source: Search Console website · Report: Performance → Queries · Dates: Search Console's 30 days against the 30 before · Figure: a query with impressions now and none before, or the reverse | Fetched: Search Console collection · Saved: `body.keywordsMoved`, `reportRows` part keywords · Read: `report`, `reportPartRows` · Worked out: `newLost` | SC16 |
| IN2.13 | Quick wins | Searches placed 4th to 15th, with place, impressions and clicks | Source: Search Console website · Report: Performance → Queries · Filters: Country home country · Dates: Search Console's 30 days · Figure: Average position, Impressions, Clicks | Fetched: `runStep` (dimension query) · Saved: `searchConsoleLists` query DAY parts → `reportRows` part quickWins · Read: `reportPartRows` · Worked out: position = positionSum / impressions, kept when 4 to 15 (`utils/searchConsoleChartDays.ts:isNearPlace`) | SC5 (Near page one) |
| IN2.14 | Leads | Conversions by channel, top channel, rate, weekly lines | Source: Google Analytics website · Report: Traffic acquisition · Filters: none · Dates: the report's 30 days · Figure: Key events by Session default channel group | Fetched: GA collection · Saved: `body.leads`, `reportRows` part channels · Read: `report`, `reportPartRows` · Worked out: rate = conversions / visits | GA4 |
| IN2.15 | AI answers | Questions where the website was named, by check and assistant | Source: the saved answer · Check: whether the answer's text names the website, for three questions | Fetched: Generative Search checks · Saved: `body.aiAnswers`, `reportRows` part questions · Read: `report`, `reportPartRows` · Worked out: `seoReportGatherMarket.ts`, the last 3 checks (`CHECKS`) | GS2 |
| IN2.16 | Site health | Audit score, problems, pages not indexed, chart of the last 3 audits | Source: saved supplier answer · Record: on-page summary and pages for the audit · Field: the score and each check flagged (names unconfirmed) | Fetched: Visibility's site audit · Saved: `siteCrawls` → `body.siteHealth`, `reportRows` parts problems and notIndexed · Read: `report`, `reportPartRows` · Worked out: `seoReportGatherHealth.ts` | VI3 |
| IN2.17 | Tracked pages | Tracked pages' clicks, against the 30 before, weekly lines | Source: Search Console website · Report: Performance → Pages · Filters: Page exactly each tracked address · Dates: Search Console's 30 days · Figure: Clicks | Fetched: tracked page asks · Saved: `searchConsoleTracked`, weekly lists → `body.trackedPages`, `reportRows` part trackedPages · Read: `report`, `reportPartRows` · Worked out: sum of tracked pages | SC3 |
| IN2.18 | How people read | Scroll depth, broken visits, the busiest pages' reading shapes | Source: Microsoft Clarity website · Report: Dashboard · Filters: none · Dates: the report's 30 days · Figure: Scroll depth and the rest named in the part | Fetched: `clarity.ts:askClarity` · Saved: `clarityFigures` (spans PERIOD and PERIOD_BEFORE built for the run) → `body.reading`, `reportRows` part readPages · Read: `report`, `reportPartRows` · Worked out: `seoReportGatherHealth.ts:readingInternal` | CL2 |

- **Links:** a figure box opens its part's detail fold (`#<part>-details`). A core update opens its Reading room story.
  Nothing else opens: rows, squares and leaderboard rows open nothing on purpose (R11, R20).
- **States:** a source not connected when written shows the source's own "not connected" words in that part. Keywords
  won and lost can be "not known". Before figures can be missing ("no figure for"). A list over 8,000 rows says it's
  cut. A report from before 8 December has no Conversions part.
- **Against the source:** set each source's report to the report's own dates, printed in each part's hint. Clarity's
  own dashboard only reaches back 3 days: compare its saved days instead, or note "unconfirmed".
- **The eye:** `insights.seoReport` (`convex/utils/sees/screenEntries/insights.ts`), own findings
  `convex/utils/sees/own/insights.ts:seoReportFindings`, fixture test
  `convex/utils/sees/seoReportFindingsPeriods.test.ts`. Links are the eight detail folds and Topics Compared.

### IN3. Insights → Topical Maps

- **Address:** `/app/insights/<siteId>/topical-maps` · **Opened from:** the menu (`/app/insights/topical-maps` opens
  the first website)
- **Reads:** `convex/topicalMapScreens.ts:mapHome` (siteId) → `insightMapBuilds`, `insightMapPages`,
  `insightMapCovers`; `topicScreens.topicWebsites` for the picker
- **Controls:** Website menu. The map opens with every box closed; each opens where it sits. Key topic table: search,
  sortable headings (Key topic first, A to Z), pager.
- **Automated tests:** `src/app/(dashboard)/app/insights/mapsLook.test.tsx`, `_components/maps/mapsModel.test.ts`,
  `convex/topicalMaps.test.ts`, `convex/utils/topicalMaps.test.ts`, `convex/utils/topicalMapsFull.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN3.1 | Box: Searches you cover | Share of the map's searches a month where Google's first page shows the website | Source: a Google search · Search: each of the map's searches · Country: the build's country · Figure: whether any first-page result is the website, weighted by searches a month | Fetched: `topicalMapsFullRun.ts:firstPagesOf` · Saved: `insightMapBuilds.cover`, `insightMapCovers.share` (group "") · Read: `mapHome` · Worked out: `coverOf`, rounded to a whole percent | IN5.1 |
| IN3.2 | Box: You have | Pages you have of all the map's pages, with how many need work | Source: none, Hakken's own · Check: a page is HAVE when Google shows it on page one for its main search, IMPROVE when you have it and it doesn't, WRITE when you don't (three pages by hand) | Fetched: map build · Saved: `insightMapPages.status` · Read: `mapHome` · Worked out: `mapsModel.ts:youHave` (HAVE and IMPROVE) | IN4 |
| IN3.3 | Box: To write | Pages to write | Source: none, Hakken's own · Check: the status rule as IN3.2 | Saved: `insightMapPages.status` · Read: `mapHome` · Worked out: `toWrite` | IN4 |
| IN3.4 | Box: Changed by you | Pages a person set on Is this right? | Source: none, Hakken's own · Check: `insightMapChoices` rows for the website | Saved: `insightMapPages.from = PERSON` · Read: `mapHome` · Worked out: `changedPages` | IN4 |
| IN3.5 | Map | Every key topic, its groups, pages and searches | Source: none, Hakken's own · Check: three pages are under the right key topic and group | Saved: `insightMapPages` · Read: `mapHome` · Worked out: `mapsModel.ts:websiteBranches` | IN5.4 |
| IN3.6 | Table: key topics | You cover, Pages, You have, To write, Searches for each key topic | Source: a Google search (You cover), none (the counts) · Check: as IN3.1 to IN3.3 for one topic | Saved: `insightMapPages`, `insightMapCovers` · Read: `mapHome` · Worked out: `mapsModel.ts:mapsModel`; Searches counts each search once (`sumOf`) | IN5 |
| IN3.7 | Searches a month (in the map and tables) | Searches a month for each search | Source: saved supplier answer · Record: keyword ideas and search volume for the seeds · Field: search volume | Fetched: `mapSearchIdeas.ts` (`IDEAS_A_SEED = 100`, fresh `IDEAS_FRESH_DAYS = 90`) · Saved: `insightMapPages.searches[].volume` · Read: `mapHome` · Worked out: none | KR3 |

- **Links:** Searches you cover and You have open IN4 (You have narrowed to have and improve). To write opens IN4
  narrowed. Changed by you opens the one page changed, or IN4 narrowed. A map box opens a key topic (IN5), a page
  (IN8) or a search (IN9). A table row opens IN5.
- **States:** no map yet (`NoMapYet`), a map being made (labels say how many key topics are done), a stopped map (its
  reason), a key topic that failed ("Not mapped").
- **Against the source:** search three of the map's searches on Google in the build's country and month. Read the
  supplier's saved answers for searches a month.
- **The eye:** `insights.topicalMaps`, own findings `convex/utils/sees/own/insightsMaps.ts:mapsFindings`, fixture test
  `convex/utils/sees/mapsFindingsPeriods.test.ts`.

### IN4. Topical Maps → Every page on your map

- **Address:** `/app/insights/<siteId>/topical-maps/pages` (`?show=have|improve|write|changed`) · **Opened from:**
  IN3's boxes and map centre
- **Reads:** `mapHome` (shared with IN3)
- **Controls:** Show tick list (You have, To improve, To write, Changed by you), Kind tick list, search, sortable
  headings, pager. A row with pages under it folds open.
- **Automated tests:** `mapsLook.test.tsx`, `mapsModel.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN4.1 | Table: Page, Key topic, Kind, Status, Searches | Every page on every key topic | Source: none, Hakken's own (status, kind) and saved supplier answer (searches) · Check: three rows' status by the rule in IN3.2 | Saved: `insightMapPages` · Read: `mapHome` · Worked out: `mapsModel.ts:mapsModel` | IN5.4 |

- **Links:** a page opens IN8. Key topic opens IN5.
- **States:** no map; a filter that leaves nothing.
- **Against the source:** as IN3.
- **The eye:** `insights.mapPages`, `mapsFindings`, `mapsFindingsPeriods.test.ts`.

### IN5. Topical Maps → a key topic

- **Address:** `/app/insights/<siteId>/topical-maps/topic/<groupKey>` · **Opened from:** IN3, IN4
- **Reads:** `mapHome`
- **Controls:** the page table as IN4 without Key topic, with a Plan column.
- **Automated tests:** `mapsLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN5.1 | Box: Searches you cover | The key topic's cover | as IN3.1, the topic's searches only | Saved: `insightMapCovers` (groupKey) · Read: `mapHome` · Worked out: `percentOf` | IN3.6 |
| IN5.2 | Boxes: You have, To write, Changed by you | The topic's counts; To write says its searches a month | as IN3.2 to IN3.4 | as IN3 · Worked out: `searchesOf` counts each search once | IN3.6 |
| IN5.3 | Chart: cover month by month | The topic's cover in each month a map was made, of the last 12 | as IN3.1, each month | Saved: `insightMapCovers` · Read: `mapHome` (`CHART_MONTHS = 12`) · Worked out: none | none |
| IN5.4 | Map and page table | The topic's groups, pages and searches | as IN4.1 | as IN4.1 · Worked out: `topicBranches` | IN4.1 |

- **Links:** boxes open the table or IN4. Plan opens IN6. Pages open IN8, searches IN9.
- **States:** a topic not on the map; a topic that failed.
- **Against the source:** as IN3.
- **The eye:** `insights.topicalMap`, `mapsFindings`.

### IN6. Topical Maps → a key topic's plan

- **Address:** `/app/insights/<siteId>/topical-maps/topic/<groupKey>/plan` · **Opened from:** Plan on IN5
- **Reads:** `mapHome`; writes `topicalMapScreens.setMapPace` (siteId, pace)
- **Controls:** Pages a month menu: 2, 4, 6 or 8 (opens on the saved pace, `PACE_START = 6`). Changing it saves for every
  later map and makes the plan again. Table: search, sortable headings, pager.
- **Automated tests:** `mapsLook.test.tsx`, `convex/utils/topicalMapsFull.test.ts` (plan order)
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN6.1 | Boxes: Pages, Months, First month, Searches it reaches | Pages in the plan, how many months, the first month and its pages, searches a month in all | Source: none, Hakken's own · Check: `planOf` by hand: sells pages weigh 1.5, case studies half, at the chosen pace | Saved: `insightMapPages.month`, `insightMapBuilds.pace` · Read: `mapHome` · Worked out: `utils/topicalMapsFull.ts:planOf` | none |
| IN6.2 | Chart and table: month by month | Pages each month; Page, Month, Job, Kind, Searches | as IN6.1 | as IN6.1 | IN5.4 (Plan column) |

- **Links:** a row opens IN8.
- **States:** a map made before 11 December 2026 has no plan ("not planned").
- **Against the source:** none outside Hakken.
- **The eye:** `insights.mapPlan`, `insightsMaps.ts:mapPlanFindings`.

### IN7. Topical Maps → a key topic's links

- **Address:** `/app/insights/<siteId>/topical-maps/topic/<groupKey>/links` · **Opened from:** IN5, "See every link" on
  IN8
- **Reads:** `topicalMapScreens.mapLinks` (siteId, groupKey) → `insightMapLinks`
- **Controls:** Show tick list (have, to add), search, sortable headings, pager.
- **Automated tests:** `mapsLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN7.1 | Boxes: Links it needs, You have, To add | Links the map asks for, those on the website, those missing | Source: the website's own pages · Check: open the From page and look for a link to the To page | Fetched: the map build's page reads · Saved: `insightMapLinks.have` · Read: `mapLinks` · Worked out: counts | IN8.4 |
| IN7.2 | Table: From, To, Words, Status | Each link | as IN7.1 | as IN7.1 | IN8.4 |

- **Links:** From and To open IN8.
- **States:** no links (old map).
- **Against the source:** read the From page on the live website.
- **The eye:** `insights.mapLinks`, `mapLinksFindings`.

### IN8. Topical Maps → a page of the map

- **Address:** `/app/insights/<siteId>/topical-maps/topic/<groupKey>/page/<pageKey>` · **Opened from:** IN3 to IN7
- **Reads:** `topicalMapScreens.mapPage` (siteId, groupKey, key) → `insightMapPages`, `insightMapLinks`,
  `insightMapPlaces`, `insightMapChoices`; writes `chooseMapPage` (siteId, groupKey, key, page)
- **Controls:** Is this right? menu (Needs writing, or one of the candidate pages) with Save, for a company admin.
  Searches table: search, sortable headings (searches a month first), pager.
- **Automated tests:** `mapsLook.test.tsx`, `convex/topicalMaps.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN8.1 | Box: Searches a month | The page's searches a month | Source: saved supplier answer · Record: keyword ideas · Field: search volume | Saved: `insightMapPages.volume` · Read: `mapPage` | IN4.1 |
| IN8.2 | Box: Your place | Average place for the page's searches, weighted by searches a month | Source: Search Console website · Report: Performance → Queries · Filters: Page = the page, Country home country · Dates: 3 months to the map's day · Figure: Average position | Fetched: `topicalMaps.ts:searchConsolePagesInternal` (`readPeriod` query last3Months) · Saved: `insightMapPages.searches[].place` · Read: `mapPage` · Worked out: `utils/topicalMapsFull.ts:placeOf` | IN9.2 |
| IN8.3 | Chart: place by month | The page's place each month a map was made, last 12 | as IN8.2, each month | Saved: `insightMapPlaces` · Read: `mapPage` | none |
| IN8.4 | Links chart | Up to 10 links each side, in and out | as IN7.1 | Saved: `insightMapLinks` · Read: `mapPage` | IN7.2 |
| IN8.5 | Boxes: Searches Google showed you for, Your page, In your plan, Sends to | By status | Search Console as IN8.2; plan as IN6.1 | Saved: `insightMapPages` · Read: `mapPage` · Worked out: `shown` counts searches with a place | none |
| IN8.6 | Table: searches | Search, Searches a month, Your place, the page Google showed | as IN8.1 and IN8.2 | Saved: `insightMapPages.searches` · Read: `mapPage` | IN9 |

- **Links:** the back row opens IN5. A search opens IN9. Sends to and Backs up open that page. "See every link" opens
  IN7.
- **States:** a page not on the map; Search Console off when the map was made (no places); a page set by a person
  (says when).
- **Against the source:** Search Console → Performance → Queries, filtered to the page and home country, over 3 months
  ending on the map's day.
- **The eye:** `insights.mapPage`, `mapPageFindings`.

### IN9. Topical Maps → a search on a page

- **Address:** `/app/insights/<siteId>/topical-maps/topic/<groupKey>/page/<pageKey>/search?q=<search>` ·
  **Opened from:** IN8, the maps on IN3 and IN5
- **Reads:** `mapPage`
- **Controls:** none.
- **Automated tests:** `mapsLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN9.1 | Box: Searches a month | as IN8.1 for one search | as IN8.1 | as IN8.6 | IN8.6 |
| IN9.2 | Box: Your place | Search Console's average place for the search and the page Google showed most | Source: Search Console website · Report: Performance → Queries · Filters: Query exactly the search, Country home country · Dates: 3 months to the map's day · Figure: Average position, top page | as IN8.2 | IN8.6 |
| IN9.3 | Box: On the map for | The map page the search belongs to | Source: none, Hakken's own | Saved: `insightMapPages` | IN8 |

- **Links:** On the map for opens IN8. The first two boxes open nothing.
- **States:** a search no longer on the page ("gone").
- **Against the source:** as IN8.2.
- **The eye:** not wired. Stand-in only.

### IN10. Insights → Topics Compared

- **Address:** `/app/insights/<siteId>/topics` (`?map=mind|molecule&groups=LEAD,BEHIND,NONE`) · **Opened from:** the
  menu (`/app/insights/topics` opens the first website)
- **Reads:** `convex/topicScreens.ts:topicsHome` (siteId) → `insightTopicBuilds`, `insightTopics`,
  `insightTopicGroups` (up to `MOST_GROUPS`), `companyWebsites`, `siteDaySummaries`; `topicWebsites` for the picker
- **Controls:** Website menu. Map menu (Mind map, Bubble map; address `map`). Show tick list over the map (You cover
  best, A tracked website covers more, You don't rank). Size menu on the bubble map (Volume, Keywords). Groups table:
  Show tick list (address `groups`), search, sortable headings (Missing first), pager.
- **Automated tests:** `topicsMapLook.test.tsx`, `topicsGroupLook.test.tsx`, `convex/topics.test.ts`,
  `convex/topicReads.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN10.1 | Box: Key topics you rank in | Key topics where the website ranks for any keyword; the tracked website with most | Source: saved supplier answer · Record: ranked keywords for each website · Field: the keyword and its place | Fetched: Visibility's monthly check · Saved: `siteKeywordRanks` → `insightTopicKeywords.places` → `insightTopics.sites[].ranked` · Read: `topicsHome` · Worked out: `topicsModel.ts:keyTopicsOf`, ranked > 0 | IN12.2 |
| IN10.2 | Box: Key topics you cover best | Key topics where you rank for the most keywords, ties counted | as IN10.1 | as IN10.1 · Worked out: `coversBest` | IN11.1 |
| IN10.3 | Box: Missing keywords | Keywords a tracked website ranks for and you don't, with their searches a month | as IN10.1, for each tracked website | Saved: `insightTopics.missing`, `missingVolume` · Read: `topicsHome` · Worked out: sum over topics in the business | IN11.2 |
| IN10.4 | Box: Your pages that rank | Your pages ranking in any topic | as IN10.1, the place's page | Saved: `insightTopicBuilds.pages` · Read: `topicsHome` | IN16.2 |
| IN10.5 | Map (mind or bubble) and its hover | Each topic, share covered, keywords, top 3, visits a month, pages, for every website | as IN10.1; visits a month: Field estimated traffic | Saved: `insightTopics.sites[]` · Read: `topicsHome` · Worked out: share = ranked / topic keywords | IN11, IN12 |
| IN10.6 | Table: every group | Group, Volume, You cover, Leader, It covers, Missing | as IN10.1 | Saved: `insightTopicGroups`, `insightTopics` · Read: `topicsHome` · Worked out: `topicsModel.ts:groupOf` adds topics up | IN12 |

- **Links:** the first two boxes narrow the groups table. Missing keywords opens IN11. Your pages that rank opens IN16
  (ranking pages). A group opens IN12; its Missing count does too. Leader opens that website's best page in the group
  (IN15) or its website in the group (IN14).
- **States:** no build yet (`NoTopics`). Tracked websites waiting for their first check, past `MOST_TRACKED` or not
  checked are named under the charts (`useLeftOut`). Topics outside the business are left out and counted.
- **Against the source:** read the supplier's saved ranked keywords for the website and one tracked website, on the
  check days in "Checked between". Count keywords in one topic by hand.
- **The eye:** `insights.topics`, `convex/utils/sees/own/insightsTopics.ts:topicsFindings`, fixture test
  `convex/utils/sees/topicsFindingsPeriods.test.ts`.

### IN11. Topics Compared → Every topic

- **Address:** `/app/insights/<siteId>/topics/every` (`?show=`) · **Opened from:** IN10
- **Reads:** `topicsHome`
- **Controls:** Show tick list (as IN10), table search, sortable headings, pager.
- **Automated tests:** `topicsMapLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN11.1 | Chart: where you stand in each group | Topics you lead, trail or don't rank in, a bar each group | as IN10.1 | Read: `topicsHome` · Worked out: `standOf` | IN10.2 |
| IN11.2 | Table: every topic | Topic, Volume, You cover, Leader, It covers, Missing | as IN10.1 | as IN10.6, topics not groups | IN12.4 |

- **Links:** Leader opens IN15 or IN14. Topic names open nothing (topic pages went on 9 December 2026).
- **States:** no build.
- **Against the source:** as IN10.
- **The eye:** `insights.everyTopic`, `topicsFindings`.

### IN12. Topics Compared → a group

- **Address:** `/app/insights/<siteId>/topics/group/<groupKey>` · **Opened from:** IN10
- **Reads:** `topicsHome`
- **Controls:** Show menu on the chart (Keywords, Pages). "See each website's keywords and pages" button. Topics table:
  Show tick list, search, sortable headings, pager.
- **Automated tests:** `topicsGroupLook.test.tsx`, `topicsDetailLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN12.1 | Box: You cover | Share of the group's keywords you rank for; the leader's | as IN10.1 | Worked out: `groupOf` share | IN10.6 |
| IN12.2 | Boxes: Topics you rank in, Missing, Your pages | as IN10's boxes, for the group | as IN10.1 | as IN10 | IN13.1 |
| IN12.3 | Chart: who covers its topics | Keywords or pages for every website, yours highlighted | as IN10.1 | Saved: `insightTopics.sites[]`, group pages · Read: `topicsHome` | IN13.2 |
| IN12.4 | Table: topics in the group | as IN11.2 | as IN10.1 | as IN11.2 | IN11.2 |

- **Links:** Your pages opens IN14 for your own website. The button opens IN13.
- **States:** a group no longer in the build ("group gone").
- **Against the source:** as IN10.
- **The eye:** `insights.topicGroup`, `topicsFindings`.

### IN13. Topics Compared → a group's websites

- **Address:** `/app/insights/<siteId>/topics/group/<groupKey>/websites` · **Opened from:** IN12
- **Reads:** `convex/topicGroupScreens.ts:groupKeywords` (siteId, groupKey) → `insightTopicKeywords`
- **Controls:** search, sortable headings (Keywords first), pager.
- **Automated tests:** `topicsDetailLook.test.tsx`, `convex/topicGroupScreens.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN13.1 | Boxes: Tracked websites, With more keywords, With more top 3, Keywords a page | Counts against you | as IN10.1 | Read: `groupKeywords` · Worked out: counts | IN12.2 |
| IN13.2 | Table: Website, Keywords, Top 3, Pages, Topics, Volume | Each website in the group | as IN10.1 | as IN13.1 | IN12.3 |

- **Links:** a website opens IN14.
- **States:** group gone.
- **Against the source:** as IN10.
- **The eye:** not wired. Stand-in only.

### IN14. Topics Compared → a website in a group

- **Address:** `/app/insights/<siteId>/topics/group/<groupKey>/websites/site?host=<host>` (`&show=pages&place=top&you=missing`)
  · **Opened from:** IN13, IN12, Leader links
- **Reads:** `groupKeywords`
- **Controls:** Show menu (Keywords, Pages). Places tick list. You tick list (missing). Search, sortable headings, pager.
- **Automated tests:** `topicsDetailLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN14.1 | Boxes: Its keywords, Its pages, Top 3, Missing | The website's figures and yours | as IN10.1 | Read: `groupKeywords` | IN13.2 |
| IN14.2 | Chart: places | Its places and yours for each keyword | as IN10.1 | as IN14.1 | none |
| IN14.3 | Table: Keyword, Topic, Its place, You, Volume, Its page | Each keyword | as IN10.1 | as IN14.1 | IN15.3 |

- **Links:** Its page opens IN15. Keyword and topic names open nothing.
- **States:** a website not in the group ("site gone"). Your own website shows its pages table only.
- **Against the source:** a Google search for three of its keywords in the build's country, on the check day.
- **The eye:** not wired. Stand-in only.

### IN15. Topics Compared → a tracked website's page in a group

- **Address:** `/app/insights/<siteId>/topics/group/<groupKey>/websites/page?host=<host>&path=<path>` ·
  **Opened from:** IN14, Leader links
- **Reads:** `groupKeywords`
- **Controls:** Places tick list, search, sortable headings, pager.
- **Automated tests:** `topicsDetailLook.test.tsx`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN15.1 | Boxes: Keywords, Topics, Top 3, nearest page of yours | The page's figures | as IN10.1 | Read: `groupKeywords` | IN14.1 |
| IN15.2 | Chart: places | Its places and yours | as IN10.1 | as IN15.1 | none |
| IN15.3 | Table: Keyword, Topic, Its place, You, Volume | Each keyword the page ranks for | as IN10.1 | as IN15.1 | IN14.3 |

- **Links:** back to IN14.
- **States:** no keywords for the page.
- **Against the source:** as IN14.
- **The eye:** not wired. Stand-in only.

### IN16. Topics Compared → Your pages

- **Address:** `/app/insights/<siteId>/topics/your-pages` (`?show=ranks|none&reach=near,deep&sort=`) · **Opened from:**
  IN10, IN17
- **Reads:** `convex/topicPageScreens.ts:yourTopicPages` (siteId) → build keywords (`KEYWORDS_SHARE`), newest
  `siteCrawls` and its pages (`AUDIT_SHARE`)
- **Controls:** Show tick list (Ranking, Not ranking). From home tick list (near, deep, not in the audit). Search,
  sortable headings (Keywords first), pager. Ticks start from the address; changes stay in the screen.
- **Automated tests:** `topicsDetailLook.test.tsx`, `convex/topicPageScreens.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN16.1 | Box: Pages | Pages the audit found that answered | Source: saved supplier answer · Record: on-page crawl pages · Field: status code 200, resource type html | Fetched: Visibility's site audit · Saved: `siteCrawlPages` · Read: `yourTopicPages` · Worked out: count | VI3 |
| IN16.2 | Boxes: Ranking, Not ranking | Pages ranking for any keyword in a topic, then the rest | as IN10.1 | Saved: `insightTopicKeywords.places` (site 0) · Read: `yourTopicPages` · Worked out: keywords > 0 | IN10.4 |
| IN16.3 | Box: Deep | Pages 3 clicks or more from home | Source: saved supplier answer · Record: on-page crawl pages · Field: click depth | Saved: `siteCrawlPages` · Worked out: depth ≥ 3 | none |
| IN16.4 | Chart: pages by clicks from home | Ranking and not, by depth 0 to 4 or more | as IN16.3 | as IN16.3 | none |
| IN16.5 | Table: Page, Topic, Keywords, Words, Clicks from home, Internal links | Each page | as IN10.1 and IN16.3; Words: Field word count; Internal links: as IN24.3 | as IN16.1 and IN16.2 | IN17.1 |

- **Links:** a page opens IN17. Topic names open nothing.
- **States:** no build; no audit ("–" and "not audited"); a website too big to read whole says "cut".
- **Against the source:** the supplier's saved crawl for three pages; a Google search for three keywords.
- **The eye:** not wired. Stand-in only.

### IN17. Topics Compared → one of your pages

- **Address:** `/app/insights/<siteId>/topics/your-pages/page?path=<path>` · **Opened from:** IN16
- **Reads:** `topicPageScreens.yourTopicPage` (siteId, page) → build keywords, newest audit page, `holdPages`
- **Controls:** keyword table search, sorts, pager.
- **Automated tests:** `topicsDetailLook.test.tsx`, `topicPageScreens.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN17.1 | Boxes: Keywords, Words, Clicks from home, Internal links | The page's figures; Keywords says how many in the top 3 | as IN16.5 | Read: `yourTopicPage` | IN16.5 |
| IN17.2 | Chart: places | Your place and the best tracked website's for each keyword | as IN10.1 | as IN17.1 | none |
| IN17.3 | Table: keywords | Each keyword, your place, the leader and its page | as IN10.1 | as IN17.1 | IN14.3 |

- **Links:** Words, Clicks from home and Internal links open IN16 sorted on them. The leader's page opens IN15.
- **States:** no build; no rows and no audit ("page" empty).
- **Against the source:** as IN16.
- **The eye:** not wired. Stand-in only.

### IN18. Insights → Pages

- **Address:** `/app/insights/<siteId>/pages` (`?period=&compare=&…`) · **Opened from:** the menu
  (`/app/insights/pages` opens the first website)
- **Reads:** `convex/insightsPages.ts:pagesList` (siteId, period, search, tracked, kinds, google, sort, direction) →
  `insightsPagesRead.ts:readPages`; `pagesDays` action (siteId, period, keys up to 5, against) for the chart
- **Controls:** Dates. Tracked tick list (Tracked, Not tracked; opens on Tracked). Kind tick list (only when the website
  is sorted into classifications; with Not sorted). Google tick list (In Google, Not indexed; only when index checks
  exist). Search by word starts in the address. Sortable headings (Clicks first, highest first; Page A to Z). Pager
  25, 50, 75 or 100. Tick column: the first 3 rows ticked to start, at most 5. Chart: Show tick list (Clicks,
  Impressions, Visits, Conversions; opens on Clicks and Visits) and Compare with (address `compare`).
- **Automated tests:** `src/app/(dashboard)/app/insights/pagesLook.test.tsx`, `convex/insightsPages.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN18.1 | Table: Clicks | The page's clicks from Google | Source: Search Console website · Report: Performance → Pages · Filters: Page exactly the address, Country home country · Dates: the period to Search Console's newest day · Figure: Clicks | Fetched: `searchConsolePeriods.ts` nightly build (dimension page, home country) · Saved: `searchConsoleLists` list `countryPage`, NOW · Read: `insightsPagesRead.ts:readPages` via `searchConsoleLists.ts:readPeriod` · Worked out: the row for the page's `pageKey` | SC8 |
| IN18.2 | Table: Visits | Visits that began on the page | Source: Google Analytics website · Report: Landing page · Filters: Landing page exactly the path · Dates: the period to GA's newest day · Figure: Sessions | Fetched: `googleAnalyticsPageLists.ts:collectPageLists` (landingPage) · Saved: `googleAnalyticsPeriodSlots` list `landing`, NOW · Read: `readPages` via `eachSlotRow` · Worked out: the page's row | GA9 |
| IN18.3 | Table: Conversions | Conversions on the page | Source: Google Analytics website · Report: Pages and screens · Filters: Page path exactly the path · Dates: the period · Figure: Key events (only the events the website counts) | Fetched: `collectPageLists` (page) · Saved: `googleAnalyticsPeriodSlots` list `page` · Read: `readPages` (`conversionsByRef`) · Worked out: `conversionsOf(row, countedOf(connection))` | GA9 |
| IN18.4 | Table: Scroll depth | Average share of the page people scrolled | Source: Microsoft Clarity website · Report: Dashboard · Filters: URL the page · Dates: the period (Clarity keeps 3 days, so compare saved days) · Figure: Scroll depth | Fetched: `clarity.ts:askClarity` · Saved: `clarityFigures` · Read: `readPages` via `readClarityPeriod(withPages)` · Worked out: `measuresOf(totals).scroll` | CL3 |
| IN18.5 | Table: Cited | Questions whose AI answers cited the page | Source: the saved answer · Check: the answer's sources list the page's address, once a question, over the span | Fetched: Generative Search checks · Saved: `siteCitedPages.days` (`siteRankings.ts`) · Read: `readPages` via `siteFigures.ts:citedBetween` · Worked out: questions counted, first 100 questions | GS6 |
| IN18.6 | Filter: In Google | Whether Google has the page | Source: Search Console website · Report: URL inspection · Filters: the address · Dates: the check's day · Figure: "URL is on Google" | Fetched: `searchConsolePageChecks.ts:saveChecks` · Saved: `pageIndexChecks` (10,000 read) · Read: `readPages` · Worked out: any indexed check counts | SC11 |
| IN18.7 | Filter: Tracked, Kind | Pages tracked in Search Console; each page's classification | Source: none, Hakken's own · Check: three pages against Search Console's tracked list and their classification | Saved: tracked keys (`trackedKeys(holdId,"page")`), page kinds (`readPageKinds`) · Read: `readPages` | SC3 |
| IN18.8 | Chart: clicks and impressions | Each ticked page's clicks and impressions a day, week or month, every country | Source: Search Console website · Report: Performance · Filters: Page exactly each address, no country · Dates: the period · Figure: Clicks, Impressions by date | Fetched: `searchConsoleSync.ts:runStep` (page) and tracked page asks · Saved: `searchConsoleTracked` (kind page) days when every ticked page is tracked, else `searchConsoleLists` page DAY parts, then whole weeks from `searchConsolePageWeeks` (read by `searchConsoleReportWeeks.ts:pageWeek`) · Read: `insightsPages.ts:pagesDays` (`chartOf`) · Worked out: sum per bucket | IN19.3 |
| IN18.9 | Chart: visits and conversions | Each ticked page's visits and conversions, laid on the same buckets | Source: Google Analytics website · Report: Landing page and Pages and screens · Filters: the path · Dates: the period, by day · Figure: Sessions, Key events | Fetched: GA collection · Saved: GA day, week and month lines · Read: `pagesDays` via `readPageSeries` · Worked out: `laidOnto` spreads a coarser line by share of days, or leaves it off (`coarse`) | IN19.3 |
| IN18.10 | Chart: Compare with | The same lines dashed, for the period before or the same dates a year back | as IN18.8 and IN18.9, dates moved | Read: `pagesDays` (against) · Worked out: Search Console's year only from tracked days; notes `yearUntracked`, `yearNotIn`, `yearTooOld`, `yearCoarse` | none |

- **Links:** a page opens IN19 (`?key=` and the screen's address as `back`). Ticks draw it on the chart.
- **States:** preparing, no tracked page ("You track no page in Search Console yet."), nothing matches, a section off
  (its column goes), chart failed ("This didn't load. Try again in a moment."), nothing ticked, nothing to draw.
- **Against the source:** Search Console → Performance → Pages, Page exactly, Country = home country, the period's
  dates. Google Analytics → Landing page. Expect Search Console's dates to end 2 or 3 days earlier.
- **The eye:** not wired. Stand-in only.

### IN19. Insights → Pages → a page

- **Address:** `/app/insights/<siteId>/pages/page?key=<pageKey>&period=…&back=…` · **Opened from:** IN18, IN21
- **Reads:** `insightsPages.ts:pageDetail` (siteId, period, key, against "before") → `insightsPagesRead.ts:readPageDetail`;
  `insightsPageMonths.ts:pageMonths` (siteId, key); `pagesDays` (keys [key], against "nothing");
  `insightsPages.ts:pageKeywords` (siteId, period, key); `googleAnalyticsPageChannels.analyticsPageChannelExplorer`;
  `clarityScreens.clarityPage`; `generativeSearch.generativeAnswer` when a row opens;
  `insightsPageRanks.ts:pageRanks` (siteId, key), part 07, whatever the dates
- **Controls:** Dates. Month chart Show (only when more than one figure). Day chart Show. GA card Count menus as on
  Google Analytics, no Compare. Answers table: search, Assistants tick list, sorts (newest first), pager. Keywords
  table: search, sorts (Clicks first), pager.
- **Automated tests:** `pagesLook.test.tsx`, `convex/insightsPages.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN19.1 | Box: Clicks | Clicks with impressions under it | as IN18.1 (Figure: Clicks, Impressions) | as IN18.1 · Read: `readPageDetail` | IN18.1 |
| IN19.2 | Boxes: Conversions, Average scroll depth, Cited by AI | As IN18.3 to IN18.5; scroll beside the whole website's; cited "In N of M answers to Q questions" | as IN18.3 to IN18.5 | as IN18 · Read: `readPageDetail` (refs from `holdPages`) · Worked out: cited counts every answer, rows each assistant's newest | IN18.3 to IN18.5 |
| IN19.3 | Chart: 16 months and the month so far | Monthly clicks, impressions, visits or conversions; this month and the same month a year back in colour | Source: Search Console website · Report: Performance · Filters: Page exactly the address, no country · Dates: each whole month · Figure: Clicks, Impressions; and GA Sessions, Key events by month | Fetched: nightly `keepPageMonthsOf` · Saved: `searchConsolePageMonths`, GA months · Read: `insightsPageMonths.ts:pageMonths` · Worked out: last whole month of the newest data, 16 back; empty when settling (4 days), too old or not kept. Then the month still going (`soFar`), drawn lighter, its figures the boxes' on This month (`pageDetail`), so they match IN19.1 and IN19.2 on This month | IN19.1, IN19.2 |
| IN19.4 | Chart: day by day | as IN18.8 and IN18.9 for this page, no comparison | as IN18.8 | as IN18.8 | IN18.8 |
| IN19.5 | Google Analytics card | Visits that began on the page and their conversions, by channel | Source: Google Analytics website · Report: Landing page · Filters: the path · Dates: the period · Figure: Sessions by channel | Read: `googleAnalyticsPageChannels.analyticsPageChannelExplorer` | GA9 |
| IN19.6 | Clarity: where people got stuck and scroll by week | Rage, dead, quick back, excessive scroll and error clicks, against the website; scroll a week as upright bars, this page beside the website, each weighted by its visits (Clarity's CL4.9 and CL4.10, since 18 December 2026) | Source: Microsoft Clarity website · Report: Dashboard · Filters: URL the page · Figure: Rage clicks, Dead clicks, Quick backs, Excessive scrolling, Script errors, Scroll depth | Saved: `clarityFigures` · Read: `readPageDetail` (`STUCK_KINDS`), `clarityScreens.clarityPage` | CL4 |
| IN19.7 | Table: AI answers that cited this page | Question, Assistant, Asked on, Source place | Source: the saved answer · Check: the page's address is in the answer's sources, at that place | Saved: `aiAnswers` · Read: `readPageDetail` (`ANSWERS_A_PAIR` 60 an answer pair, first 40 sources) | Generative Search → a question |
| IN19.9 | Part 07, Visibility: boxes Keywords, Outranked on, You lead on, Best position, and the chart's Show menu | Part 07's keywords (a tracked website on Google too); those a tracked website is above the page on; those no tracked website is above the page on; the page's best position on any of them. Keywords, Outranked on and You lead on open part 07 showing their keywords (`?ranks=`), and open nothing at 0; Best position opens its keyword | Source: a Google search for each keyword · Country: the website's · Figure: each website's position and page, on each website's own newest check | Fetched: Visibility's monthly collection · Saved: `siteKeywordRanks` (the page's keywords through the keyword copy; each tracked website's row), `siteSerpPages` for a tracked keyword a website's list lacks · Read: `insightsPageRanks.ts:pageRanks` via `trackedStandings` · Worked out: `pageRanksFigures.ts:aheadFigures`, `rowsShown`; the most searched first, `RANK_LOOKUPS_MOST` lookups | Visibility → a page's keywords; Visibility → a keyword's tracked websites |
| IN19.10 | Part 07 chart: a row a keyword | Every keyword where a tracked website shows on Google, the most searched first, with its searches a month in the Volume column (Visibility's own volume, "–" when unknown; since 18 December 2026, "Add volume"): the page's dot (orange) and each tracked website above and below it, at its latest check, hover with position, page and checked day. A tracked website Visibility hasn't checked yet is named under the chart, never drawn | as IN19.9 | as IN19.9 | Visibility → a keyword |
| IN19.8 | Table: keywords | Keywords Google showed the page for in the home country: Clicks, Impressions, Click rate, Position | Source: Search Console website · Report: Performance → Queries · Filters: Page exactly the address, Country home country · Dates: the period, back 90 days at most · Figure: Clicks, Impressions, CTR, Position | Fetched: `runStep` (pair, query and page) · Saved: `searchConsoleLists` pair DAY parts · Read: `insightsPages.ts:pageKeywords` via `forEachKeptPart` · Worked out: sums per keyword, position = positionSum / impressions to 1 place, first 8,000 | Search Console → Pages → a page (asked live) |
| IN19.11 | Part 08: Harmonic centrality | Centrality, Internal links, Click depth, Only by menu and the rings, at the newest read of the pages, whatever the dates | as VI5.5 | Read: `insightsCentrality.ts:pageCentrality` via `readPageReach` | VI5.5, IN24.3 |

- **Links:** Clicks opens the keywords, Conversions the GA card, scroll the Clarity part, Cited the answers. Part 07's
  boxes jump to it, Best position opens IN23 for its keyword, and each row opens IN23. An answer
  row opens the answer under it; a cited page in it opens its Insights page. The back row returns to IN18 or IN21.
  Keyword names open nothing.
- **States:** page not found (no own page, no refs, no Clarity rows); a section off (its box goes); no visits ("No
  visits started on this page in {dates}."); keywords "only go back 90 days"; failed reads; updating dims the old
  figures.
- **Against the source:** as IN18, for one page. The keywords table against Search Console filtered to the page and
  home country. Month bars against Search Console with no country, a whole month at a time.
- **The eye:** `insights.page`, own findings `convex/utils/sees/own/insightsPages.ts:insightsPageFindings`, fixture test
  `convex/utils/sees/insightsPageFindingsPeriods.test.ts`.

### IN20. Insights → Cannibalisation

- **Address:** `/app/insights/<siteId>/cannibalisation` (`?period=&swaps=&google=`) · **Opened from:** the menu
  (`/app/insights/cannibalisation` opens the first website)
- **Reads:** `convex/insightsCannibalisation.ts:pairsList` (siteId, period) → `searchConsoleLists` lists `query` and
  `competing` (home country, same build)
- **Controls:** Dates. URL changes tick list (Changed, Never changed; only within 90 days; address `swaps`). Google tick
  list (A keyword on page one, No keyword on page one; address `google`). Search by word starts on either address.
  Sortable headings (Impressions first). Pager 25, 50, 75 or 100.
- **Automated tests:** `src/app/(dashboard)/app/insights/cannibalisationLook.test.tsx`,
  `convex/insightsCannibalisation.test.ts`, `convex/utils/cannibalisationPairs.test.ts`, `cannibalisationRule.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN20.1 | Box: Pairs of pages | Pairs of pages shown for the same keywords | Source: Search Console website · Report: Performance → Queries, then Pages for each query · Filters: Country home country, brand queries left out · Dates: the period · Figure: two or more pages with impressions for one query | Fetched: `searchConsolePeriods.ts` (competing list) · Saved: `searchConsoleLists` list `competing` · Read: `pairsList` (`competingOf`, `pagePairsOf`) · Worked out: one row a pair, up to 5,000 | Search Console → Pages competing |
| IN20.2 | Box: Keywords two pages share | Keywords counted once across pairs | as IN20.1 | Worked out: `totalsOf` | none |
| IN20.3 | Box: URL changes | Days Google swapped which page it showed, counted once a keyword | Source: Search Console website · Report: Performance → Queries, by day and page · Filters: the query, Country home country · Dates: the period inside the last 90 days · Figure: the page with most impressions each day | Saved: `competing` columns `swaps` · Read: `pairsList` · Worked out: `cannibalisationPairs.ts:daysSwapped` | IN21.2 |
| IN20.4 | Box: Clicks they got | Clicks and impressions on shared keywords | as IN20.1 · Figure: Clicks, Impressions | as IN20.1 · Worked out: `pairTotals` | none |
| IN20.5 | Table: Pages, Keywords, URL changes, Impressions, Clicks, Position | Each pair | as IN20.1; Position: Figure Average position for each query, no page filter | as IN20.1 · Worked out: position = sum positionSum / sum impressions of the query rows, 1 place | IN21 |

- **Links:** boxes open the table. A row opens IN21.
- **States:** Search Console off ("Search Console isn't on for {host}…"), preparing, no days yet, no pairs.
- **Against the source:** Search Console → Performance → Queries, home country, the period; open a query and its Pages
  tab. A query with two pages shown is a pair.
- **The eye:** not wired. Stand-in only.

### IN21. Cannibalisation → a pair

- **Address:** `/app/insights/<siteId>/cannibalisation/pair?a=<pageKey>&b=<pageKey>&…` (`&show=&shown=&google=&tracked=`) ·
  **Opened from:** IN20
- **Reads:** `insightsCannibalisation.ts:pairDetail` (siteId, period, a, b); `pairDays` (keywords up to 5);
  `insightsCannibalisationReads.ts:pairSays` (action)
- **Controls:** Dates. Chart Show (Impressions, Clicks, Position; address `show`). Keywords table: tick column (up to 5
  on the chart), search, Shown most tick list (address `shown`), Google tick list (address `google`), Tracked website
  tick list (Ranks above, Doesn't, Not checked; address `tracked`), sorts (Impressions first), pager.
- **Automated tests:** `cannibalisationLook.test.tsx`, `convex/insightsCannibalisation.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN21.1 | Box: Keywords they share | Keywords both pages were shown for | as IN20.1 | Read: `pairDetail` | IN20.5 |
| IN21.2 | Box: URL changes | Days Google swapped page | as IN20.3 | as IN20.3 | IN20.3 |
| IN21.3 | Box: Keywords on page one | Shared keywords placed 10 or better | Source: Search Console website · Report: Queries · Filters: the query, Country home country · Figure: Average position ≤ 10 | Worked out: `PAGE_ONE` | none |
| IN21.4 | Box: A tracked website ranks above you | Keywords where a tracked website beats your best place | Source: a Google search · Search: the keyword · Country: the website's · Figure: position of the tracked website against yours | Fetched: Visibility's first-page buys · Saved: `siteSerpPages` · Read: `insightsCannibalisationReads.ts:resultsOf` (first 500 on the Visibility list) | IN22.5 |
| IN21.5 | Chart: which page Google showed | Each page's impressions, clicks or position each day (week past 45 days) | Source: Search Console website · Report: Performance · Filters: Query each shared keyword, Page each address, Country home country · Dates: the period inside 90 days · Figure: Impressions, Clicks, Position by date | Saved: `searchConsoleLists` pair DAY parts · Read: `pairDays` via `forEachKeptPart` · Worked out: position = positionSum / impressions | IN22.4 |
| IN21.6 | Each page's figures | Clicks (home country), Visits, Conversions, Scroll depth, Cited, side by side | as IN18.1 to IN18.5 | Read: `pairDetail` via `readPageDetail` | IN19.1, IN19.2 |
| IN21.7 | What each page says | Title, main heading, word count, in your topical map, internal links (as IN24.3), anchor text | Source: the website's own pages · Check: read each page's title, h1, words and links | Fetched: the map build's page reads · Saved: `topicPageReads` (this month or last), `insightMapPages` · Read: `pairSays` | IN8 |
| IN21.8 | Table: keywords | Keyword, Impressions, Clicks, URL changes, Position, Shown most | as IN20.1 and IN21.5 | Read: `pairDetail` · Worked out: `shownMost` by impressions | IN22 |

- **Links:** each page's name opens IN19. A keyword opens IN22. Boxes open the parts, two narrowed (`google=one`,
  `tracked=above`).
- **States:** not a pair in these dates; a section off ("–"); a section ending on another day ("It runs to {day}");
  conversions under 5 ("too few"); no page read.
- **Against the source:** Search Console → Performance, filter Query and then Page for each, home country. Visibility's
  saved first page for one keyword.
- **The eye:** `insights.cannibalisationPair`, own findings
  `convex/utils/sees/own/insightsCannibalisation.ts:insightsCannibalisationPairFindings`, fixture test
  `convex/utils/sees/insightsCannibalisationFindingsPeriods.test.ts`.

### IN22. Cannibalisation → a keyword

- **Address:** `/app/insights/<siteId>/cannibalisation/keyword?a=&b=&keyword=<words>&…` · **Opened from:** IN21
- **Reads:** `insightsCannibalisation.ts:keywordDetail` (siteId, period, a, b, keyword); `pairDays` (keywords [keyword])
- **Controls:** Dates. Chart Show. Results table: Show tick list (Your pages, Tracked, Other; address `whose`), sorts
  (Position first, best first), pager.
- **Automated tests:** `cannibalisationLook.test.tsx`, `convex/insightsCannibalisation.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN22.1 | Box: Impressions | The keyword's impressions on the pair | as IN20.1 for one query | Read: `keywordDetail` | IN21.8 |
| IN22.2 | Box: Clicks | its clicks | as IN22.1 | as IN22.1 | IN21.8 |
| IN22.3 | Box: URL changes | Swaps out of the days held | as IN20.3 | as IN20.3 | IN21.8 |
| IN22.4 | Box: Position and chart | The website's average for the keyword; each page by day | as IN21.5 | as IN21.5 | IN21.5 |
| IN22.5 | Table: Google's results | Website, Position, Page, Yours or Tracked | Source: a Google search · Search: the keyword · Country: the website's · Figure: each result's position | Saved: `siteSerpPages` · Read: `keywordDetail` via `resultsOf` | Visibility → a keyword |

- **Links:** back to IN21. Both pages in the description open IN19. Your result's page opens IN19.
- **States:** not on the Visibility list ("not tracked"); checked but not in the top 10 or 100.
- **Against the source:** a Google search for the keyword in the website's country, on Visibility's check day.
- **The eye:** not wired. Stand-in only.

### IN23. Insights → Pages → a page → a keyword

- **Address:** `/app/insights/<siteId>/pages/keyword?keyword=<words>&key=<pageKey>&…` · **Opened from:** IN19 part 07
- **Reads:** `insightsPageRanks.ts:keywordRanks` (siteId, keyword, key) → `siteRecords.ts:readKeywordRecord`, the read
  Visibility's keyword screen makes
- **Controls:** no Dates: the newest check only. Pages table: search, sorts (Position first, best first), pager.
- **Automated tests:** `pageRanksLook.test.tsx`, `convex/insightsPageRanks.test.ts`, the eye's
  `convex/utils/sees/insightsPageKeywordFindings.test.ts`
- **Order:** tracked websites best first (`bestFirst`), which Visibility's own keyword screen doesn't do
- **Latest checks only:** a tracked website's row from before its own latest keyword check counts as no place, on
  this page and on Visibility → a keyword alike (`trackedStandings`)
- **Checked against the source:** 18 December 2026, `app designer uk` on ronins.co.uk against Visibility's own
  `keywordRecord`: the same positions, pages and volume. Not against Google.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN23.1 | Box: Your position | The website's position for the keyword | Source: a Google search · Country: the website's · Figure: its position | Saved: `siteKeywordRanks` · Read: `keywordRanks` (`record.rank`) | Visibility → a keyword |
| IN23.2 | Box: Top position | The highest position of any tracked website | as IN23.1, each tracked website | Saved: `siteKeywordRanks`, `siteSerpPages` · Read: `keywordRanks` via `trackedStandings` | Visibility → a keyword |
| IN23.3 | Box: Ahead of you | Tracked websites above the website | as IN23.2 | as IN23.2 | IN19.9 |
| IN23.4 | Box: Volume | Searches a month. Opens nothing: there's no list behind one figure | Source: saved supplier answer · Figure: search volume | Saved: `siteKeywordRanks.volume`, else Google Ads' bought figure · Read: `keywordRanks` | Visibility → a keyword |
| IN23.5 | Chart: Where each website ranks | A dot a website, yours orange, hover with position, page and checked day | as IN23.2 | as IN23.2 | IN19.10 |
| IN23.6 | Table: the page Google showed for each website | Page, Position, Ahead by, Checked | as IN23.2 | as IN23.2 | Visibility → a keyword |

- **Links:** the back row opens IN19 at part 07. Your page opens IN19. A tracked website's page opens its live page in a new
  tab (Anthony, 18 December 2026: "Open their page"). Check it opens that website, not Hakken.
- **States:** Visibility off for the company; the website not on Google for it ("–", said in the (i)); no tracked
  website on Google for it.
- **Against the source:** a Google search for the keyword in the website's country, on each website's check day.
- **The eye:** `insights.pageKeyword`, own findings `insightsPages.ts:insightsPageKeywordFindings`.

### IN24. Harmonic Centrality → a website

- **Address:** `/app/insights/<siteId>/centrality` (`?page=` opens the map on a page) · **Opened from:** the menu, IN19 part 08
- **Reads:** `insightsCentrality.ts:centralityPages` and `centralityFigures`; a picked page's links,
  `pageCentralityLinkers`
- **Controls:** no Dates: the newest read of the pages, and Google clicks of the last whole month. The map's search,
  Classification tick list, Watch it grow, Turn, zoom and fill. The table's search, Click depth and Internal links tick
  lists (address `depth`, `links`), sorts (Centrality first, 1st on top) and pager.
- **Automated tests:** `centralityLook.test.tsx`, `convex/sitePageReach.test.ts`, `convex/sitePageLinks.test.ts`,
  `convex/utils/harmonicCentrality.test.ts`, the eye's `convex/utils/sees/insightsCentralityFindings.test.ts`
- **Checked against the source:** never.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN24.1 | Boxes | Pages, 1 click, 2 or 3 clicks, No links found (4 or more on a big website) | Source: the website's sitemap and the site audit · Check: count the sitemap's pages that open, and the audit's click depth of three | Read: `siteLinkRuns.shown`, `sitePageLinks` · Worked out: `sitePageLinksRun.ts:step` via `reachOfPages` | IN24.3 |
| IN24.2 | Map | Home in the middle, a shell for each click, a dot a page. Over 400 pages, a dot a classification | As IN24.3 for the page pointed at | Placed by `clicksLayout.ts:placeByClicks`, drawn by `ConstellationMap.tsx` | IN24.3 |
| IN24.3 | Table: Centrality, Click depth, Internal links | The page's place, its fewest clicks from home, and the other pages that link to it in their words | Source: the website's own pages · Check: open three pages and find the link in their words, not the menu or footer | Read by Firecrawl into `topicPageReads`, once a month · Saved: `sitePageLinks`, `sitePageLinkers` | VI5.5, IN19.11 |
| IN24.4 | Table: Google clicks | Clicks in the last whole month, the home country | As IN18's Clicks for Last month | Read: `insightsPagesRead.ts:readPages` | IN18 |

- **Links:** a row and a page's card open IN19. Each box narrows the table to the pages behind its number.
- **States:** Visibility off; no site audit; an audit that couldn't open the website; pages not read yet, being read or
  not readable; some pages not read; past the most read (5,000); no sitemap; Search Console off (no Google clicks).
- **The eye:** `insights.centrality`, own findings `insightsCentrality.ts:centralityFindings`.

### IN25. Harmonic Centrality → a group, and the list a box opens

- **Address:** `/app/insights/<siteId>/centrality/group?group=<classification id>` and
  `/app/insights/<siteId>/centrality/list?show=every|one|some|many` · **Opened from:** IN24 on a website of over 400 pages
- **Reads:** as IN24.
- **Checked against the source:** never. No website of over 400 pages has been read yet.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN25.1 | Group: boxes, map and table | IN24 for one classification. The map draws its easiest 399 with home, the table has them all | as IN24 | as IN24, `centralityPages.ts:drawnPages` | IN24 |
| IN25.2 | List: table | The pages a box counts, each with its classification | as IN24 | as IN24, `centralityPages.ts:IN_LIST` | IN24 |

- **The eye:** the group's is `insights.centralityGroup`. The list has the stand-in only.

### IN26. Insights → Freshness

- **Address:** `/app/insights/<siteId>/freshness` (`?age=` the ages ticked, `?show=` the chart's figure) · **Opened from:** the menu, straight after Pages
- **Reads:** `insightsFreshness.ts:freshnessFigures` (boxes, chart, eye), `freshnessList` (the table), `freshnessFile` (its download)
- **Controls:** Dates (no custom dates). The chart's Show (Pages, Clicks or Impressions). The table's search, Last changed tick
  list, sorts (oldest first; most clicks first with no dates), pager and Download. Limits: `OLD_AFTER_MONTHS` 12,
  `LATELY_MONTHS` 3, `LONG_TAIL_WORDS` 5, `BULK_PAGES` 50 and `BULK_SHARE` a tenth (`convex/utils/freshness.ts`).
- **Automated tests:** `freshnessLook.test.tsx` (every period, two websites), `convex/insightsFreshness.test.ts`,
  `convex/utils/freshness.test.ts`, long-tail clicks in `convex/searchConsoleCountriesKept.test.ts`, the eye's
  `convex/utils/sees/insightsFreshnessFindings.test.ts` (every period) and `convex/seesOldPages.test.ts`
- **Checked against the source:** never. On 19 December 2026 its ages on ronins.co.uk added up to the 142 dates in the
  website's sitemap, and its long-tail clicks matched the saved daily searches for five periods and their dates before.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| IN26.1 | Boxes: Old pages, Fresh pages | Pages unchanged for a year or more; pages changed in 3 months, All at once left out | Source: the website's sitemap · Check: count its `lastmod` dates before the same day last year, and since the same day 3 months back | Fetched: `sitemapRead.ts:readWebsiteSitemap` · Saved: `siteSitemapParts.lastmods` · Read: `sitemapParts.ts:sitemapDates` · Worked out: `utils/freshness.ts:ageReader`, on the UK day | IN26.4 |
| IN26.2 | Box: Their clicks | Clicks to pages over a year old, against the dates before | as IN26.5, the old pages added up | as IN26.5 | IN26.5 |
| IN26.3 | Box: Long-tail | Clicks to those pages from searches of 5 words or more. No move on Last 3, 6 and 12 months: the dates before have no searches for each page | Source: Search Console website · Report: Performance → Pages → the page → Queries · Filters: Country home country · Dates: the period · Figure: Clicks of queries of 5 words or more, added up | Fetched: `runStep` (pair) or `longListRows` · Worked out: `searchConsolePeriods.ts` via `longTailClicks` · Saved: `searchConsolePeriods` list `countryPage`, `longTail` | SC8's download |
| IN26.4 | Chart | Pages, clicks or impressions by age; the old in orange; a nought written | as IN26.1 and IN26.5 | Worked out: `insightsFreshness.ts:addUpAges` | IN26.1, IN26.2 |
| IN26.5 | Table: Last changed, Clicks, Up or down, IMPS, Long-tail | Each page, a page's two forms as one, its date as its sitemap gives it | Last changed: the sitemap. Clicks and IMPS: Source: Search Console website · Report: Performance → Pages · Filters: Country home country · Dates: the period | Read: `readFreshness`, the page list `yourPages` as IN18, `countryPage` NOW and BEFORE | Clicks: IN18, IN19.1, SC8.6. IMPS: IN19.1. A page's section links count with it, where SC8 lists each as its own row, so SC8.6 shows fewer for a page with any |

- **Recompute:** the ages' pages add up to the table's total. Each age's clicks are its rows' added up.
- **Links:** a row opens IN19, whose back row returns here. Each box narrows the table to the pages behind its number.
- **States:** no sitemap found; not looked for yet; a sitemap with no dates (no boxes or chart, opens on clicks); many pages
  sharing a date (All at once); a sitemap that couldn't be opened; Search Console off (its boxes, columns, Dates and the chart's
  Show go) or with no figures for the dates yet; nothing before to compare with (Up or down goes); the page list still being made.
- **The eye:** `insights.freshness`, own findings `insightsFreshness.ts:freshnessFindings`. A press reads the words of the 3 old
  pages shown most (`seesOldPages.ts`), and a quote that isn't on one of them never shows.

## Forwards

- `/app/insights` → `/app/insights/reports`.
- `/app/insights/reports`, `/topical-maps`, `/topics`, `/pages`, `/centrality`, `/cannibalisation` and `/freshness` → the first of the company's own
  websites with Insights on (built first, then by name), at the same screen. With none: "No websites yet".
- Any other `/app/insights/<anything>` not matched → `/app` (the Dashboard), from the Insights section taken out on
  4 December 2026.
- Insights switched off for the company (`CapabilityGate`) → the Dashboard.
