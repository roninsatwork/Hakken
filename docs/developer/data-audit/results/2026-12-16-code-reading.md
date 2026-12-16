# Faults seen while reading the code: 16 December 2026

- **What this is.** Seven helper agents wrote the sheets in this folder by reading the code, one section each. On the
  way they noted faults. This is their list, saved on Anthony's word ("Yes please", 16 December 2026).
- **What it isn't.** A test. Nothing here was checked on real data or in the app. Each fault is what the code appears
  to do, by its file and line. A test that confirms or rules one out says so in its own results file.
- **Who checked what.** Lines marked ✓ were read again by a second agent and confirmed in the code. The rest are one
  reader's notes.
- **Code:** commit f36115e3, plus work not yet committed on `dev`.
- **Rules** are named as AGENTS.md names them.
- This is a dated record. Don't change it: a later reading is a new file.

| Section | Faults | Sheet |
|---|---|---|
| Search Console | 23 | [search-console.md](../search-console.md) |
| Google Analytics | 25 | [google-analytics.md](../google-analytics.md) |
| Microsoft Clarity | 19 | [clarity.md](../clarity.md) |
| Visibility | 27 | [visibility.md](../visibility.md) |
| Visibility → Keyword research | 17 | [keyword-research.md](../keyword-research.md) |
| Generative Search | 28 | [generative-search.md](../generative-search.md) |
| Insights | 12 | [insights.md](../insights.md) |
| **All seven** | **151** | |

## Search Console

1. **No comparison offers the same dates last year.** `PerformanceParts.tsx:190-191` (the day chart) and `:333` (the
   squares), `TickedDays.tsx:184`, `DemandParts.tsx` (the squares). `sameDatesYearBefore` is never used in the section.
   Rule: a chart with a comparison always offers the same period last year.
2. **Impressions headed "Shown".** `SearchConsoleTables.tsx:519` and `:534` (`ShownHeading`), `IndexingParts.tsx:297`
   and `:424`, `demand-by-service/page.tsx:175`, `rich-results/page.tsx:168`, `click-rate-by-position/page.tsx:153`.
   Rule: Impressions, never Shown.
3. **The kind of result is a view switch.** `SearchConsoleNotices.tsx:214` draws `SiteViewSwitch`. On New and lost it
   can only lead to "Web only", though the page's own comment (`new-and-lost/page.tsx:52`) says it has none. Rule: no
   view switches.
4. **One-choice filters with "Any".** Frozen on the list: `SearchConsoleTables.tsx` (7), `new-and-lost` (2),
   `google-updates` (1). `demand-by-service/page.tsx:135` is one too but isn't frozen: the guard
   (`scripts/check-screen-kit.mjs:667`) misses it because it's written `? null : …`. Rule: filters are tick lists.
5. **Whole weeks and months counted outside the dates chosen, unsaid.** `searchConsolePeriods.ts:287`
   (`readChartFigures`) counts every week or month that touches the dates. It reaches Position bands, Volatility, the
   Brand chart and the eye's brand days (`[siteId]/page.tsx:41`). `BrandParts.tsx:99` sets an edge week's brand
   clicks against only the clicks inside the dates, which overstates the share. Rule: figures cover the same days.
6. **An Indexing reason's chart mixes countries and ignores the dates.** `searchConsoleIndexing.ts:364` and `:388`
   read every country's page lines, while the boxes read the home country. The Indexing chart, one reason's chart
   and its Days column ignore the Dates menu. The comment at `:369` is out of date.
7. **A hidden cut of 20,000 on Indexing.** `searchConsoleIndexing.ts:40,59`. Past it, whole reasons drop out in name
   order and the screen says nothing. Rule: say every limit.
8. **The countries screens can't be reached.** Nothing opens a keyword's or a page's countries screen
   (`record.showAllCountries` in `messages/en.json` is unused). They also draw two tables, and their eye has no
   findings (`SearchConsolePlacesScreen.tsx:113,119,129`). Rules: nothing hidden, one table a page, the eye is never
   empty.
