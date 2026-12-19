# Search Console: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit f36115e3 plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

Twenty-four screens. SC1 the list of websites. Tracked: SC2 Tracked keywords and SC3 Tracked pages. Google's figures:
SC4 Performance, SC5 Keywords, SC6 a keyword's own screen, SC7 a keyword's countries, SC8 Pages, SC9 a page's own
screen, SC10 a page's countries, SC11 Indexing, SC12 one Indexing reason, SC13 Classifications and SC14 Countries and
devices. Changes: SC15 Position bands, SC16 New and lost, SC17 Volatility and SC18 Google updates. Breakdowns: SC19
Brand and non-brand, SC20 Rich results, SC21 Click rate by position, SC22 Low click rate and SC23 Keyword
cannibalisation. Settings: SC24 Connection. Every address below starts `/app/search-console/<siteId>` unless it says
otherwise. All paths are under `src/app/(dashboard)/app/search-console/` for screens and `convex/` for reads.

## Where the figures come from

**The source.** Google's Search Console API: Search Analytics (`searchConsoleApi.ts:queryAnalytics`, always with
`dataState: "all"`, so the newest days hold Google's fresh, unsettled figures) and URL Inspection
(`searchConsolePageChecks.ts`, for Indexing only). One connection a website (`searchConsoleConnections`), to one
property, chosen on SC24. Google's own website for checking is `search.google.com/search-console`, the same property.

**The home country.** Every ask is filtered to the website's main home country (`searchConsoleConnections.mainCountry`)
except two lists asked of every country (`searchConsoleApi.ts:EVERY_COUNTRY_LISTS = {country, page}`). Rows saved with
no `country` are the main home country's. A country kept ready beside it (Settings → the website → Countries) is
collected the same way with its own filter and saved with `country` set. The country menu on every screen picks one of
these. Countries nearly all of a website's searches are read as all countries (`searchConsoleConnections.countriesAsAll`).

**On connecting** (SC24, `searchConsoleConnect.ts:chooseSearchConsoleProperty`): the Search Console Collector starts the
website's first collection at once (`searchConsoleFirstCollection.ts`). It fetches the last 90 days, a week a step
(`searchConsoleRunDays.ts:FIRST_RUN_DAYS = 90`), then fills the day totals back 16 months
(`searchConsoleHistoryFill.ts:fillSiteStepHandler`) and the chart weeks and months before the lines
(`searchConsoleHistoryDays.ts`).

