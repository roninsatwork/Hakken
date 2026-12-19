# Insights → Pages: build plan (15 December 2026)

Anthony, 15 December 2026, after the wireframe
(`docs/plans/assets/insights-tracked-pages/`, canvas "Insights, Pages wireframe"):
"i think lets make it every page - with the options on the table to auto filter by tracked", then "ok lets buidl it".
He set the size at about 14 days of work, from data Hakken already keeps: "we dont need to buy additional data this is
all from data we already have".

Status: **approved, building.** He said "Yes" to the three fixes and to comparing with the same time last year
(below), drawn on the canvas first (version 1797333950-08b7). Nothing in the app is built yet.

## Changed the same afternoon: no new lists (15 December 2026)

Anthony: "insights is supposed to read the current search console and google analytic data", "im not happy that you
inventing new lists growing the database size and bloating the app", then "i want all new lists created for these
pages gone now". Insights → Pages' events part was empty for every website. It read a list added that day, which no
website held, while Google Analytics' own page screen showed the page's figures.

- **Gone, with every change to the sections made for them**: each page's events by name (`pageEvent`), its events each
  day (`pageEvents`), each page's calendar months in Search Console (`searchConsolePageMonths`) and Google Analytics
  (`googleAnalyticsPageMonths`), and their fills. Search Console's page weeks are kept 26 weeks again, and Google
  Analytics' page weeks a year. None held a row on dev, so nothing kept was lost. The code is kept out of the repo.
- **Events became Conversions** in the box, the list's column and the chart's line, read from the list Google
  Analytics' All pages and page screens read (`page`): the events the company counts.
- **Google Analytics' part is its own page screen's Visitors each day chart** (`ConversionExplorerCard`), for the
  page's number on its list (Anthony: "i think we add this exact chart to replace the current google analytics
  section").
- **The same time last year is gone.** Neither section keeps a page's figures a year back by week or month, so there's
  nothing to set it against. On Last 12 months the period before is the year before.
- The sections below are the record of what was built first, and stand where this section doesn't change them.

## Last year back, for tracked pages (15 December 2026, later)

Anthony, after last year went with the lists: "i jver asked for it to be removed the same perois last year", "every
chart that has a comparison needs to have the same period last year", then, asked whether to keep 14 months of every
page's days: "it will be everypage but today its tracked pages only".

- **Compare with** on both charts, and the figure boxes with them: No comparison, the period before and the same dates
  last year, each named by its dates ("November 2025").
- **The same dates last year** (`sameDatesYearBefore`, `convex/utils/calendarPeriods.ts`): This week, Last week and
  Last 2 weeks go back 52 weeks, so the weekdays match. This month and Last month go to the same month, the same days
  while it's still going. Last 3 and 6 months go to the same dates. Last 12 months is set against the 12 months before.
- **Kept for the pages tracked in Search Console only, for now.** Every page comes later.
  - Google Analytics keeps a tracked page's days as days for 550 days, in the same page records its screens read
    (`googleAnalyticsPageSeries`, all four lists). Every other page keeps 92.
  - Search Console keeps a tracked page's days, every country's web results, on the page's own tracked record, as far
    back as Google keeps them: 16 months (`searchConsoleTrackedDays.ts`). Each night asks Google once more for each
    tracked page, its last few days: 100 asks at the default limit of tracked pages, 500 at most. A website with no
    tracked pages asks nothing more. Search Console allows 1,200 asks a minute for a website.
- **A figure is null when any of its days isn't kept**, never a part of the dates. A page that isn't tracked says last
  year is kept for tracked pages only.
- **Each website already connected needs a one-off catch-up from Google** for its tracked pages. It's built and waits
  for Anthony's go, with its cost counted first.
- Google keeps 16 months of Search Console, so Last 6 and 12 months have no Search Console last year. Google
  Analytics' Last 12 months is set against its 12 months before from the months it keeps for every page.
- Clarity keeps no page figures a year back, and Cited counts every time, so neither has last year.

## How far down people scroll, in the Clarity part (15 December 2026, later)

Anthony: "can we add page depth to the microsoft cliaty secotn too", then "as in how far the scroll down". Under
"Where visitors get stuck", a page's own page now shows Clarity's own chart of how far down the page is scrolled each
day, beside the whole website (`ClarityScrollDaysChart`, shared with Clarity → Pages → a page), read through Clarity's
own read (`clarityScreens.clarityPage`) for the page as Clarity names it (`clarityPage` on the page read). Nothing new
is kept. The chart has no Compare with, as on Clarity's screen.

## The scroll chart goes week by week (18 December 2026)