9. **Ticked chart lines ask Google every time a screen opens.** `TickedDays.tsx:62-85`, `searchConsoleLists.ts:934`.
   The section keeps 90 days of lines and 16 months of tracked pages' days, and Tracked pages never reads them.
   Insights reads the kept days, so the two can disagree. The comment at `searchConsoleLists.ts:932` is out of date.
10. **Lines on screen that aren't true.** `keywords/page.tsx:64`: with a Device filter, the other devices' clicks are
    called hidden searches. `CannibalisationParts.tsx:33`: "home page … left out" sits under a figure that includes
    it. `screenEntries/searchConsole.ts:237`: says Low click rate's yardstick comes from Click rate by position; it
    has come from pages since 21 November. `utils/searchConsoleViews.ts:340`: "Shown a lot" has no floor on
    impressions. `CurveParts.tsx` reuses the "pairs" cut line for keyword asks. Rule: every line must be true.
11. **Advice on the screen.** `messages/en.json:16928` ("A better title in Google often fixes it.") and `:16971`.
    Rule: advice only through the eye.
12. **The Device filter narrows the table and bars but not the boxes or chart** on a keyword's and a page's screens
    (`SearchConsoleRecordScreen.tsx:87,107,189`).
13. **Things that open nothing.** No figure box in the section opens anything. Rows open nothing on Countries and
    devices, Rich results, Click rate by position and Google updates. An update's title and address aren't links. New
    pages and Lost pages are listed nowhere. Rules: nothing hidden, back up every stat.
14. **Rich results hides a failed read.** A failed ask to Google reads "Google showed none of your pages…" with no Try
    again. Its eye lines are kept on custom dates, unlike every other screen.
15. **Volatility's boxes show "…" for good when there's no score** (`volatility/page.tsx:32`). Its chart joins the line
    across days with no score (`connectNulls`).
16. **New and lost on custom dates shows Last 3 months' figures**, unsaid (`searchConsoleChanges.ts:268`).
17. **The updates cap keeps the oldest updates.** `searchConsoleChanges.ts:458` and `googleUpdates.ts:204` read in
    date order, so past the cap the newest drop.
18. **Bare 400-day caps on day charts.** `PerformanceParts.tsx:137`, `CannibalisationParts.tsx:80`, while custom dates
    allow 800. Rule: no hidden limits.
19. **Brand flags are fixed when a period is built.** `searchConsoleKeywordTable.ts:350,367,439` with
    `searchConsolePeriodTerms.ts:40`. Changed brand words only apply after a rebuild, so kept and live figures can
    differ.
20. **The header and labels.** The header's green "Updated" ignores a connection problem (`[siteId]/layout.tsx:105`).
    The Dates and Country menus show on Connection, where they change nothing. The list of websites never says its
    figures are one country's. Classifications' column is headed "Category".
21. **Code.** `LowCtrParts.tsx:33` has English zone names in code. `CurveParts.tsx:102`'s download drops positions
    seen on desktop only.
22. **Limits read by nothing.** `consoleTopCountries`, `consoleMissedKeywords`, `consoleSearchedALot`,
    `consoleBarelyShown`.
23. **Out-of-date comments.** `searchConsoleSync.ts` header ("added up from its pairs", "roll into their week"),
    `searchConsoleSettle.ts` ("60 days"), `searchConsolePeriods.ts:71`, `search-console/page.tsx:50` and
    `searchConsoleReads.ts:24,58,85` ("thirty days", "all countries"), `SearchConsoleCatchUp.tsx:32` ("ten minutes";
    the code says 2) and `docs/developer/search-console.md` (`DAYS_KEPT` 60).

## Google Analytics

1. **View switches.** `live/page.tsx:214`, `visits/page.tsx:58`, `channels/channel/page.tsx:142`,
   `_components/ChannelParts.tsx:170`, `campaigns/page.tsx:64`, `products/page.tsx:222`,
   `events/event/page.tsx:186-193`. Rule: no view switches.
2. **One-choice filters.** `AllPagesParts.tsx:87-99`, `all-pages/page.tsx:58-65`,
   `channels/channel/page.tsx:165,206,264`, `CampaignParts.tsx:57`, `products/page.tsx:226-233`,
   `services/page.tsx:147-154`, `ServiceParts.tsx:336`, `tracking-health/page.tsx:126,130`,
   `tracking-health/check/page.tsx:162`, `connection/page.tsx:392`. The guard (`scripts/check-screen-kit.mjs:664`)
   misses most of them. Rule: filters are tick lists.