**Each night.** The Search Console Collector's schedule, set on Admin → Schedules and saved in the database, starts one
run a website (`searchConsoleAgentRun.ts`). Its time is not in the code. A run fetches the days since the newest held
and the last 4 again (`searchConsoleRunDays.ts:REFETCH_DAYS = 4`), plus any day inside the 90 whose lines are missing
(`searchConsoleRunDays.ts:withMissingLines`, `searchConsoleRollups.ts:linesMissingFrom`). It also fetches a day's lists
once more when they came in before Google had finished them, 3 days after the day ends
(`searchConsoleRunDays.ts:listsDue`, `LISTS_SETTLE_DAYS = 3`, the time kept on `searchConsoleDays.listsAt`). To see
what the next run will fetch for that reason, run `searchConsoleListsAt:listsDueDays` for each website before it
starts. The first night after this came in, 17 Dec 2026, fetched every other website's 90 days again (2,262 asks on
three websites): see [the results](results/2026-12-16-search-console-ronins-periods.md#the-nightly-run-on-17-december).
Then it settles: it builds the
ready-made periods (`searchConsolePeriods.ts:buildSitePeriods`, run by `searchConsoleSettle.ts:settlePart`) and drops
lines past 90 days (`searchConsoleRollups.ts:dropOldLinesOf`). A backstop job rebuilds any website a week old at 05:00
UTC each day (`crons.ts`, "search-console-weekly-rebuild").

**What a night's run asks of Google** (`searchConsoleSync.ts:runStep`, a step is up to 7 days, newest first). The rest
of this sheet names these steps in its "Trace" column.

| Name | What is asked | Saved as |
|---|---|---|
| F1 | Dimension `date`, each kind of result collected (web, video, news, discover, googleNews; image is not), the step's days, Country filter | `searchConsoleDays` a row a day: `clicks`, `impressions`, `ctr`, `position`, `namedClicks` (hidden searches are inside the totals) |
| F2 | Dimension `query`, a day at a time, Country filter (web, video, news) | `searchConsoleLists` list `query`, grain DAY, parts of 2,000 rows |
| F3 | Dimensions `query` and `page` (a pair), a day at a time, Country filter (web, video, news) | `searchConsoleLists` list `pair` |
| F4 | Dimension `page`, a day at a time, **no** Country filter (every country, hidden searches kept in) | `searchConsoleLists` list `page` |
| F5 | Dimension `country`, a day at a time, no Country filter, main scope only | `searchConsoleLists` list `country` |
| F6 | Dimension `device`, a day at a time, Country filter | `searchConsoleLists` list `device` |
| F7 | Dimension `searchAppearance`, a day at a time, Country filter | `searchConsoleLists` list `appearance` |
| H1 | Dimension `date` back to 16 months, on connecting (`searchConsoleHistoryFill.ts`) | `searchConsoleDays` before the 90 days |
| H2 | Dimension `query`, a week or month at a time, before the lines (`searchConsoleHistoryDays.ts`) | `searchConsoleWeeks` WEEK and MONTH rows (bands and brand only, no volatility) |

Discover and Google News keep only `page`, `country` and `device` (`searchConsoleApi.ts:LISTS_OF`), so every keyword
screen says they keep no searches. The `query` list has been kept since 21 November 2026. Before then a keyword's
figures were added up from pairs.

**What's built from them.**

| Name | Built by | Saved as | Read by |
|---|---|---|---|
| P1 | `searchConsolePeriods.ts:buildSitePeriods` for each Dates menu period and the span before it, a kind of result and country at a time. A span inside the 90 days of lines is added up from them. A span reaching before them is asked of Google a week at a time (`searchConsoleLongLists.ts:longListRows`). A finished period is kept once settled, 4 days after its end, and the nightly run doesn't build it again | `searchConsolePeriods` lists `query`, `page`, `country`, `device`, `appearance`, `competing`, with `NOW` and `BEFORE` parts | SC2 to SC10, SC13 to SC23 |
| P2 | `buildSitePeriods`: the main home country's pages, each period and span before asked of Google with the Country filter (`longListRows`, `inCountry`, 25,000 pages a request) | `searchConsolePeriods` list `countryPage` | SC3, SC4 (Classification), SC8, SC11, SC12, SC13, SC22 |
| P3 | `searchConsolePeriods.ts:writeWeeks` from the lines (`searchConsoleKeptSums.ts:figureOf`), and H2 before them | `searchConsoleWeeks` DAY (90 days), WEEK (183 days) and MONTH rows: `top3`, `top10`, `top20`, `rest`, `brandClicks`, `otherClicks`, `volatility`, `volatilityUp`, `volatilityDown`, `volatilityKeywords`, `movedUp5`, `movedDown5`, `looks` | SC4's eye, SC15, SC17, SC19, SC20 |
| P4 | `buildSitePeriods`: the newest complete day and the day before, keywords with 10 or more impressions | `searchConsolePeriods` period `"1"` (`searchConsoleSchema.ts:VOLATILITY_PERIOD`) | SC17 |
| P5 | `searchConsoleBreakdowns.ts:keepDeviceCurves`: pairs on Mobile and on Desktop asked of Google a week at a time | `searchConsolePeriods` lists `mobileCurve`, `desktopCurve` | SC21 |
| P6 | `searchConsoleBreakdowns.ts:pagesPerAppearance` (pages per kind, one ask a kind) and `keepLookMonths` (6 months) | `searchConsolePeriods` list `appearance` counts; `searchConsoleWeeks.looks` | SC20 |
| P7 | `searchConsoleSync.ts:noteSeen`, `searchConsoleSeenDays.ts:noteRegister` from F3 | `searchConsoleSeen` (first and last day each keyword and page was shown), `searchConsoleSeenDays` | SC16 |
| P8 | `searchConsoleTrackedDays.ts:keepTrackedDays` | `searchConsoleTracked.days` (16 months, every country) | Insights only. No Search Console screen reads it |
| P9 | `searchConsolePageMonths.ts:keepPageMonthsOf` (each page's whole months, asked of Google) | `searchConsolePageMonths` (16 months) | Insights only |
| P10 | `searchConsolePageChecks.ts:checkPagesStepHandler`, URL Inspection, in the Collector's run only | `pageIndexChecks`, `pageIndexDays` | SC11, SC12 |
| U | `googleUpdatesFeed.ts:collectGoogleUpdates` (Google Search Status Dashboard, Ranking incidents, job "google-updates-feed"), or typed in on Admin → Content → Google updates | `googleUpdates` | SC18, every chart's G marks |

**What's kept and for how long.**

- Day totals (`searchConsoleDays`): for ever once fetched, back to 16 months before connecting.
- Lines (`searchConsoleLists`): 90 days (`utils/searchConsolePacks.ts:DAYS_KEPT = 90`). It was 60 from 7 October to 16
  December 2026, so a website held then may have lines from only 60 days until its next nightly run fills the rest.
  Screens read from where a website's lines begin (`searchConsoleRollups.ts:dayLineOf`), never from the constant.
- Chart rows (`searchConsoleWeeks`): days 90 (`DAY_ROWS_KEPT = 90`), weeks 183 days (`WEEKS_KEPT_DAYS = 183`), then
  months.
- Ready-made periods: rebuilt each night until settled.
- Google itself keeps 16 months (`searchConsoleDays.ts:historyLimitDay`). Nothing older can be asked.

**How far behind today.** A run asks up to `searchConsoleDays.ts:newestWholeDay`: yesterday at UTC−8 all year. The
connection's `newestDay` is set to that day whether or not Google has filled it in yet. So on a UK morning the newest
day is two days back, and its figures and the day before's are still rising. They're fetched again for 4 nights.

**Saved tables.** `searchConsoleConnections` (status, property, `newestDay`, `oldestDay`, `daysFrom`, `mainCountry`,
`countriesHeld`, `searchesLetGo`, `clearing`, `problem`, `attempt`), `searchConsoleDays`, `searchConsoleLists`,
`searchConsolePeriods` (with `searchConsolePeriodBooks` and `searchConsoleKeywordBooks` for the words),
`searchConsoleWeeks`, `searchConsolePageWeeks` (SEO Report), `searchConsolePageMonths`, `searchConsoleSeen`,
`searchConsoleSeenDays`, `searchConsoleTracked`, `searchConsoleRuns`, `pageIndexChecks`, `pageIndexDays` and
`googleUpdates`.

**Main reads.** `searchConsoleReads.ts`: `listSearchConsoleSites`, `searchConsolePerformance`, `searchConsoleLiveDays`.
`searchConsoleLists.ts`: `searchConsoleListPage`, `searchConsoleSplitList`, `searchConsoleLiveList`,
`searchConsoleKeySeries`, `searchConsoleKeySplits`, `searchConsoleAppearancePages`, `exportSearchConsoleList`.
`searchConsolePeriods.ts:searchConsoleChartFigures`. `searchConsoleTopKeywords.ts:searchConsoleTopKeywords`.
`searchConsoleChanges.ts`: `searchConsoleNewLost`, `searchConsoleUpdates`, `searchConsoleLiveUpdates`,
`searchConsoleCurve`, `searchConsoleBrandWords`, `searchConsoleLookMonths`. `searchConsoleVolatility.ts:searchConsoleVolatility`.
`searchConsoleDemand.ts`: `searchConsoleDemand`, `searchConsoleLiveDemand`. `searchConsoleIndexing.ts`:
`searchConsoleIndexing`, `searchConsoleIndexingReason`, `searchConsoleLiveIndexing`, `searchConsoleIndexingDays`.
`searchConsoleBreakdowns.ts:searchConsoleLiveDeviceCurve`. `searchConsoleCannibalisation.ts:searchConsoleKeywordPagesByDay`.
`searchConsoleTracking.ts`: `searchConsoleTracking`, `searchConsoleTrackedKeys`, `searchConsoleIsTracked`.
`searchConsoleConnect.ts:searchConsoleStatus`. `searchConsoleSpans.ts:searchConsoleFirstDayHeld`.
`searchConsoleCatchUp.ts:searchConsoleCatchUp`. The names ending in `Live…`, `KeySeries`, `KeySplits`,
`AppearancePages`, `KeywordPagesByDay` and `IndexingDays` are actions. The rest are queries.

**Read elsewhere.** Insights reads `searchConsoleDays`, the `page` lines, `searchConsoleTracked.days` and
`searchConsolePageMonths`. The SEO Report reads `searchConsolePageWeeks`. Ask Hakken and the chat apps read the same
lists through `convex/chatAppEyes/searchConsole.ts`.

**Every named limit.**

- `convex/utils/searchConsolePacks.ts:DAYS_KEPT = 90` (days of lines)
- `convex/utils/searchConsolePacks.ts:DAY_ROWS_KEPT = 90`, `WEEKS_KEPT_DAYS = 183`, `PART_ROWS = 2_000`
- `convex/utils/searchConsoleChartDays.ts:LINES_READ_DAYS = 90`
- `convex/searchConsoleRunDays.ts:REFETCH_DAYS = 4`, `FIRST_RUN_DAYS = 90`
- `convex/searchConsoleSync.ts:DAYS_PER_STEP = 7`, `PARALLEL_ASKS = 4`, `STEP_BUDGET_MS = 4 minutes`
- `convex/searchConsoleApi.ts:GOOGLE_PAGE_ROWS = 25_000` (rows a request), `MOST_ROWS = 50_000` (rows a day or a live ask)
- `convex/searchConsoleApi.ts:GOOGLE_MOST_ROWS = 50_000` (used by `searchConsoleLiveAsks.ts`)
- `convex/searchConsoleLongLists.ts:PIECE_DAYS = 7`, `ASKS_AT_ONCE = 4`, `MOST_PAIRS_HELD = 400_000` (searches past it are let go, and every screen says so)
- `convex/searchConsoleSettle.ts:STAGE_BUDGET_MS = 7 minutes`
- `convex/searchConsoleReads.ts:MOST_DAYS = 800`
- `convex/searchConsoleLists.ts:SPLIT_ROWS = 500` (rows of a country, device or look list)
- `convex/searchConsolePeriods.ts:WEEKS_READ = 200`
- `convex/searchConsoleTracking.ts:MOST_KEY = 2_048`, `TRACKED_PER_READ = 500`
- `convex/searchConsoleTrackedDays.ts:TRACKED_PAGES_READ = 1_000`
- `convex/searchConsolePageMonths.ts:PAGE_MONTHS_KEPT = 16`, `MONTH_SETTLE_DAYS = 4`, `PAGE_MONTHS_PACE_MS = 1_000`
- `convex/searchConsoleIndexing.ts:MOST_PROBLEMS = 20_000`, `CLICKED_PAGES = 10`
- `convex/utils/pageIndexChecks.ts:DAYS_KEPT = 90`
- `convex/utils/pageIndexChecks.ts:DAILY_CHECKS = 1_600` (URL Inspection a website a Pacific day; Google allows 2,000), `CHECKS_AT_ONCE = 4`
- `convex/searchConsoleCatchUp.ts:ASKED_WITHIN_MS = 2 minutes`
- `convex/searchConsoleBreakdowns.ts:LOOK_MONTHS = 6`, `DEVICE_PAIRS_CUT = 50_000`
- `convex/searchConsoleChanges.ts:SEEN_PER_READ = 500`
- `convex/searchConsoleSeenDays.ts:DAYS_READ = 900`, `DAYS_HELD = 900`, `REGISTER_PAGE = 4_000`
- `convex/searchConsoleVolatilityDays.ts:BEFORE_UPDATE_DAYS = 14`
- `convex/utils/searchConsoleVolatility.ts:VOLATILITY_IMPRESSIONS = 10`, `VOLATILITY_KEYWORDS_LEAST = 10`, `MOVE_COUNTED_TO = 10`, `BIG_MOVE = 5`, `HIGH_ABOVE_USUAL = 1.3`, `VERY_HIGH_ABOVE_USUAL = 1.6`, `USUAL_DAYS = 28`
- `convex/utils/searchConsoleViews.ts:TOP_KEYWORDS = 300`, `NEW_LOST_EYE_NEWEST = 500`, `CLOSEST_AMONG = 20`, `SWAPPED_AMONG = 50`, `TRACKED_PLACE_SHOWN_LEAST = 10`, `TRACKED_QUIET_SHOWN_LEAST = 500`, `LOW_CTR_TOP = 3`
- `convex/utils/cannibalisationRule.ts:SPLIT_SHARE = 0.1`
- `convex/searchConsoleCannibalisation.ts:MOST_TITLED = 40`
- `convex/utils/sees/searchConsole.ts:SETTLE_DAYS = 14`
- `src/app/(dashboard)/app/search-console/_components/SearchConsoleNotices.tsx:PART_HELD_GRACE_DAYS = 7`
- `src/app/(dashboard)/app/_components/useTickedRows.ts:MOST_TICKED = 5`
- `src/app/(dashboard)/app/search-console/_components/TickedDays.tsx:OPENING_TICKED = 3`
- `src/app/(dashboard)/app/sites/_components/siteTableRows.ts:SITE_ROW_CHOICES = 25, 50, 75, 100` (opening at 25)
- Per website, on the Limits pages (`convex/fanOutLimits.ts`, read through `searchConsoleLimits.ts:consoleLimitsOf`):
  `consoleListRows = 25,000` (5,000, 10,000 or 25,000), `consolePairedRows = 8,000`, `consoleLiveFactsRows = 5,000`,
  `consoleRichResultKinds = 20`, `consoleNewLostRows = 5,000`, `consoleNewAfterDays = 14`, `consoleLostAfterDays = 14`,
  `consoleCurvePositions = 20`, `consoleUpdatesListed = 100`, `consoleUpdateWindowDays = 14`, `consoleChartWeeks = 52`,
  `consoleLongestRange = 800` (days; longer custom dates are refused), `consoleTrackedKeywordsPerSite = 200`,
  `consoleTrackedPagesPerSite = 100`, `consoleCountriesPerSite = 3`. `consoleTopCountries`, `consoleMissedKeywords`,
  `consoleSearchedALot` and `consoleBarelyShown` are read by nothing.
- Bare numbers no constant names: the day charts draw at most 400 days (`PerformanceParts.tsx:137`,
  `CannibalisationParts.tsx:80`).

## Screens that cost money or ask the source

Asking Google's Search Analytics API is free, but it uses the property's allowance. URL Inspection is never asked by a
screen. Pressing the eye spends credits on every screen that has one (all but SC1 and SC24; SC7 and SC10's eye has no
findings of its own). Ask Anthony first, as the README says.

- **Every screen inside a website** (SC2 to SC23), when the lists end before the newest day: opening it asks for a
  catch-up (`searchConsoleCatchUp.ts:requestSearchConsoleCatchUp`, at most once in 2 minutes), which rebuilds the
  website's periods and asks Google for the long ones. The notice "held to … bringing to …" shows it started. Note it.
  Don't wait on it, and don't open screens again to hurry it.
- **Any figure screen with a country not kept ready.** Boxes ask `searchConsoleLiveDays` (one ask).
- **Any figure screen with a country not kept ready or custom dates.** Lists ask `searchConsoleLiveList` (pairs,
  keywords or pages and the span before, up to 50,000 rows each). Custom dates' boxes read the kept day totals
  (`readPerformance`) and ask nothing. Volatility and New and lost read what's kept on custom dates too.
- **A Device filter on a table** (SC5, SC6, SC9, SC15, SC19): the list is asked of Google.
- **SC2, SC3, SC8 and SC14**: one ask per ticked row every time the screen opens (`searchConsoleKeySeries`). Each
  opens with its 3 busiest rows with a click ticked (`OPENING_TICKED`), on the first page in the opening order.
- **SC5**: one ask per ticked keyword. It opens with none ticked.
- **SC6 and SC9**: two asks every open (the days, and the pages or keywords within).
- **SC7 and SC10**: two asks every open (countries, devices).
- **SC11 and SC12**: one ask when the kept answer is `live` (custom dates or a country not kept). SC12's day chart
  (`searchConsoleIndexingDays`) asks nothing.
- **SC18**: one ask for a country not kept (`searchConsoleLiveUpdates`).
- **SC20**: for custom dates, a country not kept or a period with no counts kept, one ask per kind of rich result, up
  to 20, every open (`searchConsoleAppearancePages`).
- **SC21**: two device asks for other dates, a country not kept or a period with no device lists.
- **SC23**: one ask for the keyword the chart draws, on opening (it draws the first row) and on every tick.
- **SC24**: Connect, Use this property and Disconnect change the connection. Never press them in a test.
- **Tracking.** "Track this keyword" and "Track this page" (SC6, SC9) and the Track column (SC2, SC3) change data.
  Look, don't press.

## Traps in this section

1. **Hidden searches.** Google leaves rare searches out of every keyword list but keeps them in the day totals. So the
   keyword rows never add up to the boxes. Spot it: SC5.5 says how many clicks Google names. SC4.6 and SC19.4 show the
   rest as "Searches Google hides". Check that hidden ≥ 0 and that named ≤ total.
2. **Two lists of pages.** The `page` lines (F4) are every country's, hidden searches in. The `countryPage` periods (P2)
   are the main home country's, hidden searches out. SC8, SC11 and SC13 read `countryPage`. SC12's day chart reads the
   `page` lines. Spot it: SC12's chart clicks run above its boxes.
3. **Keywords added up from pairs.** A period's keywords come from the `query` lines when they cover its days
   (`searchConsoleKeptSums.ts:searchLinesCover`), else from pairs, which count a search once per page Google showed.
   Spot it: a keyword's impressions on SC5 run above Google's Queries tab, and its position differs.
4. **Whole weeks and months outside the dates.** `searchConsolePeriods.ts:readChartFigures` returns every day, week or
   month that touches the dates, each whole (line 287). Spot it: Last month on Weekly, the first bar starts in the
   month before. Hits SC15.5, SC17.5, SC19.5 and SC4's eye brand split.
5. **The newest day is half filled.** `newestDay` is yesterday at UTC−8 whether Google has filled it or not. Spot it:
   the last point on a day chart dips, then rises on later nights. Check a figure again 4 days later.
6. **Lists behind the boxes.** The boxes read the day totals at once. The lists wait for the night's settle. Spot it:
   the catch-up notice. Never check a list against Google while it shows.
7. **Long periods are asked a week at a time.** Last 3, 6 and 12 months reach before the 90 days of lines, so their
   lists are Google's weekly answers added up, each cut at 50,000 rows. Spot it: "searches let go"
   (`searchesLetGo`) and Position bands' "21 and below" note, shown only when the dates begin over a week before the
   lines (`searchConsoleLinesFrom`), so on Last 6 and 12 months.
8. **Gaps in history.** A period is compared only when the days before are held with no gap of 28 days
   (`searchConsoleDays.ts:spanCovered`, `MISSING_STRETCH_DAYS = 28`). A period whose first held day is more than 7
   days after its start shows `PartHeldNotice`. The 21 November audit found Last 12 months on More Handles covers about
   211 days. Spot it: the notice, or a box saying the days before aren't held.
9. **A country not kept ready.** Boxes and lists are asked live. Charts read from `searchConsoleWeeks` say
   `CountryNotReady`. Spot it: "Asked of Google for these dates" under a table.
10. **Pacific days, UK periods.** The Dates menu works in UK days (`ukDay`). Google's days are Pacific. Only the
    newest day is affected, but it is the day most often checked.
11. **Filters narrow tables only.** Search, chips and the Device filter never move the boxes or the charts. On SC6 and
    SC9 the Device filter narrows the table and the bars, but not the boxes or the day chart.
12. **Indexing counts checked pages, not known ones.** SC11 counts only the pages URL Inspection has reached
    (1,600 a day). Its chart rises as checks catch up, not because pages fell out of Google.
13. **Brand words are fixed at build time.** Each keyword's brand flag is written when its period is built
    (`searchConsolePeriodTerms.ts`). Words changed on the Profile apply only after the next rebuild, and a settled long
    period may never be rebuilt. The live path judges the words as they are now.
14. **Missing days drawn as 0.** Day charts fill every day of the dates (`PerformanceParts.tsx:everyDay`), so a day
    with no row looks like a day with no clicks. Volatility joins its line across a day with no score instead.
15. **Tracked charts ask Google, not the kept days.** SC2, SC3, SC8 and SC14's ticked lines are asked live on every
    open, while P8 keeps tracked pages' days for Insights. The two can disagree.
16. **Custom dates lose the eye's fixed lines** on most screens, and their lists are always asked of Google, even
    inside the 90 days of lines. Their boxes read the kept day totals.
17. **A position on a half rounds to the even tenth,** as Search Console writes it: 9.25 is 9.2 and 8.75 is 8.8
    (`formatPosition`, since 16 December 2026). A downloaded file rounds the same way (`filePosition`).
    Spot it: a position 0.1 off Google's on about one row in 150.

## Controls

- **Website switch.** The title in the header is a switch (`TitleSwitch`) when the company owns more than one
  website. It keeps the screen and the choices.
- **Dates menu** (`sites/_components/SiteDateRange.tsx`, every screen inside a website, SC24 included where it does
  nothing). This week, Last week, Last 2 weeks, This month, Last month, Last 3 months, Last 6 months, Last 12 months
  and Custom dates (`convex/utils/calendarPeriods.ts:CALENDAR_PERIODS`).
  - Search Console opens on This month once Google has sent a day of it (`openingThisMonth`, Anthony, 17 Dec 2026).
    On a month's first two or three days, before it has, it opens on Last month (`OPENING_PERIOD`), or This month when
    the website holds nothing of last month (`openingPeriod`). The other sections open on Last month. The choice is
    kept in the address as `period`, with `from` and `to` for custom dates.
  - Every period ends on the newest day held (`periodSpan`). A rolling period counts back from it.
  - Custom dates stop at the newest day. The menu sets no oldest day. The server refuses more than
    `consoleLongestRange` (800) days.
  - A kept country uses its own newest day (`useSearchConsoleRange`). While Google has none of the period yet, the
    layout shows the "no days yet" notice, except on Indexing, Volatility, Google updates and Connection (`OWN_DAYS`).
- **Daily, Weekly or Monthly** (the step menu beside the dates). It opens on the period's own step (`stepOf`): days
  up to Last month, weeks for Last 3 and 6 months, months for Last 12 months. Custom dates by length (`stepForDays`):
  up to 45 days by day, up to 215 by week, then by month. A new period drops a step chosen for the last one.
- **Compare with.** Where it shows, it offers the dates before, named by their dates, and No comparison. **No Search
  Console chart offers the same dates last year** (`calendarPeriods.ts:sameDatesYearBefore` is never used here). It
  shows on SC2, SC3, SC8 and SC14's ticked chart (opens on No comparison, offered only when every ticked row has the
  dates before), SC4's day chart and squares, SC6 and SC9's chart and SC13's squares (open on the dates before). The
  boxes on every screen compare with the dates before, always.
- **Country** (`SearchConsoleCountryPicker`, `?country=`): the main home country first, then the countries kept ready
  (`searchConsoleCountries.ts`). It changes boxes, lists and charts, except where a screen's row says not.
- **Kind of result** (`SearchConsoleNotices.tsx:ResultKindSwitch`, `?results=`): Web, Video, News, Discover and Google
  News, each only where held. Hidden when fewer than two are held. It is a row of buttons (`SiteViewSwitch`), which
  AGENTS.md no longer allows.
- **Table filters** (`SearchConsoleTables.tsx` chips): one-choice drop-downs with an "Any" choice, not tick lists.
  Tracked, Position (1–3, 4–10, 11–20, 21–50, 51 and below), Intent, Page type or Classification, Searches (brand or
  other), Up or down and Device. Device asks Google.
- **Tick boxes on tables.** Up to 5 rows drawn on the chart (`MOST_TICKED`), kept in the address as `plot`.
- **Table pager.** 25, 50, 75 or 100 rows, opening at 25, with an exact total. Every heading sorts over the whole list.
- **Downloads.** Each table has "Download all (CSV)". Each chart card has a CSV and a picture.

## Screens

### SC1. Search Console → the list of websites

- **Address:** `/app/search-console` · **Opened from:** the sidebar's Search Console
- **Reads:** `convex/searchConsoleReads.ts:listSearchConsoleSites` (no arguments) → `companyWebsites` (the company's
  holds marked `OWNED`), `searchConsoleConnections`, `searchConsoleDays` (web, no country, from `daysOf`). The dates are
  `calendarSpan(OPENING_PERIOD, ukDay(), newestDay)`: last month, cut at the newest day held.
- **Controls:** search inside the table (word starts of the host); sorting headings (Website A to Z opens it; Clicks,
  Impressions, Click-through and Updated most first; Position lowest first; Search Console doesn't sort); pager; Download
  all (CSV: Website, Status, Clicks, Impressions, CTR, Position). No dates, country or kind: the table bar says "Last
  month" (`searchConsole.list.period`).
- **Automated tests:** `search-console/searchConsole.test.tsx`; `convex/searchConsoleReads.test.ts`. The seven columns
  are frozen in `scripts/table-columns-allowlist.json`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass on its day totals. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month. Pass on its day totals, every day from 23 Apr 2026. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC1.1 | Website | Each website the company owns, by host | Source: none, Hakken's own · Check: the company's own websites on Discovery → Websites; none it only tracks | Fetched: none · Saved: `companyWebsites` (relationship `OWNED`) · Read: `listSearchConsoleSites` → `companyHolds` · Worked out: owned holds only | none |
| SC1.2 | Search Console | Connected, Needs connecting again, Choosing the property, Not connected or Disconnected | Source: Search Console website · Report: Settings → Users and permissions · Filters: none · Dates: today · Figure: whether the signed-in account still has access to the property | Fetched: `searchConsoleConnect.ts` sign-in and `runStep`'s token check · Saved: `searchConsoleConnections.status` (CONNECTING reads as Not connected) · Read: `listSearchConsoleSites` · Worked out: status to words | SC24.1 |
| SC1.3 | Clicks | The website's web clicks over last month, to the newest day held | Source: Search Console website · Report: Performance → Search results · Filters: Search type Web, Country = main home country · Dates: 1st to last day of last month, or to the newest day held · Figure: Total clicks | Fetched: F1 · Saved: `searchConsoleDays.clicks` (web, no country) · Read: `listSearchConsoleSites` → `daysOf` · Worked out: `searchConsoleDays.ts:addUp`, the sum | SC4.1 on Last month |
| SC1.4 | Impressions | The same days' impressions | As SC1.3 · Figure: Total impressions | As SC1.3, `impressions` | SC4.2 |
| SC1.5 | Click-through | Clicks ÷ impressions | As SC1.3 · Figure: Average CTR | As SC1.3 · Worked out: SC1.3 ÷ SC1.4 | SC4.3 |
| SC1.6 | Position | Average position | As SC1.3 · Figure: Average position | As SC1.3, `position` · Worked out: Σ(position × impressions) ÷ Σ impressions | SC4.4 |
| SC1.7 | Updated | When the last collection finished | Source: none, Hakken's own · Check: the Search Console Collector's last run for the website, Admin → Schedules | Fetched: none · Saved: `searchConsoleConnections.lastCollectedAt` · Read: `listSearchConsoleSites` · Worked out: `formatDateTime` | SC24.3, the header's "Updated" on SC4 |

- **Links:** a row opens SC4 with the dates kept. Nothing else is a link.
- **States:** loading; "Your company has no websites of its own yet."; "No website matches that search."; a dash in
  each figure for a website with no days held.
- **Against the source:** Performance → Search results, Search type Web, Country = the main home country, last month.
  The totals match when the newest day held is past the month's end and 4 nights have passed. The list never says its
  figures are one country's, so Google with no Country filter is higher. A website whose first figures are this month
  shows dashes here but opens on This month on SC4.
- **The eye:** not wired. No screen entry; `SeesStandIn` is drawn only inside a website.

### SC2. Search Console → Tracked keywords

- **Address:** `…/tracked/keywords` · **Opened from:** the menu's Tracked group ("Tracked keywords", with a count). A
  keyword joins from SC6's "Track this keyword".
- **Reads:** table and boxes: `convex/searchConsoleLists.ts:searchConsoleListPage` (siteId, searchType, from, to,
  period, dimension `query`, view `tracked`, country, q, sort, direction, page) → `readList` →
  `searchConsoleKeywordList.ts:keywordListOf` → `searchConsolePeriods` list `query` NOW and BEFORE,
  `searchConsoleTracked`. Custom dates, a country not kept or a `live` answer use `searchConsoleLiveList` and
  `searchConsoleTracking.ts:searchConsoleTrackedKeys`. Chart: `searchConsoleLists.ts:searchConsoleKeySeries`
  (dimension `query`, key, from the span before's start to the end of the dates, country; main country's filter added
  by `searchConsoleReads.ts:inMainCountry`), once per ticked keyword (`TickedDays.tsx:useTickedDays`). G marks:
  `googleUpdates.ts:listGoogleUpdatesBetween`.
- **Controls:** Dates, step, Country, Kind of result. Chart: Show (Clicks, Impressions or Position); Compare with (No
  comparison, which it opens on, or the dates before). Table: search, tick boxes (up to 5; opens with the 3 busiest
  with a click ticked), Track column (unticking stops tracking), pager, Download all (Keyword, Clicks, Up or down,
  Impressions, CTR (%), Position, Moved, Pages, Top page). The table bar says "{count} of {limit} tracked"
  (`consoleTrackedKeywordsPerSite`, 200).
- **Automated tests:** `searchConsoleTracked.test.tsx`, `trackedSees.test.ts`, `searchConsoleLook.test.tsx`,
  `searchConsoleCountry.test.tsx`; `convex/searchConsoleReads.test.ts`, `convex/searchConsoleKeywordTable.test.ts`;
  `convex/utils/sees/searchConsolePeriods.test.ts` (fixture `moreHandlesSearchConsoleTracked`).
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC2.1 | Box: Clicks | Every tracked keyword's clicks together, against the dates before | Source: Search Console website · Report: Performance → Queries · Filters: Search type as chosen, Country as chosen, Query exactly each tracked keyword (one at a time) · Dates: as chosen · Figure: Clicks, added up over the keywords | Fetched: F2 (F3 before 21 Nov 2026) · Saved: `searchConsolePeriods` list `query` NOW and BEFORE · Read: `searchConsoleListPage` → `keywordListOf` · Worked out: `summary.trackedList` (`TrackedParts.tsx:trackedFigures`), over every tracked row, not only the page on screen | SC6.1, added up |
| SC2.2 | Box: Impressions | The same, impressions | As SC2.1 · Figure: Impressions | As SC2.1 | SC6.2 |
| SC2.3 | Box: Click-through rate | SC2.1 ÷ SC2.2; the change in points | As SC2.1 · Figure: CTR worked from the two sums | As SC2.1 · Worked out: ratio; under 0.05 points reads as no change | none |
| SC2.4 | Box: Average position | Position weighted by impressions | As SC2.1 · Figure: Position, weighted by each keyword's impressions | As SC2.1 · Worked out: Σ positionSum ÷ Σ impressions | none |
| SC2.5 | Chart: each ticked keyword, by step | A line per ticked keyword; the dates before dashed in the same colour; G marks; hover per step | Source: Search Console website · Report: Performance · Filters: Query exactly the keyword, Search type, Country · Dates: as chosen, by date · Figure: Clicks, Impressions or Position by date | Fetched: `searchConsoleKeySeries` asked live each open · Saved: nothing · Read: `useTickedDays` · Worked out: days into steps; a missing day drawn as 0; position weighted, a gap with no impressions | SC6.5 |
| SC2.6 | Table: Keyword | Every tracked keyword, shown or not | Source: none, Hakken's own · Check: the keywords pressed Track on SC6 | Fetched: none · Saved: `searchConsoleTracked` (kind query) · Read: `readList` with `applyView("tracked")`, `withTracked` adds keywords not shown as nought rows | menu count |
| SC2.7 | Table: Clicks, Impressions, CTR, Position | Each tracked keyword's figures | Source: Search Console website · Report: Performance → Queries · Filters: Search type, Country, Query exactly the keyword · Dates: as chosen · Figure: Clicks, Impressions, CTR, Position | As SC2.1 · Worked out: position = positionSum ÷ impressions; "–" with no impressions | SC5.7, SC6.1 to SC6.4 |
| SC2.8 | Table: Up or down | Clicks now less clicks in the dates before | As SC2.7 · Dates: the dates before too · Figure: Clicks, both periods | As SC2.1, BEFORE part · Worked out: now − before; blank when the dates before aren't held | SC5.7 |

- **Recompute:** each line's total in SC2.5 equals its row's Clicks. SC2.1 equals the sum of SC2.7's Clicks over every
  page of the table.
- **Links:** a keyword opens SC6, with `back=`.
- **States:** the gate's states (not connected, choosing, collecting, needs connecting again, disconnected); the
  catch-up notice; searches let go; `PartHeldNotice`; "no days yet"; preparing; `NothingOfKind`; `LiveProblem` with Try
  again. No tracked keywords: "You don't track any keywords yet…", and no boxes. Chart: "Tick a keyword…", "Asking
  Google for each keyword's days", a failed keyword named with Try again.
- **Against the source:** Performance, with Query set to exactly each keyword, Search type and Country as chosen.
  Differences: trap 3 (pairs) on long periods; a tracked keyword past `consoleListRows` reads as not shown; fresh days.
- **The eye:** `searchConsole.trackedKeywords` (`convex/utils/sees/screenEntries/searchConsole.ts`). Own findings:
  `own/searchConsoleTracked.ts:trackedFindings` ("keywords"). Seen lines: `trackedSees`. Fixture test:
  `searchConsolePeriods.test.ts` on `moreHandlesSearchConsoleTracked`.

### SC3. Search Console → Tracked pages

- **Address:** `…/tracked/pages` · **Opened from:** the menu's Tracked group. A page joins from SC9's "Track this page".
- **Reads:** as SC2, with dimension `page` and `inCountry: true`, so a ready-made period reads list `countryPage` for
  the main home country. Other choices ask `searchConsoleLiveList`. Chart: `searchConsoleKeySeries` (dimension `page`).
  `searchConsoleTracked.days` (P8) is not read here.
- **Controls:** as SC2. Chart lines are named by address. Limit `consoleTrackedPagesPerSite` (100). Download: Page,
  Clicks, Up or down, Impressions, CTR (%), Position, Moved, Keywords, Top keyword.
- **Automated tests:** as SC2; `src/page-names-drift.test.ts` holds the address naming.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month against October: its one tracked page. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC3.1 to SC3.4 | Boxes: Clicks, Impressions, Click-through rate, Average position | Every tracked page together, the chosen country | Source: Search Console website · Report: Performance → Pages · Filters: Search type, Country as chosen, Page exactly each tracked address · Dates: as chosen · Figure: Clicks, Impressions, CTR, Position | Fetched: P2 (asked with the Country filter) · Saved: `searchConsolePeriods` list `countryPage` NOW and BEFORE · Read: `searchConsoleListPage` → `readList` · Worked out: `summary.trackedList` | SC9.1 to SC9.4, added up |
| SC3.5 | Chart: each ticked page | As SC2.5, a line per page | Source: Search Console website · Report: Performance · Filters: Page exactly the address, Search type, Country · Dates: as chosen, by date · Figure: Clicks, Impressions or Position | Fetched: `searchConsoleKeySeries` live · Saved: nothing · Read: `useTickedDays` · Worked out: as SC2.5 | SC9.5 |
| SC3.6 | Table: Page | Every tracked page, by address in blue | Source: none, Hakken's own · Check: the pages pressed Track on SC9 | Saved: `searchConsoleTracked` (kind page) · Read: `readList` `tracked` view | menu count |
| SC3.7 | Table: Clicks, Up or down, Impressions, CTR, Position | Each tracked page's figures | As SC3.1 to SC3.4, a page at a time | As SC3.1 to SC3.4 | SC8.6, SC9.1 to SC9.4 |

- **Recompute:** as SC2.
- **Links:** a page opens SC9, with `back=`.
- **States:** as SC2. "You don't track any pages yet…".
- **Against the source:** Performance → Pages, Page exactly the address, the same Country, dates and Search type. A
  page's figures in one country leave out hidden searches, so they are below the page's figures with no Country filter.
- **The eye:** `searchConsole.trackedPages`. Own findings: `trackedFindings` ("pages"). Fixture test: as SC2.

### SC4. Search Console → Performance

- **Address:** `/app/search-console/<siteId>` · **Opened from:** a row on SC1, the website switch, the menu's
  Performance
- **Reads:**
  - Boxes and day chart: `convex/searchConsoleReads.ts:searchConsolePerformance` (siteId, searchType, from, to, period,
    country) → `searchConsoleDays` (`daysOf`). `previous` only when `oldestDay` ≤ the dates before's start and
    `spanCovered` holds. A country not kept answers `live`, and the screen asks `searchConsoleLiveDays`.
  - Dots and brand split: `convex/searchConsoleTopKeywords.ts:searchConsoleTopKeywords` → `readList` (query, by
    impressions) → `searchConsolePeriods` list `query`; or `searchConsoleLiveList`, cut to 300 on screen.
  - Classification: `useSearchConsoleSummaryRead` (dimension `page`, `inCountry`) → list `countryPage`.
  - Device and look: `searchConsoleLists.ts:searchConsoleSplitList` (dimension `device` or `appearance`) or live.
  - The eye's brand days: `searchConsolePeriods.ts:searchConsoleChartFigures` for the dates and the dates before, in
    the step chosen (`[siteId]/page.tsx:41`). Skipped on custom dates.
- **Controls:** Dates, step, Country, Kind of result. Day chart: Show (Clicks, Impressions, Click-through rate or
  Average position); Compare with (the dates before, which it opens on, or No comparison). Squares: Show (Clicks or
  Impressions), Split by (Searches, Device, Classification or How Google showed you), Compare with (the dates before or
  none). Bands: Split by (Classification or Device), Show (Clicks, or Pages for Classification). Dots: Count
  (Impressions or Clicks), Show (Other searches, or All), and the two "from" menus (half, the website's own or
  twice). Each card has a CSV and a picture.
- **Automated tests:** `searchConsole.test.tsx`, `searchConsoleBoxesFirst.test.tsx`, `searchConsoleLookDemand.test.tsx`,
  `searchConsoleLookRecords.test.tsx`, `searchConsoleLookBreakdowns.test.tsx`, `searchConsoleLookChanges.test.tsx`,
  `searchConsoleCountry.test.tsx`; `convex/searchConsole.test.ts`, `convex/searchConsoleReads.test.ts`,
  `convex/searchConsoleCountriesKept.test.ts`; `convex/utils/sees/searchConsolePeriods.test.ts` (More Handles and
  Ronins, every period).
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, every period the Dates menu offers. Pass, after the click-through rate box was fixed. Its boxes name the month since the same day. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, every period the Dates menu offers. Pass on every figure. Fault, fixed the same day on Anthony's word: on Last 6 months its boxes said the days before "aren't held yet", where Google holds nothing before 23 Apr 2026. They now say "Google only holds figures from 23 Apr 2026. There's nothing to compare with the 6 months before". Where the notice over the page names that day already, they say "Nothing to compare with" the dates before (`partHeldSaid`). [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC4.1 | Box: Clicks | Clicks over the dates, against the dates before by name, or why there's no comparison | Source: Search Console website · Report: Performance → Search results · Filters: Search type as chosen, Country as chosen (main home country by default) · Dates: as chosen · Figure: Total clicks | Fetched: F1 (H1 before the 90 days) · Saved: `searchConsoleDays.clicks` · Read: `searchConsolePerformance` → `readPerformance` · Worked out: `addUp`, the sum; change = (now − before) ÷ before | SC1.3, SC5.1, SC8.1, SC13.1, SC19.3's total |
| SC4.2 | Box: Impressions | The same, impressions | As SC4.1 · Figure: Total impressions | As SC4.1, `impressions` | SC1.4, SC5.2, SC8.2, SC13.2 |
| SC4.3 | Box: Click-through rate | SC4.1 ÷ SC4.2; the change in points | As SC4.1 · Figure: Average CTR | As SC4.1 · Worked out: ratio; under 0.05 points reads as the same | SC1.5 |
| SC4.4 | Box: Average position | Position, "places better" or "worse" | As SC4.1 · Figure: Average position | As SC4.1, `position` · Worked out: Σ(position × impressions) ÷ Σ impressions | SC1.6 |
| SC4.5 | Chart: {figure} each day, week or month | A line for the dates; the dates before grey and dashed underneath; hover per step | Source: Search Console website · Report: Performance chart · Filters: as SC4.1 · Dates: as chosen, and the Compare dates · Figure: Clicks, Impressions, CTR or Position by date | As SC4.1 · Read: `days`, `daysBefore` · Worked out: `everyDay` fills a missing day with 0, at most 400 days; steps summed; CTR per 100 impressions; position weighted, a gap with no impressions | SC18.1 |
| SC4.6 | Chart: Out of every 100 clicks (Searches) | Brand searches, other searches Google names and searches Google hides | Source: Search Console website · Report: Performance → Queries · Filters: Country, Search type, Query regex for the brand words (then not matching) · Dates: as chosen · Figure: Clicks added up, and Total clicks less both | Fetched: F2 and F1 · Saved: `searchConsolePeriods` list `query` with brand flags; `searchConsoleDays` · Read: `searchConsoleTopKeywords` (`summary.brand`, the whole stored list) and `searchConsolePerformance` · Worked out: hidden = max(0, total − brand − other) | SC19.1, SC19.2, SC19.4 |
| SC4.7 | Chart: Out of every 100 (Device, Classification, How Google showed you) | The top 4 parts and "the other N", with the dates before beside each | Device and look: Source: Search Console website · Report: Performance → Devices, or Search appearance · Filters: Country, Search type · Dates: as chosen · Figure: Clicks or Impressions. Classification: Source: none, Hakken's own · Check: three pages' Classification rule, then Performance → Pages with Country | Device and look: F6, F7 → `searchConsolePeriods` lists `device`, `appearance` · Read: `searchConsoleSplitList`. Classification: P2 → `countryPage` · Read: `useSearchConsoleSummaryRead` · Worked out: shares of 100 (`topAndRest`) | SC13.6, SC14.7, SC20.4 |
| SC4.8 | Chart: What Google shows, and what gets clicked | Two strips of 100: impressions above, clicks or pages below; top 6 and the rest | As SC4.7 | As SC4.7 · Worked out: shares of 100 | SC13.5 |
| SC4.9 | Chart: Which keywords Google shows, and which get clicked | A dot per keyword among the top 300 by impressions; keywords with no click left off (the line under says how many); the 5 most clicked named; four groups by the two "from" menus | Source: Search Console website · Report: Performance → Queries · Filters: Country, Search type · Dates: as chosen · Figure: Impressions, Clicks, CTR of the top 300 by impressions | Fetched: F2 · Saved: `searchConsolePeriods` list `query` · Read: `searchConsoleTopKeywords` (`TOP_KEYWORDS = 300`) · Worked out: four groups, split by the two "from" menus against the website's own figures | SC5.7 sorted by impressions |

- **Recompute:** SC4.5's line summed over the dates equals SC4.1. SC4.6's three parts add up to SC4.1. Each split in
  SC4.7 adds up to 100.
- **Links:** none of the charts opens anything.
- **States:** the gate's states; "History filling" while the 16 months aren't whole; `LiveProblem` with Try again;
  loading; `NothingOfKind`; each card's empty, no-before and `noSearches` lines.
- **Against the source:** Performance → Search results, Search type and Country as chosen, the same dates in Pacific
  days. The boxes and the day chart match once the newest day is 4 nights old. Devices and Search appearance tabs match
  the Device and look splits. Weekly and monthly steps don't exist in Google's chart: add its days up.
- **The eye:** `searchConsole.performance` (`screenEntries/searchConsole.ts`). Own findings:
  `own/searchConsole.ts` (`splitFindings`). Data: `eyeData/searchConsolePerformance.ts:performanceEyeData`. Seen lines:
  `performanceSees`, none on custom dates. The brand days it reads count whole weeks and months (trap 4). Fixture test:
  `convex/utils/sees/searchConsolePeriods.test.ts`.

### SC5. Search Console → Keywords

- **Address:** `…/keywords` · **Opened from:** the menu's Keywords. Old links to Wins and losses and Missed demand
  forward here.
- **Reads:** boxes: `searchConsoleReads.ts:searchConsolePerformance` (or `searchConsoleLiveDays`) → `searchConsoleDays`.
  Table and the named line: `searchConsoleLists.ts:searchConsoleListPage` (dimension `query`, period, country, q,
  filters, sort, direction, page) → `searchConsoleKeywordList.ts:keywordListOf` → `searchConsolePeriods` list `query`
  NOW and BEFORE, the period's book, `searchConsoleTracked`. Custom dates, a Device filter, a country not kept or a
  `live` answer: `searchConsoleLiveList` (keywords and pairs, `searchConsoleLiveAsks.ts:liveRows`). Chart:
  `searchConsoleKeySeries` per ticked keyword; the website's line from `searchConsolePerformance`'s days. Download:
  `exportSearchConsoleList` (ready-made) or the live rows written in the browser.
- **Controls:** Dates, step, Country, Kind of result. Table: search; Tracked, Position, Intent and Device filters
  (one-choice; Device asks Google); tick boxes (up to 5, none ticked to start); pager; Download all (Keyword, Clicks,
  Impressions, CTR (%), Position, Pages, Top page, Track). Chart: Show (Clicks, Impressions or Average position); "Your
  whole website" On or Off (On to start). No Compare with.
- **Automated tests:** `searchConsole.test.tsx` ("Keywords"), `searchConsoleLookRecords.test.tsx`,
  `searchConsoleCountry.test.tsx`; `convex/searchConsoleKeywordTable.test.ts`, `convex/searchConsoleKeptSums.test.ts`,
  `convex/searchConsoleLongLists.test.ts`, `convex/searchConsoleLiveCuts.test.ts`; eye fixture
  `moreHandlesSearchConsoleKeywords`. No test names `searchLinesCover`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, every period the Dates menu offers. Pass, after lists fetched too early were fetched again and a position on a half was rounded as Google does. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, every period the Dates menu offers. Pass, positions included. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC5.1 to SC5.4 | Boxes: Clicks, Impressions, Click-through rate, Average position | The website's totals, hidden searches in | As SC4.1 to SC4.4 | As SC4.1 to SC4.4 | SC4.1 to SC4.4 |
| SC5.5 | Line under the boxes | "{named} of your {total} clicks came from searches Google names. The other {hidden}…" | Source: Search Console website · Report: Performance → Queries, exported (or the API past 1,000 rows) · Filters: Search type, Country · Dates: as chosen · Figure: Clicks added up over every query, against Total clicks | Fetched: F2 and F1 · Saved: `searchConsolePeriods` list `query`; `searchConsoleDays` · Read: `searchConsoleListPage` (`summary.clicks`, every keyword before search and filters) and `searchConsolePerformance` · Worked out: named capped at total; hidden = total − named | SC4.6, SC19.4 |
| SC5.6 | Chart: ticked keywords and the whole website | A solid line per ticked keyword; the website as a dashed slate line | Keywords: Source: Search Console website · Report: Performance · Filters: Query exactly the keyword, Search type, Country · Dates: as chosen, by date · Figure: Clicks, Impressions or Position. Website: as SC4.5 | Keywords: `searchConsoleKeySeries`, asked live · Website: `searchConsoleDays` · Worked out: days into steps; a missing day 0; a part week or month at each end is a part sum | SC6.5, SC4.5 |
| SC5.7 | Table: Keyword, Clicks, Impressions, CTR, Position | Every keyword Google named, up to `consoleListRows` | Source: Search Console website · Report: Performance → Queries (1,000 rows on screen; export or API for more) · Filters: Search type, Country, Device if chosen · Dates: as chosen · Figure: Clicks, Impressions, CTR, Position | Fetched: F2 (F3 before 21 Nov 2026; long periods by `longListRows`) · Saved: `searchConsolePeriods` list `query` · Read: `keywordListOf` · Worked out: from `query` lines when `searchLinesCover`, else pair sums; position = positionSum ÷ impressions | SC2.7, SC6.1 to SC6.4, SC15.6, SC19.6 |
| SC5.8 | Table: Up or down | Clicks now less the dates before, or "New" | As SC5.7 · Dates: the dates before too · Figure: Clicks, both | As SC5.7, BEFORE part · Worked out: now − before | SC2.8 |

- **Recompute:** SC5.5's named figure equals the sum of the download's Clicks when the list is under the cut and
  unfiltered. A row's figures equal SC6's boxes for the same dates and country.
- **Links:** a keyword opens SC6 with `back=`.
- **States:** the gate's states; preparing ("Adding these dates up…"); `noSearches` for Discover and Google News;
  `LiveProblem`; "Nothing in these dates."; "Nothing matches that search."; "The table lists your top {count}."; Google's
  cut lines; "Asked of Google for these dates".
- **Against the source:** Performance → Queries, Search type and Country as chosen. Rows match Google's rows (export for
  more than 1,000). Google's total is higher than the rows added up by the hidden searches (trap 1). Long periods are
  weekly answers added up (trap 7). A Device filter makes the named line call the other devices' clicks hidden.
- **The eye:** `searchConsole.keywords`. Own findings: `own/searchConsole.ts:keywordsFindings`. Seen lines:
  `keywordsSees`, none on custom dates. Data: `keywordsEyeData`. Fixture test: `searchConsolePeriods.test.ts` on
  `moreHandlesSearchConsoleKeywords`.

### SC6. Search Console → Keywords → a keyword

- **Address:** `…/keywords/keyword?key=<keyword>&back=<screen>` · **Opened from:** a row on SC2, SC5, SC9, SC15, SC16,
  SC17, SC19 or SC23
- **Reads:** `SearchConsoleRecordScreen.tsx`. Boxes and chart: `searchConsoleLists.ts:searchConsoleKeySeries`
  (dimension `query`, key, from, to, period, country), asked of Google every open, main country's filter added; its
  totals from `searchConsoleSpans.ts:totalsOf`; the dates before only when inside 16 months and
  `searchConsoleSpans.googleHasDays`. Bars and table: `searchConsoleLiveList` with `within: {kind: "query", key}`,
  always asked, cut at `consolePairedRows` (8,000). Tracking: `searchConsoleTracking.ts:searchConsoleIsTracked`. The
  eye: `searchConsoleChanges.ts:searchConsoleCurve` (ready-made dates only).
- **Controls:** Dates, step, Country, Kind of result. Chart: Show (Clicks, Impressions, Click-through rate or
  Position), Compare with (the dates before, which it opens on, or No comparison). Table: search, Tracked, Position and
  Device filters (Device narrows the table and bars only), pager, Download all (Page, Clicks, Impressions, CTR (%),
  Position, Your pages). "Track this keyword", greyed when the limit is full.
- **Automated tests:** `searchConsoleLookRecords.test.tsx`, `searchConsoleCountry.test.tsx`;
  `convex/searchConsoleReads.test.ts`, `convex/searchConsoleCountriesKept.test.ts`; eye fixture
  `moreHandlesSearchConsoleKeywordScreen`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. Its boxes name the month since the same day. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month against October: "door handles". Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC6.1 to SC6.4 | Boxes: Clicks, Impressions, Click-through rate, Average position | The keyword's totals, against the dates before ("New in these dates" with none) | Source: Search Console website · Report: Performance · Filters: Query exactly the keyword, Search type, Country as chosen · Dates: as chosen · Figure: Total clicks, Total impressions, Average CTR, Average position | Fetched: `searchConsoleKeySeries` (dimension date, query filter, country filter) · Saved: nothing · Read: `searchConsoleKeySeries` · Worked out: `totalsOf`, position weighted by impressions | SC5.7, SC2.7 |
| SC6.5 | Chart: the keyword by step | An orange line; the dates before grey and dashed | As SC6.1 to SC6.4, by date | As SC6.1 · Worked out: days into steps, a missing day 0 | SC5.6, SC2.5 |
| SC6.6 | Chart: Pages Google showed (two strips of 100) | Impressions above, clicks below, for the 6 pages most shown and "the other N" | Source: Search Console website · Report: Performance → Pages · Filters: Query exactly the keyword, Search type, Country, Device if chosen · Dates: as chosen · Figure: Impressions, Clicks | Fetched: `searchConsoleLiveList` within (dimensions query and page) · Saved: nothing · Read: the live rows before search and the Tracked and Position filters · Worked out: shares of 100 (`keywordSees.ts:NAMED = 6`) | SC6.7 |
| SC6.7 | Table: Page, Clicks, Up or down, Impressions, CTR, Position | Each page Google showed for the keyword | As SC6.6 · Figure: Clicks, Impressions, CTR, Position per page | As SC6.6 · Worked out: Up or down from the dates before's pairs | SC9.7 (this keyword's row) |

