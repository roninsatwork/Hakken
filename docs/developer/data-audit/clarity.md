# Microsoft Clarity: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit f36115e3 plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

Seven screens: CL1 the website list, CL2 Overview, CL3 Pages, CL4 a page's own screen, CL5 Errors, CL6 Recordings and
CL7 Connection.

## Where the figures come from

**The source.** Microsoft Clarity's Data Export API (`https://www.clarity.ms/export-data/api/v1/project-live-insights`,
`convex/clarity.ts:EXPORT_URL`) and a recordings list Microsoft's own Clarity connector uses
(`https://clarity.microsoft.com/mcp/recordings/sample`, `convex/clarity.ts:RECORDINGS_URL`). Both take the project's
Data Export token, pasted on CL7 and kept only as ciphertext (`clarityConnections.tokenCiphertext`). The export answers
only for the last 1, 2 or 3 days (`numOfDays`), never for a day of your choosing. It allows 10 asks a project a day.
Microsoft doesn't say whether the recordings list counts against the 10, so Hakken counts it as if it does.

**On connecting** (CL7, `clarity.ts:connectClarity`): one test ask (`Device`, last 1 day), not saved. Then
`clarityAgentRun.ts:startFirstCollection` starts the Collector's run for that website at once. With no day held, that
run asks only for "yesterday" (the last 24 hours), not the three days Clarity holds. So a website's history starts on
the day before it was connected.

**Each morning** at 05:50 London (`utils/clarityCollectorAgent.ts:CLARITY_COLLECTOR_SCHEDULE`, changeable on Admin →
Schedules), `clarityAgentRun.ts:runClarityCollectorNow` starts a run for each connected, switched-on website, 3 seconds
apart. Each run (`clarityAgentRun.ts:collectClaritySite`) does this, in order, inside the day's allowance:

| Name | What is asked (`clarity.ts:askClarity`, dimensions) | When | Saved as (`clarityFigures`) |
|---|---|---|---|
| A1 | `Device`, last 1 to 3 days | each day not yet held, up to 3 | span `DAY`, no kind, part 0, field `site` |
| A2 | `URL,Device`, last 1 to 3 days | with A1 | span `DAY`, no kind, parts 1 and up, field `pages`, 250 rows a part |
| A3 | `URL`, last 1 day | only when A2 for yesterday came back cut at 1,000 rows, if an ask is left | added to A2's rows with device `Any` (`utils/clarityRows.ts:withUnsplitPages`) |
| A4 | `Device,Source`, last 1 day | yesterday only, with asks left | span `DAY`, kind `SOURCES`, part 0 |
| A5 | `URL,Device,Source`, last 1 day | with A4 | span `DAY`, kind `SOURCES`, parts 1 and up |
| A6 | `Browser,Device`, last 1 day | yesterday only, with asks left | span `DAY`, kind `BROWSERS`, part 0 |
| A7 | `URL,Browser,Device`, last 1 day | with A6 | span `DAY`, kind `BROWSERS`, parts 1 and up |
| R | `clarity.ts:askRecordings`, one filter a kind, 5 recordings a kind, the 24 hours before the run | up to 2 kinds, with asks left | `clarityRecordings`, `day` = yesterday |

A normal morning spends 8 asks: A1 and A2 (2), A4 to A7 (4), R (2). Two are always kept in hand. `takeAsks` grants
asks in whole steps (2 a day, 2 a split, 1 a recording kind), so a run can never spend the 9th or 10th.

**What a "day" is.** Clarity's "last 1 day" is the 24 hours up to the moment of asking. Hakken files it under the UTC
date before the run (`clarityAgentRun.ts:collectClaritySite`, `yesterday`). So "15 Dec" is about 05:50 on 15 Dec to
05:50 on 16 Dec, London time. A missed morning is caught up while Clarity still holds it: the day before yesterday is
"the last 2 days" less "the last 1 day" (`utils/clarityRows.ts:subtractTotalsRows`). A day more than 3 days back can
never be fetched. It stays missing, never nought.

**How each answer becomes totals** (`utils/clarityRows.ts:clarityTotalsFrom`). Every figure is kept as a whole-number
total, so days add up by plain addition:

| Clarity metric (export) | Kept as | Shown on screen as |
|---|---|---|
| Traffic: `totalSessionCount` less `totalBotSessionCount` | `visits` | Visits |
| Traffic: `totalBotSessionCount` | `bots` (website rows only) | nowhere (the eye only) |
| Traffic: `distinctUserCount` (or `distantUserCount`) | `users` | nowhere (the eye only) |
| Traffic: `PagesPerSessionPercentage` | `pagesSum` = pages a visit × 100 × visits | nowhere (the eye only) |
| ScrollDepth: `averageScrollDepth` | `scrollSum` = average × 10 × visits | How far down people read; How far |
| EngagementTime: `activeTime` | `activeSum` = seconds × visits | nowhere (the eye only) |
| QuickbackClick: `sessionsWithMetricPercentage` | `quickBack` = round(share ÷ 100 × visits) | Left in seconds; Left fast |
| DeadClickCount: share | `dead`, the same way | Clicks that did nothing |
| RageClickCount: share | `rage` | nowhere but CL6's "Clicked again and again" recordings |
| ExcessiveScroll: share | `excessive` | nowhere (the eye only) |
| ScriptErrorCount: share | `errors` | Visits where the page broke; Errors |
| ErrorClickCount: share | `errorClicks` | Clicks that broke the page |

Every frustration and error figure is a count of **visits** that had it at least once, never a count of clicks or
errors. A page row only bots visited is dropped. A page is its address's path alone (`pathOf`): no host, no query, no
fragment. Measures are worked out once in `utils/clarityRows.ts:measuresOf`: scroll = `scrollSum ÷ 10 ÷ visits` to a
tenth, seconds = `activeSum ÷ visits` to a whole second, each share = count ÷ visits × 100 to a tenth.

**What's kept and for how long.** After each day is saved, `clarity.ts:rebuildFigures` builds the day's month and all
8 periods of the Dates menu (`PERIOD`, keyed by period name, three kinds) and what each is set against (`PERIOD_BEFORE`,
own figures only), each by `clarity.ts:buildSpan`. Custom dates are built when a screen first asks
(`clarity.ts:prepareCustomSpan`, key `custom|from|to`). `clarity.ts:tidyFigures` removes what's past keeping, counted
back from the newest day held:

- Days of own figures: 180 days. Past that, whole months stand in for them (`clarity.ts:spanRecords`). A month a period
  only partly covers, whose days are gone, is left out, so the period counts fewer days than it spans.
- Days of sources and browsers: 90 days.
- Months: 13 months, each kind.
- Custom dates' records: 24 hours.
- Recordings: 30 days.

**How far each screen can go back.** From the day before the website was connected (`clarityConnections.oldestDay`).
Day by day for 180 days. Sources and browsers (used by "Mostly on" and the eye) for 90 days. Recordings for 30 days.
A comparison shows only when the dates before hold at least as many recorded days as the dates chosen
(`clarityScreens.ts:readBefore`).

**How far behind today.** The newest day (`clarityConnections.newestDay`) is yesterday's UTC date once the 05:50 run
has finished. Before it runs, it's the day before.

**Saved tables.** `clarityConnections` (status, token ciphertext, `projectId` and `origin` for Clarity links, `newestDay`,
`oldestDay`, `lastCollectedAt`, `asks`), `clarityFigures` (packed totals, `utils/clarityPacks.ts`; `site`, `pages`,
`daily`, `days`, `pageDays`, `cutDays`) and `clarityRecordings`. Page titles come from `holdPages.title`
(`pageTitles.ts:titlesOf`). Classifications come from the website's classification rules
(`googleAnalyticsChannelReads.ts:classifierFor`).

**Main reads.** `clarity.ts:clarityStatus` and `clarity.ts:claritySites`. In `clarityScreens.ts`: `clarityOverview`,
`clarityPagesList`, `clarityPagesAll`, `clarityPagesDays`, `clarityPage`, `clarityErrors`, `clarityRecordingsList`.
Each reads saved records only. None asks Clarity.