3. **No comparison offers the same period last year.** `OverviewParts.tsx` (the day chart and squares),
   `FunnelParts.tsx:111,141`, `ConversionsMapWords.tsx:14`, `VisitsCharts.tsx:110,178`, `ChannelsParts.tsx:240,317`,
   `ChannelDayChart`, `CampaignParts.tsx:145`, `ProductsCharts.tsx:103-109`, `ServiceParts.tsx:199-203`,
   `all-pages/page/page.tsx:134`. Only a page's conversion chart has it. Rule: last year on every comparison.
4. **Dashed lines that aren't an earlier period.** `AllPagesParts.tsx:288` and
   `eyeData/googleAnalyticsServices.ts:217` (the whole website's line). Rule: a dashed line always means an earlier
   period.
5. **Two tables on one page sharing one search.** `connection/page.tsx:383,409` (keys at `:276-277`). Rule: one table
   a page.
6. **Things that look clickable and open nothing.** Visitor rows, source rows (a channel's and a page's), classification
   rows, campaign rows, category rows, every figure box, map rows and the route chart's boxes. Rule: nothing hidden.
7. **Two lines in a cell.** `AnalyticsCells.tsx:65,118,136`, `services/page.tsx:172,178`, `products/page.tsx:248-251`
   and Live's no-address cell. Tables over five columns are on the frozen list: pages, visitors, a channel's landing
   pages and classifications, campaigns on a shop and a page's Sources table. Rule: lean tables.
8. **Custom dates are lost on a link.** `useAnalytics.ts:131` (`usePageHref` writes over `from`) and
   `ConversionsCards.tsx:86`.
9. **Asks to Google outside the budget.** `prepareAnalyticsCustom` runs on Live and the settings screens
   (`[siteId]/layout.tsx`). The funnel ask (`googleAnalyticsLive.ts:askEventFunnel`) isn't counted, and a refusal
   sticks for 7 days. Live's realtime ask isn't counted and has no address filter. Rule: respect Google's quotas.
10. **Products.** Someone who can't edit can still try to save the steps (`products/page.tsx:80,89`;
    `useCanWriteHere` is always true there). Select all can pass `MOST_STEPS = 8`. A "LIVE" answer reads as empty,
    and the table spins for ever while preparing.
11. **Collecting states with no label.** `googleAnalyticsChannelReads.ts:380` (preparing).
    `googleAnalyticsChartReads.ts:209`: a live answer of false reads as "no campaigns". Live says "not connected" when
    last month's figures are missing.
12. **`TOO_MUCH_UNKNOWN` mixes two spans.**
13. **The hours card's "Visits" are every visit to the website**, not the conversion's (`ConversionsCards.tsx:230`).
14. **Three rules for "is it a shop".** `sellsOf` against `useIsShop`, and `isShop` against `connection.shop`.
15. **One measure has three headings:** Events, Conversions and "Conversions from visits".
16. **Conversion rate means two things.** Count ÷ visits on Conversions (`conversions/page.tsx:106`), times ÷ visits
    on an event's screen (`ConversionScreen.tsx:54`).
17. **Conversions' box adds up `counts` while its table shows `times`.**
18. **Group totals mix filtered and unfiltered figures** (`googleAnalyticsReads.ts:636-637`). There are also two
    "started" reads (`googleAnalyticsPageBoxes.ts:139-140`).
19. **A page missing from the onward list reads 100% Left** (`googleAnalyticsOnward.ts:50`). Services' dots round
    their per-100 figures in the hover (`ServiceParts.tsx:276-285`).
20. **Advice on the screen.** `useNoteAdvice` saves rule-written advice when a channel, Campaigns, Products or Visits
    is viewed. Rule: advice only through the eye.
21. **The eye.** Its entries for a channel's page, Campaigns, Services (`screenEntries/googleAnalytics.ts:135`) and a
    page (`:178-192`) describe their screens wrongly. An old `landingPage` entry is still at `:161`. The list of
    websites builds the eye's fields but draws no eye. Conversions and an event's screen have no fixture test on
    every period.