Anthony, of the line a day: "Empty lines are a bad thing - what can we do to make this visually better - is there a bar
chart or what else could happen". /ai-consultancy/ gets 0 to 3 Clarity visits a day, so the line had gaps on every day
without a visit, and a day with one visit swung from 4% (3 December) to 100% (6 December). Three ways were drawn
(https://claude.ai/artifact/B2rBii9oHdWLYDBd8kGDCU) and he picked the third: "WAY 3".

- **Built**: upright bars a week from Monday, orange for this page beside grey for the whole website, no key under them
  (the hover names each bar). A month a bar once the dates pass 186 days (`WEEKS_UP_TO_DAYS`).
- **Each week is weighted by its visits**: the page's by its own, the website's by the website's (`scrollLines`), so one
  visitor reading to the bottom doesn't make the week. The hover gives each one's visits beside how far down they read.
- **New in the read**: Clarity's page read (`clarityPage.byDay`) now gives the website's visits each day
  (`websiteVisits`), which it already worked out and left out. Nothing new is fetched or kept.
- **Shared**: `DaysChart` takes `upright` and `perColumn`, and `ChartExplorer`'s bars take `keyless`. The same chart is on
  Clarity → Pages → a page, which changes with it.
- The website's line was dashed, which means an earlier period; the bars are solid.

## What it is

- A new Insights menu item, **Pages**, under Topics Compared.
- **The list** (`/app/insights/<website>/pages`): every page of the website, one row each, with Clicks, Visits, Events,
  Scrolled and Cited. Above it, one day-by-day chart of the pages ticked in the table, added together.
  - Filters inside the table's box: Tracked (Tracked, Not tracked), Kind and Google (In Google, Not indexed).
  - It opens on Tracked alone, his word: "auto filter by tracked". Tracking still happens only in Search Console.
- **A page's own page** (`/app/insights/<website>/pages/page?key=<address>`), everything on one page:
  - A header with the page's kind, In Google and the day Google checked it.
  - One row of figure boxes: Clicks, Events, Scrolled on average, Cited by AI.
  - The same day-by-day chart as the list, for this page. The Show choices are Clicks, Impressions, Visits and Events.
    Compare with is No comparison, the period before or the same dates last year. No Volatility: "leave out volatility
    for a single page".
  - Google Analytics: each event on the page, by times or by people.
  - Microsoft Clarity: where visitors get stuck, against the whole website. The recordings chart came off on 15
    December 2026 (Anthony: "Remove recordings"). Beside where visitors get stuck it read as the same figures, and a
    click on Insights can't open a recording.
  - Generative Search: the tracked questions where an AI answer cited the page, by assistant.
  - Search Console: the page's keywords, the page's one table.
- A section switched off for the website leaves no box, part, chart line or column. Search Console is always shown.
- Insights reads only what each section saved. It asks Google, Clarity and the AI assistants for nothing.

## Where each figure comes from

| Figure | Saved in | Read with |
|---|---|---|
| Every page, its title and kind | `holdPages`, the `yourPages` list copy | `yourPagesList`, `readPageKinds` |
| Tracked | `searchConsoleTracked` (kind "page") | `trackedKeys` |
| In Google, and the day checked | `pageIndexChecks` | `by_hold_page` |
| Clicks and impressions for a period | `searchConsolePeriods`, list "page", every country | `readPeriod`, `foldPages` |
| Clicks and impressions day by day | `searchConsoleLists` page days (60 days), `searchConsolePageWeeks` | the kept-part readers |
| Visits for a period, and day by day | `googleAnalyticsPeriods` landing list, `googleAnalyticsPageSeries` | `readFor`, `eachSlotRow`, `readPageSeries` |
| Events by name on a page | `googleAnalyticsPeriods` `eventPage` list | see gap 1 |
| Scrolled, and where visitors get stuck | `clarityFigures` page parts and the website's | `periodPageLines`, `readPageRows` |
| Cited, by question and assistant | `siteCitedPages`, the company's own questions | `citedPagesOf`, `holdQuestions` |
| A page's keywords | `searchConsoleLists` pair days (60 days, main home country) | see gap 2 |
| Which sections are on | each connection's `switchedOff`, the company's menu features | `websiteSources.connectionOf`, `companyHasFeature` |

Addresses are matched with `normalisePage`, trying the trailing-slash twin for Clarity and Generative Search.

## Three gaps, approved on 15 December ("Yes")

1. **Events on a page.** Google Analytics sends every event on every page each night (`eventPage`), but Hakken keeps
   only each event's top 20 pages (`topPerPage`), and day by day only the events counted as conversions.
   Proposed: keep what Google already sends, every page and every event. No extra asks. About 1.5 days.
2. **A page's keywords.** Kept day by day for 60 days, main home country only. Proposed: the table covers the last 60
   days and says so. Keeping them longer would be heavy on big websites, about 3 more days.
3. **A year of clicks for one page.** Search Console keeps a page's clicks day by day for 60 days, then week by week to
   6 months (`PAGE_WEEKS_KEPT_DAYS`). Proposed: keep the weeks for 12 months. No extra asks. About half a day.

## The same time last year (approved on 15 December)

Anthony, talking to a seasonal client: "they want to know last month vs same time last year - so in this instance we
can look at November 2026 to November 2025 - can we add this in to this section", then "Yes".

- **Compare with** on both charts offers No comparison, the period before (October) and the same dates last year
  (November 2025). The last year's lines are dashed, as the period before's are.
- On a page, the figure boxes follow the same choice: "▲ 8% on November 2025", in points for Scrolled. With No
  comparison they say what the number means, as now. Cited has no comparison: it counts every time.
- Search Console and Google Analytics compare with last year. Microsoft Clarity and Generative Search can't until a
  year of them is kept: Clarity's export gives only the last few days, and the questions began in 2026. Their boxes
  say "Nothing to compare with yet".
- What it takes, nothing bought:
  - **Search Console** keeps a page's clicks week by week for 16 months, as far as Google keeps (his "16 months"),
    and is asked once for the weeks it doesn't hold yet. That ask uses Google's allowance and **waits for Anthony's go**.
  - **Google Analytics** keeps a page's weeks for 13 months, not 12, so last year can be drawn week by week.
- About 2.5 more days: about 18.5 in all.

**The same dates, not the weeks round them (15 December, later).** Built first, the figure boxes added up whole weeks a
year back. For Last month that was six weeks against 30 days, which isn't true. Now each figure is the very same days a
year before, or nothing. Anthony: "keep 16 months".

| Dates chosen | Set against | Read from |
|---|---|---|
| This week, This month | Nothing yet, as they aren't finished | Nothing. The boxes say "Nothing to compare with yet". The chart has no line for last year |
| Last week | The same week 52 weeks back: 8 to 14 December 2025 for 7 to 13 December 2026 | Each section's page weeks |
| Last 2 weeks | The two weeks 52 weeks back that hold its 14 days, Monday to Sunday | The same weeks as Last week |
| Last month | The same month a year back: November 2025 for November 2026 | Each section's page months, below |
| Last 3 months, Last 6 months | Nothing | See below |
| Last 12 months | The 12 months before, which are the same dates a year back | Google Analytics' list for the 12 months before. Search Console has none: they reach past Google's 16 months |

- A figure is null when any day of it isn't kept. It's never a part of the dates.
- `then.span` is the dates compared with: Search Console's, or Google Analytics' when Search Console has none.
- **Last 2 weeks** run back 14 days from the newest day. Most days they don't start on a Monday, and weeks are kept
  Monday to Sunday. So last year is the two whole weeks with the same weekdays, up to three days off the same dates,
  and the span says which.
- **Last 3 and 6 months** run back from the newest day: 15 September to 14 December, say. Nothing is kept for those
  days a year back. Months begin on the 1st and weeks on a Monday. So they show nothing to compare with. To give them a
  year, each section would keep one more list a night for each, at more of Google's allowance. That's Anthony's call.
- **Clarity and Cited** have no last year yet, as above.
- **The chart** stays week by week: the period's weeks and the same weeks 52 weeks back. Each line has the same number
  of points, and a week not kept is a gap. A month a point would draw three to six points for Last 3 and 6 months,
  and only one for Last month.

**A page's months**, kept for 16 months in both sections (`PAGE_MONTHS_KEPT`), beside the days and weeks. *Superseded
on 16 December 2026: Search Console's months are built and filled by the nightly for every website, with no go needed
(AGENTS.md, "Last year comes from what the sections keep"). Google Analytics' months below were never built: Insights
reads its page series instead (see "A page's months as bars" below).*

- **Search Console** (`searchConsolePageMonths`): each page's clicks, impressions and position, every country. Each
  night writes a month that has ended from the page days it already reads. The months before are asked once, one ask
  a month, when Anthony switches a website on (`startPageWeeksFill`, with the weeks). That **waits for his go**.
- **Google Analytics** (`googleAnalyticsPageMonths`): each page's visits and events. Each month is copied from the
  Last month lists the screens show it from, as soon as it's whole, and again each time Google settles it. So a month
  last year is the very figure the screens showed for it. It asks Google nothing. The months before are asked once by
  month (`fillPageHistory` with `monthsOnly`), which **waits for his go**. A new website's page fill begins it itself.
- Google Analytics' page days, weeks and months stay as they are: days for 92 days, weeks to 400 days, months to two
  years.

**Events day by day ("Add the ask", 15 December).** Google Analytics sends no page's events day by day, so the
chart's Events line and Events against November 2025 need one more small ask each night: each page's events each day
(`eventCount` by date and page), kept as a page series of its own (`pageEvents`), with a one-off ask for last year's
days that waits for Anthony's go. A page's events by name come from what Google already sends (`pageEvent`, the
`eventPage` answer read page first). About 1 more day: about 19.5 in all.

Wording that follows from what's kept: Cited counts every time since Hakken started asking, not only the dates chosen.
In Google shows only where Search Console's page checks run.

## How it's built

1. **The list's figures, worked out ahead.** After each night's collection, one row per page for each date choice,
   joined by address across the four sections, kept as a list copy (`siteListCopies`). The screen reads the copy,
   counts what matches, sorts the whole list and cuts out one page of rows, as Visibility's Top pages does.
2. **A page's figures**, read when the page opens, from that page's own saved rows only.
3. **The two screens and the menu item**, from the kit: `PageHeader` / `DetailHeader`, `FigureRow`, `DaysChart`,
   `BarsCard`, `AgainstBars` in a `ChartCard`, `DataTable` with `tickColumn`, `useTickedRows` and the server pager.
   English and Italian.
4. **The eye and Ask Hakken** on both screens: each page's own findings, tested on every date choice, every chart
   handing over its figures, the detail keyed by `?key=` so each page keeps its own saved answer.
5. **Tests and the full check.**

## What the screens read (the contract)

Every read is a `moduleQuery` with `module: MENU_FEATURES.insights` (or an action where it says so), for one of the
company's own websites only (`requireMySite`, refused for a tracked website), and only while it has Insights
(`insightsOn`). A page is named by its **key**: `normalisePage(address)` with a trailing slash taken off (but "/"
stays), so `/mobile-app-developers/` and `/mobile-app-developers` are one page. Dates are the Dates menu's periods
(`calendarPeriodValidator`), no custom dates.

**Which sections are on** (`sections`): `analytics`, `clarity`, `generative` and `indexChecks`, each true only when the
company has the section and the website's connection is on (`websiteSources.connectionOf`, `switchedOff`,
`companyHasFeature`). A section off gives null for its figures, and the screens leave its box, part, line and column out.

