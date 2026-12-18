# The design system on every client page: implementation plan, 17 December 2026

**Where it stands:** written, waiting on Anthony's go. Two parts are built on dev today. Nothing from 17 December is committed.

**What it builds.** Every client page takes the look on the reference boards and in the library, by changing the shared parts first, so each page changes at once (Anthony, 17 December 2026: "i ask for things and they are not rolled out everywhere only in one place", then "we need consistency which is the whole point of the design system").

- The reference boards: the 14 lean and row boards of "Seven tables made lean", https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu
- The library: "Hakken Design System", https://claude.ai/artifact/QU76Ccc3y4ZakS74nqR75F, and `docs/design-system/`
- It finishes the new look, the route this afternoon's plan called Route 2. His words since ask for it on every page. Putting it back (Route 1) is no longer planned.

## What a page looks like when it's done

Take Google Analytics → Visits on ronins.co.uk. From the top:

1. The side menu, with a thin line under each heading (FIGURES, SETTINGS).
2. The page's title, and on the right in one row its drop-downs, each with its label: COUNTRY, DEVICE, DATES, CHART STEP.
3. Four figures in one thin box. Each is just a number, with an (i) beside its name that says what it means. A figure that opens a list has an arrow too. No bars and no sentence under the number, only the change line.
4. 01 and its bar, with the chart's name and Download on the right. Then the chart's one line, its Show drop-down and the chart.
5. 02 and its bar, with the table's name and Download on the right. Then the search box, a gap and the table: small capital headings, one line a row and the footer.
6. Parts are 36px apart.

## The steps

Each step changes a shared part first, then the page files that don't use it. Each ends with its tests and the look tests passing, and the pages it touches checked in his Chrome.

| Step | What changes | Where | Days | Built |
|---|---|---|---|---|
| 1 | Download above the search box, outside the table's box | `DataTable`, every table | done | Yes, 17 December. 90 look tests updated |
| 2 | A thin line under each side menu heading | `SectionMenu` | done | Yes, 17 December |
| 3 | Figures just numbers, an (i) holding what the number means, an arrow where it opens a list, no wash behind a picked one | `Figure`, then the 9 files with figures outside `FigureRow` | 1.5 | Yes, 17 December, in `Figure`: a grey line, plain words included, goes into the (i). The other files followed the same evening: the site audit, a page's audit, a linking website, a competitor's pages and Keyword bands now use `FigureRow` (`columns={5}` added for the audit). The Overview panels and Search Console's table columns were never hero boxes. Later that evening (Anthony: "there are still a lot of pages that dont use the standard hero box", "we cant have [titles too long] on any box on the site"): every change line on the site says only the move, with what it's compared with in the (i), and about 160 box names, client and admin, are said short with the whole name in the (i). The tests fail any box that breaks either rule (`figureRule.ts`). Not committed |
| 4 | A numbered bar over every chart and every table, with Download on its right. The page counts them 01, 02 and on | `ChartCard` draws `SectionBar`. `DataTable` takes a bar when its page has them. The 71 files with a plain chart title | 2 | Yes, 17 December, in `ChartCard`, `PageSection`, the Insights reports and Search Console's record screens. A titled table's title is its numbered bar since the evening of 17 December (`DataTable`), and Calls, a call's page and Conversions too. 88 tables on 73 pages have no title, so no bar, and stay so (Anthony, 17 December 2026, asked whether they should take their page's menu name: "leave") |
| 5 | Every drop-down wears its label, and a header's drop-downs and buttons sit in one row on the right | `Select`, `PageHeader` | 1 | Yes, 17 December. A drop-down in a table row or a settings row stays bare |
| 6 | One line a row in every table. "Not on the map" is "Off map", whole on hover. A dash means not checked. Words in Inter, cut with "…" and whole on hover | `DataTable`'s cells, then each table that breaks it | 1 | Yes, 17 December, for figures, the offices table and Off map. Google Analytics' cells went to one line the same evening (a share after a dot, a rate or percent on hover). Site structure's two share bars kept, approved earlier |
| 7 | Lists drawn as tables become `DataTable`, with an outline, the search box and the footer | The 17 `CompactList` files | 1.5 | Yes, 17 December, for the 8 lists with headings. The 9 with no headings are plain lists in a panel and stay lists |
| 8 | Rows of buttons that switch a view become a drop-down that says what it shows | The 17 files listed below | 1 | Yes, 17 December. `SiteViewSwitch` is a "Show:" drop-down, so every page that used it changed at once |
| 9 | Parts 36px apart on every page | The page stack in the shared layout | 0.25 | Yes, 17 December, on 108 page stacks |
| 10 | Checks that fail a page that strays: a figure outside `FigureRow`, a chart with no bar, a list that isn't `DataTable`, a switch | `src/new-look-drift.test.ts`, `check:drawing` | 1 | Yes, 17 December, in `src/new-look-drift.test.ts` |
| 11 | Every client page looked at in his Chrome at 1,330 and 3,200 wide, against `never.md`. A fresh helper checks every page against the library. Ten screenshots go to him first | `docs/design-system/checks/` | 1.5 | Yes, 17 December. 13 pages at 1,330, and Channels, Search Console, the site audit and Cannibalisation laid out at 3,200 by scaling the page. Results in `checks/2026-12-17-every-page.md` |