22. **Unused code.** `ConversionParts.tsx`. `analyticsConversions` still reads the flow and up to 11 saved funnels
    that nothing draws.
23. **Words.** Em dashes in `nothingCounted.body` (frozen) and `conversionFlow.legendConversions`. The visitor table's
    hovers ("People who saw the page", "the channel's visits") are wrong. A channel's Key events bar says "every
    device" (`channels/channel/page.tsx:282`). An event's chart title says "day by day" whatever the step.
24. **Back from an event always goes to Conversions**, even when it was opened from a tracking check.
25. **Out-of-date comments.** `googleAnalyticsAgentRun.ts:97` says 60 days are kept (`FIRST_DAYS` is 90). The
    tracking health comment says fourteen checks (`HEALTH_CHECKS` has 15).

## Microsoft Clarity

1. **Days with no error figures are drawn as 0.** `[siteId]/page.tsx:129,136` and `errors/page.tsx:110-111`. Rule:
    the Clarity guide (`docs/developer/microsoft-clarity.md:131`, "must not be rendered as measured zero").
2. **No comparison offers the same dates last year.** Overview's Compare with (`[siteId]/page.tsx:175`), Errors' bars
    and every box's line. Rule: last year on every comparison.
3. **Two dashed lines that aren't an earlier period.** The whole website's line (`_components/ClarityScrollDays.tsx:34`)
    and the busiest pages' average (`[siteId]/page.tsx:162`).
4. **Pages' Left fast and Errors headings sort by share while the columns show counts** (`convex/clarityScreens.ts:381-382`,
    `pages/page.tsx:172-173`), so the order doesn't follow the figures.
5. **A website that stops collecting shows old figures under today's names.** Periods are only rebuilt after a day is
   saved (`convex/clarity.ts:417, 479-506`). On a disconnected, switched-off or failing website, "Last month" keeps
   showing the month before its last collection, the list of websites' "Visits, last month" included.
6. **Connecting asks for 1 day, not 3, and overlaps the next morning's ask** (`convex/clarityAgentRun.ts:391-393`), so
   some hours are counted twice.
7. **A stalled collection is never shown.** `convex/clarityAgentRun.ts:414-419` saves a problem only for a refused
   token, and `convex/clarity.ts:412` clears it on each saved day. "Connected, but not updating" can't appear. Rule:
   don't hide blockers.
8. **Recordings' note isn't true.** "Every recording Clarity still keeps" (`messages/en.json:24322`), but the screen
   lists only Hakken's picks, up to 10 a morning. Rule: every line must be true.
9. **"Clarity was connected on {since}" is filled with the first day that had a visit** (`messages/en.json:24006`,
   `[siteId]/page.tsx:110`), normally the day before connecting.
10. **Custom dates show 0 and "0 days so far" while they're being built.** No Clarity screen reads `period.preparing`.
11. **Things that open nothing.** Overview's Visits and How far boxes, a page's and Errors' boxes, and Overview's
    Classification rows (`[siteId]/page.tsx:119-130,184`, `pages/page/page.tsx:97-102`, `errors/page.tsx:124-127`).
    Rule: nothing hidden.
12. **One-choice filters with an "every" choice.** `pages/page.tsx:127-134`, `errors/page.tsx:151-154`,
    `recordings/page.tsx:100-103`, frozen on the list. Recordings' filter also puts counts in its choices. Rules:
    filters are tick lists, never a count in a filter.
13. **Errors' bars pair days by position** (`errors/page.tsx:104-105`), so one missing day shifts every pair after it.
14. **Pages with no day held never asks for its list** (`pages/page.tsx:66`). It stays loading, and the eye says
    "Reading your pages…" for good.
15. **Heatmap links open Clarity's home page** until a recording has given Hakken the project's id
    (`_components/ClarityParts.tsx:106-109`).
16. **Possibly advice on the screen (unconfirmed).** Each screen hands the eye code-written "Do first" lines as it
    loads, such as "Move {page}'s main point … nearer the top" (`[siteId]/page.tsx:98-101`). Rule: advice only through
    the eye, whether AI writes it or code words it.