1. `insightsPages.pagesList` — the list. Args: `siteId`, `period`, `page`, `rows`, `search?`, `tracked?`
   (`("TRACKED" | "NOT")[]`), `kinds?` (`string[]`), `google?` (`("IN" | "OUT")[]`), `sort?`
   (`"page" | "clicks" | "visits" | "events" | "scrolled" | "cited"`), `direction?`. Every page of the website once
   (the `yourPages` copy, with any page that had clicks, visits or a Clarity visit added), searched by word starts,
   filtered, sorted over the whole list (most clicks first), cut into one page (`pageOfList`). Returns
   `listPageResult(row)` plus `sections`, `kinds` (the Kind filter's choices), `span` (`{ from, to }` of Search
   Console's period, or null) and `preparing`. A row: `key`, `address` (the full address), `title`, `kind` (the
   classification's name, or null), `tracked`, `indexed` (boolean, or null when not checked), `clicks`, `visits`,
   `events`, `scrolled` (a share 0 to 100 on average), `cited` (the tracked questions whose answers cited it in the
   dates, each once, since 16 December 2026).
2. `insightsPages.pagesDays` — the chart, for the pages ticked (at most `MOST_TICKED`) or one page. Args: `siteId`,
   `period`, `keys`, `against` (`"nothing" | "before" | "year"`). An action, since Search Console's days are read part by
   part (`forEachKeptPart`). Returns `points` and `against` (null with nothing chosen, or nothing kept):
   `[{ day, lastDay?, clicks, impressions, visits, events }]`, the pages added together; visits and events null when
   Google Analytics is off. A day while the period is inside the 60 days kept; a week (`lastDay` its Sunday) past them,
   and always for the same dates last year, both lines alike, with as many points on each. This week and This month
   have no last year: drawn by the day, `against` null.
3. `insightsPages.pageDetail` — one page. Args: `siteId`, `period`, `key`, `against`. Returns null for a page the
   website doesn't have, otherwise: `address`, `title`, `kind`, `indexed` and `checkedDay` (null when not checked);
   `figures` (`clicks`, `impressions`, `visits`, `conversions`, `scrolled`, `siteScrolled`, `cited`, the questions
   counted once; `engines` went on 16 December 2026); `then`
   (the same figures for the period before, null for nothing, a figure null where nothing is kept; `span` the dates
   compared with); `analyticsPage` (the page's number in Google Analytics' list of pages, for its own Visitors each day
   chart, or null); `stuck`
   (`[{ kind, share, siteShare }]`, Clarity's kinds as its stuck panel names them); `questions` (`[{ question, engines, times }]`, the company's questions whose answers cited
   the page).
4. `insightsPages.pageKeywords` — the page's one table. An action, since Search Console's keyword days are read part
   by part (`forEachKeptPart`, list "pair"). Args: `siteId`, `period`, `key`. Returns `span` (the period's days that are
   kept, inside the last 60, or null) and `rows` (`[{ keyword, clicks, impressions, position }]`, main home country,
   sent whole and paged on screen with `useSitePager`).


## Built the same afternoon: every time AI cited a page (15 December 2026)

Anthony, of the canvas's Citations board: "ok when that done please build that page". The questions chart on a page's
own page ("Questions where AI cited this page, by assistant") is gone. In its place is the table drawn on the Citations
and Page boards: "Every time AI cited this page", a row for each AI answer to the company's tracked questions that cited
the page in the dates picked. Its columns are Question, Assistant, Asked on and Position (Source since 16 December
2026). It has a search box and an
Assistants tick list, and sorts by every heading.

**Cut to each assistant's newest, 16 December 2026** (Anthony, of /ai-agency/'s 16 rows from 28 September to 2
December: "i don't think we need the full history here", then "latest each"). The table is now "AI answers that cited
this page": a row for each assistant's newest answer to each question that cited the page in the dates. /ai-agency/
over the last 3 months shows 4 rows (Google AI Mode and Claude on 2 December, Perplexity on 27 November, Gemini on 2
November). Every citing answer is still counted, in the line above the table and the Cited by AI box ("In 16 of 34
answers to 1 question"). The eye counts each assistant's rows, so its answers by assistant follow the table.

- **Read as Generative Search's own page screen reads it** (`generativePage`): the questions whose answers ever cited
  the page, from Generative Search's count of cited pages; each one's answers in the dates (`aiAnswers` by question and
  day); then each answer's sources (`citedSourcesOf`). Only the company's own questions are read. Nothing new is saved.
- **A row opens to the answer itself** ("this rows should be an accordion to show the results that was returned"), drawn
  by Generative Search's own part (`AnswerDetail`) from its own read (`generativeAnswer`). Every row starts closed. A
  page the answer linked to opens that page's own page in Insights (`pageHref` on `AnswerDetail`). An answer's words
  are kept 90 days, and an older row says so.
- **Cited by AI counts the same answers.** The box is the table's count for the dates, its logos the assistants in it.
  The list's Cited column still counts every time so far.
- **Two tables on one page.** Keywords and these answers. He asked for the table by name, over the one table a page rule.
- **Google Analytics' Compare with says "No comparison"**, not "Nothing", as Search Console and Google Analytics'
  Overview already say it. The drawing check refuses "Nothing", and the word shows on Google Analytics' page screen too.

## Checked chart by chart and menu by menu (15 December 2026)

Anthony: "audit the page, each chart and each drop down … I don't think the google analytics charts works". Each was
tried in his Chrome on Ronins' figures. Google Analytics' chart matched its own page screen line for line, on Last
month, Last 12 months and This week, and each of its menus worked. Fixed the same day:

- **One set of dates.** The Dates menu counted to today, the chart's key to Search Console's newest day and the chart's
  days to the newest day any section holds. On Last 2 weeks that was 2 to 15, 30 November to 13 and 1 to 14 December.
  Both screens now name the chart's own days and hand the menu that newest day (`span`, `newest`). Each box's figure
  is still its own section's for the period, as its screen reads it.
- **Compare with kept what was picked.** It blanked the page while it reloaded, which cleared the chart's Show ticks
  and Google Analytics' menus. The page now stays up until the new figures come.
- **Two tables, two addresses.** The answers table had the keywords' search, order and page number in the address, so
  sorting one sorted the other. It keeps its own (`answers.`).
- **An answer's link to another page** carries only the dates, Compare with and the way back.
- **No "From – impressions"** on a box when Search Console has no days for the dates yet.
- **No comma before "and"** in the chart's title ("Clicks, impressions and visits").

## Every limit

Put to Anthony with a real example before it's built.

| Limit | Value | Where | What it does |
|---|---|---|---|
| `MOST_TICKED` | 5 | `useTickedRows.ts` (already the app's) | The most pages the list's chart adds up at once |
| `SITE_PAGE_MAX` | 100 | `siteAccess.ts` (already the app's) | The most rows on one page of the table: 25, 50, 75 or 100 |
| `DAYS_KEPT` | 90 (60 until 16 December 2026) | `searchConsolePacks.ts` (already the app's) | How far back a page's keywords and day-by-day clicks go |
| `QUESTIONS_FOR_CITED_PAGES` | 100 | `siteFigures.ts` (already the app's) | The company's questions read for citations |
| `CITED_PAGES_PER_QUESTION` | 200 | `siteFigures.ts` (already the app's) | A question's cited pages read to find a page's questions |
| `MOST_TICKED` (server) | 5 | `insightsPages.ts` | The same five, refused past it by the chart's read (`pagesDays`) |
| `PAGE_KEYWORDS_MOST` | 8,000 | `insightsPages.ts` | A page's searches sent at most, inside the 8,192 an answer holds to a list; the fewest clicks are left off and the answer says so (`cut`) |
| `INDEX_CHECKS_READ` | 10,000 | `insightsPagesRead.ts` | Page checks read for the list's In Google column; a page past them shows as not checked |
| `ADDRESS_RECORDS_READ` | 400 | `insightsPagesRead.ts` | Records of the website's page list read to find one page's numbers (250 addresses each, so 100,000 addresses) |
| `ANSWERS_A_PAIR` | 60 | `generativePages.ts` (already the app's) | A question's newest answers from one assistant read in the page's dates, for the AI answers table. Generative Search's own page screen reads the same 60. A question is answered about once a week, so 60 covers a year |
| `SOURCES_READ`, `MAX_TEXT_SOURCES` | shared limit, 40 | `siteAnswers.ts` (already the app's) | An answer's sources read to find where the page came. A page cited past the 40th source isn't counted, as on Generative Search's own screens |

Search Console and Google Analytics were strengthened on 15 December 2026 to keep a tracked page's days a year back,
for "the same dates last year". Their limits, listed here because Insights reads what they keep:

| Limit | Value | Where | What it does |
|---|---|---|---|
| `TRACKED_PAGES_READ` | 1,000 | `searchConsoleTrackedDays.ts` | Tracked pages read for a website. The highest choice on a company's Limits page is 500, so every one is read |
| `PAGES_PER_WRITE` | 50 | `searchConsoleTrackedDays.ts` | Tracked pages' days saved in one write. 16 months of one page is about 490 days |
| `CATCH_UP_ASKS_AT_ONCE` | 2 | `searchConsoleTrackedDays.ts` | The catch-up's asks to Google at once, as the page refetch's |
| `CATCH_UP_BUDGET_MS` | 5 minutes | `searchConsoleTrackedDays.ts` | The catch-up starts no new ask after this. Started again, it asks only for the pages still missing days |
| `TRACKED_PAGE_DAYS_KEPT` | 550 | `utils/analyticsHistory.ts` | Days a tracked page keeps as days in Google Analytics once the catch-up filled it: six months and a year back, with a leap day |
| `MOST_RECORD_ROWS` | 8,000 | `googleAnalyticsPageSeries.ts` | Points a page's record holds. Past it the page's days roll into weeks and months, as any page's |
| `TRACKED_GROUPS_PER_WRITE` | 5 | `googleAnalyticsTrackedDays.ts` | A page's number groups the catch-up saves in one write |
| `TRACKED_SPANS_ASKED` | 2 | `googleAnalyticsPageSeries.ts` | Asks the catch-up makes of each list for a tracked page: its older months by the month, then its newer days by the day (`trackedCatchUpSpans`) |
| `MOST_DEVICES_READ` | 50 | `googleAnalyticsPageSeries.ts` | Records of one page's number in one list read at most, a record a device and home country |
| `CITATIONS_READ` | 2,000 | `siteRankings.ts` (already the app's) | A page's citations under one question and assistant read when recounting it. The days a row keeps come from these, so a row keeps at most 2,000 days: five years of daily answers |
| `CITED_DAYS_PAGE` | 200 | `siteBackfill.ts` | Rows the catch-up reads a step. Each row without its days is one small recount job |
| `BACK_MOST` | 1,800 characters | `pagesHrefs.ts` | The longest list address a page's link carries as its way back, as the Sites screens' links do. A longer one goes back to the list as it opens |
| `LEAST` | clicks 10, impressions 500, visits 10, conversions 2, questions AI cited it for 1 | `own/insightsPages.ts` | The least a figure must reach, now or before, before the eye says how it moved. /ai-agency/ last week: clicks 7 from 16 is said, visits 6 from 4 isn't, questions 0 from 1 is. A question stands for every answer to it, so one is enough (16 December 2026; it was 2 AI answers) |
| `PAGE_MOVE_LEAST` | 5% | `own/insightsPages.ts` | The least a figure must move before the eye says it moved. Impressions last week, 5,489 from 5,728 (4%), held |
| `SIZE_FULL` | 3 times its least | `own/insightsPages.ts` | How big a figure must be before its move ranks in full: 1 question falling to none ranks as a third of a full move |
| `CLARITY_VISITS_LEAST` | 20 | `own/insightsPages.ts` | Clarity's visits to the page before its scroll and where people got stuck are set beside the whole website's. This week's 3 aren't |
| `SCROLL_GAP_LEAST` | 3 points | `own/insightsPages.ts` | How far the page's scroll must be from the website's to be said. Last week 23.4% against 35.7% is said, November's 38.6% against 37% isn't |
| `STUCK_GAP_LEAST` | 1 point | `own/insightsPages.ts` | How much more of the page's visits must get stuck than the website's to be said |
| `STUCK_VISITS_LEAST` | 2 visits | `own/insightsPages.ts` | The page's visits that got stuck before it's said: 1 of 25 visits going straight back isn't a story |
| `KEYWORD_CLICKS_LEAST` | 5 clicks | `own/insightsPages.ts` | Clicks the page's searches must bring before the one bringing most is named |
| `KEYWORD_SHARE_LEAST` | 20% | `own/insightsPages.ts` | The share of those clicks one search must bring to be named. "ai agency" brought 25 of November's 60 |
| `SHOWN_LEAST` | 100 times | `own/insightsPages.ts` | Times a search in places 4 to 20 must be shown before it's named as clicked little |
| `SHORT_LEAST` | 3 clicks | `own/insightsPages.ts` | Clicks such a search must be short of what the page's share clicked would give it |
| `RATE_UNDER` | 60% | `own/insightsPages.ts` | How far under the page's share clicked such a search must sit: 0% beside 0.1% is no gap |
| `CITED_LEAST` | 3 answers | `own/insightsPages.ts` | AI answers citing the page before the assistant citing it most is named |
| `MOST_CLICKED_KEYWORDS` | 15 | `pageEye.ts` | Searches handed to the eye with the most clicks, as the table opens |
| `MOST_SHOWN_KEYWORDS` | 10 | `pageEye.ts` | Searches shown most of the rest, handed beside them, so one shown often and clicked little is in the eye's view. Every search's totals go too |

What it costs Google's allowance: Insights → Pages asks Google for nothing. Search Console now asks once a night for
each tracked page, for its newest days (`keepTrackedDays`); a website tracking no page asks nothing more. Google
Analytics asks nothing more each night. Both catch-ups, a year back for every tracked page, are built and never run:
each waits for Anthony's go, with its plan read first (`trackedDaysCatchUpPlan`, `trackedDaysPlan`).

## Cited kept by day (15 December 2026, evening)

Anthony: "keep by day". The list's Cited column counted every answer ever, so /ai-agency/ showed 16 on the list and 6
on its own page for November. Generative Search now keeps the day of each answer that cited a page, one an answer,
on the row it already kept (`siteCitedPages.days`, filled by `recountCitedPage`). The list counts the answers in the
chosen dates from those days (`citedBetween` in `siteFigures.ts`); an answer citing two forms of one address counts
once. Generative Search's own count, every link ever, is left as it was. The 815 rows saved before were given their
days the same evening from the answers already saved (`fillCitedDays` in `siteBackfill.ts`): nothing was bought or
asked of anyone. /ai-agency/ now shows 6 on both for November, and 16 on both for the last 12 months.

Its limits, and the eye's, are in Every limit above.

One known difference: the page's own table reads an answer's first 40 sources (`MAX_TEXT_SOURCES`), and the days count
every source. A page cited as an answer's 41st source or later counts on the list and not on the page. No answer
seen so far has had that many.

## Audited the same evening (15 December 2026)

Anthony: "Can you audit the page please". Checked in his Chrome on every period, each compare choice, against
Search Console's Pages, Google Analytics' All pages and Landing pages, and Microsoft Clarity's Pages for the same dates.
For November /ai-agency/ shows 60 clicks from 17,398 impressions, 35 visits, 0 conversions, 39% scrolled and 6
citations, each its section's own figure. Fixed:

- **Cited by AI had no comparison** while every other box had one. It now sets the answers in the dates against the
  dates compared with, counted the same way, and says there's nothing to compare when the questions that cite the page
  weren't asked then (`citedThen`). November against October reads "▲ 50% on October".
- **Search Console's newest day was a day or two behind the page's**, so a tracked page's days were read to a day
  not kept yet and came back empty: the Clicks box had nothing to compare with last year, and the chart fell back to
  the 60 days kept. Both now read up to Search Console's newest day, last year cut by as many days (`searchUpTo`).
- **Last year's Conversions box shared a week or month out by its days** where one reached past the dates, which is a
  guess and breaks "never a part of the dates". It now counts only when the weeks and months kept cover every day of
  the dates, each wholly inside them, else says there's nothing to compare with (a week a year back, inside a month
  kept whole, had counted 0). Last 12 months uses Google Analytics' own list for the 12 months before, as its screens
  compare: /ai-agency/ reads "▲ 26%". Last 3 months now has nothing to compare with, where it showed "▼ 78%".
- **While the next figures loaded, the boxes kept the last ones under the new choice's words**: the period before's
  figures read "on November 2025". They now keep naming their own dates until the new ones are in.
- **Search Console switched off** left a Clicks box with "–" and the chart's clicks lines and words. All three go.
- **A failed keywords read** said "Search Console hasn't sent its figures" beside "This didn't load". It says only the
  second.
- **Google Analytics' chart said there was nothing from November 2025** while the Conversions box above it compared with
  November 2025. What's saved from Google Analytics for those dates is monthly totals, so the box can compare and the
  chart can't draw them by the day. The chart now says that (`yearMissing: "coarse"`), as the page's own chart does.

## The eye and Ask Hakken on a page's page (15 December 2026, night)

Anthony: "it needs an eye for Ask Hakken to work, can you wire that in please". The page now hands the eye its own
figures (`pageEye.ts`): its four boxes set against the dates compared with, Clarity's scroll and where people get
stuck beside the whole website, the assistants citing it and its searches. With no comparison chosen the page reads
the period before anyway, which its boxes don't show, so the eye always has dates to set the figures against.

Code finds what matters first (`own/insightsPages.ts`): how clicks, impressions, visits, conversions and AI answers
moved, the search bringing most clicks, a search shown often and clicked little, the assistant citing it most, the
page's scroll beside the website's and where people get stuck more than elsewhere. Its limits are in Every limit.
The Page decisions specialist writes the words when the eye is opened (`screenEntries/insights.ts`), and every link
it may give opens a part of this page or Pages: a click stays inside Insights.

Tested on Ronins' /ai-agency/ as dev held it that night, on every period the Dates menu offers
(`roninsInsightsPage.json`, `insightsPageFindingsPeriods.test.ts`). Every period finds its headline and four things or
more, except This week, which held one day and one visit and finds nothing. Opening the eye writes the words, which
costs credits, so it waits for Anthony's go before its first real press.

## Dimmed while loading, tried on this page (15 December 2026, night)

Anthony, of "no dim-while-loading pattern exists": "I like this idea can we try it on this page please to see what
it's like ahead of a possible rollout". While a change of dates or Compare with loads, the page keeps the last
figures up, dimmed, under the words they were drawn with: the four boxes, the chart, Clarity's view of where people
get stuck and the AI answers (`Updating.tsx`; the chart with `dimWhileLoading`). It dims only after a moment, so a
quick answer doesn't flicker. On dev a change of Compare with dimmed them for about 0.4 seconds. Nowhere else uses it
yet.

## The first real press (15 December 2026, night)

Anthony said yes to one press on Ronins' /ai-agency/ for November. It cost $0.052 of AI (the model set for the eye, 4,031
tokens in and 2,381 out) and 8 credits, and took 31 seconds. Its four lines were each checked against the saved figures and are
true: shown 17,398 times from 14,866 in October, clicks 60 from 65, visits that started on the page 35 from 31, and AI
answers citing it 6 from 4. Jev left off a fifth line saying nobody converted on the page, as a guess. Its three steps
each link to a part of this page.

Two faults found. The run in Admin read "The eye on  for ronins.co.uk", with the page left out, on every eye whose page
gives no words of its own: fixed in `seesAsk.ts`, and held in `seesAsk.test.ts`. And Jev's check on a step reads only
the step: "place your main call to action higher up" stood, though people scroll further down this page (39%) than
the website (37%). A step on a page's own eye always names the page, so the check that it names where can't catch it.
Reading the page's figures with each step is the fix, in the shared checker, and waits for Anthony's word.

Anthony said "Yes, change it". Jev now reads each step with every figure the page handed over, code's findings first,
for every page's eye (`figuresForJudge`, `seesJudge.ts`, the `sees.generic-step` question). It was also cut to the
first 60 figures, so on this page it had never seen the scroll or stuck figures. Asked again on the saved press with
all 138, it sent "place your main call to action higher up" back, fairly sure, and kept the other two steps. The
eight checks cost $0.0014, on a run of their own; nothing was written again.

## Cited by AI counts questions (16 December 2026)

Anthony, of /ai-agency/'s "Cited by AI 6" for November: "this 6 is misleading if we are counting the same query of
different dates", then "we need to fix this so it's meaningful against searches". The 6 was six answers to one
question, asked on 2 and 27 November, which four AI assistants answered ten times between them. He said
"Yes" to three changes:

- **The box counts each question once.** /ai-agency/ in November shows 1, with "In 6 of 10 answers to 1 question" under it
  while nothing is compared (he said yes to "In 6 of 10 answers"; two fresh readers found it didn't say the 1 is
  questions). Set against other dates it counts their questions the same way (`citedThen`).
- **The list's Cited column counts questions too**, from the days kept (`citedBetween` now gives each page its answers
  and its questions). /ai-agency/ shows 1 on both.
- **The table's Position heading reads Source.** It was the page's place in the answer's list of sources, never a
  Google position: Perplexity listed /venture-studio/ 7th of 10 sources on 27 November and its words never used it.

The eye names the box's figure as the questions AI cited the page for (`citedQuestions`), and its least is 1 question
(it was 2 answers), in Every limit. The assistants under the box went, since the line under it now says the answers;
the table's Assistants filter still names them.

## Last year as monthly totals, from what the sections keep (16 December 2026)

Anthony, of the Visits each day chart on /ai-agency/ with Compare with November 2025 drawing no dashed line: "we
ingest data from google analytics and search console going back 16 months or 24 months then we ingest new stuff each
night", "this is for every website", "we dont need to compute anything new for the insights pages we should have it
in the nightly fetches", then "we can summarise monthly totals this november vs last november just not day by day".
Now a rule in AGENTS.md (Insights).

- **The catch-ups for tracked pages are not to be run.** Both (`catchUpTrackedDays` in Search Console and Google
  Analytics) were the wrong way round it: by hand, and for tracked pages only. The nightly ask for each tracked page's
  newest days (`keepTrackedDays`) still runs; whether it stays is part of the Search Console change below.
- **A year back is a month's total.** November 2026 is set against November 2025 as two totals, beside the chart, not
  as a dashed line on a day-by-day chart. How it sits on the page is to be drawn and agreed. The chart's Compare with
  keeps last year until Anthony says otherwise.
- **Google Analytics already keeps it**: a page's months for two years. /ai-agency/ in November 2025: 41 visits and 2
  conversions.
- **Search Console keeps them since the same day** (`searchConsolePageMonths`; keep-less-history-plan.md, "Part 3
  reversed in part"). Insights doesn't read them yet: how a month and its month a year back sit on the page is his to
  agree. Before then, Search Console kept a page 60 days and 26 weeks, and nothing older
  (`keep-less-history-plan.md`, part 3). /ai-agency/ holds nothing for November 2025. Two changes, agreed the same day:
  days kept 90 again ("lets make this 90 days as a rule please"), and a page's months for 16 months, filled on
  connecting and kept each night for every website, with nobody starting anything by hand.

## A page's months as bars (16 December 2026)

Anthony, on the canvas "Insights → Pages → one page, a month against last year" (board Way 3): "13 bars", then "can
this go back further 16 months", "lets move this straight under the hero boxes", "we should remove the compare figures
off these charts i think if we are doing the vertical bar charts thing", then "this is good lets build this". Built the
same day on dev. The drawing's source is in `docs/plans/assets/insights-page-month-against-last-year/`.

- **16 bars under the four boxes**, one a month, the last whole month and the 15 before (`PageMonthsChart`). On 16
  December 2026 that's August 2025 to November 2026. The last whole month and the same month a year back are in the
  figure's colour and the rest are grey. Show picks clicks, impressions, visits or conversions, from the sections
  switched on. Every bar has a hover, and the chart downloads.
- **Always the last whole month**, whatever the Dates menu says, as the canvas's note said and he approved.
- **Then the month still going, since 18 December 2026** (Anthony, of /ai-consultancy/ on This month with the bars
  ending at November: "if the date range shows this month then surely we need show this month", then "Add December").
  A 17th bar after the whole months, drawn lighter, its hover "1 to 17 December 2026". Its figures are the page's
  boxes on This month (`soFar`, read through `pageDetail`), so the bar and the boxes agree: on dev, /ai-consultancy/'s
  December so far is 6 clicks, 23,147 impressions, 5 visits and 2 conversions. It's never in colour and never set
  against last December, as half a month beside a whole one would mislead. The hint's dates run to its last day
  ("August 2025 to 17 December 2026"). The eye still reads the whole months only.
- **Read from what the sections keep each night, for every page** (`pageMonths` in `insightsPageMonths.ts`): clicks
  and impressions from Search Console's months (`searchConsolePageMonths`), the main home country's as the Clicks box
  (every country's until 16 December, when the bars read 99 clicks beside a box of 60: Anthony, "Fix them"), and visits and conversions
  from Google Analytics' page series, laid onto months as its own page chart lays them. Insights asks Google nothing.
  Google Analytics keeps each page's months whole since 16 December (`wholeMonthsDue`): a week rolls into the month it
  starts in, so its November 2025 had been 3 to 30 November. The nightly asks each month again as a calendar month once
  its last week has rolled in (4 asks of Google), and a website filled before then is caught up by hand on Anthony's go
  (`catchUpWholeMonths`, 4 asks a month; ronins.co.uk's August to November 2025 on 16 December, 16 asks).
  /ai-agency/ on dev: November 2026 had 35 visits and 0 conversions, against 41 and 2 in November 2025, the same as
  its boxes say for Last month.
- **The hint says only the months and which two bars are in colour** ("August 2025 to November 2026. The bars in colour are November 2026 and November 2025."), as Search Console's Performance chart says its dates. Each bar's figure is its hover. Anthony, 16 December, of a hint that read the figures out: "this ... text is not what we do".
- **A month with no Search Console figure says why, in its hover**: Google doesn't hold all of it (August 2025), Google's figures
  haven't settled yet (the last whole month, for about a week after it ends, `MONTH_SETTLE_DAYS`), Search Console needs
  connecting again, or Search Console hasn't brought it in yet and will overnight. On 16 December dev held none of a
  page's months: the nightly build fills them. Until a website's clicks are in, the chart opens on visits.
- **Google Analytics' last whole month is drawn only once it's whole**: if its nightly hasn't reached the month's last
  day, the month has no visits bar and the chart says its figures aren't all in yet. The website's newest day is the
  newest of every section's, so without this a missed night would draw part of a month as the whole.
- **Compare with came off both day charts on this page**: its own "Clicks and visits each day" and Google Analytics'
  "Visitors each day". Google Analytics' own page screen and the Pages list's chart keep theirs. The four boxes say what
  each number means, as with No comparison before.
- **The eye reads the months** (`pageEye.ts`): the last whole month and the same month a year back, and every month's
  four figures. It says a move as "Visits fell to 35 in November 2026 from 41 in November 2025." It still sets the
  boxes' figures against the period before.

### Every limit

| Limit | Value | Where | What it does |
|---|---|---|---|
| `PAGE_MONTHS_SHOWN` | 16 | `insightsPageMonths.ts` | Months drawn, as far back as Search Console keeps a page's months (`PAGE_MONTHS_KEPT`). On 16 December: August 2025 to November 2026 |
| `YEAR_MONTHS` | 12 | `insightsPageMonths.ts` | Months between the last whole month and the month drawn beside it in colour: November 2026 and November 2025 |
| `MONTH_SETTLE_DAYS` | 4 | `searchConsolePageMonths.ts` (new, 16 December) | Days past a month's end before Search Console asks Google for it. Until then its bar has no clicks and the chart says why |
| `PAGE_MONTHS_KEPT` | 16 | `searchConsolePageMonths.ts` (new, 16 December) | Months of a page's clicks, impressions and position Search Console keeps, as far back as Google holds |
| `PAGE_MONTHS_PACE_MS` | 1,000 | `searchConsolePageMonths.ts` (new, 16 December) | A second between the fill's asks of Google: about 60 a minute, a twentieth of what Google allows a website |
| `PARTS_READ` | 64 | `searchConsolePageMonths.ts` (new, 16 December) | Records of one month's pages read or removed at a time, each up to 2,000 pages |
| `PARTS_A_WRITE` | 8 | `searchConsolePageMonths.ts` (new, 16 December) | Records written in one call: 16,000 pages |