- **Recompute:** SC6.5 summed equals SC6.1. SC6.7's clicks add up to about SC6.1. Its impressions add up to more than
  SC6.2, because each page shown counts.
- **Links:** the back row; a page opens SC9; the eye's first rows. No link to SC7.
- **States:** the gate's states; `LiveProblem` with Try again on the days or the pages; the bars loading or empty;
  "Nothing in these dates."; Google's cut line.
- **Against the source:** Performance, Query "Exact query" the keyword, Country and Search type as chosen. The chart is
  Google's by date. The Pages tab is the table. Asked live, so it should match Google to the click, fresh days aside.
- **The eye:** `searchConsole.keyword`. Own findings: `own/searchConsole.ts:recordFindings` ("keyword"). Seen lines:
  `recordSees`, none on custom dates. Fixture test: `searchConsolePeriods.test.ts` on
  `moreHandlesSearchConsoleKeywordScreen`.

### SC7. Search Console → Keywords → a keyword → its countries

- **Address:** `…/keywords/keyword/countries?key=<keyword>` · **Opened from:** nothing. No link in the app reaches it
  (`record.showAllCountries` in `messages/en.json` is unused). Open it by its address.
- **Reads:** `SearchConsolePlacesScreen.tsx` → `searchConsoleLists.ts:searchConsoleKeySplits` (dimension `query`, key,
  from, to, country), two asks every open: countries with the keyword filter only; devices with the keyword filter and
  the country.