17. **Em dashes in the list's description** (`messages/en.json:23870`, frozen).
18. **`projectName` is never written** (`claritySchema.ts:50`), so Connection always names the address.
19. **The Clarity guide is out of date.** `docs/developer/microsoft-clarity.md:151-157` says Clarity figures aren't
    removed with a website, but `convex/clarity.ts:431` (`purgeHold`) now removes them.

## Visibility

1. ✓ **The list of websites counts lines, not websites.** `src/app/(dashboard)/app/sites/page.tsx:111`:
   `useSitePager(lines)` counts tracked rows and the "On their own" heading as websites. Rule: an exact total on every
   Visibility table.
2. ✓ **"Page rank" shows the link's rank, not the page's** (`backlinks/domains/domain/link/page.tsx:96`). Rule: every
   line must be true.
3. ✓ **People also look at links to `#`** for a business with no record (`local/page.tsx:174`). Rule: nothing hidden.
4. ✓ **Content gap's table scrolls sideways** (`competitors/gap/page.tsx:190`, `min-w-[1100px]`) and has one-choice
   filters. Both frozen on the lists. Rules: tables fit the page, filters are tick lists.
5. ✓ **Broken backlinks' chart has no last-year comparison** (`backlinks/broken/page.tsx`). Rule: last year on every
   comparison.
6. ✓ **A tracked list read round the company's hold.** `convex/siteAnswerShown.ts:93` reads `websiteKeywords` by hold
   directly, not through `holdLists.ts`. Rule: a company's tracked searches are read only through `holdLists.ts`.
7. ✓ **Top 3 falls back to the held list's bands on a list held in part** (`OverviewPanels.tsx:158`), against
   `latestBands`.
8. ✓ **Lines that aren't true.** `messages/en.json:12812` says a new tracked website is collected on the next
   collection day, but `seoFirstCollection.ts` buys it two minutes after it's added. `:12405` and `:12420` point to
   Search features and Full answers, which are gone. `:12571` points to All backlinks, which is gone.
9. ✓ **"Rivals" on Local's screens** (`messages/en.json:13577`, `:13594`). Rule: tracked websites, never rivals.
10. ✓ **View switches.** `ai/answers/answer/page.tsx:123`, and `ai/read/page/page.tsx:90` with counts in its labels.
    Rule: no view switches.
11. ✓ **The eye is still told the Show menu holds "the fixes written for it"**
    (`convex/utils/sees/screenEntries/visibility.ts:289`).
12. ✓ **Keywords' "Not in the latest check" view adds Last seen**, which takes the table past the name and five
    columns (`keywords/page.tsx:252`).
13. ✓ **A tracked website's cited pages are capped** (`convex/siteRivalCited.ts`: `MOST_ROWS = 25`,
    `QUESTIONS_READ = 60`, `PAGES_PER_QUESTION = 30`) while the footer reads as exact. Rule: exact totals.
14. **`COMPETITOR_KEYWORD_ROWS` no longer exists.** Since 10 December a tracked website keeps as many keywords as the
    website it's compared with (`companyDataLimits.ts:resolveSiteDataLimits`). A list bought before then stays at
    1,000 until its next monthly buy, so Content gap can show gaps that aren't real.
15. **12-month lines join across a month with no check.** `YearChart` never passes `breakGaps`.
16. **Two bars stacked in one cell** (`keywords/structure/page.tsx:208`).
17. **"The rest are not collected" past 2,500 rows that were bought** (`siteLinkLists.ts`).
18. **A referring domain shows at most 50 links** (`siteLinkRecords.ts`), unsaid.
19. **Climbed and Fell say "last month"** but are the newest check's statuses (`siteRivalMoves.ts:74`).
20. **Content gap has no eye entry, own findings or fixture test.**
21. **Local's keeping is written two ways.** `localSchema.ts:180` says 90 days; the keep rule says 400.
22. **Reviews' description says Google only**, but its rows include Trustpilot and Tripadvisor.
23. **The offices table grows a column for each office.** Rule: lean tables.
24. **Figure boxes open nothing** on two Local and Reviews screens and on Position bands' Further down. Rule: nothing
    hidden.