**About 10.5 developer days in all, about 9 of them done on 17 December. Every step is built.** Steps 3 to 9 change shared parts first, so most pages change in the first few days. The rest is page files the shared parts can't reach.

## Then the seven lean tables

The seven tables drawn on the boards are built after step 11: Content gap, All pages, Local rankings, Visits, Connection, Referring domains and Google Business Profile. Each is built as its lean board, and each row opens its own page, built as its row board. About 5 developer days.

**Built on 17 December 2026, on his "2 is go", and committed and pushed to dev that day on his word.** Each table now has the name and at most five columns, under its numbered bar. What came off is on the row's own page and in the download.

- **Content gap.** Keyword, Volume, KD, Websites and Best position. Each tracked website's position and traffic is on the keyword's page, which gained a Traffic column.
- **All pages.** Page, Visits, Views, Conversions and Up or down. Time on page moved to a page's own chart, whose Show menu offers Views, Time on page and Conversions per 100 visits. The Gains choice lost its count.
- **Local rankings.** Search, Volume, Local rank, Up or down and Local pack. Position is in the download. A search's own chart can show Rating and Reviews, read only once they're picked (`mapSearchProfileMonths`, 349 KiB).
- **Visits.** The switch is a Show drop-down. Visitor, Visits, Engaged, Conversions and Change. Each row opens a new page for that group, with four boxes and its own eye (`googleAnalytics.visitorGroup`). Its one real press waits on his yes.
- **Connection.** Event, Counts, Kind, Last 30 days and Value each. The Worth knowing column came off. Its note is on the name's hover and on the event's own page. Each row opens the event's page.
- **Referring domains.** Domain, Domain rank, Backlinks, Spam score and Status. First seen is under the website's own title and in the download.
- **Google Business Profile, every office.** Office, Rating, Reviews, Local pack and Profile check. Answered and Photos are in the download. An office's page has its photos, and Reviews has the replies.

Five tables came off the frozen list (`scripts/table-columns-allowlist.json`). All seven were opened in his Chrome at 1,330 wide on ronins.co.uk: none scrolls sideways, and every row is one line.

**Checked after the build, 17 December 2026.** A fresh helper audited the pages against the page checklist and found 14 faults. 12 are fixed:
- A page's Time on page and Conversions for every 100 visits are worked out from each step's whole sums, never from rounded averages.
- The group page has a loading state, Visits' "preparing" and "collecting" notices, and finds its group by name A to Z (`GROUP_LOOKUP`), not by visits.
- Its visits before are the saved `visitsBefore`. Its Visits, Conversions and Lands most on boxes open their detail. Its eye has links, says its engaged visits, and stays on a group with no visits.
- Content gap's download sorts by Websites and Best position.
- Local's search chart draws each business's latest month from what its table shows.
- The eye's descriptions of All pages, a page and Visits say what the pages show now.
- The page chart's Show menu says "Show: Views".

Six fresh reads of the new words found 27 faults, all fixed. For example a group Google couldn't name read "Visits made in Unknown." It now has its own line. The tests that were failing from other work that day pass too.

**His answers, 17 December 2026** ("1 ok / 2 1 bar / 3 ok / 4 I don't mind you standardise maybe % is better / 5 ok fix it"). Built the same day:
- **Site structure** shows one bar a row, the folder's share of the visits. Its share of the searches is in the hover.
- **Every office side by side**: its searches table is lean. Search, Volume, Best rank, Best from, Local pack and Top of the map. A row opens the search's page from its best office, and the download keeps each office's place.
- **Conversion rate as a %**: a group's page and a page's chart say "Conversion rate" in %, as Visits' table does. The rest of the app's "for every 100 visits" lines are unchanged.
- **Back links**: an event opened from Connection goes back to Connection. A group's page goes back to Visits on the same table page, sort and search. Both use `useBackTo`, which a page's own screen uses too.
- **The group page's eye**: one real press on ronins.co.uk, on his "ok".