- **Controls:** Dates, step, Country (narrows the devices only), Kind of result. Each table has its own search, sort,
  pager and download. No chart.
- **Automated tests:** no screen test found. `convex/searchConsoleCountriesKept.test.ts`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month: "door handles". Pass. Rows with no clicks run A to Z here, by impressions in Google. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC7.1 | Table: Country, Clicks, Impressions, Share | Every country the keyword's clicks came from | Source: Search Console website · Report: Performance → Countries · Filters: Query exactly the keyword, Search type, no Country · Dates: as chosen · Figure: Clicks, Impressions | Fetched: `searchConsoleKeySplits` (dimension country) · Saved: nothing · Read: the live rows · Worked out: share = clicks ÷ all rows' clicks | SC6.1 (the main country's row) |
| SC7.2 | Table: Device, Clicks, Impressions, Share | The devices in the country chosen | Source: Search Console website · Report: Performance → Devices · Filters: Query exactly the keyword, Search type, Country as chosen · Dates: as chosen · Figure: Clicks, Impressions | Fetched: `searchConsoleKeySplits` (dimension device, country filter) · Saved: nothing · Worked out: as SC7.1 | SC6.1 |

- **Recompute:** SC7.1's shares add to 100%. The main country's row equals SC6.1 with the main country chosen.
  SC7.2's clicks should add up to SC6.1 (unconfirmed).
- **Links:** the back row. Rows open nothing.
- **States:** the gate's states; `LiveProblem` with Try again; "No clicks in these dates."
- **Against the source:** Performance, Query exactly the keyword. The Countries tab with no Country filter, then the
  Devices tab with the Country filter.
- **The eye:** `searchConsole.record`, which has no own findings and no seen lines.

### SC8. Search Console → Pages

- **Address:** `…/pages` · **Opened from:** the menu's Pages; a Classification row on SC13 (`?kind=`). Old links to Real
  against estimated forward here.
- **Reads:** boxes: `searchConsolePerformance` (or `searchConsoleLiveDays`) → `searchConsoleDays`. Table:
  `searchConsoleListPage` (dimension `page`, `inCountry: true`) → `readList` → `searchConsolePeriods` list
  `countryPage` (main country, web, ready-made periods), titles by `withTitles`. Anything else:
  `searchConsoleLiveList` with `inCountry`. Chart: `searchConsoleKeySeries` (dimension `page`) per ticked page.
  Download of a live list: `searchConsoleLiveAsks.ts:searchConsoleLivePageKeywords`.
- **Controls:** Dates, step, Country, Kind of result. Table: search; Tracked, Position and Page type or Classification
  filters (one-choice); tick boxes (up to 5; opens with the 3 busiest with a click); pager; Download all (Page, Clicks,
  Impressions, CTR (%), Position, Keywords, Top keyword, Long-tail clicks (since 19 December 2026, IN26.3), Track). Chart: Show (Clicks, Impressions or Position); Compare
  with (No comparison, which it opens on, or the dates before).
- **Automated tests:** `searchConsoleLookRecords.test.tsx`, `searchConsoleBoxesFirst.test.tsx`,
  `searchConsoleCountry.test.tsx`; `convex/searchConsoleLiveCuts.test.ts`, `convex/insightsPages.test.ts`; eye fixture
  test in `searchConsolePeriods.test.ts`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, every period the Dates menu offers. Pass, after a position on a half was rounded as Google does. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, every period the Dates menu offers, through the screen's read (the screen asks Google when opened). Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC8.1 to SC8.4 | Boxes: Clicks, Impressions, Click-through rate, Average position | The website's totals in the country, hidden searches in | As SC4.1 to SC4.4 | As SC4.1 to SC4.4 | SC4.1 to SC4.4, SC13.1 to SC13.4 |
| SC8.5 | Chart: ticked pages | A line per ticked page; the dates before dashed when chosen | Source: Search Console website · Report: Performance · Filters: Page exactly the address, Search type, Country · Dates: as chosen, by date · Figure: Clicks, Impressions or Position | Fetched: `searchConsoleKeySeries` live · Saved: nothing · Worked out: days into steps, a missing day 0; starts at the connection's `daysFrom` | SC9.5, SC3.5 |
| SC8.6 | Table: Page, Clicks, Up or down, Impressions, CTR, Position | Every page shown in the country, by address in blue | Source: Search Console website · Report: Performance → Pages · Filters: Search type, Country as chosen · Dates: as chosen · Figure: Clicks, Impressions, CTR, Position | Fetched: P2 (`longListRows`, pages with the Country filter, 25,000 a request) · Saved: `searchConsolePeriods` list `countryPage` NOW and BEFORE · Read: `searchConsoleListPage` → `readList` · Worked out: position = positionSum ÷ impressions; Up or down = now − before | SC3.7, SC9.1 to SC9.4, Insights → Pages |

- **Recompute:** a row's figures equal SC9's boxes. The rows add up to less than SC8.1, because a page's figures in one
  country leave out hidden searches. No line on the screen says so.
- **Links:** a page opens SC9.
- **States:** as SC5. The boxes show before a live list answers.
- **Against the source:** Performance → Pages, Country as chosen, the same dates and Search type. Rows match Google's
  rows (1,000 on screen). Google's chart total is higher than the rows added up.
- **The eye:** `searchConsole.pages`. Own findings: `pagesFindings`. Seen lines: `pagesSees`, none on custom dates.
  Data: `pagesEyeData`. Fixture test: `searchConsolePeriods.test.ts`.

### SC9. Search Console → Pages → a page

- **Address:** `…/pages/page?key=<address>&back=<screen>` · **Opened from:** a row on SC3, SC6, SC8, SC12 or SC22
- **Reads:** as SC6, with dimension `page`: `searchConsoleKeySeries` (main country's filter added) and
  `searchConsoleLiveList` within `{kind: "page"}` (cut at 8,000). `pageTitles.pageTitle` for the title.
  `searchConsolePageMonths` is not read here.
- **Controls:** as SC6. "Track this page" (limit 100). "Open the page" opens the address in a new tab.
- **Automated tests:** `searchConsoleLookRecords.test.tsx`; eye fixture test in `searchConsolePeriods.test.ts`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. Its boxes name the month since the same day. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month against October: /door-handles.html. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC9.1 to SC9.4 | Boxes: Clicks, Impressions, Click-through rate, Average position | The page's totals in the country | Source: Search Console website · Report: Performance · Filters: Page exactly the address, Search type, Country as chosen · Dates: as chosen · Figure: Total clicks, Total impressions, Average CTR, Average position | Fetched: `searchConsoleKeySeries` (dimension date, page filter, country filter) · Saved: nothing · Worked out: `totalsOf` | SC8.6, SC3.7 |
| SC9.5 | Chart: the page by step | An orange line; the dates before dashed | As SC9.1, by date | As SC9.1 | SC8.5 |
| SC9.6 | Chart: Keywords (two strips of 100) | The 6 top keywords and the rest | Source: Search Console website · Report: Performance → Queries · Filters: Page exactly the address, Search type, Country, Device if chosen · Dates: as chosen · Figure: Impressions, Clicks | Fetched: `searchConsoleLiveList` within (dimensions query and page) · Saved: nothing · Worked out: shares of 100 | SC9.7 |
| SC9.7 | Table: Keyword, Clicks, Up or down, Impressions, CTR, Position | Every keyword Google showed the page for | As SC9.6 · Figure: per keyword | As SC9.6 | SC6.7 (this page's row) |

- **Recompute:** SC9.5 summed equals SC9.1. SC9.7's clicks add up to at most SC9.1 (hidden searches). No line says so.
- **Links:** the back row; a keyword opens SC6; Open the page. No link to SC10.
- **States:** as SC6.
- **Against the source:** Performance, Page "Exact URL", Country as chosen. Dates tab for the chart, Queries tab for the
  table (Google shows 1,000; Hakken up to 8,000).
- **The eye:** `searchConsole.page`. Own findings: `recordFindings` ("page"). Fixture test: `searchConsolePeriods.test.ts`.

### SC10. Search Console → Pages → a page → its countries

- **Address:** `…/pages/page/countries?key=<address>` · **Opened from:** nothing, as SC7
- **Reads:** `searchConsoleKeySplits` with dimension `page`, two asks every open.
- **Controls:** as SC7.
- **Automated tests:** none found.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month: /door-handles.html. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC10.1 | Table: Country, Clicks, Impressions, Share | Every country behind the page's clicks | Source: Search Console website · Report: Performance → Countries · Filters: Page exactly the address, Search type, no Country · Dates: as chosen · Figure: Clicks, Impressions | Fetched: `searchConsoleKeySplits` (dimension country) · Saved: nothing · Worked out: shares | SC9.1 (the main country's row) |
| SC10.2 | Table: Device, Clicks, Impressions, Share | The devices in the country chosen | Source: Search Console website · Report: Performance → Devices · Filters: Page exactly the address, Search type, Country · Dates: as chosen · Figure: Clicks, Impressions | Fetched: `searchConsoleKeySplits` (dimension device) · Saved: nothing · Worked out: shares | SC9.1 |

- **Recompute:** as SC7. Google drops hidden searches when a page is split by device, so SC10.2 can add up to less
  than SC9.1.
- **Links, States, Against the source:** as SC7, with Page in place of Query.
- **The eye:** `searchConsole.record`, no own findings.

### SC11. Search Console → Indexing

- **Address:** `…/indexing` · **Opened from:** the menu's Indexing
- **Reads:** `convex/searchConsoleIndexing.ts:searchConsoleIndexing` (siteId, from, to, period, country) →
  `pageIndexChecks` (indexed false with a reason, at most `MOST_PROBLEMS` = 20,000, rows with a `problem` dropped),
  `pageIndexDays` (the newest, the week before and the last 90), and clicks from `searchConsolePeriods` list
  `countryPage` (main country) or `page` (a kept country). It answers `live` for custom dates, a country not kept or a
  period not built, and the screen then asks `searchConsoleLiveIndexing` (one Search Analytics ask, dimension `page`,
  Country filter). Opening the screen never asks URL Inspection: only the Collector's run does (P10).
- **Controls:** Dates and Country change the clicks box, the table's Clicks and Impressions and the eye's lines. They
  don't change the page counts or the chart. Chart: a Show tick list of reasons, every one ticked to start (kept in
  the screen, not the address). Table: search, sorting, pager, Download all (Reason, Source, Pages, Clicks,
  Impressions, Last crawled).
- **Automated tests:** `searchConsoleLookIndexing.test.tsx` ("Indexing, the summary"); `convex/searchConsoleIndexing.test.ts`;
  `convex/searchConsolePageChecks.test.ts`; `convex/utils/sees/searchConsoleIndexingPeriods.test.ts`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk: not run, as index checks are off there. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month. Pass: every reason is in Google's report with more pages, and the counts add up. Crawled dates are as old as each page's last check, up to about two weeks. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC11.1 | Box: Not indexed | Pages checked that Google gave a reason for; the line counts the reasons | Source: Search Console website · Report: URL Inspection, page by page, for three rows of SC12 · Filters: none · Dates: today · Figure: Page indexing status. The Indexing → Pages report counts every address Google knows, so it is higher | Fetched: P10 (URL Inspection, `DAILY_CHECKS` = 1,600 a Pacific day) · Saved: `pageIndexChecks` (indexed false, reason) · Read: `searchConsoleIndexing` · Worked out: count, capped at 20,000 | SC11.6's newest bar, the sum of SC11.7 Pages |
| SC11.2 | Box: Indexed | Pages checked that Google has indexed | As SC11.1 · Figure: "URL is on Google" | Fetched: P10 · Saved: `pageIndexDays.indexed` (newest row) · Read: `searchConsoleIndexing` | none |
| SC11.3 | Box: the biggest reason | That reason's pages, "That's X of the Y pages not indexed"; only when it has strictly more than the next | As SC11.1, one reason | As SC11.1 · Worked out: the top row by pages; a tie shows no box | SC11.7's first row, SC12.1 |
| SC11.4 | Box: Clicks on pages not indexed | Clicks in the dates on pages Google gave a reason for; "About 1 in N", "Most of" or "None of" your clicks | Source: Search Console website · Report: Performance → Pages · Filters: Search type Web, Country as chosen, Page each address in SC12's lists · Dates: as chosen · Figure: Clicks, added up | Fetched: P2 (or the live ask) · Saved: `searchConsolePeriods` list `countryPage` · Read: `searchConsoleIndexing` · Worked out: sum over the pages with a reason; N = round(all pages' clicks ÷ these clicks) | SC11.7's Clicks, added up |
| SC11.5 | Line: pages checked so far, and "Full report in Search Console" | "X of your Y pages are checked so far. The rest are done by about {day}." | Source: none, Hakken's own · Check: checked = indexed + reasons on the newest day; the day = today + (known − checked) ÷ 1,600 | Saved: `pageIndexDays` (`indexed`, `reasons`, `known`) · Read: `searchConsoleIndexing` · Worked out: `restDoneBy`; the link opens `search.google.com/search-console/index?resource_id=<property>` | none |
| SC11.6 | Chart: Pages not indexed each day | Stacked bars, one a day, a part per reason, for the 90 days to the newest check, whatever dates are chosen | Source: none, Hakken's own · Check: a day's bar equals that day's saved reasons; it is not Google's Pages chart | Saved: `pageIndexDays.reasons[].pages` (`utils/pageIndexChecks.ts:DAYS_KEPT = 90`) · Read: `searchConsoleIndexing` · Worked out: a day with no row has no bar; no comparison; the hint says the line rises as more pages are checked | SC11.1 (newest bar) |
| SC11.7 | Table: Reason, Source, Pages, Clicks, Impressions, Crawled | Each reason Google gave, opens on Pages most first | Pages: as SC11.1. Clicks and Impressions: as SC11.4. Crawled: Source: Search Console website · Report: URL Inspection · Figure: Last crawl | Fetched: P10, P2 · Saved: `pageIndexChecks` (`reason`, `lastCrawlTime`), `countryPage` · Read: `searchConsoleIndexing` · Worked out: pages per reason; Crawled = the newest crawl among its pages | SC12.1 |