25. **Keywords' Dates menu changes nothing on the screen.**
26. **A test still treats Pages as following the dates** (`visibilityLinksKeywordsPeriods.test.ts`).
27. **The Dates menu shows where it does little.** On Position bands only the boxes follow it, and on New and lost only
    the checks table. With checks once a month, Last month usually says "No check before to compare".

## Visibility → Keyword research

1. **The keyword hover quotes the supplier's cents, not the company's credits.** `KeywordActions.tsx:62` with
   `keywordResearch.lookup.openTitle`. Every other screen states credits.
2. **"Not in the top 100" counts keywords never looked up** (`lists/[listId]/page.tsx:117`), such as those added from
   Ideas or a tracked website's page. Its detail "No page of yours ranks" isn't true for them.
3. **The eye is told about boxes the page doesn't show.** `listEye` (`eyeData/keywordResearch.ts:303-307`) gives
   `worthANewPage` and `improveYourPage`; the page shows "Not in the top 100" and "4th to 100th". `keywordEye`
   (`:211-243`) gives five figures a keyword's page doesn't show. Rule: the eye speaks only of what the screen shows.
4. **A list's keyword is a link only if its look-up is among the newest 500** (`lists/[listId]/page.tsx:110-111,163-167`).
   Otherwise it's plain text, and the comment claiming every list keyword came from a look-up isn't true. Rule:
   nothing hidden.
5. **Pages aren't named by their address.** Page columns use `ExternalUrlCell` with `pathOf`, not `PageLinkCell`:
   `[lookupId]/ideas/page.tsx:179`, `lists/[listId]/page.tsx:191`, `_components/AnswerParts.tsx:89`,
   `_components/WhereYouAre.tsx:58`, `[lookupId]/results/[position]/page.tsx:110`, `[lookupId]/ai/[engine]/page.tsx:129`.
   Rule: a page is named by its address, in blue.
6. **The menu's Tracked websites count is always the first website's**, whichever website is chosen
   (`_components/ResearchFrame.tsx:46-48`).
7. **A link to `#`** (`competitors/page.tsx:109`), though it can't be reached in practice.
8. **"Looked up on" shows the last press, not the day the figures were bought** (`[lookupId]/page.tsx:81`). No date in
   the section shows a year (`KeywordPills.tsx:10`, `[lookupId]/page.tsx:81,108,212`, `past/page.tsx:94`), so last
   year's figures read as this year's.
9. **A hover that isn't true.** `keywordResearch.list.positionHover` says "the last time each keyword was looked up".
   The position is the newest top 100 held from any company's buy. Rule: check copied lines are true.
10. **Lists' boxes add lists together** (`lists/page.tsx:43-46`), so a keyword on two lists counts twice.
11. **Intent filters behave differently.** Ideas (`[lookupId]/ideas/page.tsx:117`) always keeps ideas with no intent;
    Past lookups (`past/page.tsx:78-79`) hides them once any intent is unticked. A tracked website's page
    (`competitor/[rivalSiteId]/page.tsx:50`) filters by Hakken's own intents, not the supplier's four.
12. **Research lists' Website column doesn't sort** (`lists/page.tsx:100`). Rule: every Visibility table sorts by its
    headings.
13. **More than one table on a page.** What the AI says (a table plus Named most and Fan-out queries), Google's results
    (a table plus Where you are) and a platform's answer (two lists). Rule: one table a page. Built screens aren't
    changed unasked.
14. **No figure box in the section opens the list behind its number.** Rule: nothing hidden.
15. **Five pages give the eye no figures and have no screen entry:** Google's results, a result's page, the Ideas
    pages, What the AI says and a platform's answer. Rule: wire every page into Ask Hakken.
16. **`lookUpInCountry` buys, and nothing calls it** (`convex/keywordResearch.ts:253`).
17. **Em dashes in 10 client lines**, all frozen, such as `keywordResearch.lookUp.failed` and `results.openFailed`.

## Generative Search