## How each step is checked

- Its own tests and the look tests pass. A look test is updated only for the change that step makes.
- The pages it touches are opened in his Chrome at http://hakken.localhost:3000 and checked against the boards.
- Words on screen are read by a fresh helper before he sees them.
- Nothing is called done from a count. A page is done when it's been looked at.

## Every limit

None. No step buys, reads or keeps data. Each step changes how a page is drawn, not what it shows.

## Open questions for Anthony

1. **Go.** Reply "go" to build steps 3 to 11, in that order.
2. **Small lines under some figures.** Visibility → Overview, Clarity and the Insights reports have a small line under some figures today. Your rule says hero boxes are just numbers, and the Dashboard keeps its bars. Reply "take them off" to make those figures just numbers too, or "keep" to leave them.
3. **Ask Hakken's Yes.** When Ask Hakken offers to watch something, a cream "Yes, start watching" sits above the cream Send arrow. The design system allows one cream button. Reply "quiet Yes" to make Yes a grey button, or "keep" to leave it.

## Progress

Overall: about 98%. Steps 1 to 11 and the seven lean tables are built, audited and committed. Left: the five outstanding items under the seven lean tables.

## The files, counted on 17 December 2026

Paths are under `src/app/(dashboard)/app/`.

### Charts with a plain title (`ChartCard`), 71

- `_dashboard/DashboardBing.tsx`
- `_dashboard/DashboardClarity.tsx`
- `_dashboard/DashboardGoogleAnalytics.tsx`
- `_dashboard/DashboardSearchConsole.tsx`
- `_dashboard/DashboardVisibility.tsx`
- `analytics/[siteId]/channels/_components/AssistantParts.tsx`
- `analytics/[siteId]/channels/_components/ChannelParts.tsx`
- `analytics/[siteId]/channels/_components/ChannelTableCharts.tsx`
- `analytics/[siteId]/live/page.tsx`
- `analytics/_components/AnalyticsChart.tsx`
- `analytics/_components/ConversionParts.tsx`
- `analytics/_components/LandingFlow.tsx`
- `analytics/_components/PageStory.tsx`
- `bing-webmaster/_components/BingCharts.tsx`
- `clarity/[siteId]/errors/page.tsx`
- `clarity/[siteId]/page.tsx`
- `clarity/[siteId]/pages/page/page.tsx`
- `generative-search/[siteId]/brand-radar/gaps/page.tsx`
- `generative-search/[siteId]/brand-radar/page.tsx`
- `generative-search/[siteId]/brand-radar/page/page.tsx`
- `generative-search/[siteId]/brand-radar/question/page.tsx`
- `generative-search/[siteId]/brand-radar/website/page.tsx`
- `generative-search/[siteId]/brand-radar/websites/page.tsx`
- `generative-search/[siteId]/businesses/business/page.tsx`
- `generative-search/[siteId]/businesses/page.tsx`
- `generative-search/[siteId]/fan-out/page.tsx`
- `generative-search/[siteId]/mentions/page.tsx`
- `generative-search/[siteId]/mentions/question/page.tsx`
- `generative-search/[siteId]/your-pages/page.tsx`
- `generative-search/[siteId]/your-pages/page/page.tsx`
- `insights/[siteId]/cannibalisation/pair/page.tsx`
- `insights/[siteId]/pages/page/page.tsx`
- `insights/[siteId]/topical-maps/page.tsx`
- `insights/[siteId]/topical-maps/topic/[groupKey]/links/page.tsx`
- `insights/[siteId]/topical-maps/topic/[groupKey]/page.tsx`
- `insights/[siteId]/topical-maps/topic/[groupKey]/page/[pageKey]/page.tsx`
- `insights/[siteId]/topical-maps/topic/[groupKey]/plan/page.tsx`
- `insights/[siteId]/topics/every/page.tsx`
- `insights/[siteId]/topics/group/[groupKey]/page.tsx`
- `insights/[siteId]/topics/page.tsx`
- `insights/_components/TopicChartCard.tsx`
- `insights/_components/detail/DetailParts.tsx`
- `insights/_components/detail/YourPageViews.tsx`
- `insights/_components/maps/MapParts.tsx`
- `insights/_components/pages/PageMonthsChart.tsx`
- `insights/_components/pages/PageParts.tsx`
- `insights/_components/reports/ReportMoreParts.tsx`
- `insights/_components/reports/ReportParts.tsx`
- `insights/_components/reports/ReportTopParts.tsx`
- `keyword-research/[lookupId]/ai/[engine]/page.tsx`
- `keyword-research/[lookupId]/page.tsx`
- `keyword-research/_components/AnswerParts.tsx`
- `keyword-research/_components/WhereYouAre.tsx`
- `keyword-research/page.tsx`
- `search-console/[siteId]/position-bands/page.tsx`
- `search-console/[siteId]/volatility/page.tsx`
- `search-console/_components/SearchConsoleChart.tsx`
- `search-console/_components/SearchConsoleChartCard.tsx`
- `sites/[siteId]/OverviewPanels.tsx`
- `sites/[siteId]/OverviewSections.tsx`
- `sites/[siteId]/backlinks/domains/domain/page.tsx`
- `sites/[siteId]/competitors/map/page.tsx`
- `sites/[siteId]/competitors/map/website/page.tsx`
- `sites/[siteId]/keywords/bands/page.tsx`
- `sites/[siteId]/keywords/keyword/page.tsx`
- `sites/[siteId]/keywords/structure/page.tsx`
- `sites/[siteId]/local/market/business/page.tsx`
- `sites/[siteId]/reviews/say/page.tsx`
- `sites/_components/SiteChartCard.tsx`
- `sites/_components/YearBars.tsx`
- `sites/_components/YearChart.tsx`