- **Recompute:** SC11.1 + SC11.2 = the "checked" figure in SC11.5. SC11.1 equals SC11.7's Pages added up.
- **Links:** a reason opens SC12. "Full report in Search Console" opens Google in a new tab.
- **States:** checks off for the website ("once they're turned on"); not checked yet (boxes show "–"); checking; all
  checked; no reasons; Clicks "–" while a live answer comes; `LiveProblem`; Google's cut line; "No reasons to show yet."
- **Against the source:** Indexing → Pages in Search Console, "Why pages aren't indexed". Hakken's counts will be lower:
  it counts only pages it has checked, from its own list (shown pages, the sitemap and the crawl). Google's report
  lags a few days. "URL is unknown to Google" comes from URL Inspection and is never in Google's Pages report. For one
  page, URL Inspection's Page indexing words should match the Reason, and Last crawl should match Crawled.
- **The eye:** `searchConsole.indexing`. Seen lines: `indexingSees`, none on custom dates. Data: `indexingEyeData`
  (up to `CLICKED_PAGES` = 10 clicked pages). Ask Hakken reads `askIndexing`. Fixture test:
  `searchConsoleIndexingPeriods.test.ts`.

### SC12. Search Console → Indexing → one reason

- **Address:** `…/indexing/<reason>` · **Opened from:** a reason on SC11. `DetailHeader`: "Back to Indexing", the
  reason's words, its plain line.
- **Reads:** `searchConsoleIndexing.ts:searchConsoleIndexingReason` (siteId, reason, from, to, period, country) → the
  reason's `pageIndexChecks` (capped at 20,000), whether Google's chosen page is itself indexed, clicks from
  `countryPage` or a kept country's `page` list; `searchConsoleLiveIndexing` when `live`.
  `searchConsoleIndexingDays` (siteId, reason, country; no dates) reads every kept `page` day line and asks nothing.
  For the main country, or a country not kept, it reads every country's lines.
- **Controls:** Dates and Country change the boxes' clicks and the table's Clicks and Impressions, not the chart or the
  Days column. Chart: Show (Impressions or Clicks, kept in the screen). Table: search, sorting, pager, Download all
  (Page, Main page, Last crawled, Last shown, Clicks, Impressions).