1. **A view switch with counts in its labels** on one of your pages (`your-pages/page/page.tsx:111`, "Answers ·
   {count}"). Rules: no view switches, never a count in a switch.
2. **Share's lines aren't true.** `messages/en.json:15879`, `:15900` and `:15730` say "Of all the times an assistant
   named a business", but the share is out of the websites you watch only. Rule: every line must be true.
3. **Businesses and a business count Cards differently.** `convex/generativeSearch.ts:511` reads the newest answer;
   `convex/siteAiApps.ts:126` keeps the newest of 4 that has extras. The same business can show two figures. Rule:
   every figure matches the screen that shows it.
4. **"The questions each assistant is asked" counts paused questions**, which aren't asked (`messages/en.json:15374`).
5. **Mentions' "From each assistant's newest answer, on {day}" takes one day across every question**
   (`convex/generativeSearch.ts:162`), though other questions' newest answers can be older.
6. **Hand-written limits.** `your-pages/page.tsx:183` writes `count: 100` rather than reading
   `QUESTIONS_FOR_CITED_PAGES`, and `:36` declares its own `MOST_TICKED = 10` beside `MOST_TICKED_PAGES`. Rules: no
   hidden limits, reuse before you build.
7. **Fan-out's rows open Visibility's keyword page**, outside the section (`fan-out/page.tsx:212`, `:274`). With
   Visibility off it goes to the Dashboard, and Back lands on Visibility → Keywords (`siteRecordLinks.ts:238`). Rule:
   a click stays inside the section.
8. **Fan-out's eye talks of things the page doesn't show:** Google rank bands, intent and place
   (`screenEntries/generativeSearch.ts:84-91`, `own/generativeSearch.ts:144`).
9. **An eye link to a filter that doesn't exist** (`utils/sees/aiAnswers.ts:182`, `ai/searched?tracked=no`). Rule:
   nothing hidden.
10. **Fan-out promises a monthly Google check** (`trackHover`, `form.addDescription`), but tracked searches are only
    checked while Visibility is on (`convex/seoCollection.ts:615`).
11. **Fan-out's chart hint says each bar counts searches, but it counts topics** (`chart.hint`).
12. **Nothing fills Buyer questions any more.** Nothing writes `insightQuestionPanels`, so every website connected
    since the old Insights run has an empty Buyer questions page.
13. **Buyer questions' credits count questions that are also tracked**, though those are charged once
    (`buyer-questions/page.tsx:94`, `seoCollection.ts:553-554`).
14. **Tracked questions' credits count every active question**, but a check asks only the first `promptsPerSite`
    (`tracked/page.tsx:86`, `seoCollection.ts:481`).
15. **A hand-written length limit.** `ask/page.tsx:104` writes `maxLength={300}` beside `MAX_PROMPT_LENGTH`.
16. **Two names for one list.** The menu's "Tracked AI searches" holds questions; the eye calls it "Tracked questions"
    (`screenEntries/generativeSearch.ts:104`).
17. **Adding words already tracked returns quietly** (`convex/generativeAsk.ts:379-381`), so the page goes back as if
    it had saved.
18. **Brand radar's Show filter opens with one choice ticked** (`brand-radar/page.tsx:69`). Rule: every choice ticked
    to start.
19. **A Websites and Pages view switch** on Websites AI cites (`brand-radar/websites/page.tsx:105`).
20. **Brand radar offers a Dates menu its reads ignore** (`[siteId]/layout.tsx:180`).
21. **"Searched" hovers say Google**, but the figure is the supplier's AI search volume (`messages/en.json:16075`,
    `16218`, `16273`, `16315`, `16350`; `convex/brandRadar.ts:140`).
22. **"Every question is paused" also shows on Brand radar**, which reads none of those questions
    (`[siteId]/layout.tsx:204`).
23. **A question that cites your page without naming you says "It cited none of your pages"**
    (`brand-radar/question/page.tsx:67`, `:93`), and `{page}` is a whole web address (`siteRadarDetails.ts:238`).
24. **"{n} of them…" leaves your website out while {count} includes it** (`brand-radar/search/page.tsx:72`).
25. **Things that open nothing.** Brand radar's figure boxes open nothing or part of a list
    (`brand-radar/page.tsx:96` and others). On a search's page, result rows and website names aren't links
    (`search/page.tsx:130`).