### Figures outside `FigureRow`, 9

- `search-console/_components/SearchConsoleTables.tsx`
- `sites/[siteId]/OverviewPanels.tsx`
- `sites/[siteId]/OverviewSections.tsx`
- `sites/[siteId]/audit/page.tsx`
- `sites/[siteId]/audit/page/page.tsx`
- `sites/[siteId]/backlinks/domains/domain/page.tsx`
- `sites/[siteId]/competitors/map/website/page.tsx`
- `sites/[siteId]/competitors/rival/page.tsx`
- `sites/[siteId]/keywords/bands/page.tsx`

### Lists drawn as tables (`CompactList`), 17

- `_learn/StoryParts.tsx`
- `analytics/[siteId]/connection/page.tsx`
- `analytics/[siteId]/tracking-health/check/page.tsx`
- `clarity/_components/RecordingsList.tsx`
- `keyword-research/[lookupId]/ai/[engine]/page.tsx`
- `keyword-research/[lookupId]/page.tsx`
- `keyword-research/_components/AnswerParts.tsx`
- `keyword-research/_components/WhereYouAre.tsx`
- `keyword-research/page.tsx`
- `news/_components/NewsFrontPage.tsx`
- `settings/websites/[siteId]/_components/SiteCollection.tsx`
- `settings/websites/[siteId]/_components/SiteCountries.tsx`
- `sites/[siteId]/OverviewSections.tsx`
- `sites/[siteId]/keywords/keyword/page.tsx`
- `sites/_components/ConnectionLines.tsx`
- `sites/_components/SiteRecordParts.tsx`
- `who-to-follow/page.tsx`

### Rows of buttons that switch a view, 17

- `analytics/[siteId]/campaigns/page.tsx`
- `analytics/[siteId]/channels/_components/ChannelParts.tsx`
- `analytics/[siteId]/channels/channel/page.tsx`
- `analytics/[siteId]/events/event/page.tsx`
- `analytics/[siteId]/live/page.tsx`
- `analytics/[siteId]/products/page.tsx`
- `analytics/[siteId]/visits/page.tsx`
- `generative-search/[siteId]/brand-radar/websites/page.tsx`
- `generative-search/[siteId]/your-pages/page/page.tsx`
- `profile/PreferencesTab.tsx`
- `search-console/_components/SearchConsoleNotices.tsx`
- `sites/[siteId]/ai/answers/answer/page.tsx`
- `sites/[siteId]/ai/read/page/page.tsx`
- `sites/[siteId]/competitors/page.tsx`
- `sites/[siteId]/competitors/rival/page.tsx`
- `sites/[siteId]/keywords/structure/page.tsx`
- `sites/_components/SiteViewSwitch.tsx`

Figures are just numbers now (Anthony, 17 December 2026: "we don't have to overuse the bars for all hero boxes"), so no figure needs `DayBars` added. The Dashboard keeps its bars.

### Where the box work stands, 18 December 2026

Not committed. Every change line is split and about 160 box names are short, with the whole name in the (i). Two fresh
reads signed every new name; their 20 fixes are in (Cost a month, Most searched, Linked least, Avg. keywords, More than
you and the rest). Services keeps its factual names ("More visits, more events", never busy or quiet, 7 November), two
boxes a row so each fits. The full screen-test run passes (3,775 tests) with no box name too long, and the type check,
lint, check:words and check:reading pass. Every snapshot updated differs only in a box name. Left: a look at the pages
in Anthony's Chrome at 1,330 and 3,200 wide.