- **Automated tests:** `searchConsoleLookIndexing.test.tsx` ("a reason's own page"); `convex/searchConsoleIndexing.test.ts`
  ("a reason's own page", "the boxes for each kind of reason").
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk: not run, as index checks are off there. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Page with redirect, Last month. Pass on three pages by URL Inspection. The redirect box said the other 23 "go to pages not checked yet", where 4 have no other page and 19 go to addresses never checked. Fixed the same day: it counts only the pages Google picked another for, and says where they go ("The other 19 go to pages not checked yet or to addresses outside your website's pages"). [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC12.1 | Box: Pages | The reason's pages | Source: Search Console website · Report: URL Inspection on three of the rows · Figure: Page indexing status equals the reason | Fetched: P10 · Saved: `pageIndexChecks.reason` · Read: `searchConsoleIndexingReason` · Worked out: count | SC11.7's row |
| SC12.2 to SC12.4 | The other three boxes, by the reason's kind (`reasonBoxes`) | error: Last shown, Clicks they still got, In your sitemap. keptOut: In your sitemap, Clicks, Last visited. duplicate: Google picked another page, Go to a page in Google (its line says where the rest go: not checked yet, not indexed either, an address on the website not on its list, or another website), Clicks. notChosen: In your sitemap, Linked from your pages, Last visited. unknown: Still shown in {month}, Clicks, In your sitemap | Clicks: as SC11.4. Sitemap and Last visited: Source: Search Console website · Report: URL Inspection · Figure: Sitemaps, Last crawl. Google picked: URL Inspection's Google-selected canonical | Fetched: P10, P2 and the `page` lines · Saved: `pageIndexChecks` (`googleCanonical`, `lastCrawlTime`, sitemap), `countryPage` · Read: `searchConsoleIndexingReason`, `searchConsoleIndexingDays` · Worked out: counts and sums; "Still shown in" uses the UK month | SC12.6 |
| SC12.5 | Chart: Impressions or Clicks each day | One line over every kept day, whatever dates are chosen | Source: Search Console website · Report: Performance · Filters: Page each of the reason's addresses, Search type Web, **no Country** · Dates: the 90 days kept · Figure: Impressions or Clicks by date | Fetched: F4 · Saved: `searchConsoleLists` list `page` · Read: `searchConsoleIndexingDays` · Worked out: the reason's pages summed a day | none (every country, while the boxes are one country's) |
| SC12.6 | Table: Page and the kind's columns | error: Crawled, Last shown, Clicks, Impressions. keptOut and notChosen: Crawled, Clicks, Impressions. duplicate: Main page, Crawled, Clicks, Impressions. unknown: Last shown, Days, Clicks, Impressions. Opens on Impressions, most first | Crawled and Main page: URL Inspection. Clicks and Impressions: as SC11.4, a page at a time | As SC12.2 to SC12.4 | SC9.1 (a row's page) |

- **Recompute:** SC12.6's row count equals SC12.1. Its Clicks add up to the boxes' clicks.
- **Links:** a page opens SC9; Main page opens SC9 for Google's chosen page; Back opens SC11.
- **States:** no pages (one line, no boxes, no chart); "…" while the days come; `LiveProblem`; Google's cut line; no
  match. What an unknown reason shows is unconfirmed.
- **Against the source:** Indexing → Pages → the same reason (examples stop at 1,000 rows). URL Inspection on a row
  for its status, Google-selected canonical and Last crawl. Performance with a Page filter for its clicks.
- **The eye:** `searchConsole.indexingReason`. Seen lines: `reasonSees`, none on custom dates. Data: `reasonEyeData`,
  none while the reason has no pages.

### SC13. Search Console → Classifications

- **Address:** `…/demand-by-service` · **Opened from:** the menu's Classifications. Old links to By page classification
  (`/types`) forward here.
- **Reads:** boxes: SC4's read (`useSiteFiguresFor`, web). Parts and table: `convex/searchConsoleDemand.ts:searchConsoleDemand`
  (siteId, from, to, period, country) → `searchConsolePeriods` list `countryPage` NOW and BEFORE (main country,
  ready-made periods) and `readPageKinds`. Anything else answers `live`, and the screen asks
  `searchConsoleLiveDemand` (two page asks with the Country filter; page types for the busiest `consoleLiveFactsRows`
  while the website has no Classifications). `utils/searchConsoleDemand.ts:demandOf` adds rows up and folds "#" links
  into their page. Web only.
- **Controls:** Dates and Country change every part. Strips: Show (Clicks or Pages). Squares: Show (Clicks or
  Impressions), Compare with (the dates before, which it opens on, or No comparison). Table: Show (Every
  Classification, More clicks or Fewer clicks; one-choice), search, sorting, pager, Download all.
- **Automated tests:** `searchConsoleLookDemand.test.tsx`, `searchConsoleBoxesFirst.test.tsx`;
  `convex/searchConsoleLiveCuts.test.ts`, `convex/searchConsoleCountriesKept.test.ts`; eye fixture test "Demand by
  Classification"; `convex/chatAppEyes/searchConsole.test.ts`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month, Last 3 months and Last 12 months. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC13.1 to SC13.4 | Boxes: Clicks, Impressions, Click-through rate, Average position | The country's totals, hidden searches in | As SC4.1 to SC4.4 | As SC4.1 to SC4.4 | SC4.1 to SC4.4 |
| SC13.5 | Chart: What Google shows, and what gets clicked | Two strips of 100: impressions above, clicks or pages below; top 6 by impressions and the rest | Source: none, Hakken's own grouping of Google's pages · Check: export Performance → Pages (Country, Web, the dates), fold "#" links into their page, sort three pages by the Classification rules and add them up | Fetched: P2 · Saved: `searchConsolePeriods` list `countryPage` · Read: `searchConsoleDemand` · Worked out: `demandOf`, shares of 100 | SC4.8 |
| SC13.6 | Chart: Out of every 100 clicks (or impressions) | A grid of 100, top 4 and the rest; with Compare with, the dates before's count beside each | As SC13.5 | As SC13.5, BEFORE part too | SC4.7 (Classification) |
| SC13.7 | Table: Classification ("Category"), Impressions, Up or down, Clicks, Up or down, Pages | One row per Classification and Unclassified, opens on Impressions, most first | As SC13.5 · Figure: Impressions, Clicks and pages per group | As SC13.5 | SC8 filtered by `?kind=` |

- **Recompute:** SC13.7's Clicks add up to SC13.6's total, which is below SC13.1 (hidden searches). The gap shows
  nowhere.
- **Links:** a row opens SC8 with `kind=<key>`. Boxes and charts open nothing.
- **States:** skeleton; `LiveProblem` for the boxes or the Classifications; `NothingOfKind`; "Google hasn't shown your
  pages in these dates."; no match; with no dates before, only No comparison.
- **Against the source:** Google has no such report. Performance → Pages, Country as chosen, exported (1,000 rows on
  screen). The boxes match Performance's totals. "#" links fold in, so Pages can be fewer than Google's rows.
- **The eye:** `searchConsole.services`. Seen lines: `servicesSees`, none on custom dates. Data: `demandEyeData`.
  Fixture test: "Demand by Classification" in `searchConsolePeriods.test.ts`.

### SC14. Search Console → Countries and devices

- **Address:** `…/countries-and-devices` · **Opened from:** the menu's Countries and devices
- **Reads:** countries: `searchConsoleLists.ts:searchConsoleSplitList` (dimension `country`, no country) →
  `searchConsolePeriods` list `country` (F5, asked of every country), or `searchConsoleLiveList`; at most `SPLIT_ROWS`
  = 500. Devices: the same read with the chosen country → list `device` (main or a kept country), or live. Ticked
  countries: `searchConsoleKeySeries` (dimension `country`), one ask a ticked country every open.
- **Controls:** Dates and Kind of result change every part. Country changes the boxes and the devices table only.
  Chart: Show (Clicks, Impressions or Position), Compare with (No comparison, which it opens on, or the dates before,
  offered only when every ticked country has them). Countries table: tick boxes (up to 5; opens with the 3 busiest after
  the chosen one), Clear all, Select top 5, search, sorting, pager, Download all. Devices table: its own search,
  sorting, pager and download.
- **Automated tests:** `searchConsoleLookPlaces.test.tsx`, `searchConsoleCountry.test.tsx`;
  `convex/searchConsoleCountriesKept.test.ts`; eye fixture test "Countries and devices".
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month, This month, Last 3, 6 and 12 months. Pass, after lists fetched too early were fixed and fetched again. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month and Last 3 months, through the screen's read (the screen asks Google when opened). Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC14.1 | Box: Clicks, "In {country}" | The chosen country's clicks, against the dates before | Source: Search Console website · Report: Performance → Countries · Filters: Search type, no Country · Dates: as chosen · Figure: Clicks on the country's row | Fetched: F5 · Saved: `searchConsolePeriods` list `country` · Read: `searchConsoleSplitList` · Worked out: the country's row | SC14.6, SC4.1 for that country (unconfirmed that they match) |
| SC14.2 | Box: Out of every 100 clicks | 100 × the country's clicks ÷ every country's clicks; the move in points | As SC14.1 · Figure: the country's Clicks ÷ Total clicks with no Country filter | As SC14.1 · Worked out: `placesFigures`, rounded | none |
| SC14.3 | Box: From other countries | Every country's clicks less the chosen one's | As SC14.1 · Figure: Total clicks less the country's | As SC14.1 · Worked out: `placesFigures` | none |
| SC14.4 | Box: Countries with a click | "X of Y": rows with a click out of all rows, against the dates before | As SC14.1 · Figure: count of rows with Clicks > 0 | As SC14.1 · Worked out: count | SC14.6's count |
| SC14.5 | Chart: Clicks each day, week or month | A solid line per ticked country; the dates before dashed when chosen; "Lower is better" for position | Source: Search Console website · Report: Performance · Filters: Country each ticked one, Search type · Dates: as chosen, by date · Figure: Clicks, Impressions or Position | Fetched: `searchConsoleKeySeries` live · Saved: nothing · Worked out: days into steps, a missing day 0 | SC14.6 (each line's total) |
| SC14.6 | Table: Country, Clicks, Up or down, Impressions, CTR, Position | Every country, and Unknown | As SC14.1 · Figure: each row | As SC14.1, NOW and BEFORE | SC7.1 for one keyword |
| SC14.7 | Table: Devices in {country} | Device, Clicks, Up or down, Impressions, CTR, Position | Source: Search Console website · Report: Performance → Devices · Filters: Search type, Country as chosen · Dates: as chosen · Figure: each row | Fetched: F6 · Saved: `searchConsolePeriods` list `device` · Read: `searchConsoleSplitList` | SC4.7 (Device) |

- **Recompute:** each SC14.5 line's total equals its SC14.6 row. SC14.7's clicks should add up to the chosen country's
  totals on SC4 (unconfirmed).
- **Links:** none. Rows and boxes open nothing.
- **States:** "Adding these dates up…"; `NothingOfKind`; skeleton; a live problem in each table's empty line with Try
  again; chart: "Tick a country…", "Asking Google for each country's days", "Google didn't answer for {names}", "You can
  draw up to 5 countries at once."
- **Against the source:** Performance → Countries, no Country filter, for SC14.1 to SC14.6. Performance → Devices with
  the Country filter for SC14.7. Country figures are counted for the whole website, hidden searches in, so they should
  match exactly, fresh days aside.
- **The eye:** `searchConsole.places`. Seen lines: `placesSees`, none on custom dates. Data: `placesEyeData`. Fixture
  test: "Countries and devices" in `searchConsolePeriods.test.ts`.

### SC15. Search Console → Position bands

- **Address:** `…/position-bands` · **Opened from:** the menu's Changes → Position bands. Old links to Almost there
  forward here.
- **Reads:** boxes and table: `searchConsoleLists.ts:searchConsoleListPage` (dimension `query`, period, country, q, band,
  intent, sort, direction, page) → `keywordListOf` → `searchConsolePeriods` list `query` NOW and BEFORE
  (`searchConsoleKeywordTable.ts`). Custom dates, a Device filter or a country not kept: `searchConsoleLiveList`.
  Chart: `searchConsolePeriods.ts:searchConsoleChartFigures` → `readChartFigures` (siteId, searchType, country, from,
  to, step) → `searchConsoleWeeks` DAY, WEEK or MONTH rows (`top3`, `top10`, `top20`, `rest`).
- **Controls:** Dates, step, Country, Kind of result (Discover and Google News say they keep no searches). Chart: a
  tick list of Top 3, 4–10, 11–20 and 21 and below (21 and below unticked to start only when the dates begin over a
  week before the lines, so on Last 6 and 12 months; one always stays). Table: search;
  Band, Intent and Device filters (one-choice; Device asks Google); pager; Download all (Keyword, Position, Up or down,
  Clicks, Impressions). No Compare with: the boxes always compare with the dates before.
- **Automated tests:** `searchConsoleLookChanges.test.tsx` ("Position bands"), `searchConsoleCountry.test.tsx`;
  `convex/searchConsoleChanges.test.ts`, `convex/searchConsolePeriods.test.ts`, `convex/searchConsoleKeptSums.test.ts`;
  eye fixture `moreHandlesSearchConsolePositionBands`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month, Last 3 months and Last 12 months. Pass on its figures. Its note on older weeks is true only on Last 6 and 12 months, left for Anthony. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass on its figures. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC15.1 | Box: Top 3 | Keywords whose average position over the dates is 1 to 3, against the dates before | Source: Search Console website · Report: Performance → Queries, exported (or the API) · Filters: Search type Web, Country = main home country · Dates: as chosen · Figure: count of queries with Position ≤ 3 and Impressions > 0 | Fetched: F2 (F3 before 21 Nov 2026; `longListRows` for long periods) · Saved: `searchConsolePeriods` list `query` NOW and BEFORE · Read: `searchConsoleListPage` → `Tally` (`summary.bands["1-3"]`, `bandsBefore`) · Worked out: positionSum ÷ impressions ≤ 3 (`utils/searchConsoleViews.ts:bandOf`); change as a percent | SC5.7 with Position 1–3 |
| SC15.2 | Box: 4–10 | As SC15.1, above 3 to 10 | As SC15.1 · Figure: Position > 3 and ≤ 10 | As SC15.1, `bands["4-10"]` | SC5.7 |
| SC15.3 | Box: 11–20 | As SC15.1, above 10 to 20 | As SC15.1 · Figure: Position > 10 and ≤ 20 | As SC15.1, `bands["11-20"]` | SC5.7 |
| SC15.4 | Box: 21 and below | Bands 21–50 and 51+ together; no good or bad colour | As SC15.1 · Figure: Position > 20 | As SC15.1, `bands["21-50"] + bands["51+"]` | SC5.7 |
| SC15.5 | Chart: Keywords in each band | Stacked bars, one a day, week or month; hover per bar | Source: Search Console website · Report: Performance → Queries · Filters: Web, Country = main · Dates: that bar's days · Figure: count of queries by Position band | Fetched: F2; H2 before the lines (dimension query, a week or month an ask, 50,000 rows at most) · Saved: `searchConsoleWeeks.top3`, `top10`, `top20`, `rest` (`searchConsoleKeptSums.ts:figureOf`) · Read: `readChartFigures` · Worked out: a bar's keywords summed over its days and banded | none |
| SC15.6 | Table: Keyword, Band, Position, Up or down, Clicks, Impressions | Each keyword with its band; opens on Clicks, most first | As SC15.1 · Figure: each query's Position, Clicks, Impressions | As SC15.1 · Worked out: Up or down = position before − position now; null if not shown in both | SC5.7, SC6.1 to SC6.4 |

- **The chart:** no comparison, so no same dates last year. Every day, week or month touching the dates is drawn whole
  (`searchConsolePeriods.ts:287`): Last month (1 to 30 November 2026) on Weekly has a first bar from 26 October to 1
  November. Last 12 months on Monthly starting 15 December 2025 also counts 1 to 14 December 2025. Such bars aren't
  marked as part of one. Days before the lines fall back to weeks ("Each day is kept from {day}…"), weeks past 183 days
  to months ("Shown by month…"). Past `consoleChartWeeks` it cuts and says so. A period with no row isn't drawn. The 21
  and below note shows only when the dates begin over a week before the lines (Anthony, 17 Dec 2026: on Last 6 and 12
  months), as the weeks after hold every keyword.
- **Recompute:** Top 3 equals the table's count with Band 1–3, and so on. The four boxes add up to the keywords with
  impressions. The boxes count past the table's cut. The bars don't add up to the boxes: each bar counts its own days'
  keywords. On Last month with Monthly picked, the one bar equals the boxes.
- **Links:** a keyword opens SC6. The boxes open nothing.
- **States:** the "no days yet" notice; `CountryNotReady` in place of the chart for a country not kept (the table is
  asked live); "This country's weeks are being added up…"; "This step is added up after the next collection.";
  "Nothing was shown in these dates."; loading; preparing; `LiveProblem`; `noSearches`.
- **Against the source:** Performance → Search results, Web, Country = the main home country, custom dates equal to
  Hakken's in Pacific days, Average position on, the Queries tab exported. Count the queries in each band. Google shows
  position to one decimal and Hakken bands the exact value, so a keyword at an edge can fall either side. Long periods
  are weekly answers added up (trap 7). Weeks filled from history are cut at 50,000 rows, so 21 and below is short
  there, as its note says.
- **The eye:** `searchConsole.bands`. Own findings: `bandsFindings`, `own/searchConsoleBands.ts`. Seen lines:
  `bandsSees`, none on custom dates. Data: `bandsEyeData`. Fixture test: `moreHandlesSearchConsolePositionBands`.

### SC16. Search Console → New and lost

- **Address:** `…/new-and-lost` · **Opened from:** the menu's Changes → New and lost
- **Reads:** `convex/searchConsoleChanges.ts:searchConsoleNewLost` → `readNewLost` (siteId, searchType, from, to, period,
  step, country, q, what, band, sort, direction, page, rows) → `searchConsoleSeen`, `searchConsoleSeenDays`
  (`seenDaysBetween`), `searchConsolePeriods` list `query` for a row's figures (`keywordFiguresOf`), the keyword books.
  It never asks Google.
- **Controls:** Dates (which days count, and the chart's step), Country (only a country kept ready has a register),
  Kind of result (only Web is kept). Chart: a tick list of Gained and Lost (one always stays). Table: search, What
  happened (New or lost, New or Lost) and Position (one-choice), pager, Download all (Keyword, Status, When, Clicks,
  Impressions, Position). No Compare with.
- **Automated tests:** `searchConsoleLookChanges.test.tsx` ("New and lost"), `searchConsoleCountry.test.tsx`;
  `convex/searchConsoleChanges.test.ts`, `convex/searchConsoleRegisterCounts.test.ts`,
  `convex/searchConsoleRegisterRebuild.test.ts`; `src/ui/components/screens/GainLossCard.test.tsx`; eye fixture
  `moreHandlesSearchConsoleNewLost`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month and Last 3 months. Fault, not fixed: 9 of 15,876 keywords on Last 3 months have no impressions in Search Console. The fix is Anthony's choice. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Fault, not fixed: 8 of 48,580 keywords have no impressions, as on Ronins. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC16.1 | Box: New keywords | Keywords first shown in the dates, counted from 14 days after the website's first day held | Source: none, Hakken's own · Check: take 3 New rows; in Search Console (Web, Country = main, Query exactly the keyword, the last 16 months by date) the first day with impressions is the row's When, and it is on or after the first day held + 14 | Fetched: F3 (Web, the country) · Saved: `searchConsoleSeen.firstDay`, `searchConsoleSeenDays.first` · Read: `readNewLost` → `seenDaysBetween` · Worked out: sum of `first` from max(from, oldestDay + `consoleNewAfterDays`) to `to` | SC16.5 Gained, added up |
| SC16.2 | Box: Lost keywords | Keywords not shown for 14 days, whose 14th day falls in the dates | Source: none, Hakken's own · Check: for 3 Lost rows, the last day with impressions in Search Console is When − 14, and none after | Saved: `searchConsoleSeen.lastDay`, `searchConsoleSeenDays.last` · Worked out: sum of `last` from `from` − 14 to min(`to`, newest) − 14 (`consoleLostAfterDays`) | SC16.5 Lost, added up |
| SC16.3 | Box: New pages | Pages first shown in the dates | As SC16.1 on the Pages tab, Page exactly the address | As SC16.1, kind page, from pair rows only | none |
| SC16.4 | Box: Lost pages | Pages not shown for 14 days | As SC16.2 for pages | As SC16.2, kind page | none |
| SC16.5 | Chart: Keywords gained and lost | Gained above the line, Lost below, "Gained minus lost" beside each bar | Source: none, Hakken's own · Check: the bars added up equal SC16.1 and SC16.2 | Read: `readNewLost` `periods` · Worked out: day counts put into each step (`stepStart`); a step with none counts 0 | SC16.1, SC16.2 |
| SC16.6 | Table: Keyword, Status, When, Clicks, Impressions, Position | New and lost keywords, newest When first | New row: Source: Search Console website · Report: Performance → Queries · Filters: Web, Country = main, Query exactly the keyword · Dates: the period chosen (Last 3 months on custom dates) · Figure: Clicks, Impressions, Position. Lost row: the same over Last 12 months | Read: `readNewLost` · Worked out: a new row's figures from the period's `query` list; a lost row's from Last 12 months' (`searchConsoleChanges.ts:268`, `:280`) | SC5.7, SC6 |

- **The chart:** no comparison. Bars run from `stepStart(max(from, oldestDay))` to `to`, so on Weekly or Monthly the
  first bar is dated the Monday or the 1st before the dates, while counting only days inside them. Part bars aren't
  marked.
- **Recompute:** Gained bars add up to SC16.1, Lost bars to SC16.2. With What happened at New and no search, the
  table's count is SC16.1, up to `consoleNewLostRows` (5,000). Each New row's When is inside the dates.
- **Links:** a keyword opens SC6. Boxes open nothing; New pages and Lost pages are listed nowhere.
- **States:** a kind other than Web: "New and lost only covers Web results…"; `CountryNotReady`; preparing; "Your
  figures start on {start}, so a keyword counts as new from {day}."; "Nothing was shown in these dates."; "The table
  lists the newest {count}"; the lost rows' Last 12 months line.
- **Against the source:** Search Console has no such report. Check rows one at a time as SC16.1 and SC16.2 say. The
  register starts at the first collection, not 16 months back. A day's keywords and pages are noted only once Google
  has finished the day (`listsSettled`: three days after it ends, at the run that fetches it again), and lost is judged
  from the newest finished day (`newestFinishedDay`), since 17 Dec 2026. Before, a keyword Google showed in a day's first
  lists and dropped once the day was finished stayed in the register with no impressions (8 of 48,580 on More
  Handles). `searchConsoleRegisterSettle.ts:settleEverywhere` set every register by its finished days once, that day. A keyword that comes back moves its last day on, so its
  old Lost leaves every past date range. Google sends at most 50,000 pair rows a day, so on a big website a long-tail
  keyword can look lost. A page shown only for hidden searches never counts.
- **The eye:** `searchConsole.newLost`. Own findings: `newLostFindings`. Seen lines: `newLostSees`, none on custom dates.
  Data: `newLostEyeData` (with `countsBefore` and the newest 500 new and lost, which the screen doesn't show). Fixture
  test: `moreHandlesSearchConsoleNewLost`.

### SC17. Search Console → Volatility

- **Address:** `…/volatility` · **Opened from:** the menu's Changes → Volatility
- **Reads:** boxes: `convex/searchConsoleVolatility.ts:searchConsoleVolatility` → `readVolatility` (siteId, language,
  country) → `searchConsoleWeeks` DAY rows, web, the last 90 days (`searchConsoleVolatilityDays.ts:dayRowsOf`),
  `googleUpdates` and `searchConsoleDays`. Chart: `searchConsoleChartFigures`, web, incomplete days dropped. Table:
  `searchConsoleListPage` (view `volatility`, dimension `query`, web) → `searchConsolePeriods` period `"1"` (P4). It
  never asks Google.
- **Controls:** Dates change only the chart; the boxes and table always read the newest days. Country (a country not
  kept shows `CountryNotReady` in place of the chart). Web only. Chart: Show tick list (Volatility, Positions improved,
  Positions declined; all ticked). Table: search, Searches (brand or other) and Up or down (one-choice), pager, Download
  all (Keyword, Position the day before, Position, Moved, Clicks).
- **Automated tests:** `searchConsoleLookVolatility.test.tsx`; `convex/utils/searchConsoleVolatility.test.ts`;
  `convex/utils/sees/searchConsole.test.ts` (`volatilitySees`); eye fixture `moreHandlesSearchConsoleVolatility`. No
  backend test of `readVolatility` was found.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month, Last week and Last 3 months. Pass on the clicks box; the score has no source to check against. Its boxes keep the newest day on every period, as planned. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass on the clicks box. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC17.1 | Box: Latest day, {day} | The newest complete day's score out of 10, one decimal, with Normal, High or Very high; "Not enough keywords to judge" under 10 keywords | Source: none, Hakken's own · Check: in Search Console (Web, Country = main, Compare day D with D−1, Queries tab) take keywords with 10 or more impressions both days; average their position change, each capped at 10; do it on a small website | Fetched: F2 · Saved: `searchConsoleWeeks` DAY `volatility`, `volatilityKeywords` (`searchConsoleKeptSums.ts`, `dayVolatility`) · Read: `readVolatility` · Worked out: newest complete day (`completeDays`); level against the usual, the average of the 28 days before, update days left out | SC17.5 (that day) |
| SC17.2 | Box: During Google's update, or Last 7 days | During an update or within 14 days of its end: its average score, with the 14 days before. Otherwise the last 7 complete days, with the week before | Source: none, Hakken's own · Check: the average of SC17.5's day points over those days | Read: `readVolatility` (`updateInPlay`, `updateVolatility`, `scoresBetween`) · Worked out: average of complete days | SC18.3 Volatility |
| SC17.3 | Box: Moved 5 places or more | "{down} down, {up} up, on {day}" | Source: none, Hakken's own · Check: count of SC17.6 rows with Moved ≥ 5 | Saved: `searchConsoleWeeks` DAY `movedUp5`, `movedDown5` | SC17.6 |
| SC17.4 | Box: Clicks, last 7 days | Clicks over the newest 7 days, and the change on the 7 before | Source: Search Console website · Report: Performance · Filters: Web, Country = main · Dates: newest − 6 to newest, and the 7 before · Figure: Total clicks | Fetched: F1 · Saved: `searchConsoleDays.clicks` · Read: `readVolatility` → `daysOf`, `addUp` · Worked out: sums | SC4.1 on those custom dates |
| SC17.5 | Chart: Volatility, day by day | Volatility, Positions improved and Positions declined, on one scale | Source: none, Hakken's own · Check: as SC17.1 a day | Saved: `searchConsoleWeeks.volatility`, `volatilityUp`, `volatilityDown`; a week or month is its days' average · Read: `readChartFigures` · Worked out: a day with no score is joined across (`connectNulls`) | SC17.1, SC18.3 |
| SC17.6 | Table: Keyword, Position (before → now), Moved, Clicks | Keywords counted on the newest complete day, opens on Moved, biggest first | Source: Search Console website · Report: Performance → Queries, Compare day D with D−1 · Filters: Web, Country = main · Dates: the two days · Figure: Position both days, Clicks on D (Impressions ≥ 10 both days) | Fetched: F2 · Saved: `searchConsolePeriods` period `"1"` NOW and BEFORE (`searchConsolePeriods.ts:745`) · Read: `searchConsoleListPage` view `volatility` · Worked out: Moved = before − now | SC6 |

- **The chart:** no comparison. The whole week and month rule of SC15 applies. Weeks filled from history have no
  score, so long dates start later. Parts are kept from 20 November 2026.
- **Recompute:** the table's count with no filter equals the latest day's `volatilityKeywords`. Rows with Moved ≥ 5
  equal SC17.3. On Daily, SC17.1 equals the chart's point for that day. The two parts add up to the score.
- **Links:** a keyword opens SC6. The boxes open nothing.
- **States:** `CountryNotReady`; loading; preparing; "No day has enough keywords to score yet."; "Tick a line in the Show
  menu…"; "No keyword had 10 or more impressions on both of the last two complete days."; a box with no score shows
  "…" for good.
- **Against the source:** Search Console has no volatility. Check SC17.1 by hand, then SC17.4 in Performance. Hakken
  passes over a newest day Google has half filled, so "Latest day" can be a day or two before Search Console's newest.
- **The eye:** `searchConsole.volatility`. Own findings: `volatilityFindings`. Seen lines: `volatilitySees`. Data:
  `volatilityEyeData`. Fixture test: `moreHandlesSearchConsoleVolatility`.

### SC18. Search Console → Google updates

- **Address:** `…/google-updates` · **Opened from:** the menu's Changes → Google updates
- **Reads:** table: `convex/searchConsoleChanges.ts:searchConsoleUpdates` → `readUpdates` (siteId, searchType, language,
  country, from, to) → `googleUpdates` (`updatesIn`: started in the dates and the days held), `searchConsoleDays`
  (`withFigures`) and `searchConsoleWeeks` DAY rows (`updateVolatility`). A country not kept:
  `searchConsoleLiveUpdates` (one ask, dimension date, from the 16-month line to the newest day). Chart:
  `searchConsolePerformance`, or `searchConsoleLiveDays`. G marks: `googleUpdates.ts:listGoogleUpdatesBetween`.
- **Controls:** Dates (which updates are listed, and the chart's dates and step; each update's figures come from days
  outside the dates), Country, Kind of result (clicks and position follow it; volatility is always web). Table: search
  on titles, Finished or not (one-choice), sorting, pager, Download all (11 columns). Chart: Clicks only. No Compare with.
- **Automated tests:** `searchConsoleLookChanges.test.tsx` ("Google updates"); `convex/searchConsoleChanges.test.ts`;
  `convex/utils/googleUpdatesFeed.test.ts`; `src/ui/components/charts/GoogleUpdateMarkers.test.tsx`; eye fixture
  `moreHandlesSearchConsoleUpdates`. No test of `searchConsoleLiveUpdates` was found.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC18.1 | Chart: Clicks, with Google's updates | Clicks by day, week or month in the dates | As SC4.5 with Show at Clicks | Fetched: F1, H1 · Saved: `searchConsoleDays.clicks` · Read: `searchConsolePerformance` · Worked out: `SearchConsoleChart.tsx:chartPoints` sums days into Monday weeks or months from the later of `from` and `daysFrom`; part weeks marked and drawn lighter; a missing day 0 | SC4.5 |
| SC18.2 | Chart: G marks | Each update that began in the chart's dates | Source: Google Search Status Dashboard · Report: Ranking incidents · Filters: none · Dates: as chosen · Figure: the update's start and end day | Fetched: U (`googleUpdatesFeed.ts:collectGoogleUpdates`) or typed in by an admin · Saved: `googleUpdates.startedOn`, `finishedOn` · Read: `listGoogleUpdatesBetween` | every Search Console chart's G marks |
| SC18.3 | Table: Update, Dates, Clicks (before → after), Change, Position (before → after), Volatility (before → during) | Each update started in the dates, newest first | Clicks and Position: Source: Search Console website · Report: Performance · Filters: Search type as chosen, Country = main · Dates: start − 14 to start − 1, then end + 1 to end + 14 · Figure: Total clicks, Average position. Volatility: Source: none, Hakken's own · Check: as SC17.1 | Read: `readUpdates` → `withFigures` · Worked out: clicks summed, position weighted by impressions (`addUp`), Change = after − before (`updateRowsOf`), window `consoleUpdateWindowDays`; volatility from complete days, before = start − 14 to start − 1, during = start to min(end, newest) | SC17.2 |

- **Recompute:** a row's Clicks before equals SC18.1's daily points summed over its window. Volatility during equals
  SC17.2 while the update is in play. Every row's update has a G on the chart.
- **Links:** none. Titles are plain text, and the update's own address is never shown.
- **States:** "No Google update began in the days held."; `LiveProblem`; loading; "–" for a window before `daysFrom`, for
  volatility older than 90 days and for a country asked live; "Not finished"; "{days} days not yet passed".
- **Against the source:** status.search.google.com, Ranking history, for each update's start and end. Days are the
  feed's timestamp cut to 10 characters, so a start can differ by a day from Search Console's Pacific days. Admins can
  type updates in by hand. Clicks and position: Performance with custom dates for each window.
- **The eye:** `searchConsole.updates`. Own findings: `updatesFindings`. Seen lines: `updatesSees`. Data:
  `updatesEyeData`. Fixture test: `moreHandlesSearchConsoleUpdates`.

### SC19. Search Console → Brand and non-brand

- **Address:** `…/brand-and-non-brand` · **Opened from:** the menu's Breakdowns → Brand and non-brand
- **Reads:** table and brand boxes: `searchConsoleListPage` (dimension `query`, brand, band, device, q, sort, page) →
  `keywordListOf` → `searchConsolePeriods` list `query` NOW and BEFORE, each keyword's brand flag; or
  `searchConsoleLiveList` (other dates, a country not kept, a Device filter). Brand words:
  `searchConsoleChanges.ts:searchConsoleBrandWords` (the Profile's brand names and misspellings). Every click:
  `searchConsolePerformance` (or `searchConsoleLiveDays`). Chart: `searchConsoleChartFigures` → `searchConsoleWeeks`
  (`brandClicks`, `otherClicks`).
- **Controls:** Dates, step, Country, Kind of result. Chart: Show (Clicks, or Out of every 100 clicks). Table: search;
  Searches (Every search, Brand searches, Other searches), Position and Device (one-choice; Device asks Google); pager;
  Download all. No Compare with. Filters never move the boxes or the chart. "Change brand words" (super admin only).
- **Automated tests:** `searchConsoleLookBreakdowns.test.tsx` ("Brand and non-brand"); `convex/searchConsoleChanges.test.ts`,
  `convex/searchConsoleKeywordTable.test.ts`, `convex/utils/searchConsoleViews.test.ts`; eye fixture test "Brand and
  non-brand".
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month, Last 3 months and Last 12 months. Pass. It counts ronins.ai searches as brand: ronins.ai isn't Anthony's company, and he chose to keep counting them (17 Dec 2026: "this is not us but incldue it"). [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass, after the Out of every 100 clicks box's change was worked out from the shares as they are, not rounded. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC19.1 | Box: Clicks from brand searches | Clicks from keywords holding the brand words, against the dates before | Source: Search Console website · Report: Performance → Queries · Filters: Search type, Country as chosen, Query custom regex for the brand words · Dates: as chosen · Figure: Clicks, added up | Fetched: F2 · Saved: `searchConsolePeriods` list `query` with brand flags (`searchConsolePeriodTerms.ts`) · Read: `searchConsoleListPage` → `keywordListOf` · Worked out: `searchConsoleKeywordTable.ts:summaryOfAll`; brand = each brand word starts a word of the keyword, in order (`utils/searchConsoleViews.ts:isBrand`) | SC4.6 |
| SC19.2 | Box: Clicks from other searches | Clicks from every other keyword Google names | As SC19.1 · Filters: Query regex that doesn't match | As SC19.1 · Worked out: `nonBrandClicks` | SC4.6 |
| SC19.3 | Box: Out of every 100 clicks | Brand clicks in every 100 clicks, one decimal; the change in points | As SC19.1 and SC4.1 · Figure: SC19.1 ÷ Total clicks × 100 | As SC19.1 and SC4.1 · Worked out: `BrandParts.tsx:brandOutOf100`; the change from the two shares unrounded, then to one decimal (`brandShareMove`, since 17 Dec 2026) | none |
| SC19.4 | Box: Searches Google hides | Every click less brand and other clicks | Source: Search Console website · Report: Performance · Filters: Search type, Country · Dates: as chosen · Figure: Total clicks less the Queries tab's clicks added up | As SC19.1 and SC4.1 · Worked out: `BrandParts.tsx:hiddenClicksOf` = max(0, every − brand − other) | SC4.6, SC5.5 |
| SC19.5 | Chart: brand and other clicks each day, week or month | Brand searches (orange) and other searches (blue); or each as a share | Source: Search Console website · Report: Performance chart · Filters: Search type, Country, Query regex for the brand words, then not · Dates: as chosen · Figure: Clicks by date | Fetched: F2, H2 · Saved: `searchConsoleWeeks.brandClicks`, `otherClicks`, judged by the words when each row was written · Read: `readChartFigures` · Worked out: summed a step; a share uses the step's clicks from `searchConsoleDays` inside the dates only (`BrandParts.tsx:99`) | none |
| SC19.6 | Table: Keyword, Clicks, Up or down, Impressions, CTR, Position | Each keyword, opens on Clicks | As SC5.7 | As SC5.7 | SC5.7, SC6 |

- **The chart:** whole weeks and months touching the dates (trap 4). In "Out of every 100" an edge week's brand clicks
  are set against only the clicks inside the dates, so its share is too high. No comparison.
- **Recompute:** SC19.1 + SC19.2 + SC19.4 = SC4.1. SC19.1 equals the table's Clicks added up with Searches at Brand.
- **Links:** a keyword opens SC6. The eye's links open SC6. "Change brand words" opens
  `/admin/companies/<companyId>/websites/site/<holdId>/profile`. The boxes open nothing.
- **States:** "Your website has no brand words yet." (every named click counts as other); loading; preparing; the
  chart's step not built; `CountryNotReady`; `noSearches`; `LiveProblem`.
- **Against the source:** Performance → Queries with a regex filter for the brand words, Pacific days. A regex only
  roughly matches Hakken's rule. Brand flags are fixed at build time (trap 13).
- **The eye:** `searchConsole.brand`. Own findings: `brandFindings`. Seen lines: `brandSees`. Data: `brandEyeData`.
  Fixture test: "Brand and non-brand" in `searchConsolePeriods.test.ts`.

### SC20. Search Console → Rich results

- **Address:** `…/rich-results` · **Opened from:** the menu's Breakdowns → Rich results
- **Reads:** kinds: `searchConsoleSplitList` (dimension `appearance`, country) → `searchConsolePeriods` list
  `appearance` with pages per kind (P6, `pagesPerAppearance`, up to `consoleRichResultKinds` = 20). Custom dates, a
  country not kept or no counts kept: `searchConsoleLiveList` and `searchConsoleAppearancePages` (one ask a kind, every
  open). All clicks: SC4's read. "Out of N pages": `useSearchConsoleSummaryRead` (page, `inCountry`). Months:
  `searchConsoleBreakdowns.ts:searchConsoleLookMonths` → `searchConsoleDays` by month and `searchConsoleWeeks.looks`
  (`LOOK_MONTHS` = 6).
- **Controls:** Dates and Country change the boxes and the table; the months chart follows Country only. Kind of
  result. Chart: Count (Clicks, or Out of every 100). Table: search, sorting, pager, Download all (adds CTR).
- **Automated tests:** `searchConsoleLookBreakdowns.test.tsx` ("Rich results"); `convex/searchConsoleChanges.test.ts`;
  eye fixture test "Rich results". No test names `keepLookMonths` or `readLookMonths`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month against October. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC20.1 | Box: Clicks from rich results | Every kind's clicks added up, against the dates before | Source: Search Console website · Report: Performance → Search appearance · Filters: Search type, Country as chosen · Dates: as chosen · Figure: Clicks, added up over the kinds | Fetched: F7 · Saved: `searchConsolePeriods` list `appearance` · Read: `searchConsoleSplitList` · Worked out: sum; the change only when every kind has the dates before | SC20.4 added up |
| SC20.2 | Box: Out of every 100 clicks | round(100 × SC20.1 ÷ all clicks); "–" when there are none | As SC20.1 and SC4.1 | As SC20.1 and SC4.1 | none |
| SC20.3 | Box: Pages with extra details | Pages of the one kind on most pages, "Shown as {kind}", "Out of N pages Google showed" | Source: Search Console website · Report: Performance → Pages · Filters: Search appearance = the kind, Country · Dates: as chosen · Figure: count of rows | Fetched: P6 (`pagesPerAppearance`, one ask a kind) · Saved: `searchConsolePeriods` `appearance` counts · Read: `searchConsoleSplitList` · Worked out: the largest count; N from SC8's count | SC20.4's biggest Pages, SC8 |
| SC20.4 | Table: Rich result, Clicks, Up or down, Impressions, Position, Pages | One row a kind; Pages "–" for kinds not counted | As SC20.1, a kind at a time; Pages as SC20.3 | As SC20.1 and SC20.3 | SC4.7 (How Google showed you) |
| SC20.5 | Chart: Clicks each month, by how Google showed you | Stacked bars for the newest month ("so far") and the 5 before: the top 3 kinds, "Other rich results" and "Plain results" | Source: Search Console website · Report: Performance → Search appearance, and Performance totals · Filters: Country · Dates: each calendar month · Figure: Clicks a kind, and Total clicks | Fetched: F1, F7 · Saved: `searchConsoleDays` (months summed), `searchConsoleWeeks.looks` (MONTH, `keepLookMonths`) · Read: `searchConsoleLookMonths` · Worked out: plain = month clicks − every kind, never below 0; a month with no kinds kept is left out, and the hint says so | SC4.1 a month |

- **Recompute:** each SC20.5 bar's total equals that month's clicks on SC4 (custom dates for the month).
- **Links:** none.
- **States:** skeleton; `CountryNotReady`; "N months aren't counted yet."; "Google showed none of your pages as a rich
  result in these dates."; no match. A failed live list looks like an empty table, with no Try again.
- **Against the source:** Performance → Search appearance tab, Country as chosen. Pages per kind: filter Search
  appearance and read the Pages tab's row count. Don't compare with the Enhancements or Shopping reports, which count
  items, not results shown. If one result can carry two kinds, adding the kinds counts some clicks twice (unconfirmed).
- **The eye:** `searchConsole.appearance`. Seen lines: `appearanceSees`, kept on custom dates too. Data:
  `appearanceEyeData`. Fixture test: "Rich results" in `searchConsolePeriods.test.ts`.

### SC21. Search Console → Click rate by position

- **Address:** `…/click-rate-by-position` · **Opened from:** the menu's Breakdowns → Click rate by position
- **Reads:** `searchConsoleChanges.ts:searchConsoleCurve` → `readCurve` (siteId, searchType, from, to, country) →
  `searchConsolePeriods` list `query` NOW and BEFORE (`keywordFiguresOf`), lists `mobileCurve` and `desktopCurve` NOW.
  Other dates or a country not kept: `searchConsoleLiveList` (query) and
  `searchConsoleBreakdowns.ts:searchConsoleLiveDeviceCurve` (two asks); the device asks also run when a kept period has
  no device lists.
- **Controls:** Dates, Country, Kind of result. Chart: Show (Positions 1 to 10, or 11 to 20). Table: search (matches the
  start of a position number), sorting, pager, Download all. No filters. No Compare with.
- **Automated tests:** `searchConsoleLookBreakdowns.test.tsx` ("Click rate by position"); `convex/searchConsoleChanges.test.ts`;
  `convex/utils/searchConsoleViews.test.ts` (`ctrCurve`); eye fixture test "Click rate by position". No test of
  `keepDeviceCurves`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month and Last 3 months. Pass from the keyword list; mobile and desktop not checked. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass from its own table; mobile and desktop are Hakken's own workings. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC21.1 | Box: Positions 1 to 3 | Clicks for every 100 impressions over keywords whose average position rounds to 1, 2 or 3; the change in points | Source: Search Console API, or a full Queries export · Report: Performance → Queries · Filters: Search type, Country · Dates: as chosen · Figure: Clicks ÷ Impressions × 100 over queries whose Position rounds to 1 to 3 | Fetched: F2 · Saved: `searchConsolePeriods` list `query` · Read: `readCurve` → `keywordFiguresOf` · Worked out: `utils/searchConsoleViews.ts:ctrCurve` (each keyword's positionSum ÷ impressions, rounded), then `CurveParts.tsx:groupRate` | SC21.5 added up |
| SC21.2 | Box: Positions 4 to 10 | As SC21.1 | As SC21.1 | As SC21.1 | SC21.5 |
| SC21.3 | Box: Positions 11 to 20 | As SC21.1 | As SC21.1 | As SC21.1 | SC21.5 |
| SC21.4 | Chart: Click-through rate at each position, on mobile and desktop | A pair of bars a position: Mobile (orange), Desktop (blue) | Source: Search Console API · Report: Performance → Queries · Filters: Device Mobile, then Desktop, Search type, Country · Dates: as chosen · Figure: as SC21.1 at each rounded position | Fetched: P5 (`keepDeviceCurves` → `deviceCurvesOf`, a week a request) or live · Saved: `searchConsolePeriods` lists `mobileCurve`, `desktopCurve` · Read: `readCurve` → `curveOfRows` · Worked out: `ctrCurve` a device, the weeks added up keyword by keyword; a position with no impressions drawn as 0 | SC21.5 Mobile and Desktop |
| SC21.5 | Table: Position, Keywords, Impressions, Clicks, Mobile, Desktop | Each position up to `consoleCurvePositions` (20), opens on 1 | As SC21.1 and SC21.4 · Figure: count of queries, Impressions, Clicks, each device's rate | As SC21.1 and SC21.4 | SC21.1 to SC21.3 |

- **Recompute:** each box equals Σ clicks ÷ Σ impressions × 100 over its table rows.
- **Links:** none. Rows and boxes open nothing.
- **States:** loading; preparing; "Google didn't answer. Try again in a minute."; "Nothing to show for these dates.";
  "Nothing to compare with {before}" with no dates before and on every live read. Discover and Google News keep no
  keywords, and the code reads them as still preparing.
- **Against the source:** no such report in Search Console. Export Queries through the API for the dates and Country,
  round each query's Position, group them and add up Clicks and Impressions. Hidden searches aren't in Queries. Device
  lists add up weekly answers, so they can differ a little from one ask. A live answer keeps only the top 25,000
  keywords by clicks, so on a big website the live rates lean high.
- **The eye:** `searchConsole.ctrCurve`. Own findings: `curveFindings`. Seen lines: `curveSees`. Data: `curveEyeData`.
  Fixture test: "Click rate by position" in `searchConsolePeriods.test.ts`.

### SC22. Search Console → Low click rate

- **Address:** `…/shown-but-not-clicked` · **Opened from:** the menu's Breakdowns → Low click rate
- **Reads:** `searchConsoleListPage` (dimension `page`, view `lowCtr`, `inCountry`, sort `gap`, filters, page) →
  `readList` → `searchConsolePeriods` list `countryPage` NOW and BEFORE. Another country, or Video or News:
  `searchConsoleLiveList`.
- **Controls:** Dates, Country, Kind of result. Chart: Count (Clicks or Pages). Table: search; Page type or
  Classification and Position (one-choice); pager; Download all. No Device. Filters never move the boxes or chart.
- **Automated tests:** `searchConsoleLowCtr.test.tsx`, `searchConsoleLookChanges.test.tsx` ("Low click rate");
  `convex/utils/searchConsoleViews.test.ts` (`lowCtrOf`, `applyView`); eye fixture test "Shown but not clicked".
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month, Last 3 months and Last 12 months. Pass. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last 3 months. Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC22.1 | Box: Shown a lot, clicked a little | Pages with fewer clicks than usual at their position; "Out of {count} pages Google showed" | Source: none, Hakken's own · Check: from Performance → Pages (Country, Search type, dates), fold "#" links into their page, round each page's Position; a position's usual rate = its pages' clicks ÷ impressions; list a page when clicks < round(impressions × that rate); work three pages by hand | Fetched: P2 · Saved: `searchConsolePeriods` list `countryPage` · Read: `searchConsoleListPage` → `readList` · Worked out: `withSectionsInPages` → `ctrCurve` over the same pages (`searchConsoleLists.ts:369`) → `applyView("lowCtr")` → `summarise` | none |
| SC22.2 | Box: Times Google showed them | Impressions of the pages listed | Source: Search Console website · Report: Performance → Pages · Filters: Country, Search type, Page each listed address · Dates: as chosen · Figure: Impressions, added up | As SC22.1 · Worked out: `summary.impressions` | none |
| SC22.3 | Box: Clicks they got | Clicks of the pages listed | As SC22.2 · Figure: Clicks | As SC22.1 · Worked out: `summary.clicks` | none |
| SC22.4 | Box: Clicks you'd usually get | The listed pages' usual clicks; "That's {count} more than they got" | Source: none, Hakken's own · Check: the rule in SC22.1 | As SC22.1 · Worked out: `summary.expected`, Σ round(impressions × usual rate) | none |
| SC22.5 | Chart: Clicks at each position in Google | A bar a position, 1 to 20: clicks they got above, usual clicks below; Count Pages shows pages with few clicks over all pages there | Source: none, Hakken's own · Check: as SC22.1, grouped by rounded position | As SC22.1 · Worked out: `utils/searchConsoleViews.ts:lowCtrOf` | none |
| SC22.6 | Table: Page, Impressions, Position, Clicks, Usually | Each listed page, opens on the most clicks short (`gap`, not a column) | Source: Search Console website · Report: Performance → Pages · Filters: Country, Search type · Dates: as chosen · Figure: Clicks, Impressions, Position, with "#" links added in | As SC22.1 · Worked out: expected = round(impressions × usual); gap = expected − clicks | SC8.6, SC9.1 (pages with no "#" links) |

- **Recompute:** SC22.3 equals the table's Clicks added up over every page; SC22.4 the Usually column.
- **Links:** a row opens SC9. The eye's links open SC9. The boxes open nothing.
- **States:** "…" while loading; "No page got fewer clicks than usual in these dates."; "Nothing in these dates.";
  no match; preparing; `LiveProblem`.
- **Against the source:** Performance → Pages, Country as chosen, Pacific days, fresh data. Export through the API on a
  big website. The usual rate comes from the pages, not from SC21's keywords, so the two rates differ. There is no
  floor on impressions, so a page shown 3 times with no click can be listed.
- **The eye:** `searchConsole.lowCtr`. Own findings: `own/searchConsoleLowCtr.ts:lowCtrFindings`. Seen lines:
  `lowCtrSees`. Data: `lowCtrEyeData` (only the table's current page of rows). Fixture test: "Shown but not clicked".

### SC23. Search Console → Keyword cannibalisation

- **Address:** `…/pages-competing` (`?keyword=` holds the keyword drawn; `-` means none) · **Opened from:** the menu's
  Breakdowns → Keyword cannibalisation
- **Reads:** `searchConsoleListPage` (dimension `query`, view `competing`, sort impressions, filters, page) →
  `keywordListOf` → `searchConsolePeriods` lists `query` NOW and BEFORE and `competing` NOW →
  `searchConsoleKeywordTable.ts:competingOf`. Other dates or a country not kept: `searchConsoleLiveList`, with no Swaps.
  Chart: `searchConsoleCannibalisation.ts:searchConsoleKeywordPagesByDay` (siteId, searchType, key, from, to, country),
  dimensions date and page, Query equals the keyword, every time a keyword is drawn.
- **Controls:** Dates, Country, Kind of result. Table: one tick at a time (kept in the address), search, Intent and
  Position (one-choice), pager, Download all. Chart: Pages (a tick list by address, opening on the pages that count),
  Show (Impressions or Position). The chart draws the table's first row until another is ticked.
- **Automated tests:** `searchConsoleCannibalisation.test.tsx`, `searchConsoleLookBreakdowns.test.tsx`;
  `convex/searchConsoleCannibalisation.test.ts`, `convex/searchConsoleKeywordTable.test.ts`,
  `convex/utils/searchConsoleViews.test.ts`; eye fixture test "Keyword cannibalisation".
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk, Last month and Last 3 months. Pass, after its chart note named the dates as the menu does. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)
- **Checked against the source:** 17 Dec 2026 on morehandles.co.uk, Last month: "handles" and "tubular latch". Pass. [results/2026-12-17-search-console-morehandles.md](results/2026-12-17-search-console-morehandles.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC23.1 | Box: Keywords two pages share | Keywords where two or more pages each got at least 1 in 10 impressions | Source: none, Hakken's own · Check: for three keywords, Performance → Queries → Query exactly the keyword → Pages tab (Country, dates); leave out the home page; list it when two or more pages each have at least a tenth of the others' impressions; brand searches never listed | Fetched: F3 · Saved: `searchConsolePeriods` list `competing` ("#" folded) · Read: `keywordListOf` · Worked out: `competingOf` with `utils/cannibalisationRule.ts:splitsKeyword` (`SPLIT_SHARE = 0.1`), brand rows out | Insights → Keyword cannibalisation (same rule; whether it reads the same list is unconfirmed) |
| SC23.2 | Box: Pages competing | Pages that split a listed keyword; "Out of {count} pages Google showed" | Source: none, Hakken's own · Check: the pages found in SC23.1, each once | Saved: `competing` parts' `shown` · Worked out: `pagesInvolved` | none |
| SC23.3 | Box: Times Google showed them | The listed keywords' own impressions | Source: Search Console website · Report: Performance → Queries · Filters: Country, Search type, Query each listed keyword · Dates: as chosen · Figure: Impressions, added up | Fetched: F2 · Saved: `searchConsolePeriods` list `query` · Worked out: `summary.impressions` (a search counted once, home page included) | none |
| SC23.4 | Box: Clicks they got | The listed keywords' clicks | As SC23.3 · Figure: Clicks | As SC23.3 · Worked out: `summary.clicks` | none |
| SC23.5 | Chart: Which page Google showed for {keyword} each day | A line a page, Impressions or Position each day; "That happened on # days…" | Source: Search Console API · Report: Performance · Filters: Query exactly the keyword, Country, Search type · Dates: as chosen · Figure: Impressions and Position by date and page | Fetched: `searchConsoleKeywordPagesByDay`, live · Saved: nothing · Worked out: `keywordPagesOf`: "#" folded, home page out, 1 in 10 or more; a day with none is 0 for impressions and no point for position; Swaps = days the top page differs from the last day's | none |
| SC23.6 | Table: Keyword, Pages, Swaps, Impressions, Clicks, Position | Each listed keyword, opens on Impressions | Impressions, Clicks, Position: as SC23.3. Pages and Swaps: Source: none, Hakken's own · Check: the Pages tab, and each day's top page by date | Fetched: F2, F3 · Saved: `searchConsolePeriods` lists `query`, `competing` (Swaps in `counts`, `searchConsoleKeptSums.ts:swapsOf`) · Read: `keywordListOf` · Worked out: `competingOf`; Swaps "–" for Last 3 months and longer, and for other dates | SC5.7, SC6 |

- **The chart:** position axis not turned over: a higher line is a lower place. No comparison. At most 400 days.
- **Recompute:** SC23.3 equals the table's Impressions added up over every page of it. The chart's Swaps sentence and
  the row's Swaps can differ: one is asked fresh, the other comes from saved daily pairs.
- **Links:** a keyword opens SC6; the tick draws the chart; the eye's links tick keywords on this screen. The chart's
  pages and the boxes open nothing.
- **States:** "Tick a keyword in the table…"; "Tick a page in the Pages menu…"; "Google didn't answer…"; "Google didn't
  show two of your pages for this keyword in these dates."; preparing; `noSearches`.
- **Against the source:** Performance, Query exactly the keyword, the Pages tab, Country and Pacific days. Queries count
  a search once however many pages showed, so SC23.3 is less than the Pages tab added up. The home page is out of the
  split only; its impressions stay in SC23.3.
- **The eye:** `searchConsole.competing`. Own findings: `own/searchConsoleCannibalisation.ts:cannibalisationFindings`.
  Seen lines: `competingSees`. Data: `competingEyeData`. Fixture test: "Keyword cannibalisation".

### SC24. Search Console → Connection

- **Address:** `…/connection` · **Opened from:** the menu's Settings → Connection; the Choosing panel's link. Google's
  sign-in comes back here.
- **Reads:** `convex/searchConsoleConnect.ts:searchConsoleStatus` (siteId), a query, and `searchConsoleLinesFrom` (siteId)
  for where the lines begin. Nothing asks Google on opening:
  the gate, the catch-up and the "no days yet" notice are all skipped here. Google is reached only by a button.
- **Controls** (admins only; anyone else sees "ask an admin" and disabled choices): Connect Search Console
  (`beginSearchConsoleConnect`); one choice a property with its permission, then Use this property
  (`chooseSearchConsoleProperty`) or Use another Google account; Disconnect Search Console (only when connected), with a
  yes or no (`disconnectSearchConsole`: status DISCONNECTED, the sign-in cleared, the figures kept); Connect again on
  the layout's banner. The Dates and Country menus show and change nothing. Never press any of these in a test.
- **Automated tests:** `searchConsole.test.tsx`; `convex/searchConsole.test.ts`, `convex/collectionKills.test.ts`,
  `convex/googleAnalyticsConnect.test.ts`.
- **Checked against the source:** 16 Dec 2026 on ronins.co.uk. Two faults, fixed the same day: it said the lists go back to 8 Jul 2026, and they begin on 17 Sep; and it said older dates are asked of Google, where custom dates are. [results/2026-12-16-search-console-ronins.md](results/2026-12-16-search-console-ronins.md) [results/2026-12-16-search-console-ronins-periods.md](results/2026-12-16-search-console-ronins-periods.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC24.1 | Status line | "Connected and working since {day}", or "Connected, but not updating" | Source: Search Console website · Report: Settings → Users and permissions · Filters: none · Dates: today · Figure: the account still listed, with its permission | Saved: `searchConsoleConnections.status`, `problem`, `connectedAt` · Read: `searchConsoleStatus` | SC1.2 |
| SC24.2 | Line: where the figures come from | "…from Google Search Console every morning…" | Source: none, Hakken's own · Check: the Search Console Collector's schedule on Admin → Schedules | none | none |
| SC24.3 | Last update | "today at {time}" or "on {when}", "with figures up to {day}"; or "Your first figures are on their way." | Source: Search Console website · Report: Performance · Figure: the newest day with data, which should be the same or a day ahead | Saved: `lastCollectedAt`, `newestDay` · Read: `searchConsoleStatus` | SC1.7 |
| SC24.4 | History | "Your totals go back to {daysFrom}. Each search and page is kept day by day back to {the day the lines begin}", or one day | Source: Search Console website · Report: Performance, Dates: Last 16 months · Figure: the first day with data. Check: the second day is where the lines begin, `dayLineOf` (17 Sep 2026 on ronins.co.uk on 16 Dec) | Saved: `daysFrom`; the day lines in `searchConsoleLists` · Read: `searchConsoleStatus`, `searchConsoleLinesFrom` · Worked out: `dayLineOf`. It read `oldestDay` until 16 Dec 2026, which never moves on: ronins.co.uk's said 8 Jul 2026 | none |
| SC24.5 | Account | "It's connected with {account}…", or "the same account as Google Analytics" | Source: Search Console website · Report: Settings → Users and permissions · Figure: the account | Saved: the connection's account; `analyticsBeside` · Read: `searchConsoleStatus` | Google Analytics → Connection |
| SC24.6 | Property | Domain {host} or address {property}, with the permission | Source: Search Console website · Report: the property picker and Settings → Users and permissions · Figure: the property's name and the permission | Saved: `property`, `permission` · Read: `searchConsoleStatus` | none |
| SC24.7 | Choose list | Each property the account can read, with its permission | Source: Search Console website · Report: the property picker · Figure: the properties listed | Fetched: `searchConsoleConnect.ts` after sign-in · Saved: `choices` · Read: `searchConsoleStatus` | none |
| SC24.8 | The last failed sign-in | Declined, missing permission, no property, unverified or failed | Source: none, Hakken's own · Check: the sign-in that failed | Saved: `attempt` · Read: `searchConsoleStatus` | none |

- **Links:** only the buttons.
- **States:** not set up on this deployment; not connected; a failed sign-in note; choosing a property; connected and
  working; connected with a problem (REVOKED, NO_ACCESS, UNREADABLE, NOT_CONFIGURED, GOOGLE_BUSY, NOT_OWNED); needs
  connecting again (banner, no Disconnect); disconnected ("The figures to {day} are still here…"); clearing.
- **Against the source:** in Search Console, check the property is the Domain or URL-prefix one named, and the
  account's permission under Settings → Users and permissions. "Figures up to" should be a day or so behind Google's
  newest day.
- **The eye:** none here, on purpose (Anthony, 31 October 2026).

## Forwards

Old addresses forward in `next.config.ts`, each kept for good:

| Old address | Lands on |
|---|---|
| `…/wins-and-losses?move=loss` | SC5 `…/keywords?sort=change&dir=asc` |
| `…/wins-and-losses` | SC5 `…/keywords?sort=change` |
| `…/almost-there` | SC15 `…/position-bands` |
| `…/missed-demand` | SC5 `…/keywords` |
| `…/types` | SC13 `…/demand-by-service` |
| `…/real-against-estimated` | SC8 `…/pages` |