**Read elsewhere.** The Dashboard's Clarity part reads `clarityPagesList` (8 rows). Insights → Pages → a page draws
CL4's scroll chart through `ClarityScrollDaysCard` (`clarityPage`, every device) and reads `recordingsOf`. The SEO
Report reads `clarityScreens.ts:periodPageLines`. A chat app's question reads `readClarityOverview`,
`readClarityPagesList`, `readClarityPage` and `readClarityErrors`.

**Every named limit.**

- `convex/utils/clarityCollectorAgent.ts:CLARITY_ASKS_A_DAY = 10` (asks a project a day, counted per UTC day)
- `convex/utils/clarityCollectorAgent.ts:CLARITY_ASKS_IN_HAND = 2`
- `convex/utils/clarityCollectorAgent.ts:CLARITY_DAYS_HELD = 3` (days Clarity can be asked back)
- `convex/utils/clarityCollectorAgent.ts:CLARITY_DAY_ASKS = 2`
- `convex/utils/clarityCollectorAgent.ts:CLARITY_SPLIT_ASKS = 2`
- `convex/utils/clarityCollectorAgent.ts:CLARITY_RECORDING_ASKS = 2`
- `convex/utils/clarityCollectorAgent.ts:CLARITY_RECORDINGS_A_KIND = 5`
- `convex/utils/clarityCollectorAgent.ts:CLARITY_COLLECTOR_SCHEDULE = daily, 05:50 Europe/London`
- `convex/clarity.ts:CLARITY_DAYS_KEPT = 180`
- `convex/clarity.ts:CLARITY_SPLIT_DAYS_KEPT = 90`
- `convex/clarity.ts:CLARITY_RECORDING_DAYS_KEPT = 30`
- `convex/clarity.ts:CLARITY_MONTHS_KEPT = 13`
- `convex/clarity.ts:CLARITY_PART_ROWS = 4,000` (page rows a part of a period or month)
- `convex/clarity.ts:CLARITY_DAY_PART_ROWS = 250` (page rows a part of a day)
- `convex/clarity.ts:PARTS_READ = 256` (parts of one record read at once)
- `convex/clarity.ts:CUSTOM_SPAN_KEPT_MS = 24 hours`
- `convex/clarity.ts:PURGE_STEP = 200`
- `convex/clarityAgentRun.ts:STAGGER_MS = 3,000`
- `convex/clarityAgentRun.ts:CONNECTIONS_READ = 500` (websites collected a morning at most)
- `convex/clarityAgentRun.ts:ADMINS_TOLD = 20`
- `convex/utils/clarityRows.ts:CLARITY_ROWS_AN_ANSWER = 1,000` (rows Clarity sends an answer at most)
- `convex/utils/clarityRows.ts:CLARITY_FEW_VISITS = 10` (fewer and a figure is greyed or not judged)
- `convex/utils/clarityRows.ts:SCROLL_STEP = 10`, `PAGES_STEP = 100`
- `convex/utils/clarityRecordings.ts:VISITED_KEPT = 20` (pages of one recording listed)
- `convex/clarityScreens.ts:OVERVIEW_SHAPES = 8`
- `convex/clarityScreens.ts:BUSIEST = 10`
- `convex/clarityScreens.ts:MOVED_PAGES = 3`
- `convex/clarityScreens.ts:CLARITY_TICKED_MOST = 5`
- `convex/clarityScreens.ts:DAILY_UP_TO = 92` (days CL3's chart draws day by day before it steps by month)
- `convex/clarityScreens.ts:RECORDINGS_READ = 500`
- `src/app/(dashboard)/app/_components/useTickedRows.ts:MOST_TICKED = 5`
- `src/app/(dashboard)/app/sites/_components/siteTableRows.ts:SITE_ROW_CHOICES = 25, 50, 75, 100` (default 25)

Unnamed limits in the code: `clarity.ts` reads at most `32 * 8` = 256 day parts a month (`spanRecords`, `buildSpan`);
`tidyFigures` removes at most 60 days a kind, 10 months a kind, 40 custom records and 50 recordings a morning;
`saveRecordings` reads 200; `clarityScreens.ts:firstDayOf` reads the first 40 day records; each ask times out after 30
seconds; a token under 20 characters is refused; CL3 ticks the 3 busiest pages to start (`pages/page.tsx`,
`slice(0, 3)`).

## Screens that cost money or ask the source

Opening any Clarity screen asks Clarity for nothing and costs nothing. Custom dates only add up days already saved.

- **CL7 Connection → Connect.** Asks Clarity once to test the token, then starts the first collection straight away:
  about 7 more asks from the project's 10 for that UTC day. Press it only with Anthony's yes. Never press it for a project
  whose day's asks are already spent.
- **CL7 Connection → Disconnect Microsoft Clarity.** Asks nothing, but wipes the token. Collecting stops until someone
  pastes a new token. Never press it in a test.
- **The eye on CL2, CL3, CL4 and CL5.** Pressing it asks the Insights team's model, which is paid. Say the cost first
  and press it only with Anthony's yes.
- **Admin → Agents → Microsoft Clarity: Collector Agent → Run** (not a client screen) asks Clarity up to 8 times for
  every connected website. Never press it to test a screen.
- **Watch**, **Open the heatmap** and **Open its heatmap in Clarity** open Clarity itself in a new tab. They cost
  nothing, but a recording shows a real visitor's visit.

Reading Clarity's own dashboard to check a figure doesn't use the export's 10 asks.

## Traps in this section

1. **A "day" is a 24-hour window ending at the morning run, not a calendar day.** "15 Dec" runs from about 05:50 on 15
   Dec to 05:50 on 16 Dec. Spot it: one day never matches Clarity's dashboard for that date; a month nearly does.
2. **The day after connecting is counted twice in part.** The first collection files the 24 hours before connecting as
   "yesterday". The next morning files the 24 hours to 05:50 as the connection day. The hours between 05:50 and the
   moment of connecting are in both. Spot it: the first two days held sum to more than Clarity's dashboard shows for
   them.
3. **A website whose collecting has stopped shows old periods under today's names.** Periods are rebuilt only when a
   day is saved (`clarity.ts:rebuildFigures`). On a disconnected, "Connect again", switched-off or failing website,
   "Last month" stays the last month as of its last morning. Spot it: the "than" line names a month older than the
   month before last month, or CL1's "Visits, last month" doesn't change on the 1st.
4. **Days never fetched are left out of charts, not drawn as nought.** The small lines, CL3's and CL4's charts and CL5's
   bars only have the days held. Spot it: count the points against the dates chosen; the notice on CL2 says "N days so
   far".
5. **Days kept before 16 October 2026 hold no errors, people or pages a visit.** The read sends `null` for those days'
   errors, but CL2's "Visits where the page broke" small line and CL5's bars draw them as 0. Spot it: CL2's or CL5's
   "Errors … are counted from {day}" notice, with 0 bars before that day.
6. **Pages' visits add up to more than the website's.** A visit that sees three pages counts once on each. The
   website's Visits come from A1, the pages' from A2. Spot it: never check CL2.2 against the sum of CL3's Visits column.
7. **Every device is more than Computers + Phones + Tablets.** Pages asked without their devices on cut days (device
   `Any`) and devices Clarity names another way count only under Every device.
8. **Big websites lose their quieter pages.** Clarity sends at most 1,000 rows. Hakken asks again without devices
   (A3) for yesterday only, if an ask is left. Spot it: the "On N days Clarity sent only its busiest 1,000 rows" notice
   on CL2, or the cut note on CL5's table.
9. **CL3's Left fast and Errors headings sort by share, but the columns show counts.** The server sorts by
   `shares.quickBack` and `shares.errors` (`clarityScreens.ts:PAGE_SORTS`). Spot it: sort by Left fast; a page with 2
   in 4 visits sits above one with 30 in 900.
10. **CL5's Errors column can show 0 on a listed page.** The list holds pages with a JavaScript error or an error
    click. The column shows only JavaScript errors.
11. **CL5's bars pair the days by position, not by date.** The first day chosen sits on the first day before. A day
    missing in either span shifts every bar after it. Spot it: the hover names both dates.
12. **Compare with on CL2 only changes the Classification chart.** The boxes always set the dates chosen against the
    dates before, whatever it says.
13. **Custom dates show empty figures for a moment.** The screens don't read `period.preparing`, so they show 0 and "0
    days so far" until the server has built the dates.
14. **Heatmap links open Clarity's home page until a recording has been picked.** Hakken learns the project's id from a
    recording's link (`clarity.ts:saveRecordings`). With no recording yet, every heatmap link goes to
    `https://clarity.microsoft.com/`.
15. **CL1 always shows Last month**, even for a website whose own screens open on This month. A website connected
    this month shows 0 visits there.
16. **"Less than a quarter" on CL3 includes pages with fewer than 10 visits.** The eye's count of such pages leaves them
    out. Both are right by their own rule, so don't match them.
17. **Pages never reach CL3 if no day is held.** With no newest day the list isn't asked, so the eye says "Reading your
    pages…" for ever and the table stays loading.
18. **Switching website from any screen lands on the next website's Overview**, not the same screen.

## Controls

- **Website switch** (the header's title, CL2 to CL7). Shown only when the company has two or more of its own websites.
  Lists the company's own websites by address. Choosing one opens `/app/clarity/{siteId}`, the Overview, keeping
  `period`, `from`, `to` and `device`. Tracked websites never appear: Clarity connects only the company's own.
- **Device** (header, CL2 to CL5; hidden on CL6 and CL7). Choices: Every device (no `device` in the address),
  Computers (`?device=PC`), Phones (`Mobile`), Tablets (`Tablet`). It must narrow every figure, small line, chart and
  table row to that device's rows. Rows on device `Any` or any other device count only under Every device. CL4's
  device rows for the eye always show every device.
- **Dates menu** (header, CL2 to CL5; hidden on CL6 and CL7). The days come from `utils/calendarPeriods.ts`, counted
  from Clarity's newest day. With today 16 Dec 2026 (a Wednesday) and 15 Dec held:

  | Choice (address) | Days | Set against |
  |---|---|---|
  | This week (`thisWeek`) | 14 to 15 Dec | 7 to 8 Dec |
  | Last week (`lastWeek`) | 7 to 13 Dec | 30 Nov to 6 Dec |
  | Last 2 weeks (`last2Weeks`) | 2 to 15 Dec | 18 Nov to 1 Dec |
  | This month (`thisMonth`) | 1 to 15 Dec | 1 to 15 Nov |
  | Last month (`lastMonth`) | 1 to 30 Nov | 1 to 31 Oct |
  | Last 3 months (`last3Months`) | 16 Sep to 15 Dec | 16 Jun to 15 Sep |
  | Last 6 months (`last6Months`) | 16 Jun to 15 Dec | 16 Dec 2025 to 15 Jun 2026 |
  | Last 12 months (`last12Months`) | 16 Dec 2025 to 15 Dec 2026 | 16 Dec 2024 to 15 Dec 2025 |
  | Custom dates… (`period=custom&from=…&to=…`) | the days picked, the last no later than the newest day | the same number of days straight before |

  The menu opens on Last month. A website whose first day held is after the end of last month opens on This month
  until the 1st (`openingPeriod`). On a Monday, before Clarity has sent any of this week, This week shows the "hasn't
  sent any of this week's days yet" notice. There is no Daily, Weekly or Monthly choice: each chart's step is fixed
  (CL3's chart steps by month past 92 days; every other chart is day by day).
- **Compare with** (CL2's Classification chart only). Choices: the dates before, named by their dates ("October", or
  "9 to 15 November") and No comparison. Hidden when the dates before aren't held. There is no "same dates last year"
  choice on any Clarity chart.
- **Show** (CL3's chart). How far down people read (opens on this) or Visits.
- **Tick boxes** (CL3's table, "On the chart"). Up to 5 pages. The 3 busiest are ticked to start. Kept in the address
  as `plot`, one address a line.
- **Table filters.** Each is a one-choice drop-down with an "every" choice: CL3 Classification and How far, CL5
  Browser, CL6 What it shows. Each table has a search inside its box that matches the start of any word in the page's
  address.
- **Pager.** Every table offers 25, 50, 75 or 100 rows, opens at 25 and remembers the choice per page.
- **The section menu.** Clarity: Overview, Pages, Recordings, Errors. Settings: Connection. Every link keeps the
  period, dates and device, except Connection, which keeps none.

## Screens

### CL1. Microsoft Clarity

- **Address:** `/app/clarity` · **Opened from:** the sidebar's Microsoft Clarity
- **Reads:** `convex/clarity.ts:claritySites` (no arguments) → tables `clarityConnections`, `clarityFigures` (span
  `PERIOD`, key `lastMonth`, part 0), the company's own websites (`siteAccess.ts:companyHolds`)
- **Controls:** search ("Find a website", word starts of the address); headings Website (opens A to Z), Visits, last
  month, Average scroll depth and Read sort; the Clarity heading doesn't; pager; Download CSV
- **Automated tests:** `convex/clarity.test.ts`; `src/section-gate-drift.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL1.1 | Column: Clarity | Connected, Connect again, Disconnected or Not connected | Source: none, Hakken's own · Check: `clarityConnections.status` for three websites against the Collector's last run for each on Admin → Agents | Fetched: none · Saved: `clarityConnections.status` · Read: `clarity.ts:claritySites` · Worked out: no row is Not connected | CL7.1 |
| CL1.2 | Column: Visits, last month | Visits last month, every device | Source: Clarity dashboard, the website's project · Report: Dashboard · Filters: none · Dates: last month, 1st to last day · Figure: Sessions, less bot sessions | Fetched: A1 · Saved: `clarityFigures.site.figures.visits` (span `PERIOD`, key `lastMonth`, part 0) · Read: `clarity.ts:claritySites` · Worked out: sum of `visits` over every device row; 0 when connected and nothing is built; a dash when not connected | CL2.2 |
| CL1.3 | Column: Average scroll depth | How far down a page people scrolled last month, on average | Source: Clarity dashboard · Report: Dashboard · Filters: none · Dates: last month · Figure: Scroll depth | Fetched: A1 (ScrollDepth) · Saved: `clarityFigures.site.figures.scrollSum` and `visits` (`PERIOD` `lastMonth`) · Read: `clarity.ts:claritySites` · Worked out: `utils/clarityRows.ts:rowOf`, `scrollSum ÷ 10 ÷ visits` to a tenth | CL2.4 |
| CL1.4 | Column: Read | When Clarity was last read for the website | Source: none, Hakken's own · Check: the Collector's run for the website on Admin → Agents, its finish time | Fetched: none · Saved: `clarityConnections.lastCollectedAt` (set by `clarity.ts:saveDay`) · Read: `clarity.ts:claritySites` · Worked out: none | CL7.2, CL7.7 |
| CL1.5 | Download CSV | Website, Clarity, Visits last month, Average scroll depth for the rows after search and sort | Source: none, the table itself · Check: the file's rows equal the table's, across every page of the pager | Fetched: none · Saved: none · Read: the rows already on screen (`ListDownload`) · Worked out: none; Read is left out | none |

- **Recompute:** CL1.2 equals CL2.2 with Last month and Every device chosen. CL1.3 equals CL2.4 the same way.
- **Links:** a connected row opens CL2 (`/app/clarity/{siteId}`). Any other row opens CL7. A disconnected website with
  figures kept still opens CL7, though CL2 would show them.
- **States:** loading shows the table's loading rows; no own website says "Your company has no websites of its own
  yet."; a search with no match says "No website matches". Clarity switched off for the company sends the whole
  section to the Dashboard (`CapabilityGate`).
- **Against the source:** in Clarity, open the project, Dashboard, set the dates to last month's first to last day,
  every device. Read Sessions and Scroll depth. They can differ by bots (Hakken takes bot sessions out; whether
  Clarity's Sessions include them depends on the project, unconfirmed), by the 05:50 day edges (trap 1), by days never
  fetched and by a month held only in part (connected mid-month).
- **The eye:** not wired (a list of websites carries no eye).

### CL2. Microsoft Clarity → Overview

- **Address:** `/app/clarity/{siteId}` · **Opened from:** a connected row on CL1, the menu's Overview, the website
  switch
- **Reads:** `convex/clarityScreens.ts:clarityOverview` (`siteId`, `period`, `device`) → `clarityFigures` (span
  `PERIOD` and `PERIOD_BEFORE`, key the period or `custom|from|to`, no kind and kinds `SOURCES` and `BROWSERS`; span
  `DAY` part 0 for the first day), `clarityConnections`, `clarityRecordings`, `holdPages` (titles), the website's
  classifications. The header reads `convex/clarity.ts:clarityStatus` (`siteId`). Custom dates call
  `convex/clarity.ts:prepareCustomSpan` (`siteId`, `from`, `to`) first.
- **Controls:** website switch, Device, Dates menu; Compare with on the Classification chart (the dates before or No
  comparison)
- **Automated tests:** `src/app/(dashboard)/app/clarity/clarityLook.test.tsx` ("Overview"); `convex/clarityScreens.test.ts`;
  `convex/clarity.test.ts`; `convex/clarityScale.test.ts`; `convex/utils/clarityRows.test.ts`;
  `convex/utils/clarityPacks.test.ts`; `src/ui/components/screens/ScrollPages.test.tsx`;
  `convex/utils/sees/clarityFindingsPeriods.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL2.1 | Notice | "These figures cover N days", pages from, errors counted from, days cut at 1,000 rows or nothing sent yet | Source: none, Hakken's own · Check: count the `DAY` records with visits between the period's first and last day; compare with the days the period spans | Fetched: none · Saved: `clarityFigures.days`, `pageDays`, `pagesFrom`, `cutDays` (`PERIOD`, part 0); `clarityConnections.newestDay` · Read: `clarityScreens.ts:periodOf` · Worked out: shown when `now.days < expected`, `waiting`, `countedFrom`, `pages` or `cutDays > 0` | CL5.1 |
| CL2.2 | Box: Visits | Visits to the website over the dates chosen, on the device chosen | Source: Clarity dashboard, the website's project · Report: Dashboard · Filters: Device as chosen · Dates: as chosen · Figure: Sessions, less bot sessions | Fetched: A1 (Traffic: `totalSessionCount` less `totalBotSessionCount`) · Saved: `clarityFigures.site.figures.visits` (`DAY`, then `PERIOD` part 0 by `clarity.ts:buildSpan`) · Read: `clarityScreens.ts:overviewOf` → `websiteOf` · Worked out: sum of `visits` over the record's website rows on the device | CL1.2 |
| CL2.3 | Visits: its "than" line | How many more or fewer visits than the dates before, named by their dates | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: the dates before, as the line names them · Figure: Sessions, less bot sessions | Fetched: A1 · Saved: `clarityFigures.site.figures.visits` (`PERIOD_BEFORE`, part 0) · Read: `clarityScreens.ts:readBefore` → `websiteOf` · Worked out: visits now less visits before; no line when the dates before hold fewer recorded days | none |
| CL2.4 | Box: How far down people read | Average scroll depth across the website | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: as chosen · Figure: Scroll depth | Fetched: A1 (ScrollDepth `averageScrollDepth`) · Saved: `clarityFigures.site.figures.scrollSum`, `visits` (`PERIOD` part 0) · Read: `clarityScreens.ts:overviewOf` → `websiteOf` · Worked out: `measuresOf`, `scrollSum ÷ 10 ÷ visits`, weighted by visits | CL1.3, CL4.5 |
| CL2.5 | How far: its "than" line | "Up from 37% in October" or "Down from …" | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: the dates before · Figure: Scroll depth | Fetched: A1 · Saved: `scrollSum`, `visits` (`PERIOD_BEFORE` part 0) · Read: `clarityScreens.ts:readBefore` · Worked out: both rounded to whole percents, then compared (`ClarityParts.tsx:ThanLine`, `kind="share"`) | none |
| CL2.6 | Box: Visits where the page broke | Visits that hit a JavaScript error | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: as chosen · Figure: JavaScript errors, sessions | Fetched: A1 (ScriptErrorCount `sessionsWithMetricPercentage`) · Saved: `clarityFigures.site.figures.errors` (`PERIOD` part 0) · Read: `clarityScreens.ts:overviewOf` → `websiteOf` · Worked out: each day's share × visits, rounded, then summed | CL5.2 |
| CL2.7 | Broke: its "than" line | How many more or fewer than the dates before; fewer shows as good news | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: the dates before · Figure: JavaScript errors, sessions | Fetched: A1 · Saved: `errors` (`PERIOD_BEFORE`) · Read: `clarityScreens.ts:readBefore` · Worked out: now less before (`better="down"`) | CL5.2's line |
| CL2.8 | Small lines under the three boxes | Each day's visits, how far people read and visits where the page broke; hover gives the day and figure | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: each day of the dates chosen, one day at a time · Figure: Sessions less bot sessions; Scroll depth; JavaScript errors | Fetched: A1 · Saved: `clarityFigures.daily` (`PERIOD` part 0, a row a day and device) · Read: `clarityScreens.ts:daysOf` (`byDay`) · Worked out: a day's device rows summed, then `measuresOf`; a null scroll or error is drawn as 0 | CL5.6 (errors) |
| CL2.9 | Chart: How far down people read your busiest pages | The 8 busiest pages as shapes, filled as far down as people read, coloured by Classification; hover: how far, visits, whole website | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen · Figure: Sessions less bot sessions; Scroll depth (or the page's scroll heatmap) | Fetched: A2 · Saved: `clarityFigures.pages` (`PERIOD`, parts 1 and up) · Read: `clarityScreens.ts:pageLines` (`busiest`) · Worked out: each page's device rows summed; top 8 by visits (`OVERVIEW_SHAPES`) | CL3.5, CL3.7 |
| CL2.10 | Busiest pages: the dashed line | The whole website's scroll depth | as CL2.4 | as CL2.4 | CL2.4 |
| CL2.11 | Chart: How far down people read each Classification's pages | Each Classification with 10 or more visits: its pages' scroll now and, when compared, on the dates before; hover: now, before, visits | Source: none, Hakken's own grouping of Clarity's pages · Check: add up by hand, for three Classifications, `Σ(scroll × visits) ÷ Σ visits` over CL3's rows filtered by that Classification, then check each page's scroll in Clarity (Dashboard, URL filter) | Fetched: A2 · Saved: `clarityFigures.pages` (`PERIOD` and `PERIOD_BEFORE`) · Read: `clarityScreens.ts:groupLines` · Worked out: totals of every page in the group summed, then `measuresOf`; the before covers only pages that have visits now | none |

- **Recompute:** CL2.2 equals the sum of CL2.8's visits days. CL2.4 is close to `Σ(day scroll × day visits) ÷ Σ day
  visits`. CL2.6 equals the sum of CL2.8's error days and of CL5.6's bars. CL2.9's pages and visits equal CL3's first 8
  rows by Visits, every device. Custom dates set to the "than" line's dates give CL2.3's "before" figure as CL2.2.
- **Links:** the Visits where the page broke box opens CL5, keeping the dates and device. Each shape opens CL4 for its
  page. The Visits and How far boxes open nothing. The Classification rows open nothing.
- **States:** not connected and nothing held shows "Clarity isn't connected yet" with Connect Clarity (opens CL7). A
  disconnected website with days held still shows its figures. Loading shows a grey block. No pages shows "No pages to
  show for these dates." No Classification with 10 visits shows "Your Classifications had too few visits to show for
  these dates." This week on a Monday shows the "hasn't sent any of this week's days yet" notice.
- **Against the source:** in Clarity, the project's Dashboard, dates set to the same days, Device filter as chosen.
  Read Sessions, Scroll depth and JavaScript errors. For one page add the URL filter, or open its heatmap's Scroll view.
  They differ by: the 05:50 day edges (trap 1); days never fetched; bots taken out by Hakken; each share rounded to whole
  visits per page, device and day before it's summed; Clarity's shares being over its own session count (Hakken applies
  them to sessions less bots: unconfirmed which base Clarity uses); and page rows cut at 1,000.
- **The eye:** screen entry `clarity.overview` (`convex/utils/sees/screenEntries/clarity.ts`); own findings
  `convex/utils/sees/own/clarity.ts`; eye data `convex/utils/sees/eyeData/clarity.ts:overviewSees`; fixture test
  `convex/utils/sees/clarityFindingsPeriods.test.ts` on `src/test/fixtures/roninsClarityOverview.json`.

### CL3. Microsoft Clarity → Pages

- **Address:** `/app/clarity/{siteId}/pages` · **Opened from:** the menu's Pages; CL4's Back to Pages
- **Reads:** `convex/clarityScreens.ts:clarityPagesList` (`siteId`, `period`, `device`, `q`, `group`, `scrolled`,
  `sort`, `direction`, `page`, `rows`); `convex/clarityScreens.ts:clarityPagesDays` (`siteId`, `period`, `device`,
  `pages`, up to 5); `convex/clarityScreens.ts:clarityPagesAll` (the list's filters) for the CSV → `clarityFigures`
  (`PERIOD`, `PERIOD_BEFORE`, `DAY` and `MONTH` page parts), `clarityConnections`, `holdPages`, classifications
- **Controls:** website switch, Device, Dates menu; Show (How far down people read or Visits); tick boxes; search
  ("Search pages…"); Classification (Every Classification, then each of the website's classifications and Not sorted,
  or Hakken's page types if it has none); How far (Any amount, Less than a quarter); headings Page, Visits, Up or down,
  How far, Left fast and Errors sort, opening on Visits, most first; pager; Download CSV
- **Automated tests:** `clarityLook.test.tsx` ("Pages"); `convex/clarityScreens.test.ts` ("Pages: searched, filtered
  and sorted…", "the picked ways' reads…"); `src/pagination-drift.test.ts`; `src/page-names-drift.test.ts`;
  `convex/utils/sees/clarityFindingsPeriods.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL3.1 | Notice | Clarity hasn't sent any of this period's days yet | Source: none, Hakken's own · Check: `clarityConnections.newestDay` against the period's first day | Fetched: none · Saved: `clarityConnections.newestDay` · Read: `clarityScreens.ts:periodOf` · Worked out: `waiting` when the period holds no day yet | CL2.1, CL4.13, CL5.1 |
| CL3.2 | Chart lines: How far down people read, each day | Each ticked page's scroll each day (or each month past 92 days); hover lists each page | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: each day, one at a time · Figure: Scroll depth | Fetched: A2 · Saved: `clarityFigures.pages` (`DAY` parts, or `MONTH` parts past 92 days) · Read: `clarityScreens.ts:pagesDaysOf` → `clarity.ts:readPageRows` · Worked out: the page's rows on the device summed; a day with no visit has no point | CL4.9 |
| CL3.3 | Chart lines: Visits each day (Show: Visits) | Each ticked page's visits each day | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: each day · Figure: Sessions less bot sessions | Fetched: A2 · Saved: `clarityFigures.pages.figures.visits` (`DAY` or `MONTH`) · Read: `clarityScreens.ts:pagesDaysOf` · Worked out: sum of the page's rows on the device | none |
| CL3.4 | Column: Page | The page's address in blue, its title on hover | Source: Clarity dashboard · Report: Dashboard · Filters: none · Dates: as chosen · Figure: the Popular pages list's addresses | Fetched: A2 (and A3 on cut days) · Saved: `clarityFigures.pages.pageBook` · Read: `clarityScreens.ts:pagesListOf`, titles by `pageTitles.ts:titlesOf` · Worked out: the path of each address; pages with no visit by a person left out | CL2.9, CL5.8, CL6.2 |
| CL3.5 | Column: Visits | The page's visits | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen · Figure: Sessions less bot sessions | Fetched: A2 · Saved: `clarityFigures.pages.figures.visits` (`PERIOD`, parts 1 and up) · Read: `clarityScreens.ts:pageLines` · Worked out: the page's rows on the device summed | CL2.9, CL4.1, CL5.9 |
| CL3.6 | Column: Up or down | Visits now less visits on the dates before; New when it had none | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen, then the dates before named on the heading's hover · Figure: Sessions less bot sessions | Fetched: A2 · Saved: `pages.figures.visits` (`PERIOD` and `PERIOD_BEFORE`) · Read: `clarityScreens.ts:pageLines` (`visitsBefore`) · Worked out: `now.visits − visitsBefore`; a dash with no dates before held | none |
| CL3.7 | Column: How far | The page's scroll depth; greyed under 10 visits | Source: Clarity dashboard · Report: Heatmaps, the page, Scroll · Filters: Device as chosen · Dates: as chosen · Figure: average scroll depth | Fetched: A2 (ScrollDepth) · Saved: `pages.figures.scrollSum`, `visits` (`PERIOD`) · Read: `clarityScreens.ts:pageLines` · Worked out: `scrollSum ÷ 10 ÷ visits` over the page's rows | CL2.9, CL4.2 |
| CL3.8 | Column: Left fast | Visits that went straight back from the page | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen · Figure: Quick backs, sessions | Fetched: A2 (QuickbackClick share) · Saved: `pages.figures.quickBack` (`PERIOD`) · Read: `clarityScreens.ts:pageLines` · Worked out: share × visits, rounded each row, summed; the heading sorts by share | CL4.3 |
| CL3.9 | Column: Errors | Visits that hit a JavaScript error on the page | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen · Figure: JavaScript errors, sessions | Fetched: A2 (ScriptErrorCount share) · Saved: `pages.figures.errors` (`PERIOD`) · Read: `clarityScreens.ts:pageLines` · Worked out: share × visits, rounded each row, summed; the heading sorts by share | CL4.8, CL5.10 |
| CL3.10 | Classification (the filter and the CSV's Page group) | Each page's Classification | Source: none, Hakken's own · Check: the website's classification rules (System Settings → Classification and the company's own), worked by hand on three pages | Fetched: none · Saved: the website's classifications · Read: `googleAnalyticsChannelReads.ts:classifierFor` · Worked out: `kindOf(page)` | CL2.11, CL4.11 |
| CL3.11 | Table count | Pages with a visit after search and filters | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: as chosen · Figure: the number of pages in Popular pages (only when no day was cut) | Fetched: A2 · Saved: `clarityFigures.pages` · Read: `clarityScreens.ts:pagesListOf` → `siteListPages.ts:pageOfList` · Worked out: count of pages with visits > 0 left by the filters | none |
| CL3.12 | Download CSV | Page, Page group, Visits, Visits before, How far, Left in seconds, Visits where the page broke, for every row the filters leave | Source: none, the table itself · Check: rows and order equal the table's across every page of the pager | Fetched: none · Saved: none · Read: `clarityScreens.ts:clarityPagesAll` · Worked out: the same `listedPages` as the table | none |

- **Recompute:** with Show set to Visits and a period of 92 days or fewer, the sum of a ticked page's points equals its
  Visits. Custom dates set to the dates before give the "before" for CL3.6. Pick a Classification: those rows'
  `Σ(How far × Visits) ÷ Σ Visits` is close to CL2.11 for it. The first 8 rows by Visits, every device, are CL2.9's
  shapes.
- **Links:** a row, or its blue address, opens CL4 (`/app/clarity/{siteId}/pages/page?path=…`, keeping the period,
  dates and device). The tick box draws the page on the chart and opens nothing.
- **States:** no day held: the eye says "Reading your pages…" and the table stays loading (trap 17). No page with a
  visit: "No pages yet: Clarity's figures arrive each morning." A device with none: "No page had a visit on {device},
  {span}." A search or filter with none: "No page matches." Nothing ticked: "Tick a page in the table to draw it here.
  You can tick up to 5." A sixth tick says "You can draw up to 5 pages at once."
- **Against the source:** in Clarity, Dashboard with a URL filter for the page, the same days and device, or the
  page's heatmap for scroll. They differ as CL2's do. A page whose address carries a query, another host or a
  different trailing slash is one page in Clarity's URL filter and another in Hakken, which keys by path alone. Quiet
  pages missing on cut days are missing here and present in Clarity.
- **The eye:** screen entry `clarity.pages`; own findings `convex/utils/sees/own/clarity.ts`; eye data
  `eyeData/clarity.ts:pagesSees`; fixture test `clarityFindingsPeriods.test.ts` on `roninsClarityPages.json`.

### CL4. Microsoft Clarity → Pages → a page

- **Address:** `/app/clarity/{siteId}/pages/page?path={page}` · **Opened from:** a row on CL3 or CL5, a page's address on
  CL6, a shape on CL2, the Dashboard's Clarity part
- **Reads:** `convex/clarityScreens.ts:clarityPage` (`siteId`, `period`, `device`, `page`) → `clarityFigures` (`PERIOD`
  all parts, `PERIOD_BEFORE` the page's part, `DAY` the page's part for every day, `PERIOD` kinds `SOURCES` and
  `BROWSERS` the page's part), `clarityConnections`, `clarityRecordings`, `holdPages`, classifications
- **Controls:** website switch, Device, Dates menu; Back to Pages; Open its heatmap in Clarity
- **Automated tests:** `clarityLook.test.tsx` ("a page"); `convex/clarityScreens.test.ts` ("a page's own screen…");
  `src/app/(dashboard)/app/clarity/_components/ClarityParts.test.ts` (heatmap address);
  `convex/utils/sees/clarityFindingsPeriods.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL4.1 | Box: Visits with its "than" line | The page's visits; more or fewer than the dates before | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen, then the dates before · Figure: Sessions less bot sessions | Fetched: A2 · Saved: `pages.figures.visits` (`PERIOD` and `PERIOD_BEFORE`) · Read: `clarityScreens.ts:pageOf` · Worked out: the page's rows on the device summed; before from `readPageRows(PERIOD_BEFORE)` | CL3.5 |
| CL4.2 | Box: How far down people read with its line | The page's scroll depth; up or down from the dates before in whole percents | Source: Clarity dashboard · Report: Heatmaps, the page, Scroll · Filters: Device as chosen · Dates: as chosen, then the dates before · Figure: average scroll depth | Fetched: A2 · Saved: `pages.figures.scrollSum`, `visits` · Read: `clarityScreens.ts:pageOf` · Worked out: `scrollSum ÷ 10 ÷ visits` | CL3.7 |
| CL4.3 | Box: Left in seconds with its line | Visits that went straight back | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen · Figure: Quick backs, sessions | Fetched: A2 · Saved: `pages.figures.quickBack` · Read: `clarityScreens.ts:pageOf` · Worked out: sum of the page's rows | CL3.8 |
| CL4.4 | Box: Clicks that did nothing with its line | Visits with a dead click (not the number of clicks) | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen · Figure: Dead clicks, sessions | Fetched: A2 (DeadClickCount share) · Saved: `pages.figures.dead` · Read: `clarityScreens.ts:pageOf` · Worked out: share × visits, rounded each row, summed | none |
| CL4.5 | This page beside your whole website: How far down people read | The page's bar against the website's mark; hover gives both | Page: as CL4.2 · Website: as CL2.4 | Fetched: A2 and A1 · Saved: `pages` and `site` (`PERIOD`) · Read: `clarityScreens.ts:pageOf` (`now`, `website`) · Worked out: as CL4.2 and CL2.4 | CL2.4 |
| CL4.6 | Beside: Left in seconds | Share of the page's visits that went straight back, against the website's; hover "N in M visits" | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, then none · Dates: as chosen · Figure: Quick backs, % of sessions | Fetched: A2 and A1 · Saved: `quickBack`, `visits` · Read: `clarityScreens.ts:pageOf` · Worked out: `shares.quickBack` | CL4.3 |
| CL4.7 | Beside: Clicks that did nothing | Share with a dead click, page against website | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, then none · Dates: as chosen · Figure: Dead clicks, % of sessions | Fetched: A2 and A1 · Saved: `dead`, `visits` · Read: `clarityScreens.ts:pageOf` · Worked out: `shares.dead` | CL4.4 |
| CL4.8 | Beside: Visits where the page broke | Share that hit a JavaScript error, page against website | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, then none · Dates: as chosen · Figure: JavaScript errors, % of sessions | Fetched: A2 and A1 · Saved: `errors`, `visits` · Read: `clarityScreens.ts:pageOf` · Worked out: `shares.errors`; the website's counts only days that hold errors, the page's every day | CL3.9, CL5.10 |
| CL4.9 | Chart: How far down people read, each day: This page | The page's scroll each day, a gap on a day without a visit | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: each day, one at a time · Figure: Scroll depth | Fetched: A2 · Saved: `clarityFigures.pages` (`DAY` parts) · Read: `clarityScreens.ts:pageOf` → `clarity.ts:readPageRows` per day · Worked out: the page's rows on the device summed | CL3.2 |
| CL4.10 | Chart: Your whole website line (dashed) | The website's scroll each day | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: each day · Figure: Scroll depth | Fetched: A1 · Saved: `clarityFigures.daily` (`PERIOD` part 0) · Read: `clarityScreens.ts:daysOf` · Worked out: as CL2.8 | CL2.8 |
| CL4.11 | Header: "One of your {Classification} pages on {website}." | The page's Classification, or its title when none | Source: none, Hakken's own · Check: as CL3.10 | Fetched: none · Saved: classifications, `holdPages.title` · Read: `clarityScreens.ts:pageOf` · Worked out: `kindOf(path)` | CL3.10 |
| CL4.12 | Header: Open its heatmap in Clarity | A link to the page's heatmap in Clarity | Source: Clarity, the link itself · Report: Heatmaps · Filters: the page's address with or without a query · Dates: Clarity's own · Figure: the heatmap opens on this page | Fetched: R (project id from a recording's link), A2 (origin) · Saved: `clarityConnections.projectId`, `origin` · Read: `clarity.ts:clarityStatus` · Worked out: `ClarityParts.tsx:clarityHeatmapHref`; Clarity's home page while no project id is known | none |
| CL4.13 | Notice | Clarity hasn't sent any of this period yet | as CL3.1 | as CL3.1 | CL3.1 |

- **Recompute:** CL4.1 to CL4.4 equal the page's row on CL3 for the same dates and device. CL4.10's days equal CL2.8's
  How far days. CL4.9 equals CL3.2 for the same page. Insights → Pages → the same page shows CL4.9 and CL4.10 for every
  device.
- **Links:** Back to Pages opens CL3 with the period, dates and device. Open its heatmap in Clarity opens Clarity in a
  new tab. The boxes and bars open nothing.
- **States:** a page with no visits shows 0 and dashes. The chart says "The chart starts once the page has two
  days of figures." A page address that isn't in Clarity's figures (any `?path=` works) shows the same. Loading shows a
  grey block.
- **Against the source:** open the heatmap link and set the same dates and device. Read the scroll view and the
  page's session count. Then Dashboard with the URL filter for the frustration figures. Differences as CL3, plus: the
  heatmap counts page views, Hakken counts visits that saw the page (unconfirmed which Clarity's heatmap averages
  over).
- **The eye:** screen entry `clarity.page`; own findings `convex/utils/sees/own/clarity.ts`; eye data
  `eyeData/clarity.ts:pageSees`; fixture test `clarityFindingsPeriods.test.ts` on `roninsClarityPage.json`.

### CL5. Microsoft Clarity → Errors

- **Address:** `/app/clarity/{siteId}/errors` · **Opened from:** the menu's Errors; CL2's Visits where the page broke
  box
- **Reads:** `convex/clarityScreens.ts:clarityErrors` (`siteId`, `period`, `device`) → `clarityFigures` (`PERIOD` and
  `PERIOD_BEFORE`, kind none and `BROWSERS`), `clarityConnections`, `clarityRecordings`, `holdPages`, classifications
- **Controls:** website switch, Device, Dates menu; search ("Search pages…"); Browser (Every browser, then each browser
  named in Mostly on); headings Page, Visits, Errors and Up or down sort, opening on Errors, most first; pager; Download
  CSV
- **Automated tests:** `clarityLook.test.tsx` ("Errors"); `convex/clarityScreens.test.ts` ("Errors: the visits with an
  error…", "errors and pages a visit are counted only over the days that hold them…");
  `src/ui/components/screens/Change.test.tsx`; `convex/utils/sees/clarityFindingsPeriods.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL5.1 | Notices | Nothing sent yet; errors counted from a day | Source: none, Hakken's own · Check: the first `DAY` record in the period whose website rows have people counted | Fetched: none · Saved: `clarityFigures.daily` · Read: `clarityScreens.ts:countedFromOf` · Worked out: the day after the last day with visits and no people | CL2.1 |
| CL5.2 | Box: Visits where the page broke with its line | Visits with a JavaScript error | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: as chosen, then the dates before · Figure: JavaScript errors, sessions | Fetched: A1 · Saved: `site.figures.errors` (`PERIOD`, `PERIOD_BEFORE`) · Read: `clarityScreens.ts:errorsOf` → `websiteOf` · Worked out: sum over website rows on the device | CL2.6 |
| CL5.3 | Box: Clicks that broke the page with its line | Visits with an error click (not the number of clicks) | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: as chosen, then the dates before · Figure: Error clicks, sessions | Fetched: A1 (ErrorClickCount share) · Saved: `site.figures.errorClicks` · Read: `clarityScreens.ts:errorsOf` · Worked out: share × visits, rounded, summed | none |
| CL5.4 | Box: Pages that broke with its line | Pages with a JavaScript error or an error click | Source: Clarity dashboard · Report: Dashboard · Filters: JavaScript errors or Error clicks present, Device as chosen (unconfirmed filter names) · Dates: as chosen · Figure: the number of pages in Popular pages | Fetched: A2 · Saved: `pages.figures.errors`, `errorClicks` (`PERIOD`, `PERIOD_BEFORE`) · Read: `clarityScreens.ts:errorsOf`, `errorPagesOf` · Worked out: count of pages with `errors + errorClicks > 0` | CL5 table count |
| CL5.5 | Box: Days a page broke with its line | Days with at least one visit with a JavaScript error | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: each day, one at a time · Figure: JavaScript errors | Fetched: A1 · Saved: `clarityFigures.daily` · Read: `clarityScreens.ts:daysOf` · Worked out: count of `byDay` days with errors > 0 | none |
| CL5.6 | Chart: Visits where the page broke, each day (above the line) | Each day's visits with a JavaScript error; weekdays named and weekdays and weekend marked for a Monday-to-Sunday week; hover gives the day and the paired day before | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: each day · Figure: JavaScript errors, sessions | Fetched: A1 · Saved: `clarityFigures.daily` (`PERIOD`) · Read: `clarityScreens.ts:daysOf` (`byDay`) · Worked out: a null day is drawn as 0 | CL2.8 |
| CL5.7 | Chart: the dates before (under the line) | The same, for the dates before, paired by position | Source: Clarity dashboard · Report: Dashboard · Filters: Device as chosen · Dates: each day of the dates before · Figure: JavaScript errors, sessions | Fetched: A1 · Saved: `clarityFigures.daily` (`PERIOD_BEFORE`) · Read: `clarityScreens.ts:daysOf` (`beforeByDay`) · Worked out: `beforeByDay[n]` under `byDay[n]`; 0 under "No comparison" when none is held | none |
| CL5.8 | Column: Page | Each page that broke, in blue, title on hover | as CL3.4 | Fetched: A2 · Saved: `pages.pageBook` · Read: `clarityScreens.ts:errorsOf` · Worked out: pages with `errors + errorClicks > 0` | CL3.4 |
| CL5.9 | Column: Visits | The page's visits | as CL3.5 | as CL3.5 | CL3.5 |
| CL5.10 | Column: Errors | The page's visits with a JavaScript error; greyed under 10 visits | as CL3.9 | as CL3.9 | CL3.9, CL4.8 |
| CL5.11 | Column: Up or down | Errors now less errors on the dates before; New when none before | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, Device as chosen · Dates: as chosen, then the dates before · Figure: JavaScript errors, sessions | Fetched: A2 · Saved: `pages.figures.errors` (`PERIOD_BEFORE`) · Read: `clarityScreens.ts:pageLines` (`errorsBefore`) · Worked out: `errors − errorsBefore`; a dash with no dates before | none |
| CL5.12 | Column: Mostly on | The browser and device with the most visits with an error on the page | Source: Clarity dashboard · Report: Dashboard · Filters: URL is the page's address, JavaScript errors present (unconfirmed filter name) · Dates: as chosen · Figure: Browsers, the top one, then Device | Fetched: A7 · Saved: `clarityFigures.pages` (kind `BROWSERS`, `PERIOD`) · Read: `clarityScreens.ts:mostlyOn` · Worked out: the browser and device row with the most `errors + errorClicks` on the page | none |
| CL5.13 | Column: Watch | A recording of a visit that broke on this page | Source: the recording in Clarity, by its Watch link · Report: Recordings · Filters: none · Dates: fixed, the recording's own · Figure: a JavaScript error or error click on this page | Fetched: R (kinds ERRORS, ERROR_CLICKS) · Saved: `clarityRecordings.link`, `page`, `kind` · Read: `clarityScreens.ts:recordingsOf`, `errorRecordingOf` · Worked out: the first such recording picked within the dates, about this page | CL6.7 |
| CL5.14 | Table note: cut | "On N days Clarity sent only its busiest 1,000 rows by page and browser…" | Source: none, Hakken's own · Check: `cutDays` on the period's browsers record | Fetched: A7 · Saved: `clarityFigures.cutDays` (kind `BROWSERS`, part 0) · Read: `clarityScreens.ts:errorsOf` · Worked out: count of cut days | none |
| CL5.15 | Download CSV | Page, Visits, Visits where the page broke, the dates before, Clicks that broke the page, Mostly on | Source: none, the table itself · Check: rows equal the table's after search, filter and sort | Fetched: none · Saved: none · Read: the rows on screen (`ListDownload`) · Worked out: none | none |

- **Recompute:** CL5.2 equals CL2.6 and the sum of CL5.6's bars. CL5.5 equals the number of CL5.6 bars above 0. CL5.4
  equals the table's total with no search or filter. Don't add the table's Errors column to get CL5.2: a visit that
  broke on two pages counts on each.
- **Links:** a row, or its blue address, opens CL4. Watch opens the recording in Clarity in a new tab.
- **States:** no page broke: "No page broke {span}." A search or filter with none: "No page matches." No days:
  "No days yet." Loading shows a grey block. With no dates before, the boxes show no line and the bars under the line
  are 0 under "No comparison".
- **Against the source:** Clarity's Dashboard, JavaScript errors and Error clicks, same days and device. Clarity's own
  JavaScript errors view lists each error. Hakken has no list of errors, only visits that hit one. Differences as CL2's,
  and Mostly on uses sources and browsers, kept for yesterday only each morning and for 90 days.
- **The eye:** screen entry `clarity.errors`; own findings `convex/utils/sees/own/clarity.ts`; eye data
  `eyeData/clarity.ts:errorsSees`; fixture test `clarityFindingsPeriods.test.ts` on `roninsClarityErrors.json`.

### CL6. Microsoft Clarity → Recordings

- **Address:** `/app/clarity/{siteId}/recordings` · **Opened from:** the menu's Recordings
- **Reads:** `convex/clarityScreens.ts:clarityRecordingsList` (`siteId`) → `clarityRecordings` (days from the newest
  day less 29 to the newest), `clarityConnections`, `holdPages`
- **Controls:** website switch; no Device and no Dates menu (every recording picked in the last 30 days); search
  ("Find a page…"); What it shows (Every recording, then The page broke, Clicks that broke the page, Clicked again and
  again, Clicks that did nothing, Left in seconds and Long visits, each with its count); headings Page, When and Length
  sort, opening on When, newest first; pager; Download CSV
- **Automated tests:** `clarityLook.test.tsx` ("Recordings"); `convex/clarityScreens.test.ts`;
  `convex/clarityAgentRun.test.ts`; `ClarityParts.test.ts` (a visit's time)
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL6.1 | Chart: Recordings each day | Recordings picked, by the London day each started, stacked by what each shows; hover by kind | Source: none, Hakken's own pick · Check: count `clarityRecordings` rows a day by `startedAt` in London, each link once | Fetched: R · Saved: `clarityRecordings.startedAt`, `kind` · Read: `clarityScreens.ts:clarityRecordingsList` → `recordingsOf` · Worked out: grouped on screen; a day with none isn't drawn; a recording with no start time is left out | CL6.8 |
| CL6.2 | Column: Page | The page the recording is about, in blue | Source: the recording in Clarity · Report: Recordings, the recording's timeline · Filters: none · Dates: fixed · Figure: the first page where the event happened (the longest page for Long visits) | Fetched: R (`timeline[].url`, `timelineEvents`) · Saved: `clarityRecordings.page` · Read: `clarityScreens.ts:recordingsOf` · Worked out: `utils/clarityRecordings.ts:pageAbout`, path only | CL3.4 |
| CL6.3 | Column: Recording | What it shows; the full sentence on hover | Source: the recording in Clarity · Report: Recordings · Filters: the kind's own (JavaScript errors, Error clicks, Rage click, Dead click or Quick back present; longest first) · Dates: fixed · Figure: the event in its timeline | Fetched: R (a filter a kind, `clarity.ts:RECORDING_ASKS`) · Saved: `clarityRecordings.kind` · Read: `clarityScreens.ts:recordingsOf` · Worked out: one visit picked for two reasons is listed once, under the first in `KIND_ORDER` | none |
| CL6.4 | Column: From | Where the visit came from | Source: the recording in Clarity · Report: Recordings · Filters: none · Dates: fixed · Figure: Referrer of the first page | Fetched: R (`timeline[0].referrerUrl`) · Saved: `clarityRecordings.referrer` · Read: `clarityScreens.ts:recordingsOf` · Worked out: host without www; Direct when none; "Your website (between its pages)" for its own host | none |
| CL6.5 | Column: When | When the visit started, in the reader's own time zone | Source: the recording in Clarity · Report: Recordings · Filters: none · Dates: fixed · Figure: the recording's start time | Fetched: R (`timestamp`, read as UTC) · Saved: `clarityRecordings.startedAt` · Read: `clarityScreens.ts:recordingsOf` · Worked out: `ClarityParts.tsx:formatWhen` | none |
| CL6.6 | Column: Length | Active time of the visit | Source: the recording in Clarity · Report: Recordings · Filters: none · Dates: fixed · Figure: Active time | Fetched: R (`activeDuration` words, else `totalDuration`) · Saved: `clarityRecordings.activeSeconds` · Read: `clarityScreens.ts:recordingsOf` · Worked out: `utils/clarityRecordings.ts:secondsOf`, then `ClarityParts.tsx:duration` | none |
| CL6.7 | Column: Watch | Clarity's link to play the visit | Source: Clarity · Report: Recordings · Filters: none · Dates: fixed · Figure: the link plays this visit | Fetched: R (`link`) · Saved: `clarityRecordings.link` · Read: `clarityScreens.ts:recordingsOf` · Worked out: only `https://clarity.microsoft.com/` links are kept | CL5.13 |
| CL6.8 | What it shows: the counts | How many of each kind are listed | Source: none, Hakken's own · Check: count the rows of each kind with the filter on | Fetched: R · Saved: `clarityRecordings.kind` · Read: `clarityScreens.ts:clarityRecordingsList` · Worked out: count by kind after each link is kept once | CL6.1 |
| CL6.9 | Table note | "Every recording Clarity still keeps · it keeps one 30 days" | Source: Clarity · Report: Recordings · Filters: none · Dates: last 30 days · Figure: the number of recordings | Fetched: R · Saved: `clarityRecordings` · Read: `clarityScreens.ts:clarityRecordingsList` · Worked out: the screen lists only what Hakken picked (up to 10 a morning), not every recording | none |
| CL6.10 | Download CSV | Recording, Page, From, When (UTC), Seconds active, Pages, Clicks, Link | Source: none, the table itself · Check: rows equal the table's after search, filter and sort | Fetched: none · Saved: none · Read: the rows on screen (`ListDownload`) · Worked out: none | none |

- **Recompute:** the stacks of CL6.1 add up to the table's total with no search or filter, less any recording with no
  start time. Each kind's stack total equals CL6.8's count for it.
- **Links:** the blue address opens CL4 for the page, keeping any period and device in the address. Watch opens Clarity
  in a new tab. The row itself opens nothing.
- **States:** none picked: "None picked yet: a few are picked each morning." A search or filter with none: "No
  recording matches." Loading shows the chart and table loading. No day held: empty.
- **Against the source:** open each Watch link. The recording's start time, active time, pages, clicks and referrer
  must match. Clarity's Recordings list, filtered by the same kind and the same 24 hours, holds the picked ones among
  many more. A link past Clarity's 30 days may no longer play. The day a recording is filed under is the UTC day
  before the morning it was picked, while the chart groups by the London day it started.
- **The eye:** not wired.

### CL7. Microsoft Clarity → Connection

- **Address:** `/app/clarity/{siteId}/connection` · **Opened from:** the menu's Connection; a row on CL1 that isn't
  connected; Connect Clarity on CL2; the bell note "Microsoft Clarity stopped collecting for {website}"
- **Reads:** `convex/clarity.ts:clarityStatus` (`siteId`) → `clarityConnections`, the company's own websites. Writes:
  `convex/clarity.ts:connectClarity` (`siteId`, `token`), `convex/clarity.ts:disconnectClarity` (`siteId`)
- **Controls:** connected: Disconnect Microsoft Clarity. Not connected: the token field and Connect. No Device and no
  Dates menu.
- **Automated tests:** `clarityLook.test.tsx` ("Connection"); `convex/clarityConnectionBoundary.test.ts`;
  `convex/clarityAgentRun.test.ts`; `convex/clarity.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| CL7.1 | Status line | Connected and working since {day}, or else Connected, but not updating | Source: none, Hakken's own · Check: `clarityConnections.status` and `problem` against the Collector's last run for the website | Fetched: none · Saved: `clarityConnections.status`, `problem`, `oldestDay` · Read: `clarity.ts:clarityStatus` · Worked out: not updating only while `problem` is set | CL1.1 |
| CL7.2 | Line: the last update | "The last update was today at {time}, with figures up to {day}." | Source: none, Hakken's own · Check: the Collector's run log for the website, its finish time and the days it kept | Fetched: none · Saved: `clarityConnections.lastCollectedAt`, `newestDay` · Read: `clarity.ts:clarityStatus` · Worked out: `ConnectionLines.tsx:lastUpdate` | CL1.4, CL7.7 |
| CL7.3 | Line: history | "Your figures go back to {day}." | Source: none, Hakken's own · Check: the oldest `DAY` record for the website | Fetched: none · Saved: `clarityConnections.oldestDay` · Read: `clarity.ts:clarityStatus` · Worked out: none | none |
| CL7.4 | Line: what it reads | "It reads your Clarity project for {website}." | Source: Clarity · Report: Settings → Data Export · Filters: none · Dates: none · Figure: the project the token belongs to | Fetched: none · Saved: `clarityConnections.projectName` (never written) · Read: `clarity.ts:clarityStatus` · Worked out: always the website's address | none |
| CL7.5 | Line: asks today | "Clarity can be asked 10 times a day. It's been asked N times today." | Source: none, Hakken's own count · Check: the run log's last line, "N of Clarity's 10 asks used today" | Fetched: none · Saved: `clarityConnections.asks` (`day` is the UTC date) · Read: `clarity.ts:clarityStatus` · Worked out: `asks.used` when `asks.day` is today, else 0 | none |
| CL7.6 | Warning notice | Clarity's own words when it refused the token | Source: Clarity's answer · Report: the export's error · Filters: none · Dates: none · Figure: status 401 or 403 | Fetched: A1 to A7 (a refusal) · Saved: `clarityConnections.problem` (`clarityAgentRun.ts:noteRefused`) · Read: `clarity.ts:clarityStatus` · Worked out: none | none |
| CL7.7 | Header: Updated {when} (every website screen) | When Clarity was last read; or the status words when not connected | Source: none, Hakken's own · Check: as CL7.2 | Fetched: none · Saved: `clarityConnections.lastCollectedAt`, `status` · Read: `clarity.ts:clarityStatus` · Worked out: shown as Updated only when connected and read at least once | CL1.4 |

- **Links:** none but the menu.
- **States:** connected: the lines and Disconnect. Not connected or Disconnected: the three steps, the token field and
  Connect, with the limits notice under them. Connect again: the same, with a warning carrying Clarity's words. A
  token under 20 characters: "That doesn't look like a Clarity Data Export token." Not an admin: "Only a company admin
  can connect Clarity." A tracked website: "Website not found".
- **Against the source:** in Clarity, Settings → Data Export shows the project's tokens. Hakken can't show Clarity's
  own count of asks used. Its count is its own and resets at UTC midnight.
- **The eye:** not wired.

## Forwards

None. No address under `/app/clarity` forwards anywhere. An address no screen answers (such as
`/app/clarity/{siteId}/devices`, named in an old comment in `clarity/page.tsx`) is not built.