26. **Another website's page shown as a bare path** (`brand-radar/website/page.tsx:135`). Rule: another website's page
    keeps its website.
27. **Box words that don't match their counts** (`convex/siteBrandRadar.ts:151`, `convex/siteAiOverviewGaps.ts:107`).
28. **Brand radar's guide is out of date**, `keepRules.ts:269` says "forever" while `MONTHS_KEPT = 36`, and no test
    covers `trackQuestion`, `radarOverview` or `radarSources`.

## Insights

1. **Cannibalisation's front shows Pages' words when there are no websites**
   (`insights/cannibalisation/page.tsx:15`, "…to see its pages here").
2. **A page's keywords open nothing** (`[siteId]/pages/page/page.tsx:305`). Rule: nothing hidden.
3. **A search on a map page has two boxes that open nothing**, and one rounds the place to a whole number though it's
   saved to one decimal place (`topical-maps/…/search/page.tsx:46-47`).
4. **A copied list.** `topical-maps/…/plan/page.tsx:42` writes `PACES = [2, 4, 6, 8]` again beside
   `convex/utils/topicalMapsFull.ts:524`. Rule: reuse before you build.
5. **An SEO report's Performance chart and Conversions map offer no last year**
   (`ReportTopParts.tsx:351`, `ReportConversions.tsx:63`). A report would have to save last year's figures when it
   runs.
6. **Your own page is written as website and path** (`detail/YourPageViews.tsx:208`). The page-address rule names an
   own page by its path alone. Borderline: the rule speaks of tables, lists and boxes.
7. **No website picker on Pages or Cannibalisation**, while Topics, Maps and Reports have one. Another website can only
   be reached by editing the address.
8. **A stray comment sits on top of another** (`convex/insightsPages.ts:50-51`).
9. **A comment says Search Console keeps 60 days of lines** (`convex/seoReportGatherSearch.ts:20`). It's 90 since
   16 December.
10. **The Cannibalisation plan says a keyword's address uses `q=`;** the code uses `keyword=`.
11. **A list only Insights reads.** No Search Console screen shows a page's months (`searchConsolePageMonths`), against
    "never add a list that only Insights reads", though AGENTS.md's 16 December entry names it as Search Console's own
    keeping. Needs Anthony's word.
12. **Pages → a page draws two tables** (cited answers and keywords). Rule: one table a page. Check whether Anthony
    approved it.

## Questions the code couldn't answer

Each sheet marks these "unconfirmed" where they apply. A test settles them on real data or in the source.

- **Search Console:** the nightly run's time (it's set in Admin → Schedules); whether one country's row on Countries
  and devices equals Keywords' clicks for that country; whether device rows add up exactly to the boxes; whether one
  result can carry two search appearances, so Rich results counts some clicks twice; whether settled long periods are
  ever rebuilt; whether `oldestDay` moves on as lines past 90 days are dropped; the Google updates feed's time zone.
- **Google Analytics:** the nightly run's time; when the flow and shared page lists are rebuilt; which realtime
  allowance Live uses; what a page's series gives on custom dates; whether one failed read takes down a whole screen.
- **Microsoft Clarity:** whether Clarity's own dashboard counts bots in Sessions; whether its frustration and error
  percentages are of every session; its filter names and time zone; whether recordings count against the 10 asks a
  day; whether it samples very large projects; how far back its own dashboard reaches.
- **Visibility:** which device the supplier's rankings use; whether Up, Down and Lost are Hakken's own comparison or
  the supplier's; when fan-out searches' first checks are bought.
- **Keyword research:** which supplier field fills Organic keywords; how deep `siteKeywordRanks` goes; whether the
  supplier's own dashboard keeps live answers.
- **Generative Search:** whether changing a business name rebuilds the day rows; what the supplier's AI search volume
  measures; whether its `total_count` counts answers that name you, cite you or either; whether Brand radar's Google
  covers AI Overviews alone or AI Mode too; where buyer questions' volume came from.
- **Insights:** whether the Pages list joins two forms of one address; how the monthly topic build is started.
