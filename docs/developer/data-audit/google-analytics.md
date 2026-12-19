# Google Analytics: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit f36115e3 plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

Twenty-two screens: GA1 the website list, GA2 Overview, GA3 Live, GA4 Channels, GA5 a channel's own screen, GA6 Campaigns,
GA7 Funnel, GA8 All pages, GA9 a page's own screen, GA10 Conversions, GA11 the pages behind a square, GA12 an event's or
a conversion's own screen, GA13 Products, GA14 Services, GA15 Visits, GA16 Tracking health, GA17 a check's own screen,
GA18 Connection, GA19 a group of visitors, GA20 a campaign, GA21 a page's source and GA22 the website's addresses. Four
old addresses only forward (see Forwards).

In this sheet `A` stands for `src/app/(dashboard)/app/analytics`. Backend paths start `convex/`.

## Where the figures come from

**The source.** One Google Analytics 4 property for each website, chosen on GA18. Every saved figure comes from
Google's Data API (`runReport`, `convex/googleAnalyticsApi.ts`). Two screens use other APIs: GA3 asks the Realtime API
(`runRealtimeReport`) and GA12 asks the funnel API (`runFunnelReport`, v1alpha). GA18 reads the Admin API for accounts,
data streams and key events.

**Every saved figure is narrowed three ways** (`googleAnalyticsCollect.ts:askList`, with the filter built by
`googleAnalyticsApi.ts:filterOf`):

1. **Hostname.** Only the website's own addresses, ticked on GA18 (`googleAnalyticsConnections.addresses`).
2. **Country.** One country only. That's the website's main home country (`searchConsoleCountries.ts:mainConsoleCountry`:
   the first of its Search Console countries, else the country of its location, else GB). When the Country menu picks
   another home country kept ready, that country alone.
3. **Device category.** Only when a list is asked one device at a time.

Key events and sales are read wider: on the website's own addresses plus its conversion addresses (GA18's second table,
`alsoConverting` in `askList`). A list split by page (page path, page referrer or link URL) is never read wider.

**The standard filters.** In every "Truth from the source" below, set these in Google Analytics as written:
"Country = home country" is Country exactly the home country chosen (the main one when none is). "Hostname = own
addresses" is Hostname exactly one of the website's ticked addresses; "own and conversion addresses" adds the
conversion addresses, which every key event and purchase figure needs. "Device category as chosen" is none for Every
device. "Against the source" calls the three together "the standard filters". Without them, the two never match.

Two things are not narrowed. GA3 (Live) asks the whole property, every country and every host. The weekly
`hostVisits` ask behind GA16's "other addresses" check covers every country.

**What each kept figure is in Google's words** (`googleAnalyticsLists.ts:MAIN_METRICS`, `EVENT_METRICS`,
`ITEM_METRICS`, joined by `googleAnalyticsLists.ts:listJoiner`):

| Kept as | Google's metric | Shown on screen as |
|---|---|---|
| `visits` | Sessions | Visits |
| `engaged` | Engaged sessions | Stayed. "Left straight away" is 1 − engaged ÷ visits, Google's Bounce rate |
| `seconds` | User engagement duration | Time, Time on page, Seconds engaged, dwell time (each ÷ visits) |
| `views` | Views (`screenPageViews`) | Page views, Views |
| `purchases` | Ecommerce purchases | Bought, Purchases |
| `revenue` | Purchase revenue, in hundredths | never on a screen (Ask Hakken only) |
| `people` | Total users | People |
| `newPeople` | New users | not on a screen (unconfirmed) |
| `length` | Average session duration × sessions, rounded | Seconds a visit (÷ visits) |
| `counts[event]` | Event count, or Sessions for an event counted once a visit (`perVisit`) | Conversions, Events |
| `eventTimes[event]` | Event count | Times |
| `eventVisits[event]` | Sessions with the event | Visits that did it, Converted |
| `values[event]` | Event value, in hundredths | never on a screen |
| `basket` | Items added to cart | GA13's Added |
| items (product list) | Items viewed, Items added to cart, Items purchased, Item revenue | GA13's table and chart |

**Conversions.** The platform word is Conversions. A conversion is any event ticked on GA18
(`googleAnalyticsConnections.events[].counted`), and it's shown by its own everyday name where one is meant
(`googleAnalyticsEventNames.ts:analyticsEventNames`, from `plainName`). It is not Google's Key events column. Google
counts a key event only from the day it was marked. Hakken counts the event's whole history with Google's Event count
(`googleAnalyticsSchema.ts:COUNTED_WITH = "EVENT_COUNT"`). A key event Google counts once a visit (`perVisit`) is
counted in the sessions it happened in. Several screens head the same sum "Events" on a website that doesn't sell
(Trap 9).

**Page classifications.** Hakken's own grouping of a website's pages (`pageKinds.ts:readPageKinds`), never Google's.
"Unclassified" is a page no rule matched ("Not sorted yet" on some screens until 18 December 2026). "No page recorded" is Google's `(not set)` landing page. GA14's services
are the pages whose classification type is `SERVICE`.

**On connecting** (GA18). Sign in, choose the property, tick what counts and Save. "Use this property"
(`googleAnalyticsConnect.ts:chooseGoogleAnalyticsProperty`) schedules `readWhatCounts`, which asks Google for the
property, its data streams, its key events and three reports of events by address. The first Save
(`saveWhatCounts`) starts the first collection at once (`googleAnalyticsAgentRun.ts:startFirstCollection`): the last
90 days a day at a time (`googleAnalyticsJobs.ts:FIRST_DAYS = 90`) and every period list. The two years before are
filled after the next night's run (`googleAnalyticsFillAfter.ts:fillAfterCollection`), a list at a time, inside the
quota budget. So a website connected today has no weeks or months until after tonight's run and its fill.

**Each night.** The Collector role (`GOOGLE_ANALYTICS_COLLECTOR`) runs on the schedule "Google Analytics: Data
Collection Scheduler" on Admin → Schedules. A comment in `googleAnalyticsAgentRun.ts` says daily at 04:00; the time is
set on that screen (unconfirmed). It starts one run a website, spaced out (`googleAnalyticsAgentRun.ts:STAGGER_MS =
5,000`, `MOST_GAP_MS = 2 minutes`, `SPREAD_MS = 12 minutes`). Each run (`googleAnalyticsJobs.ts:dueJobs`):

- asks the newest day and the two days before it again (`REFETCH_DAYS = 3`), each day list by date and device
  (`googleAnalyticsCollect.ts:collectDays`, at most `DAYS_PER_STEP = 7` days a step). A day Google has nothing for is
  saved as nought, so it reads as held, and is collected again once Google has it (next point);
- asks once, only while a day of the 92 is held at nought, which of those days Google has visits for now, and collects
  those again whole (`googleAnalyticsLateDays.ts`, since 18 December 2026). One shop's 12 November 2026 had been lost that
  way. A day that really had nobody stays at nought;
- rebuilds This week, Last 2 weeks and This month, each with its dates before, every night
  (`calendarPeriods.ts:DAILY_PERIODS`, `googleAnalyticsCollect.ts:collectPeriod`);
- rebuilds Last 3 months, Last 6 months and Last 12 months only when the last weekly build is 6.5 days old
  (`googleAnalyticsJobs.ts:WEEK_MS`, `googleAnalyticsConnections.weeklyPeriodsAt`);
- builds Last week and Last month once they end, again once settled (`SETTLE_DAYS = 2`) and a final time
  (`FINAL_DAYS = 7`);
- builds the hour lists for Last month (`HOURS_PERIOD = "lastMonth"`) and Insights' 12 months
  (`googleAnalyticsSchema.ts:SERIES_PERIOD = "365"`, `googleAnalyticsJobs.ts:INSIGHTS_YEAR_LISTS`);
- on the weekly run only, asks Google for `hostVisits` and `hostConversions` and runs the tracking health checks
  (GA16).

The flow lists (`landingFlow`, `landingOnward`, `landingRoutes`) and the other shared page lists are built by their own
steps (`googleAnalyticsPageLists.ts`). When each one is rebuilt is unconfirmed.

**Quotas.** Each ask reads Google's allowance (`returnPropertyQuota`). A run keeps a fifth of it back
(`googleAnalyticsBudget.ts:KEPT_BACK`: 2,800 project tokens an hour, 8,000 property tokens an hour, 40,000 property
tokens a day and 24 thresholded asks an hour). When it reaches them it waits an hour and 2 minutes (`afterTheHour`). A
run and its fills stop after 22 hours (`RUN_DAY_MS`). GA3's and GA12's asks don't read the allowance or count against
it.

**How far behind today.** The newest day (`googleAnalyticsConnections.newestDay`) is yesterday in the property's time
zone (`googleAnalyticsJobs.ts:newestWholeDayIn`, `googleAnalyticsConnections.timeZone`, Europe/London when Google gave
none). Each period's dates are worked out from that day (`googleAnalyticsJobs.ts:periodRange`). The Dates menu works out
"today" in London (`calendarPeriods.ts:ukDay`). Today's part-day is never asked. Google's newest 24 to 48 hours can
still change, which is why Hakken asks the newest 3 days again each night.

**What's kept and for how long** (`convex/utils/analyticsHistory.ts`):

- **Day lists** (`googleAnalyticsDays`, a record for each list, device and day): total, channel, event, campaign,
  visitorType, product and landingKind (`googleAnalyticsSchema.ts:DAY_FACT_LISTS`). Kept day by day for 92 days
  (`ANALYTICS_DAYS_KEPT`), the `total` list for 183 (`TOTAL_DAYS_KEPT`).
- **Weeks and months** (`googleAnalyticsHistory`). Past those days, a day rolls into its week (ISO weeks, Monday first)
  up to a year back (`WEEKS_REACH_DAYS = 365`). A week rolls into the month it starts in, up to two years back
  (`HISTORY_REACH_DAYS = 730`). landingKind is kept as days only and goes after 92 days (`DAY_ONLY_LISTS`).
- **A page a day** (`googleAnalyticsPageSeries`, lists landing, page, landingChannel and landingAssistant): day by day
  for 92 days, 550 for a tracked page (`TRACKED_PAGE_DAYS_KEPT`), then weeks and months as above.
- **Period lists** (`googleAnalyticsPeriodSlots`, with their parts in `googleAnalyticsPeriods`): one list for each
  period, "which" (NOW, BEFORE or YEAR), device and country. In this sheet a slot is written `list|period|which|device`,
  with an empty device for Every device and the country left off for the main one. Only the newest build is kept: a new
  build is written whole beside the old, then swapped in.
- **Shared page lists** (`googleAnalyticsSchema.ts:PAGE_FACT_LISTS`, built in `googleAnalyticsPageLists.ts`): each
  page's top 20 rows and the rest as one "(other)" row (`utils/analyticsSharedLists.ts:PAGE_TOP_ROWS = 20`). They feed
  GA7's route chart, GA9's story and GA12's pages.
- **Funnel answers** (`googleAnalyticsLive`, key `funnel:<event>|<period>|<device>`): asked by the nightly run since 18
  December 2026 (`googleAnalyticsActionFunnels.ts:collectEventFunnels`), for every period, device and home country. This
  week, Last 2 weeks and This month come every night, the long ones with the weekly lists and a finished one as it ends and
  settles. The 40 busiest events that don't count (`EVENT_FUNNELS`). Kept 40 days (`FUNNEL_KEPT_MS`). Google counts them in
  an allowance of their own, and a fifth of it is kept back.

**How a chart picks its points** (`googleAnalyticsHistory.ts:readDayPoints`). A point a day inside the 92 days, a week
inside a year and a month inside two years (`analyticsHistory.ts:pointsBetween`). A point with no record is drawn as
nought. The read gives nothing, and the chart says it's still being collected, when the dates start before what's held
(`historyFrom`) or before that list's two years are filled (`historyFilled`).

**Saved tables.** `googleAnalyticsConnections` (status, property, addresses, conversion addresses, time zone, events and
what counts, shop, shop steps, `newestDay`, `oldestDay`, `historyFrom`, `historyFilled`, `pageHistoryFrom`,
`lastCollectedAt`, `weeklyPeriodsAt`, `hostVisits`, `hostConversions`, `health`, the Live lease), `googleAnalyticsDays`,
`googleAnalyticsHistory`, `googleAnalyticsPageSeries`, `googleAnalyticsPeriodSlots`, `googleAnalyticsPeriods`,
`googleAnalyticsLive`, `googleAnalyticsTitles` and `googleAnalyticsQuotaSeen`. Page addresses are kept as numbers
(`~12`) and turned back into addresses by `holdPageRefs.ts:decodePages`.

**Main reads.** In `googleAnalyticsReads.ts`: `analyticsSites`, `analyticsOverview`, `analyticsConversions`,
`analyticsListPage`, `analyticsListAll` and `analyticsTopList`. In `googleAnalyticsChartReads.ts`: `analyticsChart`,
`analyticsPeriodBeforeChart` and `analyticsCampaignChart`. Then `googleAnalyticsOverviewSplits.ts:analyticsOverviewSplit`
and one module for each screen's own parts. Every list read goes through `googleAnalyticsRows.ts:readFor`. It reads the
device's slot. When that's missing but Every device's is held, it answers "LIVE", and the screen shows Every device's
rows with a notice. None of these asks Google.

**Read elsewhere.** Insights → Pages reads GA9's lists and series. The Dashboard, the SEO Report and Ask Hakken read the
same reads (`assistantAnalyticsReads.ts`, `chatAppEyes/googleAnalytics.ts`).

**Every named limit.**

- `convex/utils/analyticsHistory.ts:ANALYTICS_DAYS_KEPT = 92`
- `convex/utils/analyticsHistory.ts:TOTAL_DAYS_KEPT = 183`
- `convex/utils/analyticsHistory.ts:TRACKED_PAGE_DAYS_KEPT = 550`
- `convex/utils/analyticsHistory.ts:WEEKS_REACH_DAYS = 365`
- `convex/utils/analyticsHistory.ts:HISTORY_REACH_DAYS = 730`
- `convex/googleAnalyticsJobs.ts:REFETCH_DAYS = 3`
- `convex/googleAnalyticsJobs.ts:FIRST_DAYS = 90`
- `convex/googleAnalyticsJobs.ts:WEEK_MS = 6.5 days`
- `convex/googleAnalyticsJobs.ts:SETTLE_DAYS = 2`
- `convex/googleAnalyticsJobs.ts:FINAL_DAYS = 7`
- `convex/googleAnalyticsJobs.ts:HOURS_PERIOD = "lastMonth"`
- `convex/googleAnalyticsSchema.ts:SERIES_PERIOD = "365"`
- `convex/googleAnalyticsAgentRun.ts:STAGGER_MS = 5,000`
- `convex/googleAnalyticsAgentRun.ts:MOST_GAP_MS = 2 minutes`
- `convex/googleAnalyticsAgentRun.ts:SPREAD_MS = 12 minutes`
- `convex/googleAnalyticsAgentRun.ts:CONNECTIONS_PER_READ = 500` (websites read at once when a night starts)
- `convex/googleAnalyticsBudget.ts:RUN_DAY_MS = 22 hours`
- `convex/googleAnalyticsBudget.ts:KEPT_BACK` (2,800, 8,000, 40,000 tokens and 24 asks, as above)
- `convex/googleAnalyticsBudget.ts:SEEN_FOR_MS = 10 minutes`
- `convex/googleAnalyticsCollect.ts:DAYS_PER_STEP = 7`
- `convex/googleAnalyticsCollect.ts:STEP_BUDGET_MS = 4 minutes`
- `convex/googleAnalyticsCollect.ts:SPLIT_ROWS = 25,000` (rows past which a list is asked one device at a time)
- `convex/googleAnalyticsCollect.ts:FUNNEL_KEPT_MS = 7 days`
- `convex/googleAnalyticsCollect.ts:DAY_RECORDS_READ = 100`
- `convex/utils/searchConsolePacks.ts:PART_ROWS = 2,000` (rows a saved part)
- `convex/googleAnalyticsLists.ts:LIVE_PARTS = 200`
- `convex/googleAnalyticsLists.ts:UNTAGGED = "(not set)"`
- `convex/utils/analyticsSharedLists.ts:PAGE_TOP_ROWS = 20`
- `convex/utils/analyticsSharedLists.ts:TRIM_KEEP = 100`, `TRIM_ABOVE = 50,000`, `HOLD_ROWS = 100,000`
- `convex/googleAnalyticsHistory.ts:POINT_RECORDS_READ = 600`
- `convex/googleAnalyticsChartReads.ts:DAYS_CHARTED = 30`
- `convex/googleAnalyticsChartReads.ts:CHART_RECORDS_READ = 100`
- `convex/googleAnalyticsReads.ts:TOP_ROWS = 5`
- `convex/googleAnalyticsReads.ts:MOST_TOP_ROWS = 10`
- `convex/googleAnalyticsReads.ts:DOWNLOAD_PART = 4,000`
- `convex/googleAnalyticsRows.ts:FEW_VISITS = 100` (a rate from fewer visits is greyed)
- `convex/utils/channelPicks.ts:BEST_FOR_FLOOR = 100`
- `src/app/(dashboard)/app/sites/_components/siteTableRows.ts:SITE_ROW_CHOICES = 25, 50, 75, 100` (default 25)

Each screen's own limits are listed under it.

## Screens that cost money or ask the source

- **GA3 Live.** Opening it asks Google's Realtime API at once and every minute after: 6 to 8 asks a minute, up to 4
  rounds a minute for each website. It reads no allowance. It pauses after 30 idle minutes and while the tab is hidden.
  Open it only with Anthony's yes, and close it when done.
- **Custom dates and GA12 ask nothing now** (18 December 2026). Custom dates went from the section, and an event's funnel
  comes with the nightly run. Both can be opened freely in a test.
- **GA18 Connection.** Opening `?change=1` as an admin asks Google about 5 times (`changeWhatCounts`). "Use this
  property" asks Google several times. Save starts a collection, and on a changed property clears every figure.
  Disconnect stops collecting. Never press Save, Use this property or Disconnect in a test.
- **The eye on every screen but GA1 and GA18.** Pressing it asks the Insights team's paid model. Say the cost first and
  press it only with Anthony's yes.
- **Viewing saves advice on four screens.** GA5, GA6, GA13 and GA15 save their rule box as the company's advice once a
  day when viewed (`useNoteAdvice`, with `keep` on). It costs nothing, but it writes.
- **GA13's step tick list** saves a setting for the whole company on every tick (`googleAnalyticsShopSteps.ts:saveShopSteps`).
  Never change it in a test.
- **Admin → Agents → the Google Analytics Collector → Run** (not a client screen) asks Google for every connected
  website. Never press it to test a screen.

Reading Google Analytics' own reports to check a figure costs Hakken nothing.

## Traps in this section

1. **One country and the website's own addresses.** Every saved figure is filtered to one country and the ticked
   addresses. Google's own report, unfiltered, shows more. Spot it: GA2.1 is well under Google's Sessions. Set Country
   and Hostname in Google and they meet.
2. **Live isn't filtered.** GA3 counts the whole property, every country and any copy of the website on the same tag.
   Its "usual" is the home country only. Spot it: Live's people well above the usual at a quiet hour. Check Google's
   Realtime by Country.
3. **Long periods can be a week old.** Last 3, 6 and 12 months are rebuilt only weekly, so their lists can end up to 6
   days before the newest day. The day charts read days up to the newest day. Spot it: on those periods a box's total
   and the chart's sum don't match. The period's "to" date shows in the eye and in a download's dates.
4. **The property's day, not London's.** Periods end on yesterday in the property's time zone. Spot it: a property in
   New York has a different "yesterday" in the early morning.
5. **The newest days move.** The newest 3 days are fetched again each night, so yesterday's figure can change tomorrow.
   Google's own report changes for 24 to 48 hours too. Spot it: always compare a day at least 3 days old.
6. **Conversions aren't Google's Key events.** Hakken counts a ticked event's whole history in Event count (Sessions
   when counted once a visit), on the website plus its conversion addresses. Spot it: compare with Explore, Event name
   by Event count, never the Key events column.
7. **"Left" means two things.** GA7's box "Left straight away" is the bounce rate (1 − engaged ÷ visits). GA7's table
   "Left" is visits less those that went on to another page (`landingOnward`). Spot it: the two never agree for one
   page.
8. **Lists don't add up to totals.** Google counts each list on its own, with thresholding and "(other)" rows. Spot it:
   GA4's visits summed are a little off GA2.1. That alone is not a fault.
9. **One sum, four headings.** The counted events' sum is headed Conversions, Events, "Conversions from visits" or
   Purchases on different screens. Spot it: read the heading against the code, not the word.
10. **Conversion rate means two things.** GA10's box is box 2's count ÷ visits, where the count is Sessions for an event
    counted once a visit or Ecommerce purchases. GA12's is the
    visits that did it ÷ visits, or orders ÷ visits for a purchase, since 18 December 2026.
11. **Three "does it sell" rules.** GA2, GA6, GA7 and GA8 call a website a shop when the connection says so or anything
    was bought now or before (`conversionSteps.ts:isShop`). GA4 uses purchases only. GA13 shows only when
    `connection.shop` is true. Spot it: Bought on one screen and Events on another for the same dates.
12. **An old address with custom dates opens on the website's opening period.** Custom dates went on 18 December 2026
    (`useAnalytics.ts:useAnalyticsDates`). Spot it: `period=custom` in the address and This month in the menu.
13. **A device's list not built yet shows Every device.** A missing one-device list answers "LIVE". Most tables show
    Every device's rows with a notice. Some parts show nought or nothing instead: GA5's boxes, GA6's chart and GA13's
    boxes. Spot it: choose Tablet on a website connected this week. Until 18 December 2026 a device nobody used kept
    the last dates it had, shown as the dates chosen. Its list is now emptied (`collectPeriod`) and read as empty
    (`googleAnalyticsRows.ts:slotOf`). A device that never had a list reads as nobody once another device's has the same
    dates. Visits' boxes and Funnel's paths then say 0 and "No visits", not "Still being collected".
14. **Comparisons offer no last year.** Only GA9's conversion explorer offers the same dates last year. Every other
    Compare with offers the dates before or nothing. A day-by-day "before" line is drawn only for This week, Last week,
    Last 2 weeks, This month and Last month (`calendarPeriods.ts:DAY_BEFORE_PERIODS`).
15. **Thresholded and "(other)" are hidden.** Google withholds small groups (age, gender and interests above all) and
    folds long tails into "(other)". The flags are saved (`folded`, `thresholded`, `cut`), but no screen shows them.
    Only the eye reads them. Spot it: GA15's age bars against Google's Demographic details with "Data thresholds
    applied".
16. **Weeks and months drawn as daily averages.** Past 92 days most day charts show a week's or month's total as its
    average for each step, with a hint. GA12's lines card shows the total as one point among days. Since 18 December 2026 a
    month the dates hold only part of is headed by its days on hover ("1 Dec – 10 Dec"), never its name, and the dates
    before are left out of a month that holds other days (`stepScale.ts:monthsMatch`, `datedRows.ts:partMonth`). A week on
    the edge of two spans is drawn in the one holding most of it (`analyticsHistory.ts:pointsBetween`).
17. **Google estimates on a busy website.** Past some thousands of visits Google's own rows add up to more than its
    total: morehandles.co.uk's November channels add up to 30,391 beside 29,960. Days, devices and channels in Hakken do
    the same, by up to 4%. Compare row with row and total with total, or take one day, where both are exact.
18. **Google samples the longest reports.** Last 12 months of events on morehandles.co.uk was worked out by Google from
    80% of its data, and its own screen says so. Google's total and its list of events then differ by up to 2%, and by more
    added up by device. Since 18 December 2026 GA10's boxes, GA10.7 and GA12's all read the total
    (`googleAnalyticsEventReads.ts:asTheBoxes`), so they agree with each other. GA10's hours chart still reads a list of its
    own and can be 2% out on Last 12 months.
19. **With the feature off, the pages send you to the Dashboard.** The queries still answer a platform administrator who
    has stepped into the company, so the figures can be checked and the screens can't.

## Controls

The shared header (`A/[siteId]/layout.tsx`, `A/_components/AnalyticsFilters.tsx`) sits on GA2 to GA15. GA3 has Device
only. GA16, GA17 and GA18 have none.

- **Website switch** (the title, `TitleSwitch`): every website the company owns, when there's more than one. It keeps
  the address's choices.
- **Country** (`country`, a Select): the main home country first, then each other home country kept ready
  (`searchConsoleCountries.ts:searchConsoleCountryChoices`). Every list read moves to that country's slots
  (`googleAnalyticsCountries.ts:keptCountry`). A country not kept ready falls back to the main one with no word. Hidden
  on GA3.
- **Device** (`device`, a Select): Every device, Desktop, Mobile, Tablet. Every read moves to that device's slots. A
  device not built yet shows Every device's (Trap 13).
- **Dates** (`period`, `DatesMenu`): This week, Last week, Last 2 weeks, This month, Last month, Last 3 months, Last 6
  months, Last 12 months (`calendarPeriods.ts:CALENDAR_PERIODS`), each with the days its figures cover, up to the newest
  day held. No custom dates since 18 December 2026. It opens on Last
  month (`OPENING_PERIOD`), or This month when the first day held is after last month began (`openingPeriod`). Rolling
  periods run back from the newest day held (`periodSpan`). Choosing dates drops `step`. Hidden on GA3.
- **Chart step** (`step`, a Select): Daily, Weekly, Monthly. It opens by the dates (`calendarPeriods.ts:stepOf`): Daily
  for the weeks and months, Weekly for 3 and 6 months, Monthly for 12 months. It changes only the charts.
- **The dates before**, where a screen offers Compare with: the week, fortnight or month before; for a rolling period
  the same number of months before (`spanBefore`). Some screens name it by its dates (`beforeNamed`), others in words such as "the month before"
  (Trap 14). Only GA9 offers the same dates last year (`sameDatesYearBefore`: 364 days back for the weeks).
- **No days yet**: when the dates hold no day yet (`PeriodDays` in the layout), the notice "Google Analytics hasn't sent
  any of … days yet; its newest is {day}."
- **The eye** (`SeesStandIn`, top right) on every screen with a website.

What each must change: Country and Device change every figure on the screen, except GA3 (Device only), GA9's countries
(every country), GA10's map when its columns are Device or Country (they ignore the header) and GA14's month chart (one
device, no fallback). Dates change every figure except on GA3, GA16, GA17 and GA18. A screen's own tick lists and
menus are under each screen.

**A filter is a tick list** (18 December 2026; `useTickFilter` in `sites/_components/useSiteParam.ts`, the server's
`utils/picks.ts`). Test each one ticked whole, one tick off, two ticked, and none: none ticked shows no rows and "Nothing
to show for what's ticked. Tick more above the table.", never every row. A tick that isn't in these dates stays in the
menu. On GA7 and GA8 the shop's search, basket and account pages are a choice of their own: Unclassified never brings them. Several ticks sit in the address with commas between, `every` is every one
on a list that opens on some, and an old address with one value still opens on it. The boxes, charts and download that
followed the old menu follow every tick.

## Screens

### GA1. Google Analytics (the website list)

- **Address:** `/app/analytics` · **Opened from:** the main menu, Google Analytics
- **Reads:** `googleAnalyticsReads.ts:analyticsSites` (no arguments) → the company's owned `companyWebsites`,
  `googleAnalyticsConnections` and slots `total|lastMonth|NOW|` and `total|lastMonth|BEFORE|` in
  `googleAnalyticsPeriodSlots` and `googleAnalyticsPeriods`
- **Controls:** search "Find a website…" (word starts of the address, in the browser); headings Website (opening, A to
  Z), Visits, Conversions and Updated (most first) sort; Status doesn't sort; 25, 50, 75 or 100 rows; Download
  (Website, Status, Visits, Conversions). No header menus: the figures are always Last month, Every device, the main
  country.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "1 · your websites"; `convex/googleAnalyticsReads.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA1.1 | Column: Status | Not connected, Choosing a property, Choosing what counts, Connected, Needs reconnecting or Disconnected | Source: none, Hakken's own · Check: no connection or CONNECTING shows Not connected; any other shows `googleAnalyticsConnections.status` | Fetched: none · Saved: `googleAnalyticsConnections.status` · Read: `googleAnalyticsReads.ts:analyticsSites` · Worked out: CONNECTING folded into NOT_CONNECTED | GA2 header, GA18.1 |
| GA1.2 | Column: Visits | Last month's visits, every device | Source: Google Analytics website, the website's property · Report: Reports → Acquisition → Traffic acquisition, total row · Filters: Country = home country, Hostname = own addresses · Dates: last calendar month in the property's time zone · Figure: Sessions | Fetched: `googleAnalyticsCollect.ts:collectPeriod` (list total, sessions) · Saved: `googleAnalyticsPeriods.visits` (slot `total\|lastMonth\|NOW\|`) · Read: `googleAnalyticsReads.ts:analyticsSites` → `figuresOf` · Worked out: sum of the slot's visits | GA2.1 on Last month, Every device |
| GA1.3 | Column: Conversions | Last month's counted events | Source: Google Analytics website · Report: Explore → Free form, rows Event name, value Event count, filtered to the events ticked on GA18 · Filters: Country = home country, Hostname = own and conversion addresses · Dates: last calendar month · Figure: Event count summed (Sessions for an event counted once a visit) | Fetched: `collectPeriod` (list total, each listed event's Event count, Event value and Sessions, read wide) · Saved: `googleAnalyticsPeriods` event counts (slot `total\|lastMonth\|NOW\|`) · Read: `analyticsSites` → `figuresOf` → `googleAnalyticsRows.ts:conversionsOf` · Worked out: sum over counted events of `counts` | GA2.2 on a service website, GA10.1 |
| GA1.4 | Column: Updated | When the last collection ended | Source: none, Hakken's own · Check: the end of the website's last finished run on Admin → Agents → the Google Analytics Collector | Fetched: none · Saved: `googleAnalyticsConnections.lastCollectedAt` · Read: `analyticsSites` · Worked out: shown as a date and time (`formatDateTime`) | GA2 header "Updated" |

- **Recompute:** GA1.2 is the same slot GA2.1 reads on Last month and Every device. GA1.3 is `conversionsOf` over that
  slot.
- **Links:** a row opens GA2 for that website, with the address's choices kept (`analyticsQuery`).
- **States:** loading shows the table's loading rows. No website: "Your company has no website of its own yet. Add one
  in Visibility → Websites." No match: "No website matches that search." A website not connected, or connected with
  Last month not built yet, shows dashes. A failed read shows the dashboard's error screen (`(dashboard)/error.tsx`).
- **Against the source:** open the property in Google Analytics, Reports → Acquisition → Traffic acquisition, last
  month, then add filters Country and Hostname. Sessions there is Visits. For Conversions use Explore with Event name
  and Event count, filtered to the ticked events. The bar says "Last month" for every website, even one whose opening
  period is This month.
- **The eye:** not wired on this screen. `analyticsSites` still returns the eye's figures (`visitsBefore`,
  `conversionsBefore`, `failing`, `checks`, `unknownShare`), and own findings for `googleAnalytics.websites` exist
  (`convex/utils/sees/pageFindings.test.ts:257`), but `A/page.tsx` draws no eye (unconfirmed whether the main header's
  eye shows here).

### GA2. Google Analytics → Overview

- **Address:** `/app/analytics/<siteId>?show&against&came&started&squaresDevice&start&squares&squaresAgainst&split&bands`
  plus the table's `q`, `classification`, `sort`, `dir`, `page`, `rows` · **Opened from:** a row on GA1, the section
  menu "Overview", the website switch
- **Reads:**
  - `googleAnalyticsReads.ts:analyticsOverview` (siteId, period, device, country) → slots `total|<period>|NOW|<device>`
    and `…|BEFORE|…`; lists `landing` and `channel` for the eye's "changed most"; Search Console's last 30 days for
    the eye
  - `analyticsOverview` again with Last 12 months and Every device, only to choose 100 or 1,000 squares
  - `googleAnalyticsOverviewSplits.ts:analyticsOverviewSplit` four times (split channel, kind, device, visitorType) →
    slots `channel`, `landing` (by classification), `total` for each device and `visitorType`, NOW and BEFORE, falling
    back to Every device
  - `analyticsListPage` (list channel, visits most first, 25 rows), for the dates in words
  - `googleAnalyticsChartReads.ts:analyticsChart` and `analyticsPeriodBeforeChart` → `googleAnalyticsDays` and
    `googleAnalyticsHistory`, list total
  - the table: `analyticsListPage` (list landing) and `analyticsListAll` for its download; the eye's own
    `analyticsListPage` (list landing, visits most first, 25 rows, `leaveOut`)
  - `googleAnalyticsConnect.ts:googleAnalyticsStatus` (shop, events)
- **Controls:**
  - Day chart Show (`show`): Visits (opening), Page views, Pages a visit, Seconds a visit, Stayed, "Left straight away,
    out of 100 visits". A shop adds Times added to basket, Times started checkout, Bought, Bought for every 100 visits
    and Conversions. Any other website adds Events, Events for every 100 visits and its 4 busiest counted events
    (`OverviewParts.tsx:BUSIEST_EVENTS = 4`). Each changes the line drawn.
  - Day chart Compare with (`against`): the dates before (named) or No comparison. Offered only when the dates before
    are held day by day (`DAY_BEFORE_PERIODS`). No last year. A longer month's last days are left off the line, and the
    boxes still count them.
  - Squares, one at a time (choosing one clears the others): Came from (`came`, channels with 100 visits or more,
    `CAME_FROM_FLOOR = 100`), Started on (`started`, a classification), Device (`squaresDevice`, fixed to the header's
    device when one is chosen). A shop adds "Out of every 100" (`start`): Visits, Visits that stayed, Visits that added
    to a basket, Visits that started checkout. Any other website adds Show (`squares`): visits, or "How people got in
    touch". Compare with (`squaresAgainst`): the dates before, Your whole website or No comparison. No last year.
  - Bands: Split by (`split`): Where from, Classification, Device, New or returning. Compare with (`bands`): Bought,
    Added to basket, Started checkout or Conversions on a shop; Events or a busy event on any other; Page views; "Visits
    in {the dates before}" when held. Pressing a band lights it up.
  - Top pages: search "Find a page" (inside the box), Classification (a tick list since 18 December 2026), sort headings, 25 to 100
    rows, Download.
- **Automated tests:** `A/overviewPage.test.tsx` (boxes, day chart, squares, bands); `A/googleAnalyticsLook.test.tsx`
  "2 · Overview, a shop" and "2 · Overview, a service business"; `A/googleAnalyticsHeaderLook.test.tsx`;
  `convex/googleAnalyticsReads.test.ts`, `convex/googleAnalyticsOverviewReads.test.ts`,
  `convex/googleAnalyticsHistory.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass on its figures, fault 9. Fault 1 was fixed the same day. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA2.1 | Box: Visits | Visits over the dates, with "N more (or fewer) visits than {before}" | Source: Google Analytics website, the website's property · Report: Reports → Acquisition → Traffic acquisition, total row · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `googleAnalyticsCollect.ts:collectPeriod` (list total, sessions) · Saved: `googleAnalyticsPeriods.visits` (slot `total\|<period>\|NOW\|<device>`) · Read: `googleAnalyticsReads.ts:readOverview` → `figuresOf` · Worked out: sum of the slot's visits; the line is now less the BEFORE slot's | GA1.2, GA7.1, GA15.1 |
| GA2.2 | Box: Bought (a shop) or Events (any other website) | What was bought, or the counted events, with "{rate} for every 100 visits", "It was {was} in {before}" and "with N more (or fewer) sales" | Shop: Source: Google Analytics website · Report: Reports → Monetisation → Ecommerce purchases, total · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Ecommerce purchases. Other: Source: Google Analytics website · Report: Explore → Free form, Event name by Event count, the ticked events · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count (Sessions for an event counted once a visit), summed | Fetched: `collectPeriod` (list total: ecommercePurchases and each listed event's Event count and Sessions, read wide) · Saved: `googleAnalyticsPeriods.purchases` and event counts (slot `total\|…\|NOW`) · Read: `readOverview` → `figuresOf` → `conversionsOf` · Worked out: purchases, or the sum of counted events' `counts`; rate = done ÷ visits × 100 to one place; shop chosen by `conversionSteps.ts:isShop` | GA1.3, GA10.1, GA10.2 |
| GA2.3 | Box: Biggest change | The channel whose visits moved most against the dates before | Source: Google Analytics website · Report: Reports → Acquisition → Traffic acquisition, Session default channel group, compare to the preceding period · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions change (AI assistant sources taken out of Referral and Unassigned by hand) | Fetched: `collectPeriod` (list channel: Session default channel group and Session source) · Saved: `googleAnalyticsPeriods.visits` (slots `channel\|…\|NOW` and `BEFORE`) · Read: `googleAnalyticsOverviewSplits.ts:readOverviewSplit` (split channel) · Worked out: rows grouped by `utils/aiAssistants.ts:channelOf`; `utils/channelPicks.ts:biggestChange`, the largest gap, ties by visits then name | GA4.4 |
| GA2.4 | Box: Sells best (a shop) or Best for events | The channel with the most bought (or events) for every 100 visits, beside the website's rate | Source: none, Hakken's own · Check: from Traffic acquisition's Sessions and Ecommerce purchases (or the ticked events) by channel, keep channels of 100 visits or more, needs two of them, then pick the highest per 100; work three rows by hand | Fetched: as GA2.3 · Saved: as GA2.3 · Read: `readOverviewSplit` (split channel) · Worked out: `channelPicks.ts:bestFor` (`BEST_FOR_FLOOR = 100`) | GA4.3 |
| GA2.5 | Chart: "{name} each day" (or week, or month) | The chosen measure for each step | Source: Google Analytics website · Report: Explore → Free form, rows Date, values Sessions, Views, Engaged sessions, Event count (and Event name filtered to add_to_cart, begin_checkout or purchase) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: the measure chosen | Fetched: `googleAnalyticsCollect.ts:collectDays` (list total, by date and device) · Saved: `googleAnalyticsDays` (list total), then `googleAnalyticsHistory` · Read: `googleAnalyticsChartReads.ts:readChart` → `googleAnalyticsHistory.ts:readDayPoints` · Worked out: a point a step; ratios from the step's summed parts (`ratioPoints`); Left = (visits − engaged) ÷ visits × 100; shop steps are each event's `eventTimes`; on Monthly, `stepScale.ts:splitAtMonths` shares a week that runs into the next month between the two by its days, since 18 December 2026 | GA7.5, GA10.5 |
| GA2.6 | Chart: the dates before (grey dashed line) | The same measure over the dates before, laid over the dates chosen | Source: Google Analytics website · Report: as GA2.5 · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: the dates before · Figure: as GA2.5 | Fetched: as GA2.5 · Saved: as GA2.5 · Read: `googleAnalyticsChartReads.ts:readPeriodBeforeChart` · Worked out: each day moved forward by the period's length; drawn only when every point is a day | GA7.5, GA10.5 |
| GA2.7 | Squares: "Out of every 100 visits" | How visits ended. A shop: Left straight away, Looked around then left, Added to basket then left, Started checkout then left, Bought. Any other: Left straight away, Looked around then left, Clicked to get in touch, Sent a form | Source: Google Analytics website · Report: Explore → Free form, rows Session default channel group (or Landing page, or Device category), values Sessions and Engaged sessions, plus a filter on Event name for each step with Sessions · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions with each event | Fetched: `collectPeriod` (lists channel, landing, total and visitorType, with each event's Sessions) · Saved: `googleAnalyticsPeriods` `visits`, `engaged`, `eventVisits` · Read: `readOverviewSplit` · Worked out: `conversionSteps.ts:shopSteps` or `serviceSteps` (events sorted into clicks and forms by name), then `endingsOf` (each step less the next), scaled to 100, or 1,000 when under 2 in 100 visits converted over 12 months (`squaresOutOf`) | none |
| GA2.8 | Bands: "Who visits, and who buys" (or "who gets in touch") | Where 100 visits came from beside where 100 sales (or events) came from | Source: none, Hakken's own · Check: from Traffic acquisition (or Landing page, Device category, New vs returning), each row's share of all Sessions beside its share of all Ecommerce purchases; work three rows by hand | Fetched: as GA2.7 · Saved: as GA2.7 · Read: `readOverviewSplit` (the split chosen) · Worked out: each row ÷ the rows' sum × 100 (`HundredStrips`) | none |
| GA2.9 | Table: Top pages | The pages people started on: Page, Visits, Up or down, Left straight away, Bought (or Events) | Source: Google Analytics website · Report: Reports → Engagement → Landing page · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Bounce rate, Ecommerce purchases (or the ticked events' Event count) | Fetched: `collectPeriod` (list landing: Landing page) · Saved: `googleAnalyticsPeriods` (slot `landing\|…\|NOW` and `BEFORE`) · Read: `googleAnalyticsReads.ts:readListPage` → `readAnalyticsList` → `googleAnalyticsRows.ts:shown` · Worked out: change = (visits − before) ÷ before; left = 1 − engaged ÷ visits; search, basket and account pages left out by default (`isShopPage`) | GA7.7, GA9.2 |

- **Recompute:** GA2.1 is the sum of GA2.5's Visits points only on the short periods (Trap 3). GA2.7's five stages add up
  to 100. GA2.9's visits, summed, come near GA2.1 but never exactly (Trap 8).
- **The table:** opens on Visits, most first. Every heading sorts on the server. A row opens GA9 when its key starts with
  `~`; "No page recorded" opens nothing. Download columns from `A/_components/AnalyticsListScreen.tsx:CSV_COLUMNS`.
- **Every chart:** the day chart (`DaysChart`, 280 high) has a hover readout and a CSV; a missing day is drawn as
  nought; weeks and months past 92 days are drawn as their average for each step. The squares (`HundredGrid`) and bands
  (`HundredStrips`) have a hover readout for each group. Neither offers last year.
- **Links:** Visits box → GA15; Bought → GA13; Events → GA10; Biggest change and Sells best → GA5 for that channel (GA4
  when there's none); the squares' "more" link → GA10 or GA7; the bands' "more" link → GA4, GA8 or GA15; a table row →
  GA9; the eye's links to GA4, GA7, GA8, GA10, GA13, GA15 and GA16.
- **States:** loading shows grey pulses. "Your figures for these dates are on their way." while the slots aren't built.
  Nothing counted shows `NothingCounted`, with a button to GA18 `?change=1`. Not connected shows `AnalyticsGate`. Under
  100 visits the squares and bands add a "rough" note (`ROUGH_GUIDE = 100`). A device not built shows Every device's
  rows with a notice. A failed read shows the dashboard's error screen.
- **Against the source:** in Google Analytics, open Reports → Acquisition → Traffic acquisition for the same dates,
  with filters Country, Hostname and Device category. Sessions is Visits, Bounce rate is Left straight away and
  Ecommerce purchases is Bought. For events use Explore. Known gaps: the standard filters; counted events against Key
  events; purchases read on the conversion addresses too; the property's time zone; Google's last 48 hours.
- **The eye:** entry `googleAnalytics.overview` (`convex/utils/sees/screenEntries/googleAnalytics.ts:37`); own findings
  `convex/utils/sees/own/googleAnalyticsOverview.ts:overviewFindings` (registered in `own/googleAnalytics.ts:692`);
  fixture tests `convex/utils/sees/googleAnalyticsPeriods.test.ts:254-257` (a shop, a service business and a small
  website, on every period).

### GA3. Google Analytics → Live

- **Address:** `/app/analytics/<siteId>/live?device&view&q&sort&dir&page` · **Opened from:** the section menu "Live", the
  eye's links on other screens
- **Reads:**
  - the action `googleAnalyticsRealtime.ts:askGoogleAnalyticsRealtime` (siteId, device, list = the table's view), every
    minute → Google's Realtime API. It needs a connected property and the slot `total|lastMonth|NOW|`
    (`googleAnalyticsLive.ts:liveTarget`). It writes only the lease on `googleAnalyticsConnections`
    (`realtimeWindowStartedAt`, `realtimeCountInWindow`, `realtimeActiveLeaseId`, `realtimeActiveUntil`). Page titles
    are matched to saved addresses by `googleAnalyticsLivePages.ts:livePagesOf` (`holdPages`, by title)
  - `googleAnalyticsLiveUsual.ts:analyticsLiveUsual` (siteId, device, `at` = the ask's hour) → slot
    `total|lastMonth|NOW|<device>`, `readDayPoints` (total), the page list's top 50 by views, slots `eventHour` and
    `totalHour` and the three device totals. Always Last month and the home country
  - `googleAnalyticsPageKindViews.ts:analyticsPageKindViews` (Last month, device, `shopApart`) for the eye's map
    comparison
- **Controls:** Device (header; changes every ask and the usual). View (`view`, a `SiteViewSwitch`): Pages, Places,
  Devices, Events; it changes the table and asks again at once. Search (`q`, in the browser). Sort (`sort`, `dir`):
  opens on People (Times for Events); names A to Z, figures most first. Rows 25 to 100 (`page`). "Carry on" after a
  pause. Downloads on the chart and table. No dates and no country.
- **Automated tests:** `A/[siteId]/live/page.test.tsx` (about 20); `A/_components/liveTiming.test.ts`;
  `A/googleAnalyticsSecondRoundLook.test.tsx` "14 · Live"; `convex/googleAnalyticsReads.test.ts` "Live (GA34)";
  `convex/googleAnalyticsLiveUsual.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA3.1 | Update line | "Next update in…", asking, updating or behind, with a live dot | Source: none, Hakken's own · Check: counts down 60 seconds from each answer (`liveTiming.ts:ASK_EVERY_MS`) | Fetched: none · Saved: none · Read: the screen's own timer · Worked out: asked-at + 60 seconds | none |
| GA3.2 | Box: Now | People on the website in the last 5 minutes | Source: Google Analytics Realtime API · Report: `runRealtimeReport`, minute range 4 to 0 · Filters: Device category as chosen; no country, no hostname · Dates: the 5 minutes before the ask · Figure: activeUsers | Fetched: `askGoogleAnalyticsRealtime` (ask `now`) · Saved: none · Read: the action's answer · Worked out: as Google sent it | none |
| GA3.3 | Box: Busiest page | The page with the most people, by its address (title on hover), or its title when no address is held | Source: Google Analytics website · Report: Reports → Realtime pages, Page title and screen name · Filters: Device category as chosen · Dates: last 30 minutes · Figure: Active users | Fetched: ask `pages` (unifiedScreenName, activeUsers, screenPageViews, 250 rows) · Saved: none · Read: the answer, titles matched by `livePagesOf` (`PAGES_OF_A_TITLE = 25`, the busiest of several) · Worked out: the first known page by people | GA3.8 |
| GA3.4 | Box: Busiest town | The town with the most people, "{people} of {all}" | Source: Google Analytics website · Report: Realtime overview, the City card · Filters: Device category as chosen · Dates: last 30 minutes · Figure: Active users | Fetched: ask `places` (city, activeUsers) · Saved: none · Read: the answer · Worked out: the first known city | GA3.8 (Places) |
| GA3.5 | Box: Newest conversion | The last counted event and how many minutes ago | Source: Google Analytics website · Report: Realtime overview, Event count by Event name · Filters: Device category as chosen, Event name = a ticked event · Dates: last 30 minutes · Figure: Event count | Fetched: ask `conversions` (eventName and minutesAgo, eventCount, counted events only) · Saved: none · Read: the answer · Worked out: the smallest minutes ago with a count | GA3.8 (Events) |
| GA3.6 | Chart: People each minute | 30 bars, oldest on the left | Source: Google Analytics website · Report: Realtime overview, active users per minute · Filters: Device category as chosen · Dates: last 30 minutes · Figure: Active users | Fetched: ask `minutes` (minutesAgo, activeUsers) · Saved: none · Read: the answer · Worked out: a missing minute drawn as nought | none |
| GA3.7 | The last half hour against a usual half hour | People, views, conversions and "conversions at this time", now against the usual, with the change from a usual of 5 or more and a verdict | Now: Source: Google Analytics Realtime API · Report: `runRealtimeReport`, minutes 29 to 0 · Filters: Device category as chosen · Dates: last 30 minutes · Figure: activeUsers, screenPageViews. Usual: Source: none, Hakken's own · Check: last month's total ÷ (its days × 48); "at this time" = the same weekday and hour's total ÷ (that weekday's count × 2) | Fetched: ask `last`; the usual from `collectPeriod` (lists total, eventHour, totalHour for Last month) · Saved: `googleAnalyticsPeriods` (slots `total\|lastMonth\|NOW\|<device>`, `eventHour`, `totalHour`) · Read: `googleAnalyticsLiveUsual.ts:analyticsLiveUsual` · Worked out: `HALF_HOURS = 48`; no change shown under `utils/liveFigures.ts:LEAST_USUAL_FOR_A_VERDICT = 5` | none |
| GA3.8 | Table | Pages (Page, People, Views), Places (Place, People), Devices (Device, People) or Events (Event, Times) | Source: Google Analytics website · Report: Realtime pages, or the Realtime overview's City, Device category and Event name cards · Filters: Device category as chosen · Dates: last 30 minutes · Figure: Active users, Views, Event count | Fetched: asks `pages`, `places` and `chosen` (deviceCategory or eventName) · Saved: none · Read: the answer · Worked out: as Google sent it; a page by its matched address | GA3.3, GA3.4, GA3.5 |
| GA3.9 | Map: What people are looking at | Views in the last half hour by classification | Source: none, Hakken's own · Check: add the Pages view's Views by each page's classification | Fetched: ask `pages` · Saved: none · Read: the answer, kinds from `pageKinds.ts:readPageKinds` · Worked out: views summed by kind, pages with views only | GA3.8 |

- **The table:** a page shows as a blue address (`PageLinkCell`) opening GA9; a page with no saved address shows its
  title over "No address saved". Places, devices and events open nothing. The bar notes "one person can be on several
  pages". CSV: the columns shown, plus Address for pages.
- **Every chart:** the minute bars (170 high, drawn at the measured width) and the against bars have a hover readout and
  a CSV. The map has a hover. No chart has a comparison with earlier dates.
- **Links:** a page row → GA9 (`analyticsPageKey` finds the page by address); the eye's links to GA10, GA7, GA8, GA4 and
  GA16.
- **States:** the first ask shows "asking" with blank boxes. NOT_CONNECTED (also when the Last month slot is missing)
  shows the not-connected notice. FAILED or GOOGLE_BUSY (a second viewer or Ask Hakken holding the lease) shows the
  busy notice. Paused after 30 idle minutes (`PAUSE_AFTER_MS`) shows Carry on. Nobody on the website shows its own words.
  A device with no usual held shows a note that the usual is every device.
- **Against the source:** Google Analytics → Reports → Realtime overview and Realtime pages, with a Device category
  comparison when a device is chosen. Known gaps: Live is the whole property and every country (Trap 2); pages are by
  title, matched to an address as a best guess; the usual is the home country only; Realtime figures are revised later
  by Google. Compare within the same minute, as the figures move.
- **The eye:** entry `googleAnalytics.live` (`screenEntries/googleAnalytics.ts:63`); own findings
  `own/googleAnalytics.ts:liveFindings`; fixture tests `googleAnalyticsPeriods.test.ts` from line 374 (busy, quiet, real,
  nobody). `keep` is off: the rule box is never saved.
- **Limits:** `liveTiming.ts:ASK_EVERY_MS = 60,000`, `CHECK_EVERY_MS = 5,000`, `PAUSE_AFTER_MS = 30 minutes`;
  `googleAnalyticsRealtime.ts:LIVE_WINDOW_MS = 60,000`, `LIVE_BUNDLES_PER_WINDOW = 4`, `LIVE_LEASE_MS = 120,000`,
  `MINUTES = 30`, `TITLES_LOOKED_UP = 1,000`, `PAGES_HANDED_ON = 50`; `googleAnalyticsLiveUsual.ts:USUAL_PERIOD =
  "lastMonth"`, `HALF_HOURS = 48`, `USUAL_PAGES = 50`; 250 rows an ask.

### GA4. Google Analytics → Channels

- **Address:** `/app/analytics/<siteId>/channels?lines&events&split&count&compare-squares&square-channels&square-kinds&steps`
  plus the table's `q`, `sort`, `dir`, `page`, `rows` · **Opened from:** the section menu "Channels", back from GA5,
  the eye's links
- **Reads:**
  - `googleAnalyticsReads.ts:analyticsListPage` (list channel, visits most first, 100 rows,
    `eyeData/googleAnalyticsChannels.ts:EVERY_CHANNEL = 100`) → slots `channel|<period>|NOW|<device>` and `BEFORE`; a
    missing device answers "LIVE" and the screen reads Every device
  - `analyticsOverview` (the website's visits and purchases, for shares and whether it sells)
  - `googleAnalyticsChannelPageReads.ts:analyticsChannelsEachDay` → slot `total|<period>|NOW|`, `readChannelPoints`
    (list channel) now and before
  - `googleAnalyticsChannelPageReads.ts:analyticsChannelSquares` twice: split kind (`landingChannel` and
    `landingAssistant` slots through `eachLandingByChannel`) and split device (`channel` slots for each device)
  - `googleAnalyticsChannelPageReads.ts:analyticsChannelSteps`, on a shop only → slots `channel` and `total`, NOW
  - the table: `analyticsListPage` (list channel) and `analyticsListAll` for the download
- **Controls:**
  - Day chart's channels (`lines`, a tick list): opens on the 4 busiest (`ChannelsParts.tsx:FIRST_LINES = 4`); the
    rest fold into a grey "Everything else" line.
  - Day chart's events (`events`, a tick list): with events ticked, each line counts those events instead of visits
    (the menu's words unconfirmed).
  - Squares split (`split`): Classification or Device. Count (`count`): Visits, Bought, Bought for every 100 or
    Conversions on a shop; Visits, Conversions or Conversions for every 100 on any other. Compare with
    (`compare-squares`): No comparison or the dates before (named), only when held. No last year. Rows and columns
    (`square-channels`, `square-kinds`, tick lists).
  - Steps (`steps`, a Select, a shop only): Everywhere, or one channel of 100 visits or more.
  - Table: search "Find a channel…" inside the box, sort headings, 25 to 100 rows, Download.
- **Automated tests:** `A/channelsPageLook.test.tsx`; `convex/googleAnalyticsChannelPageReads.test.ts`,
  `convex/googleAnalyticsReads.test.ts`, `convex/googleAnalyticsHistory.test.ts`, `convex/googleAnalyticsCountries.test.ts`,
  `convex/utils/channelPicks.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA4.1 | Box: Most visits | The busiest channel and its share of all visits | Source: Google Analytics website · Report: Reports → Acquisition → Traffic acquisition, Session default channel group · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, top row ÷ total | Fetched: `collectPeriod` (list channel) · Saved: `googleAnalyticsPeriods.visits` (slot `channel\|…\|NOW`) · Read: `readListPage` → `readAnalyticsList` (rows grouped by `displayChannel`) · Worked out: top row ÷ GA2.1's visits, held to 100% at most | GA4.8 |
| GA4.2 | Box: Most bought (a shop) or Most events | The channel with the most purchases, or the most counted events | Source: Google Analytics website · Report: Traffic acquisition, Session default channel group · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Ecommerce purchases, or Event count of the ticked events | Fetched: as GA4.1 (events and purchases read wide) · Saved: `googleAnalyticsPeriods.purchases` and event counts · Read: as GA4.1 · Worked out: the highest row | GA4.8 |
| GA4.3 | Box: Sells best or Best for events | Per 100 visits against the website's rate | Source: none, Hakken's own · Check: as GA2.4 | Fetched: as GA4.1 · Saved: as GA4.1 · Read: as GA4.1 · Worked out: `channelPicks.ts:bestFor` | GA2.4 |
| GA4.4 | Box: Biggest change | The largest change in visits, a channel now gone included; the hover names the dates before | Source: Google Analytics website · Report: Traffic acquisition, compare to the preceding period · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions change | Fetched: as GA4.1 (NOW and BEFORE) · Saved: as GA4.1 · Read: as GA4.1 (`gone` for channels with none now) · Worked out: `channelPicks.ts:biggestChange` | GA2.3 |
| GA4.5 | Chart: Channels each day | Visits (or the ticked events) a step, a line a channel | Source: Google Analytics website · Report: Explore → Free form, rows Date and Session default channel group, value Sessions · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectDays` (list channel, by date and device) · Saved: `googleAnalyticsDays` (list channel), then `googleAnalyticsHistory` · Read: `googleAnalyticsChannelPageReads.ts:analyticsChannelsEachDay` → `readChannelPoints` · Worked out: rows grouped by channel; events are counted as each day was kept (`eventUnits`), as GA12.11; a week on Monthly is shared as GA2.5 | GA5.5 |
| GA4.6 | Squares | Channels by classification or device, shaded by rate (only squares of 30 visits or more, `SHADE_FLOOR`) | Source: Google Analytics website · Report: Explore → Free form, rows Session default channel group and Landing page (or Device category), values Sessions and Ecommerce purchases (or Event count) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions and the count chosen | Fetched: `collectPeriod` (lists landingChannel, landingAssistant, channel by device) · Saved: `googleAnalyticsPeriods` · Read: `analyticsChannelSquares` · Worked out: the 7 busiest classifications apart, the rest as "Other groups" (`SQUARE_KINDS = 7`) | none |
| GA4.7 | Steps (a shop) | Visits, then visits that added to basket, started checkout and bought, for one channel or all | Source: Google Analytics website · Report: Explore → Free form, rows Session default channel group, value Sessions, filtered on Event name add_to_cart, begin_checkout, then purchase · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list channel, with the shop's events' Sessions) · Saved: `googleAnalyticsPeriods` `eventVisits` · Read: `analyticsChannelSteps` · Worked out: `googleAnalyticsRows.ts:shopStepsOf`, each step held at or under the one before; untracked steps left out | GA4.8 |
| GA4.8 | Table | A shop: Came from, Visits, Left at once, Basket, Checkout, Bought. Any other: Came from, Visits, Left at once, Events. Short headings since 18 December 2026, so it fits 1,330 wide; each heading's hover says the whole of it | Source: Google Analytics website · Report: Traffic acquisition, Session default channel group (Explore for the basket and checkout Sessions) · Filters: Country = home country, Hostname = own addresses (and conversion addresses for events and purchases), Device category as chosen · Dates: as chosen · Figure: Sessions, Bounce rate, Sessions with add_to_cart, Sessions with begin_checkout, Ecommerce purchases, or Event count | Fetched: `collectPeriod` (list channel) · Saved: `googleAnalyticsPeriods` (slot `channel\|…\|NOW`) · Read: `readListPage` → `readAnalyticsList` · Worked out: rows grouped by `displayChannel`, AI assistant sources moved out of Referral and Unassigned into "AI assistants" | GA2.3, GA5.1 |

- **The table:** opens on Visits, most first. Every heading sorts on the server; Left straight away sorts fewest first.
  A row opens GA5 for that channel. Empty: "No visits in these dates." The download has the same columns.
- **Every chart:** the day chart (`DaysChart`, 240 high) has a hover readout and no comparison; past 92 days a week or
  month is drawn as its average for each step; while collecting it says "Still being collected." The squares
  (`ConversionsMap`) have a hover, a CSV and rows that open GA5; Compare with offers only the dates before. The steps
  chart (`StepFlowChart`) has no comparison (its hover unconfirmed).
- **Links:** table rows and square rows → GA5; the eye's links to GA6, GA7, GA8, GA10 and GA16.
- **States:** a device not built reads Every device, and the day chart says "Still being collected." Nothing at all
  (`every.total` nought) hides the three chart cards. Squares not built answer `collecting`. Steps are hidden on a
  website that doesn't sell. A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Reports → Acquisition → Traffic acquisition, Session default channel
  group, same dates, standard filters. Known gaps: assistant sources (ChatGPT, Perplexity, Gemini, Copilot, Claude and
  others, `AI_ASSISTANT_SOURCES`) are moved into one "AI assistants" row, so Google's Referral and Unassigned rows are
  bigger; Events are the ticked events, not Key events; Added to basket and Started checkout are sessions, found only in
  Explore; whether it sells uses purchases only here (Trap 11).
- **The eye:** entry `googleAnalytics.channelsPage` (`screenEntries/googleAnalytics.ts:83`); own findings
  `own/googleAnalyticsChannels.ts:channelsFindings`; fixture `googleAnalyticsPeriods.test.ts:258` (More Handles). `keep`
  is off.
- **Limits:** `ChannelsParts.tsx:FIRST_LINES = 4`, `SHADE_FLOOR = 30`; `eyeData/googleAnalyticsChannels.ts:EVERY_CHANNEL
  = 100`; `googleAnalyticsChannelPageReads.ts:SENT_TWICE_FROM = 50`, `SQUARE_KINDS = 7`; `utils/campaignActions.ts:MOST_ACTIONS
  = 4`, `NEARLY_THE_SAME = 0.05`.

### GA5. Google Analytics → Channels → a channel

- **Address:** `/app/analytics/<siteId>/channels/channel?key=<channel>&measure&view&group&filed&counted` plus each
  table's search, sort and page keys · **Opened from:** a row or a square row on GA4, GA2's Biggest change and Sells
  best boxes, the eye's steps
- **Reads** (each waits for `newestDay` and a `key`):
  - `googleAnalyticsChannelReads.ts:analyticsChannelTop` (args, channel) → slots `channel` NOW and BEFORE (the device
    chosen), `firstChannel` NOW and BEFORE (every device), `landingChannel` and `landingAssistant` through
    `channelLanding` (falling back to every device). For the eye it also reads `channel|last3Months|NOW/BEFORE/YEAR|` and 12
    months of points. It answers `PREPARING` when the device's `channel` slot is missing, with no fallback
  - `googleAnalyticsChannelReads.ts:analyticsChannelDays` → slots `total` NOW and BEFORE, `readChannelPoints` now and
    before; the top 4 sources (`SOURCE_LINES = 4`)
  - `googleAnalyticsChannelReads.ts:analyticsChannelEvents` (the Key events view) → slots `channel` NOW and BEFORE,
    `channelLanding` NOW
  - the tables: `analyticsListPage` with list landing (channel, group), groups (channel) or source (channel, `filed`)
  - writes: `hakkenAdvice.noteAdvice` once a day on viewing (`keep` on)
- **Controls:**
  - Measure (`measure`, a `SiteViewSwitch`): visits, dwell time or conversions on the day chart. Not on AI assistants.
  - Table view (`view`, a `SiteViewSwitch`, "Show:"): Landing pages, Classifications, Key events, Sources (Assistants
    on AI assistants, which opens there). Sources shows only with more than one source or a rest, and always on AI assistants.
  - Classification (`group`, a tick list since 18 December 2026, "Every classification"): narrows Landing pages.
  - Filed as (`filed`, a tick list since 18 December 2026, "Every channel", AI assistants only): All, AI Assistant, then each
    channel Google filed an assistant under in the dates chosen.
  - Key events (`counted`, a tick list since 18 December 2026): all, counted, not counted.
  - Each table: search inside its box, sort headings, pager, Download.
- **Automated tests:** `A/channelPagesLook.test.tsx`; `convex/googleAnalyticsChannelReads.test.ts`,
  `convex/googleAnalyticsReads.test.ts`, `convex/googleAnalyticsSecondRoundLoad.test.ts`,
  `convex/googleAnalyticsFigures.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. AI assistants only. Pass on its figures, fault 12; its charts by classification not checked. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA5.1 | Box: Visits | The channel's visits, with a line against the dates before | Source: Google Analytics website · Report: Traffic acquisition, filter Session default channel group = the channel · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list channel) · Saved: `googleAnalyticsPeriods.visits` (slot `channel\|…\|NOW\|<device>`) · Read: `googleAnalyticsChannelReads.ts:readChannelTop` · Worked out: the channel's rows summed (assistant sources moved to AI assistants) | GA4.8 |
| GA5.2 | Box: Conversions | Counted events from the channel. The (i) says how many that is for every 100 visits, beside the website's. Never a percent, as one visit can make several | Source: Google Analytics website · Report: Explore → Free form, Session default channel group by Event name, Event count, the ticked events · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count (Sessions for once-a-visit events) | Fetched: as GA5.1 (events read wide) · Saved: event counts in the same slot · Read: `readChannelTop` · Worked out: `conversionsOf` summed; ÷ visits × 100 (`formatPer100`) | GA4.8 |
| GA5.3 | Box: Conversions it started | Counted events of people who first came by this channel, every device always | Source: Google Analytics website · Report: Reports → Acquisition → User acquisition, First user default channel group · Filters: Country = home country, Hostname = own addresses · Dates: as chosen · Figure: Event count of the ticked events (Key events column only matches if marked all along) | Fetched: `collectPeriod` (list firstChannel) · Saved: `googleAnalyticsPeriods` (slot `firstChannel\|…\|NOW\|`) · Read: `readChannelTop` · Worked out: `conversionsOf` on the channel's row | none |
| GA5.4 | Box: Dwell time (Filed elsewhere on AI assistants) | Seconds engaged a visit beside the website's, with the engaged share. On AI assistants, the share Google filed outside "AI Assistant" | Source: Google Analytics website · Report: Traffic acquisition, the channel · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: User engagement duration ÷ Sessions; Engaged sessions ÷ Sessions | Fetched: as GA5.1 · Saved: `googleAnalyticsPeriods.seconds`, `.engaged` · Read: `readChannelTop` · Worked out: seconds ÷ visits; on AI assistants visits filed elsewhere ÷ visits | GA5.9 |
| GA5.5 | Chart: the day chart (not AI assistants) | The measure a step in orange, the dates before as a grey dashed line, dots on conversion days | Source: Google Analytics website · Report: Explore → Free form, rows Date, filter the channel · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen, and the dates before · Figure: Sessions, User engagement duration ÷ Sessions, or Event count | Fetched: `collectDays` (list channel) · Saved: `googleAnalyticsDays`, then `googleAnalyticsHistory` · Read: `analyticsChannelDays` → `readChannelPoints` · Worked out: a missing day is nought now and a gap before; past 92 days the step's average | GA4.5 |
| GA5.6 | Chart: AI assistants a day (week, month) | Stacked bars, one an assistant plus "Others", now only | Source: Google Analytics website · Report: Explore → Free form, rows Date and Session source, filtered to the assistants · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectDays` (list channel) · Saved: as GA5.5 · Read: `analyticsChannelDays` (`days.sources`) · Worked out: the 4 busiest sources apart | GA5.13 |
| GA5.7 | Chart: Where it lands, by classification | Bars now (orange) against before (grey); hover gives visits and conversions | Source: Google Analytics website · Report: Reports → Engagement → Landing page, filter the channel · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions by landing page, grouped by Hakken's classification by hand | Fetched: `collectPeriod` (lists landingChannel, landingAssistant) · Saved: `googleAnalyticsPeriods` · Read: `readChannelTop` → `channelLanding` · Worked out: pages grouped by `googleAnalyticsChannelReads.ts:classifierFor`; says when every device was used | GA5.11 |
| GA5.8 | Chart: Movers (not AI assistants) | Up to 4 pages gained and 4 lost, by address in blue | Source: Google Analytics website · Report: Landing page, filter the channel, compare to the preceding period · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions change | Fetched: as GA5.7 · Saved: as GA5.7 · Read: `readChannelTop` · Worked out: now less before, the biggest each way (`MOVERS_EACH = 4`) | GA5.10 |
| GA5.9 | Chart: How Google filed each assistant | Stacked bars an assistant, by the channel Google filed it under | Source: Google Analytics website · Report: Traffic acquisition, Session default channel group by Session source, filtered to the assistants · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (lists landingAssistant, channel) · Saved: `googleAnalyticsPeriods` · Read: `readChannelTop` · Worked out: rows split by Google's channel; nothing drawn when no assistant had visits | GA5.13 |
| GA5.10 | Table: Landing pages | Page (its title and classification on hover), Visits, Up or down, Bounce, Conversions (those of visits that started there, a count; its rate for every 100 visits on hover). Lean since 18 December 2026: pages a visit, time and the change as a percentage are in the download, and time is charted on the page's own screen | Source: Google Analytics website · Report: Landing page, filter the channel (or Traffic acquisition with Landing page as a second dimension) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Bounce rate, Views ÷ Sessions, User engagement duration ÷ Sessions, Event count | Fetched: `collectPeriod` (lists landingChannel, landingAssistant) · Saved: `googleAnalyticsPeriods` · Read: `readListPage` (list landing, channel) → `channelLanding` · Worked out: `shown`; assistant visits credited to AI assistants once, whatever channel Google gave | GA5.8, GA9.2 |
| GA5.11 | Table: Classifications | Classification (and "N pages" under it), Share of visits, Visits, Left straight away, Time, Conversions from visits, Change | Source: none, Hakken's own · Check: add the Landing pages rows by classification by hand | Fetched: as GA5.10 · Saved: as GA5.10 · Read: `readListPage` (list groups, channel) · Worked out: rows grouped by classification | GA5.7 |
| GA5.12 | Table: Key events | Key event, Conversion (Counted or Not counted), Times (every time it happened, where GA10.7's Conversions are counted once a visit), Change, Landed on (up to 3 pages) | Source: Google Analytics website · Report: Explore → Free form, rows Event name, filter the channel · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count | Fetched: `collectPeriod` (list channel, every listed event) · Saved: `googleAnalyticsPeriods` event times · Read: `analyticsChannelEvents` · Worked out: times now and before; Landed on from `channelLanding` (`LANDED_NAMED = 3`) | GA10.7 |
| GA5.13 | Table: Sources (Assistants on AI assistants) | Source, Visits, Engaged, Conversions, Change. AI assistants: Assistant, Visits, Filed elsewhere, Engaged, Conversions, Change | Source: Google Analytics website · Report: Traffic acquisition, the channel, Session source as a second dimension · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Engaged sessions, Event count | Fetched: `collectPeriod` (list channel) · Saved: `googleAnalyticsPeriods` · Read: `readListPage` (list source, channel, `filed`) · Worked out: rows grouped by `displaySource`; Filed elsewhere = visits Google filed outside "AI Assistant" | GA5.6, GA5.9 |

- **The tables:** Landing pages opens on Visits; a page by its address in blue (`PageLinkCell`) then "· <kind>"; a row
  opens GA9 when its key starts with `~`; "No page recorded" opens nothing; its download adds Engaged. Classifications,
  Sources and Assistants rows open nothing. Key events opens on Times and sorts in the browser. A row opens nothing
  (its Landed-on addresses open GA9). Classifications' download has no Share column, and Left, Onward and Next come out
  blank. Assistants' download has no Filed elsewhere.
- **Every chart:** each has a hover. The day chart's dates before are always on, with no Compare with and no last year.
  The kind bars and movers compare with the dates before only.
- **Links:** back "Channels" → GA4; landing page rows, movers and Landed-on addresses → GA9; the eye's steps.
- **States:** no `newestDay` or no `key` shows only the header. `PREPARING` (the device's list not built) leaves the
  four boxes, kind bars and movers empty with no word, while the tables fall back to Every device. Live shows the day
  chart's collecting words. An unknown `key` gets the "other" description (whether its reads give noughts is
  unconfirmed). A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Traffic acquisition with a filter Session default channel group = the
  channel; Landing page as a second dimension for pages; Session source for sources; Explore for key events by channel;
  User acquisition, First user default channel group for "Conversions it started". Known gaps: assistant visits are
  moved out of the channel Google gave them; the Key events bar says "every device" though its counts follow the device
  chosen.
- **The eye:** entry `googleAnalytics.channelPage` (`screenEntries/googleAnalytics.ts:102`); own findings
  `own/googleAnalytics.ts:channelFindings`; fixture `googleAnalyticsPeriods.test.ts:259` (Organic Search). `keep` is on:
  the rule box is saved as advice on viewing.
- **Limits:** `googleAnalyticsChannelReads.ts:MOVERS_EACH = 4`, `LANDED_NAMED = 3`, `SOURCE_LINES = 4`;
  `googleAnalyticsHistory.ts:POINT_RECORDS_READ = 600`; `googleAnalyticsRows.ts:FEW_VISITS = 100`.

### GA6. Google Analytics → Campaigns

- **Address:** `/app/analytics/<siteId>/campaigns?view&cameFrom&show&count&squares` plus the table's `q`, `sort`, `dir`,
  `page`, `rows` · **Opened from:** the section menu "Campaigns", the eye's links on GA4 and GA5
- **Reads:**
  - `googleAnalyticsReads.ts:analyticsListPage` (list campaign, visits most first, 100 rows, `cameFrom`) → slots
    `campaign|<period>|NOW|<device>` and `BEFORE`, falling back to Every device. The untagged row is taken out and
    returned as `untagged`; `cameFromChoices` and `campaignTotals` come with it
  - `analyticsOverview` (the website's totals); `useIsShop` (the connection's shop, or anything bought now or before)
  - `googleAnalyticsChartReads.ts:analyticsCampaignChart` → slot `total|<period>|NOW|`, `readDayPoints` (list campaign)
    now and before; the before line only for `DAY_BEFORE_PERIODS` and only when every point is a day
  - the map's own `analyticsListPage`, sorted by the count chosen, 40 rows (`MAP_CAMPAIGNS`)
  - `googleAnalyticsCampaignReads.ts:analyticsCampaignActions` → slot `campaign|…|NOW`, the top 10 by visits
  - the table: `analyticsListPage` with list campaign or adKeyword
  - writes: `hakkenAdvice.noteAdvice` once a day on viewing (`keep` on)
- **Controls:**
  - Showing (`view`, a `SiteViewSwitch`): Campaigns or Ad keywords.
  - Came from (`cameFrom`, a tick list since 18 December 2026, "Everywhere"): narrows the table, boxes and charts to one group of
    sources (`utils/campaignNames.ts:cameFromOf`). Campaigns only.
  - Day chart Show (`show`): Visits, Bought (a shop), Conversions, Left straight away.
  - Day chart Compare with (no address key, kept only while the page is open): the dates before or No comparison.
    Offered only when the dates before are drawn. No last year.
  - Map Count (`count`): Visits, Bought, Conversions.
  - Squares (`squares`): Times, for every 100 or share of visits (only when `eventVisits` is held).
  - Table: search inside the box, sort headings, 25 to 100 rows, Download.
- **Automated tests:** `A/campaignsPage.test.tsx`; `convex/googleAnalyticsReads.test.ts` (campaign chart and actions),
  `convex/utils/campaignNames.test.ts`, `convex/utils/campaignActions.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass, with no campaigns to count. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA6.1 | Box: Visits from campaigns | Tagged visits, with a line against the dates before | Source: Google Analytics website · Report: Reports → Acquisition → Traffic acquisition, Session campaign, less (not set), (direct), (organic) and (referral) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list campaign: Session campaign name, source, medium) · Saved: `googleAnalyticsPeriods.visits` (slot `campaign\|…\|NOW`) · Read: `readListPage` → `readAnalyticsList` (`campaignTotals`) · Worked out: sum of rows without the untagged row (`UNTAGGED`) | GA6.8 |
| GA6.2 | Box: Share of all your visits | Campaign visits ÷ every visit | Source: none, Hakken's own · Check: GA6.1 ÷ GA2.1 for the same dates and device | Fetched: as GA6.1 and GA2.1 · Saved: as those · Read: `campaignTotals`, `analyticsOverview` · Worked out: the ratio | GA2.1 |
| GA6.3 | Box: Bought from campaigns (Events from campaigns) | Purchases, or counted events, from tagged visits | Source: Google Analytics website · Report: Traffic acquisition, Session campaign · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Ecommerce purchases, or Event count of the ticked events | Fetched: as GA6.1 · Saved: `googleAnalyticsPeriods.purchases` and event counts · Read: `campaignTotals` · Worked out: sums | GA6.8 |
| GA6.4 | Box: Share of everything bought (all your events) | GA6.3 ÷ the website's | Source: none, Hakken's own · Check: GA6.3 ÷ GA2.2 | Fetched: as GA6.3 · Saved: as GA6.3 · Read: `campaignTotals`, `analyticsOverview` · Worked out: the ratio | GA2.2 |
| GA6.5 | Chart: campaign visits each day | The measure chosen a step, every campaign added up (or one Came from); grey dashed before | Source: Google Analytics website · Report: Explore → Free form, rows Date, filter Session campaign not (not set) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Ecommerce purchases, Event count, or Sessions less Engaged sessions | Fetched: `collectDays` (list campaign) · Saved: `googleAnalyticsDays`, then `googleAnalyticsHistory` · Read: `googleAnalyticsChartReads.ts:analyticsCampaignChart` → `readDayPoints` · Worked out: the untagged row and other Came from groups left out; Left = visits − engaged | GA6.1 |
| GA6.6 | Map | A box a campaign with at least 1 in 500 of campaign visits, up to 40; orange went up, grey went down | Source: Google Analytics website · Report: Traffic acquisition, Session campaign · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen, with the preceding period · Figure: Sessions (or the count chosen) | Fetched: as GA6.1 · Saved: as GA6.1 · Read: the map's `analyticsListPage` · Worked out: `eyeData/googleAnalyticsCampaigns.ts:SMALLEST_BOX = 1/500`, `MAP_CAMPAIGNS = 40`; the line under it says how many are left out | GA6.8 |
| GA6.7 | Squares | The top 10 campaigns by visits against what visits did | Source: Google Analytics website · Report: Explore → Free form, Session campaign by Event name, values Sessions and Event count · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions with each event, Event count | Fetched: as GA6.1 (with each event's Sessions) · Saved: `googleAnalyticsPeriods` `eventVisits`, `eventTimes` · Read: `googleAnalyticsCampaignReads.ts:analyticsCampaignActions` · Worked out: `CAMPAIGN_ACTION_ROWS = 10`; two events are one thing, and one column, only when they match campaign by campaign, or match exactly in both of two campaigns with 20 or more (`campaignActions.ts:chosenActions`); share needs `eventVisits` | GA6.8 |
| GA6.8 | Table | Campaigns: Campaign, Came from, Visits, Up or down, Bought, Conversions (Events off a shop; Bought only on a shop). Ad keywords: Ad keyword, Visits, Up or down, Bought, Conversions. Lean since 18 December 2026: the dates before's own visits are in the download, and a name is cut to one line, whole on hover | Source: Google Analytics website · Report: Traffic acquisition, Session campaign with Session source / medium as a second dimension (Ad keywords: Session manual term) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen, compare to the preceding period · Figure: Sessions, Ecommerce purchases, Event count | Fetched: `collectPeriod` (lists campaign, adKeyword: Session manual term) · Saved: `googleAnalyticsPeriods` · Read: `readListPage` → `readAnalyticsList` · Worked out: a row is one campaign and one source and medium; a name of 6 digits or more shows as "{place} with no name" | GA6.1, GA6.3 |

- **The table:** opens on the dates' visits, most first. Every heading sorts on the server. A campaign's row opens GA20; an ad keyword's opens nothing. Download:
  Campaign, Came from, Source, Visits now, before, Up or down, Bought, Conversions. Empty: "No visits came from a
  campaign in {when}." or "No visits had an ad keyword in {when}."
- **Every chart:** the day chart (240 high) has a hover readout; its before line is drawn only on the 5 short periods;
  no last year. The map (380 high) has a hover; a box opens GA20. The squares have a hover and a CSV; a campaign's name
  opens GA20.
- **Links:** rows, boxes and squares → GA20; the eye's to GA4, GA7, GA10 and GA16.
- **States:** nothing tagged hides the charts and the eye's writer. No overview figures leaves the boxes empty. A chart
  with no `total` slot answers "not live" with no points and reads as "no campaigns", not "being collected". A device
  not built shows the shared notice. A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Traffic acquisition, Session campaign, Session source / medium as a second
  dimension, standard filters. Known gaps: Hakken folds (direct), (organic), (referral) and (not set) into one untagged
  count in the bar; Came from is Hakken's own grouping, with no match in Google; Ad keywords are `utm_term`, not Google
  Ads' keyword text; Conversions are the ticked events.
- **The eye:** entry `googleAnalytics.campaigns` (`screenEntries/googleAnalytics.ts:114`); own findings
  `own/googleAnalyticsCampaigns.ts:campaignsFindings`; fixture `googleAnalyticsPeriods.test.ts:261` and the Campaigns
  tests from line 226. `keep` is on.
- **Limits:** `googleAnalyticsCampaignReads.ts:CAMPAIGN_ACTION_ROWS = 10`; `eyeData/googleAnalyticsCampaigns.ts:EYE_CAMPAIGNS
  = 100`, `MAP_CAMPAIGNS = 40`, `SMALLEST_BOX = 1/500`; `PageMap.tsx:PAGE_MAP_HEIGHT` (Campaigns passes 380).

### GA7. Google Analytics → Funnel

- **Address:** `/app/analytics/<siteId>/funnel?classification&plot` plus the table's `q`, `sort`, `dir`, `page`, `rows`
  · **Opened from:** the section menu "Funnel", the old `/landing-pages` address, the eye's links on GA8, GA2's squares
- **Reads:**
  - `googleAnalyticsReads.ts:analyticsListPage` (list landing, classification as `group` or `leaveOut`) → slots
    `landing|<period>|NOW|<device>` and `BEFORE`, plus `landingOnward` through `googleAnalyticsOnward.ts:onwardOf`;
    `analyticsListAll` for the download
  - `googleAnalyticsPageKindViews.ts:analyticsPageKindViews` (against) for the Classification menu (ordered by page
    views, from the `page` slots)
  - `googleAnalyticsFlowReads.ts:analyticsLandingFlow` (pages ticked, `leaveOut`, group) → `landingFlow` (held only
    when current, `utils/landingFlow.ts:isCurrentFlow`), the landing list and `landingRoutes` for each ticked page
  - `analyticsOverview` for the four boxes; `analyticsChart` and `analyticsPeriodBeforeChart`
  - `googleAnalyticsOverviewReads.ts:analyticsOverviewPagePanels` for the eye
- **Controls:**
  - Classification (`classification`, a tick list since 18 December 2026): "All but search and basket" (opening on a shop), "Every
    classification", each classification, "Unclassified". Changes the table, its totals and the route chart's first
    column. Never the four boxes or the day chart.
  - Tick boxes (`plot`, up to 10, `none` for nothing): the route chart's first column. With none in the address, the 10
    busiest are ticked. At 10: "You can show 10 pages at most. Untick one first."
  - Day chart (kept only while the page is open): Show (Left straight away, Stayed and looked around, Conversions or
    Events), Compare with (the dates before, or No comparison; only on the 5 short periods; no last year).
  - Route chart: pressing a box lights its routes. It opens nothing.
  - Table: search "Find a page…" inside the box, sort headings, 25 to 100 rows, Download.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "5 · Funnel…" and the two tests after it;
  `A/_components/funnelRoutes.test.ts`; `A/_components/analyticsBack.test.ts`; `convex/googleAnalyticsReads.test.ts`,
  `convex/googleAnalyticsOverviewReads.test.ts`, `convex/googleAnalyticsHistory.test.ts`,
  `convex/googleAnalyticsConversionReads.test.ts`, `convex/utils/landingFlow.test.ts`, `convex/pageKinds.test.ts`. No test
  names `landingOnward`, `landingRoutes` or `withOnward`.
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass on its boxes, faults 7 and 9. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA7.1 | Box: Visits | Every visit to the website, with a "was" line | Source: Google Analytics website · Report: Traffic acquisition, total row · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list total) · Saved: `googleAnalyticsPeriods.visits` (slot `total\|…\|NOW`) · Read: `readOverview` → `figuresOf` · Worked out: sum | GA2.1 |
| GA7.2 | Box: Left straight away | The website's bounce rate | Source: Google Analytics website · Report: Reports → Engagement → Landing page, total row · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Bounce rate | Fetched: as GA7.1 · Saved: `googleAnalyticsPeriods.engaged`, `.visits` · Read: `readOverview` · Worked out: (visits − engaged) ÷ visits. Not the table's Left | GA2.5 (Left) |
| GA7.3 | Box: Pages a visit | Views ÷ visits for the whole website | Source: Google Analytics website · Report: Explore, Views and Sessions totals · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views ÷ Sessions | Fetched: as GA7.1 · Saved: `.views`, `.visits` · Read: `readOverview` · Worked out: the ratio | GA8.3 |
| GA7.4 | Box: Conversions (Events off a shop) | Counted events, with a "was" line | Source: Google Analytics website · Report: Explore → Free form, Event name by Event count, the ticked events · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count | Fetched: as GA7.1 · Saved: event counts · Read: `readOverview` → `conversionsOf` · Worked out: sum | GA2.2, GA10.1 |
| GA7.5 | Chart: Left straight away each day | Left (visits − engaged), Stayed (engaged) or conversions a step; grey dashed before | Source: Google Analytics website · Report: Explore → Free form, rows Date, values Sessions and Engaged sessions · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions − Engaged sessions, Engaged sessions, Event count | Fetched: `collectDays` (list total) · Saved: `googleAnalyticsDays`, then `googleAnalyticsHistory` · Read: `analyticsChart`, `analyticsPeriodBeforeChart` · Worked out: a point a step; past 92 days the step's average | GA2.5, GA2.6 |
| GA7.6 | Chart: Where people went next | Five columns: the ticked pages with their visits, then those that went on, then where they went, fitted from the routes kept | Source: Google Analytics website · Report: Explore → Path exploration starting from each ticked page (or Free form, Landing page by Page referrer, Sessions) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions at each step | Fetched: the page-list steps (`googleAnalyticsPageLists.ts`, lists landingFlow and landingRoutes) · Saved: `googleAnalyticsPeriods` shared page rows · Read: `googleAnalyticsFlowReads.ts:analyticsLandingFlow` · Worked out: `utils/landingFlow.ts:flowChart`; addresses differing only by case, slash or query merged; a visit Google gives no landing page at all is "(not set)", never the home page (`landingNamed`, since 18 December 2026); tenths of routes (`OWN_TENTHS = 10`) | GA7.7 |
| GA7.7 | Table | On the chart (tick), Page, Visits, Left, Stayed, Most went to, Conversions (Events off a shop) | Source: Google Analytics website · Report: Landing page for Sessions and Key events; Explore, Landing page by Page referrer, for went on · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Sessions that saw a second page, the top next page, Event count | Fetched: `collectPeriod` (list landing) and the page-list steps (landingOnward) · Saved: `googleAnalyticsPeriods` (slots `landing\|…` and `landingOnward\|…`; the visits that saw any second page are asked for the 100 busiest first pages, `MOST_SAW_ANOTHER`, since 18 December 2026) · Read: `readListPage` → `readAnalyticsList` → `onwardOf` → `withOnward` · Worked out: a visit that reached a page with no link to it is added to that page (`utils/landingFlow.ts:unlinkedSteps`), so past the 100 busiest only visits that followed a link count; onward = the least of visits, the onward count and visits × engagement rate rounded; Left = visits − onward; Stayed = onward | GA2.9, GA7.6, GA9.2 |

- **The table:** opens on Visits, most first. Left and Stayed show a count with a percent under it; Conversions shows a
  count with "per 100 visits" under it, greyed under 100 visits. Most went to is a blue address with "· share%". "(not
  set)" reads "Page not known". A row opens GA9 when its key starts with `~`. Download: Name, Visits, Left here, Went on,
  Most went to, Engagement rate (%), Bounce rate (%), Pages a visit, Seconds engaged a visit, Conversions, Change in
  visits (%).
- **Every chart:** the day chart (200 high) has a hover readout; its before line shows only on the 5 short periods; no
  last year. The route chart is drawn at the measured width; node and band readouts on hover; no comparison; CSV From,
  To, Visits, Conversions.
- **Links:** rows → GA9 (`from` set by `usePageHref`); the eye's links to the three busiest flow pages, GA8, GA10 and
  GA16. Route chart boxes open nothing.
- **States:** "Reading where people went…" while loading. Empty: "No pages in these dates." and "No visits in these
  dates." Nothing ticked shows a message and a button to tick the top ones. Flow not held: "Still being collected. The
  next collection keeps where people went on these dates." A device not built
  shows Every device's rows with a notice. A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Reports → Engagement → Landing page, standard filters: Sessions is Visits.
  Left and Stayed need Explore (a Path exploration, or Landing page by Page referrer with Sessions). Known gaps: the
  standard filters; Left here is not Bounce rate (Trap 7); a page missing from `landingOnward` shows 0 onward and 100%
  Left; the shop's search, basket and account pages are split out by default; the flow lists for Last 3, 6 and 12 months
  are rebuilt only weekly.
- **The eye:** entry `googleAnalytics.landing` (`screenEntries/googleAnalytics.ts:151`); own findings `funnelFindings`
  (registered `own/googleAnalytics.ts:698`); fixture `googleAnalyticsPeriods.test.ts:264`.
- **Limits:** `A/_components/FunnelParts.tsx:MOST_TICKED = 10`; `A/_components/funnelRoutes.ts:CHART_HEIGHT = 320`,
  `DOTS_A_GAP = 5`, `MOST_SCALE = 0.45`; `utils/landingFlow.ts:FLOW_COLUMNS = 5`, `FLOW_NODES = 10`, `GROUPS_BY_NAME =
  8`, `OWN_TENTHS = 10`, `LEAST_FLOW = 0.5`, `MOST_GOING_ON = 0.95`; `googleAnalyticsOverviewReads.ts:OVERVIEW_TOP = 3`,
  `PASSED_OVER = 3`.

### GA8. Google Analytics → All pages

- **Address:** `/app/analytics/<siteId>/all-pages?classification&move&count&colour&show&whole&plot` plus the table's
  `q`, `sort`, `dir`, `page`, `rows` · **Opened from:** the section menu "All pages", back from GA9, the eye's links,
  GA13's product rows with no page found (`all-pages?q=<product>`)
- **Reads:**
  - `googleAnalyticsReads.ts:analyticsListPage` (list page, `move`, group or `leaveOut`) → slots `page|<period>|NOW|<device>`
    and `BEFORE`; `googleAnalyticsPageMoves.ts:withQuietPages` adds pages viewed only before and the website's own pages
    nobody viewed; it also gives the move counts and bands
  - `analyticsPageKindViews` for the Classification menu
  - three more `analyticsListPage` reads for the eye (views change most and least first, conversions change least
    first)
  - `analyticsOverview` for the whole-website boxes
  - the map: `analyticsListPage` sorted by the count, 40 rows (`MAP_PAGES`)
  - the lines: `analyticsChart` (when Your whole website is on) and
    `googleAnalyticsPageReads.ts:analyticsPagesDaily` (pages ticked) → slot `total`, then `readPageSeries` (list page)
    from `googleAnalyticsPageSeries`, then titles
- **Controls:**
  - Classification (`classification`, a tick list since 18 December 2026): the table, the boxes' page views and the map. Not the lines.
  - Show (`move`, a tick list since 18 December 2026): All, Gains, Dropped, Static, No visits, each with a count. The table and its
    empty words.
  - Tick boxes (`plot`): up to 5 pages with a `~` number and views.
  - Map: Count (`count`: views or visits), Colour shows (`colour`: follow, views, visits, conversions).
  - Lines: Show (`show`: views, visits, conversions), "Your whole website" (`whole`: On or Off; it opens On).
  - Table: search inside the box, sort headings, 25 to 100 rows, Download. Map and lines have their own downloads.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "6 · All pages…"; `A/productsClickThrough.test.tsx`;
  `convex/googleAnalyticsReads.test.ts`, `convex/googleAnalyticsPageSeries.test.ts`,
  `convex/googleAnalyticsConversionReads.test.ts`, `convex/googleAnalyticsHistory.test.ts`, `convex/utils/pageMoves.test.ts`.
  No test names `withQuietPages`.
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass on its figures, faults 4 and 5. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA8.1 | Notice: views counted | A warning that pages a visit jumped, so moves may not be real | Source: none, Hakken's own · Check: pages a visit moved by a quarter or more on the dates before (15% where views and visits went opposite ways), with 200 visits or more in each (`utils/viewsCounted.ts`, `LEAST_VISITS`; 500 until 18 December 2026) | Fetched: `collectDays` (list total) · Saved: `googleAnalyticsDays` · Read: the eye's data (`own/googleAnalytics.ts:allPagesFindings`) · Worked out: `viewsCountedDifferently`, pages a visit now against before | none |
| GA8.2 | Box: Page views | The website's views (or one classification's), with a line against before | Source: Google Analytics website · Report: Reports → Engagement → Pages and screens, total · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views | Fetched: `collectPeriod` (list total, or list page for a classification) · Saved: `googleAnalyticsPeriods.views` · Read: `readOverview`, or `readListPage` (`groupTotals.views`) · Worked out: sum; a classification's views ignore the search and Show | GA8.8 |
| GA8.3 | Box: Pages a visit | Views ÷ visits, whole website | Source: Google Analytics website · Report: Explore, Views and Sessions totals · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views ÷ Sessions | Fetched: `collectPeriod` (list total) · Saved: `.views`, `.visits` · Read: `readOverview` · Worked out: the ratio | GA7.3 |
| GA8.4 | Box: Busy pages, fewer views | How many busy pages lost views | Source: none, Hakken's own · Check: from Pages and screens with the preceding period, pages of 50 visits a month or more (scaled to the dates) whose views fell by 3 or more | Fetched: `collectPeriod` (list page) · Saved: `googleAnalyticsPeriods` (slots `page\|…\|NOW` and `BEFORE`) · Read: `readListPage` → `utils/pageMoves.ts:pageBandsOf` · Worked out: `BUSY_VISITS_A_MONTH = 50`, `MOVE_VIEWS = 3` | GA8.8 (Dropped) |
| GA8.5 | Box: Quiet pages, more views | How many quiet pages gained views | Source: none, Hakken's own · Check: as GA8.4, pages under the busy line whose views rose by 3 or more | Fetched: as GA8.4 · Saved: as GA8.4 · Read: as GA8.4 · Worked out: as GA8.4 | GA8.8 (Gains) |
| GA8.6 | Map | The top 40 pages by views or visits, coloured up or down against before | Source: Google Analytics website · Report: Pages and screens, Page path, compare to the preceding period · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views (or Sessions, Event count) | Fetched: `collectPeriod` (list page) · Saved: `googleAnalyticsPeriods` · Read: the map's `analyticsListPage` · Worked out: the top 40 (`MAP_PAGES`); shop pages left off | GA8.8 |
| GA8.7 | Chart: lines | The ticked pages a step, and the website's line (dashed grey) | Source: Google Analytics website · Report: Explore → Free form, rows Date, filter Page path = the page · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views (or Sessions, Event count) | Fetched: the page series steps (list page) · Saved: `googleAnalyticsPageSeries` (list page) · Read: `googleAnalyticsPageReads.ts:analyticsPagesDaily` → `readPageSeries` · Worked out: days with no views dropped from a page's points; weeks after 92 days, months after a year (550 days by day for a tracked page) | GA9.6 |
| GA8.8 | Table | On the chart (tick), Page, Visits, Views, Up or down (views, beside them since 18 December 2026), Conversions. Lean since 17 December 2026: Time on page and the conversions move are in the download and on GA9 | Source: Google Analytics website · Report: Pages and screens, Page path (Sessions by page only in Explore) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen, compare to the preceding period · Figure: Views, Sessions, User engagement duration ÷ Sessions, Event count on the page | Fetched: `collectPeriod` (list page, with scroll and page events) · Saved: `googleAnalyticsPeriods` (slot `page\|…`) · Read: `readListPage` → `readAnalyticsList` → `withQuietPages` · Worked out: `shown`; the views change shows "The same" within 3 views; a page nobody viewed is keyed by its address | GA8.2, GA9.1 |

- **The table:** opens on Views, most first. Every heading sorts on the server. A row with a `~` key opens GA9; a page
  nobody viewed is grey and opens nothing. Download: Name, Visits, Views, Change in views, People, Seconds engaged a
  visit, Conversions, Conversion rate (%), Change in conversions.
- **Every chart:** the map has a hover with now, before and the move; a box opens GA9. The lines chart (200 high) has a
  hover readout and no Compare with. With the website line off, a day no ticked page had views has no point.
- **Links:** rows and map boxes → GA9; the eye's links to the biggest loser and gainer, GA4, GA7 and GA16.
- **States:** "No pages viewed in these dates." Each Show choice has its own empty words. A device not built shows the
  collecting notice. Nothing ticked with the website line off: "Tick a page in the table to draw it here. You can tick
  up to 5." The map notes "Search, basket and account pages aren't on the map." A failed read shows the dashboard's
  error screen.
- **Against the source:** Google Analytics → Reports → Engagement → Pages and screens, Page path and screen class,
  standard filters. Views should match. Sessions by page needs Explore. Time on page here is engagement ÷ sessions;
  Google's card shows engagement time per active user, so they differ. Conversions are the ticked events on the page
  they fired on. A big website's page list can be cut (`cut`), with no word on screen.
- **The eye:** entry `googleAnalytics.allPages` (`screenEntries/googleAnalytics.ts:162`); own findings
  `own/googleAnalytics.ts:allPagesFindings`; fixture `googleAnalyticsPeriods.test.ts:265` and the views-counted test from
  line 365.
- **Limits:** `utils/pageMoves.ts:MOVE_VIEWS = 3`, `BUSY_VISITS_A_MONTH = 50`, `MOST_PLOTTED = 5`;
  `A/_components/AllPagesParts.tsx:MAP_PAGES = 40`, `LINES_HEIGHT = 200`; `googleAnalyticsPageMoves.ts:QUIET_NAMED = 2`.

### GA9. Google Analytics → All pages → a page

- **Address:** `/app/analytics/<siteId>/all-pages/page?key=<~number or address>&from=<screen>&qs&sort&dir&page` ·
  **Opened from:** rows on GA2, GA5, GA7, GA8, GA11, GA12 and GA14, GA3's page rows, GA8's map, GA13's product rows,
  GA17's named pages. Back goes to where it came from (`analyticsBack.ts:backTarget`), else GA8.
- **Reads:**
  - `googleAnalyticsPageReads.ts:analyticsPageKey` → the `page` list: an address key, or a number with no views now or
    before, which is looked up as the page's other spelling, with or without its last slash (`twinKey`, 18 Dec 2026)
  - `analyticsPage` → slots `page` NOW and BEFORE, `readPageSeries` (list page), `readPageRows` (pageReferrer)
  - `analyticsPageStory` → the page's shared lists (landingSource, landingPagesSeen, pageNext, pageClicks, pageWho,
    landingWho, pageCountry, pageWeekday, pageDevice), the `landing` slots, `total` for each device, visitorType, age
    and gender
  - `googleAnalyticsPageBoxes.ts:analyticsPageBoxes` → a product page: products, sold on the page, product BEFORE; any
    other page: `landingChannel`
  - `analyticsPageChannelExplorer` → slots `total` NOW, BEFORE and the same dates last year, `landing` (every device),
    `analyticsDaysHeld` and `googleAnalyticsPageSeries` lists landingChannel and landingAssistant (every device)
- **Controls:** the header's Dates, Device and Country. Conversion explorer (kept while open): Show (Visits for one
  conversion, Conversions, Visits that started here, Conversion rate), a Conversions tick list, a Channels tick list (4
  ticked to start), Lines (one for each channel, one for each conversion, all together), Compare with (No comparison,
  The period before, The same dates last year), step. Visitors card: By (Source, New or returning, Page before, Page
  next), Show, a tick list of bars, Split by, Compare with (Nothing or The whole website). Who looks: By (Device,
  Country, Age, Gender), Compare with (Whole website or Nothing; hidden for Country). Sources table: search (`qs`),
  sort, pager.
- **Automated tests:** `A/googleAnalyticsSecondRoundLook.test.tsx` (from line 176); `A/[siteId]/live/page.test.tsx`;
  `explorerRule.test.ts`, `ExplorerReadout.test.tsx`, `chartExplorerRule.test.ts`; `convex/googleAnalyticsReads.test.ts`,
  `convex/googleAnalyticsPageSeries.test.ts`, `convex/googleAnalyticsPageChannels.test.ts`,
  `convex/googleAnalyticsTrackedDays.test.ts`, `convex/googleAnalyticsProducts.test.ts`,
  `convex/utils/analyticsPageStory.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Passes, after fault 1 was fixed the same day. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA9.1 | Box: Views | The page's views against before | Source: Google Analytics website · Report: Pages and screens, filter Page path = the page · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views | Fetched: `collectPeriod` (list page) · Saved: `googleAnalyticsPeriods.views` (slot `page\|…`) · Read: `googleAnalyticsPageReads.ts:analyticsPage` · Worked out: the page's row | GA8.8 |
| GA9.2 | Box: Started on this page | Visits that landed here | Source: Google Analytics website · Report: Reports → Engagement → Landing page, the page · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list landing) · Saved: `googleAnalyticsPeriods.visits` (slot `landing\|…`) · Read: `analyticsPageBoxes` · Worked out: the page's row | GA7.7, GA2.9 |
| GA9.3 | Box: Visits that converted (Buying visits for a shop) | Visits that started here and converted ÷ visits that started here | Source: Google Analytics website · Report: Landing page, the page · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Session key event rate for the ticked events | Fetched: `collectPeriod` (list landingChannel, with converting visits) · Saved: `googleAnalyticsPeriods` · Read: `googleAnalyticsPageBoxes.ts` · Worked out: `sale.visits ÷ sale.startedVisits`, where started comes from landingChannel, not GA9.2's list | GA9.2 |
| GA9.4 | Box: Read to end | Scroll events ÷ the visits that saw the page, against the page's classification | Source: Google Analytics website · Report: Explore → Free form, Page path by Event name = scroll · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Event count ÷ Sessions | Fetched: `collectPeriod` (list page, with scroll counted) · Saved: `googleAnalyticsPeriods` · Read: `analyticsPageBoxes` · Worked out: the ratio | none |
| GA9.5 | Boxes on a product page | Views, Added to basket, Bought, Started on this page | Source: Google Analytics website · Report: Monetisation → E-commerce purchases, Item name; Landing page · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Items added to cart, Items purchased, Views, Sessions | Fetched: `collectPeriod` (lists product, page, landing) · Saved: `googleAnalyticsPeriods` · Read: `analyticsPageBoxes` · Worked out: Bought now uses `bought`, before uses `purchases` | GA13.6 |
| GA9.6 | Chart: Views each day | The page's views a step, a dot on days with a conversion. Show (`show`, since 17 December 2026): Views, Time on page (seconds engaged ÷ visits, summed over the step first) or Conversions per 100 visits (those made on this page ÷ visits × 100 over the step; a percent until 18 December 2026) | Source: Google Analytics website · Report: Explore → Free form, rows Date, filter Page path · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views | Fetched: the page series steps · Saved: `googleAnalyticsPageSeries` (list page) · Read: `analyticsPage` → `readPageSeries` · Worked out: weeks after 92 days, months after a year | GA8.7 |
| GA9.7 | Chart: Conversion explorer | Visits that started here by channel, or conversions, with the dates before or the same dates last year | Source: Google Analytics website · Report: Explore → Free form, rows Date and Session default channel group, filter Landing page · Filters: Country = home country, Hostname = own addresses · Dates: as chosen, and the same dates last year · Figure: Sessions, Event count | Fetched: the page series steps (lists landingChannel, landingAssistant) · Saved: `googleAnalyticsPageSeries` · Read: `analyticsPageChannelExplorer` · Worked out: summed by channel; last year only when held day by day | GA9.2 |
| GA9.8 | Chart: Visitors | Bars by source, new or returning, page before or page next. Visits Google folded together draw as a grey "not known" in New or returning (18 December 2026) | Source: Google Analytics website · Report: Explore → Free form, Landing page by Session source, New vs returning, Page referrer · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: the page-list steps (landingSource, pageReferrer, pageNext) · Saved: shared page rows, top 20 and "(other)" · Read: `analyticsPageStory` · Worked out: where people went next adds up to the page's views (`analyticsPageStory.ts:nextOf`): pages gone to, this page again and Left the website. Where the repeats don't fit in what's left, those two are one bar, "Left, or saw this page again" | none |
| GA9.9 | Chart: Who looks | Bars by device (Smart TV too), country, age or gender, against the whole website | Source: Google Analytics website · Report: Explore, Page path by Device category, Country, Age, Gender · Filters: Country = home country (none for the Country bars), Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views | Fetched: the page-list steps (pageDevice, pageCountry, pageWho) · Saved: shared page rows · Read: `analyticsPageStory` · Worked out: shares; countries are every country | none |
| GA9.10 | Chart: Busiest days of the week | Views each weekday | Source: Google Analytics website · Report: Explore, Page path by Day of week · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Views | Fetched: the page-list steps (pageWeekday) · Saved: shared page rows · Read: `analyticsPageStory` · Worked out: as kept | none |
| GA9.11 | Table: Sources | Source, Type, Visits, Pages seen, Time spent, Conversions. Lean since 18 December 2026. On GA21 and in the download: Read any page (how often any page was read to the end in those visits, at most 100%, so never GA9.4's share) and Came back (a dash where Google folded sources together, as it isn't known) | Source: Google Analytics website · Report: Explore → Free form, Landing page = the page, by Session source · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Views ÷ Sessions, engagement ÷ Sessions, scroll Event count, returning Sessions, Event count | Fetched: the page-list steps (landingSource, landingPagesSeen) · Saved: shared page rows · Read: `analyticsPageStory` · Worked out: as kept | GA9.8 |

- **The table:** opens on Visits, most first. Each row opens GA21. The download has eight columns, Read any page
  and Came back among them.
- **Every chart:** each has a hover. The views chart has no comparison. The explorer is the only chart in the section
  that offers last year; when last year is held only as weeks or months, or the page isn't tracked, it says so and
  draws no line. The weekday bars also print their values on the bars.
- **Links:** back; "Open the page" (the real page, in a new tab); the eye's links to GA13 (a shop), GA4, GA10 and GA8.
- **States:** "not found" and "no views" notices. While a story list isn't built, the story says "Still being
  collected…" and the eye gets no `seen`. A failed read shows the
  dashboard's error screen.
- **Against the source:** Pages and screens filtered to the page path for Views; Landing page for Started; Explore for
  the rest. Known gaps: `scroll` fires at 90% depth; Page referrer is the browser's referrer, not Google's previous page
  path; age and gender are thresholded; shared lists keep the top 20 rows a page plus "(other)".
- **The eye:** entry `googleAnalytics.page` (`screenEntries/googleAnalytics.ts:178`); own findings `pageFindingsOwn`
  (`own/googleAnalytics.ts:700`); fixture `googleAnalyticsPeriods.test.ts:266`. An old `googleAnalytics.landingPage`
  entry is still at line 161.
- **Limits:** `googleAnalyticsPageStory.ts:LEAGUE_ROWS = 8`, `COUNTRY_ROWS = 10`, `CLICK_ROWS = 25`;
  `ConversionExplorer.tsx:FIRST_CHANNELS = 4`; `PageVisitors.tsx:FIRST` (12 for source, 8 for before).

### GA10. Google Analytics → Conversions

- **Address:** `/app/analytics/<siteId>/conversions?timeEvent&timeShow&timeCompare&mapCount&mapBy&mapCompare` plus the
  table's `q`, `sort`, `dir`, `p`, `rows` · **Opened from:** the section menu "Conversions", the old `/events` address,
  back from GA11 and GA12, GA2's Events box
- **Reads:**
  - `googleAnalyticsReads.ts:analyticsConversions` (siteId, period, device, country) → slots `total|…|NOW` and
    `BEFORE`; it also reads the flow and up to 11 saved funnels, which nothing on the screen draws
  - `googleAnalyticsEventReads.ts:analyticsEvents` → slots `event|…|NOW` and `BEFORE` through `readFor`, the `total`
    slot, and `googleAnalyticsDays` (list event)
  - `googleAnalyticsConversionsMap.ts:analyticsConversionsMap` (columns = `mapBy`) → Classification: the `landing`
    slot and classifications (falling back to Every device); Channel: the `channel` slot; Device: `total` for each
    device; Country: `total` for the main and each kept country
  - `analyticsChart` and, when Compare is on, `analyticsPeriodBeforeChart`
  - `googleAnalyticsEventNames.ts:analyticsEventNames`; `searchConsoleCountryChoices`
- **Controls:**
  - Chart Conversion (`timeEvent`): counted events only; opens on purchase for a shop that sells, else the biggest.
  - Chart Show (`timeShow`): Visits per conversion (opening) or Conversion rate.
  - Chart Compare (`timeCompare`): Nothing, or the dates before named in words ("The month before"). Draws only on the
    5 short periods. No last year.
  - Map Count (`mapCount`): Visits (opening), rate, events. Map Columns (`mapBy`): Classification (opening), Channel,
    Device, Country. Columns Device and Country ignore the header's Device and Country. Map Compare (`mapCompare`):
    none or before. No last year.
  - Table: search (in the browser, the everyday name or Google's), sort (opens on Conversions), pager, Download.
  - With nothing counted, "Choose what counts" → GA18 `?change=1` (managers only).
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "7 · Conversions…", "7 · the Conversions map…", "7 · one
  conversion, day by day…", "18 · nothing counted yet"; `convex/googleAnalyticsReads.test.ts`,
  `convex/googleAnalyticsConversionsMap.test.ts`, `src/ui/components/screens/ConversionsMap.test.tsx`,
  `src/analytics-asks-drift.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass on its figures, fault 6. Fault 2 was fixed the same day. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA10.1 | Box: Conversions | Every counted event added up, with "▲ x% on the month before" | Source: Google Analytics website · Report: Explore → Free form, Event name by Event count, the ticked events · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count (Sessions for once-a-visit events), summed | Fetched: `collectPeriod` (list total, each listed event, read wide) · Saved: `googleAnalyticsPeriods` event counts (slot `total\|…\|NOW`) · Read: `googleAnalyticsReads.ts:readConversions` · Worked out: sum of `kinds[].count`; "Nothing to compare with yet" when any before is missing or nought | GA1.3, GA2.2, GA7.4 |
| GA10.2 | Box 2: Purchases (a shop) or the biggest conversion | A shop's Ecommerce purchases, else the busiest counted event | Source: Google Analytics website · Report: Monetisation → Ecommerce purchases (or Explore for the event) · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Ecommerce purchases, or Event count | Fetched: as GA10.1 · Saved: `googleAnalyticsPeriods.purchases` or event counts · Read: `readConversions` · Worked out: `shop.purchases`, or the top kind | GA2.2, GA12.8 |
| GA10.3 | Box: Conversion rate | The share of visits that did box 2, with the change in points. A purchase's is its orders ÷ visits | Source: Google Analytics website · Report: Explore, Session key event rate for the event · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions with the event ÷ Sessions (matches only for once-a-visit events) | Fetched: as GA10.1 · Saved: as GA10.1 · Read: `readConversions` · Worked out: visits that did it ÷ the `total` slot's visits, since 18 December 2026 | GA12.10 (worked out another way) |
| GA10.4 | Box 4 | add_to_cart when counted and not box 2, else the next busiest | Source: Google Analytics website · Report: Explore, Event name by Event count · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count | Fetched: as GA10.1 · Saved: as GA10.1 · Read: `readConversions` · Worked out: the kind's count | GA10.7 |
| GA10.5 | Chart: Visits needed for one conversion | One line: visits ÷ visits that did it, or the reverse; a day with none leaves a gap | Source: Google Analytics website · Report: Explore → Free form, rows Date, values Sessions and Sessions filtered to the event · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions ÷ Sessions with the event | Fetched: `collectDays` (list total, with each event's Sessions) · Saved: `googleAnalyticsDays`, `googleAnalyticsHistory` · Read: `analyticsChart`, `analyticsPeriodBeforeChart` · Worked out: `eventUnits`, as GA12.11. A day, week or month kept before 29 October 2026 holds only `counts`, so an event done twice in a visit reads as two visits, until the website's catch-up has run (`googleAnalyticsUnits.ts`) | GA2.5, GA12.11 |
| GA10.6 | Map | Counted conversions (then uncounted key events that fired) by Classification, Channel, Device or Country | Source: Google Analytics website · Report: Explore → Free form, Event name by Landing page, Session default channel group, Device category or Country · Filters: Country = home country, Hostname = own addresses, Device category as chosen (Device category left off for Device columns, Country for Country columns) · Dates: as chosen · Figure: Sessions with the event, or Event count | Fetched: `collectPeriod` (lists landing, channel, total by device and country) · Saved: `googleAnalyticsPeriods` · Read: `googleAnalyticsConversionsMap.ts:analyticsConversionsMap` · Worked out: the 8 busiest classifications apart (`MAP_KINDS = 8`), shaded by share or rate; channels named as Channels names them, assistants as AI assistants (`displayOf`, 18 Dec 2026) | GA11.1 |
| GA10.7 | Table: What counts as a conversion | Event (everyday name, then Google's), Conversions (counted as GA10.1 counts them, since 18 December 2026), Times (every time it happened), Change (of the conversions). Where nothing is counted, Visits in place of Conversions | Source: Google Analytics website · Report: Reports → Engagement → Events (Event count); Sessions by event only in Explore · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen, compare to the preceding period · Figure: Event count, Sessions | Fetched: `collectPeriod` (list event: Event count, Total users, Sessions) · Saved: `googleAnalyticsPeriods` (slot `event\|…`) · Read: `googleAnalyticsEventReads.ts:analyticsEvents` · Worked out: `countingOf`: Sessions for an event Google Analytics counts once a visit (`perVisit`), Event count for one it counts every time. The rows add up to GA10.1. The same two counts for a purchase: Conversions once a visit, Times its orders; "–" when before is nought | GA5.12, GA12.8 |

- **The table:** counted events only (every event when nothing counts). Opens on Conversions, most first; every heading
  sorts. A row opens GA12. Download: Event, Google's name, Conversions, Visits with one, Change (%). Note: GA10.1 sums
  `counts`, the table's Conversions are `times`.
- **Every chart:** the over-time chart (260 high) has a hover readout; no last year. The map has a hover per square, a
  totals column, and a list in place of squares under 60 pixels (`NARROW_SQUARE`). Squares open GA11; empty squares and
  row names open nothing.
- **Links:** table rows → GA12; map squares → GA11. The boxes open nothing.
- **States:** not connected, choosing or counting show `AnalyticsGate`. Connected with no figures shows a collecting
  notice. Nothing counted shows the `NothingCounted` card and every event's table. Table empty: "Every event comes in
  with the next collection, within a day." or "Nothing counts as a conversion yet." Map empty: "Nothing converted in
  these dates." The map shows no notice when it falls back to Every device. A failed read shows the dashboard's error
  screen.
- **Against the source:** Google Analytics → Reports → Engagement → Key events and Events, standard filters, plus the
  conversion addresses. Ecommerce purchases is under Monetisation. Sessions by event needs Explore. Known gaps: counted
  events against Key events (Trap 6); events read on the conversion addresses, visits on the website's own; the map's
  Device and Country columns read `total`, the pages behind a square read `landing`.
- **The eye:** entry `googleAnalytics.conversions` (`screenEntries/googleAnalytics.ts:18`); findings by code from the
  map's four views (`seesFindings.ts:readSeesFindings`, `utils/sees/findings.ts`); not in the own-findings list, and no
  fixture test on every period.
- **Limits:** `googleAnalyticsConversionsMap.ts:MAP_KINDS = 8`, `MOST_SQUARE_PAGES = 500`; `ConversionsMap.tsx:NARROW_SQUARE
  = 60`.

### GA11. Google Analytics → Conversions → the pages behind a square

- **Address:** `/app/analytics/<siteId>/conversions/pages?event&by&key&from` plus `q`, `sort`, `dir`, `p`, `rows` ·
  **Opened from:** a square on GA10's map only
- **Reads:** `googleAnalyticsConversionsMap.ts:analyticsConversionsPages` (args, columns = `by`, key, eventName) → NOW
  only. Channel: `eachLandingByChannel` over `landingChannel` and `landingAssistant` (assistants moved to "AI
  assistants", falling back to Every device). Device: the `landing` slot for that device. Country: the `landing` slot
  for that country. Classification: the `landing` slot, filtered by the folded classification. Titles from
  `googleAnalyticsTitles`.
- **Controls:** the table's search ("Find a page…", address, path or title), sort (opens on Converted, most first),
  pager, Download. `by`, `key` and `event` come from the link. For `by=device` or `by=country` the key overrides the
  header.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "7 · the pages behind a square…";
  `convex/googleAnalyticsConversionsMap.test.ts:105`; `A/_components/analyticsBack.test.ts`; fixture
  `googleAnalyticsPeriods.test.ts:267`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Passes, after fault 2 was fixed the same day. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA11.1 | Table | Page, Visits, Converted, Times, Rate for the square's column | Source: Google Analytics website · Report: Reports → Engagement → Landing page, filtered by the column (Session default channel group, Device category or Country) · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions; Sessions with the event; Event count of the event; Session key event rate | Fetched: `collectPeriod` (lists landing, landingChannel, landingAssistant, read wide) · Saved: `googleAnalyticsPeriods` · Read: `analyticsConversionsPages` · Worked out: Converted = `eventVisits` (or `counts`); Times = `eventTimes` (or `counts`); Rate = Converted ÷ Visits; the 500 with most conversions (`MOST_SQUARE_PAGES`) | GA10.6 |

- **Recompute:** with no cut, Converted summed equals the square with Count = Visits, and Times summed equals Count =
  Events. That holds for Classification and Channel. For Device and Country the map reads `total` and this table reads
  `landing`, so they can differ by "(not set)" or "(other)".
- **The table:** a page by its address in blue (`PageLinkCell`, title on hover) opening GA9; "(not set)" is grey "No
  page recorded". Every heading sorts. Download: Page (full address), Visits, Converted, Times, Rate (%).
- **Links:** page rows → GA9; back "Conversions" → GA10 (or `from`).
- **States:** loading shows a skeleton; a link with no `event` stays loading for ever. Collecting and empty both say "No
  page converted here in these dates." The every-device notice. The cut notice: "The {count} pages with the most
  conversions are listed." A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Landing page with a filter on the column, standard filters plus the
  conversion addresses, Sessions and the event's Key events. Known gaps: assistants moved into their own channel; the
  landing list read wide; the classification is Hakken's own; the cut at 500.
- **The eye:** entry `googleAnalytics.conversionPages` (`screenEntries/googleAnalytics.ts:194`); own findings
  `conversionPagesFindings` (`own/googleAnalytics.ts:701`); fixture `googleAnalyticsPeriods.test.ts:267`.

### GA12. Google Analytics → Conversions → an event (or a conversion)

- **Address:** `/app/analytics/<siteId>/events/event?key=<eventName>&show` plus `q`, `sort`, `dir`, `p`, `rows`; a
  counted event adds `timeShow`, `timeCompare`, `linesCount`, `linesBy`, `hourCount`, `hourCompare` · **Opened from:** a
  row on GA10, an event row on GA17, the eye's links. A counted event draws the conversion's screen
  (`ConversionScreen`); any other draws the event's (`EventBody`).
- **Reads:**
  - `googleAnalyticsEventReads.ts:analyticsEvent` (args, event) → slots `event` and `total`, NOW and BEFORE;
    `readPageRows` for `eventPage` and `eventDetail`; day points; `readLive` of the saved funnel answer when other
    events are counted
  - a conversion also: `analyticsConversions`, `analyticsChart`, `analyticsPeriodBeforeChart`,
    `googleAnalyticsConversionsMap.ts:analyticsConversionsByKindChart` (Classification: `readDayPoints` landingKind,
    days only; Channel: channel; Device and Country: total). It also reads `googleAnalyticsEventReads.ts:analyticsEventHours`
    (slots `eventHour` and `totalHour`, hours in the property's time zone)
  - its funnel, kept by the nightly run, for an event not counted when others are (`afterLive` until it has come: "Still being
    collected…"). Nobody doing the event in the dates reads 0 of 0, with nothing asked for
- **Controls:** an event: `show` (About or Pages, a `SiteViewSwitch` inside the table's box, only for events with a
  detail), search, sort, pager, Download. A conversion: the over-time chart's Show (`timeShow`, opening on rate) and
  Compare (`timeCompare`); the lines card's Count (`linesCount`: visits, times, rate) and By (`linesBy`: Channel
  opening, Classification, Device, Country); the hours card's Count (`hourCount`: conversions or visits) and Compare
  (`hourCompare`). No last year anywhere.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "7 · a conversion's own screen…";
  `A/googleAnalyticsSecondRoundLook.test.tsx` (an event's screen, line 235); `convex/googleAnalyticsReads.test.ts`
  (event figures; opening an event asks Google nothing); `convex/googleAnalyticsCollect.test.ts` (hours);
  `src/analytics-asks-drift.test.ts` (only Live and the funnel may ask Google)
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Form sent passes, fault 10. Fault 2 was fixed the same day. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA12.1 | Event box: Times | How often it happened, against before | Source: Google Analytics website · Report: Reports → Engagement → Events, the event · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count | Fetched: `collectPeriod` (list event) · Saved: `googleAnalyticsPeriods` (slot `event\|…`) · Read: `analyticsEvent` · Worked out: the event's `times` | GA10.7 |
| GA12.2 | Event box: People | People who did it, and their share of all people | Source: Google Analytics website · Report: Events, the event · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Total users | Fetched: `collectPeriod` (list event: Total users; list total) · Saved: `googleAnalyticsPeriods.people` · Read: `analyticsEvent` · Worked out: share = people ÷ the `total` slot's people | none |
| GA12.3 | Event box: Visits with one | Sessions with the event, as a share of visits | Source: Google Analytics website · Report: Explore, Event name by Sessions · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: as GA12.2 · Saved: `googleAnalyticsPeriods` · Read: `analyticsEvent` · Worked out: ÷ the website's visits | GA10.7 |
| GA12.4 | Event box: People who converted after it | Of the people who did it, those who then made a counted event | Source: Google Analytics website · Report: Explore → Funnel exploration, step 1 the event, step 2 any ticked event, indirectly followed by, closed · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Active users at step 2 | Fetched: `googleAnalyticsLive.ts:askEventFunnel` (`runFunnelReport`) · Saved: `googleAnalyticsLive` (`funnel:<event>\|<period>\|<device>`) · Read: `analyticsEvent` → `readLive` · Worked out: `after.converted` of `after.did`; "Asking Google…" meanwhile | none |
| GA12.5 | Event chart: Times | One line, averaged for each step | Source: Google Analytics website · Report: Explore, rows Date, the event · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Event count | Fetched: `collectDays` (list event) · Saved: `googleAnalyticsDays`, `googleAnalyticsHistory` · Read: `analyticsEvent` · Worked out: `perStep` average; no dates in its caption | none |
| GA12.6 | Event bars and table | The top 10 of what it was about (or its pages), then the table: name, Times, People, Change | Source: Google Analytics website · Report: Explore, Event name by Link URL, File name, Search term, Percent scrolled or Video title (or Page path) · Filters: Country = home country, Hostname = own and conversion addresses (own addresses only for pages), Device category as chosen · Dates: as chosen · Figure: Event count, Total users | Fetched: the page-list steps (`eventDetail`, `eventPage`) · Saved: shared page rows, top 20 plus "(other)" · Read: `analyticsEvent` → `readPageRows` · Worked out: "(other)" shows as "The rest, added up"; bars stay on About even when the table shows Pages | none |
| GA12.7 | Conversion box: the name (or Purchases) | Its conversions, as its GA10.7 row counts them (a purchase: its orders), against before | Source: Google Analytics website · Report: Reports → Engagement → Events, the event · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions where Google Analytics counts it once a visit, else Event count | Fetched: as GA12.1 · Saved: as GA12.1 · Read: `analyticsEvent` · Worked out: `figures.conversions` | GA10.7 |
| GA12.8 | Conversion box: Times, for one counted once a visit. Visits that did it (Buying visits), for one counted every time | Every time it happened, or the sessions with it | Source: Google Analytics website · Report: Explore, Event name by Sessions, the event · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Event count, or Sessions | Fetched: as GA12.3 · Saved: as GA12.3 · Read: `analyticsEvent` · Worked out: the event's `times`, or its visits | GA10.7 |
| GA12.9 | Conversion box: Conversion rate | The share of the website's visits that did it (GA12.8), so it's never over 100%. A purchase's is its orders (GA12.7) ÷ visits | Source: none, Hakken's own · Check: GA12.8 (a purchase: GA12.7) ÷ GA2.1 for the same dates | Fetched: as GA12.7 · Saved: as GA12.7 · Read: `analyticsEvent` · Worked out: `ConversionScreen.tsx`, since 18 December 2026 | GA10.3 (worked out another way) |
| GA12.10 | Conversion chart: "{event}, day by day" (or week by week, month by month, with Chart step) | As GA10.5, fixed to this event | Source: Google Analytics website · Report: Explore → Free form, rows Date, values Sessions and Sessions filtered to this event · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions ÷ Sessions with the event | Fetched: as GA10.5 · Saved: as GA10.5 · Read: `analyticsChart`, `analyticsPeriodBeforeChart` · Worked out: as GA10.5; the title follows Chart step, and the line under it names the dates drawn | GA10.5 |
| GA12.11 | Conversion lines card | A line for each channel, classification, device or country: visits, times or rate. A menu ("Channels: Every channel") picks the lines, every one ticked to start; with none it says what to tick | Source: Google Analytics website · Report: Explore, rows Date and the column, filter the event · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions with the event, Event count | Fetched: `collectDays` (lists landingKind, channel, total) · Saved: `googleAnalyticsDays`, `googleAnalyticsHistory` · Read: `analyticsConversionsByKindChart` · Worked out: `eventUnits`, so a week added up partly from days before 29 October 2026 counts every one, its times standing for visits until the catch-up GA10.5 names has run; no step average, so past 92 days a week's total sits among days; a week on Monthly is shared as GA2.5. Classification is kept from 27 October 2026 only: longer dates draw what there is and the hint says the day it starts (`heldFrom`). Each line has a colour of its own, up to 13 | none |
| GA12.12 | Conversion hours card | A line each weekday across 24 hours, with "was" when comparing. A menu ("Days: Every day") picks the days | Source: Google Analytics website · Report: Explore, Day of week by Hour, Event count of the event (or Sessions) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions with the event where Google Analytics counts it once a visit, else Event count; Sessions | Fetched: `collectPeriod` (lists eventHour, totalHour) · Saved: `googleAnalyticsPeriods` · Read: `googleAnalyticsEventReads.ts:analyticsEventHours` · Worked out: Conversions is counted as GA12.7 counts it, since 18 December 2026; "Visits" here is every visit to the website, not visits that did it | none |

- **The table** (an event only): opens on Times; every heading sorts; search inside the box. Pages show as blue
  addresses, linked when the key starts with `~`; links show as outside links. Download: name, the full address for
  pages, Times, People, Change.
- **Every chart:** each has a hover readout. No chart offers last year.
- **Links:** pages → GA9. Back goes to where it came from (`useBackTo`): GA18 for an event opened from Connection's
  list since 17 December 2026, else GA10, even from GA17. The boxes open nothing.
- **States:** while loading, the event's screen flashes even for a conversion. Live shows "collecting" in the bar. The
  funnel: "Asking Google…", then the answer; a saved refusal shows "Google couldn't say this time" for up to a week; a
  failed action shows a warning while the box still says "Asking Google…". "Nothing else counts as a conversion yet"
  when no other event counts. A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Reports → Engagement → Events, the event (Event count, Total users),
  standard filters plus the conversion addresses. Link URL, File name, Search term, Percent scrolled and Video title are
  built-in dimensions. Pages come from Explore (Event name by Page path). The funnel: Explore → Funnel exploration as in
  GA12.4. Known gaps: event pages cover the website's own addresses only, while the event's totals include the
  conversion addresses; the funnel answer's name carries no dates, so a rolling period can show an answer up to 7 days
  old.
- **The eye:** a conversion: entry `googleAnalytics.event:<name>` (`screenEntries/googleAnalytics.ts:28`), whose
  findings by code are the whole website's map findings. An event: entry `googleAnalytics.event` (line 34), with no own
  findings. Neither has a fixture test on every period.
- **Limits:** `A/[siteId]/events/event/page.tsx:BARS = 10`; `googleAnalyticsCollect.ts:FUNNEL_KEPT_MS = 7 days`;
  `googleAnalyticsLists.ts:LIVE_PARTS = 200`; `googleAnalyticsSession.ts:BUSY_WAITS_MS = 2,000 and 8,000`;
  `utils/analyticsEvents.ts:EVENT_DETAIL` (click: link URL; file_download: file name; view_search_results: search term;
  scroll: percent scrolled; video events: video title).

### GA13. Google Analytics → Products

- **Address:** `/app/analytics/<siteId>/products?table&show&category&q&sort&dir&p&rows&chartShow&chartCategory` ·
  **Opened from:** the section menu "Products" (listed on every website), GA2's Bought box, the eye's links, back from
  GA9
- **Reads:**
  - `googleAnalyticsProductReads.ts:analyticsProducts` (siteId, period, device, country) → `googleAnalyticsConnections`
    (`newestDay`, `shop`, `shopSteps`, `shopSale`) and slots `event` and `product`, NOW and BEFORE, through `readFor`
  - `analyticsProductChart` (category) and `analyticsProductList` (view, show, category, q, sort, page, rows) → the
    `product` slots; `analyticsProductListAll` when Download is pressed
  - `analyticsProductPage` (name), only when a row is pressed → slot `page|…|NOW` and the page addresses
  - writes: `googleAnalyticsShopSteps.ts:saveShopSteps` on each tick of the steps (admins only on the server; the
    screen tries for everyone); `hakkenAdvice.noteAdvice` once a day on viewing (`keep` on)
- **Controls:**
  - Steps (a tick list inside "Bought or left behind", no address key, saved for the company): every event with visits
    in the dates, Google's automatic ones left out. Until saved it starts on add_to_cart and begin_checkout where
    recorded. The sale (a Select, opening on purchase).
  - Chart Show (`chartShow`): Left in basket, Products sold, Selling more, Selling less. Chart Category
    (`chartCategory`): Every category, then each named category.
  - Table view (`table`, a `SiteViewSwitch`): Products or Categories. Show (`show`, a tick list since 18 December 2026): Every product,
    Selling, Added but not bought. Category (`category`, a tick list since 18 December 2026, only when there are categories).
  - Search (`q`, word starts, on the server), sort, pager, Download. The header's Chart step does nothing here.
- **Automated tests:** `A/productsClickThrough.test.tsx`; `A/googleAnalyticsSecondRoundLook.test.tsx` "25 · Products";
  `convex/googleAnalyticsProducts.test.ts`, `convex/googleAnalyticsProductPage.test.ts`,
  `convex/utils/sees/analyticsProducts.test.ts`. No screen test for the boxes, the step picker or the table controls.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA13.1 | Box: Baskets left behind (or Checkouts not finished, Left after {step}) | Visits at the busiest steps less visits with the sale, and the share left against before | Source: Google Analytics website · Report: Explore → Free form, rows Event name, value Sessions, filtered to each step and the sale · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list event: Sessions for each event) · Saved: `googleAnalyticsPeriods` (slot `event\|…`) · Read: `analyticsProducts` · Worked out: the greater of 0 and step visits − sale visits | GA13.4 |
| GA13.2 | Box: Visits that bought (or Visits with {sale}) | Sessions with the sale event, as a share of the busiest step | Source: Google Analytics website · Report: Explore → Free form, rows Event name, value Sessions, filtered to the sale event · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions with purchase (or the sale chosen) | Fetched: as GA13.1 · Saved: as GA13.1 · Read: `analyticsProducts` · Worked out: the sale's visits. Not GA2.2, which counts Ecommerce purchases | GA12.8 (for purchase) |
| GA13.3 | Box: Added but not bought | Products added to a basket and never bought, out of those added | Source: Google Analytics website · Report: Reports → Monetisation → E-commerce purchases, Item name with Item category · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: rows with Items added to cart above 0 and Items purchased 0 | Fetched: `collectPeriod` (list product: Item name, Item category, item metrics) · Saved: `googleAnalyticsPeriods` (slot `product\|…`) · Read: `analyticsProducts` · Worked out: a count of rows (name and category) | GA13.6 (Show = Added but not bought) |
| GA13.4 | Chart: Bought or left behind | A bar for each step: orange ended with the sale, grey left without it | Source: Google Analytics website · Report: Explore → Free form, rows Event name, value Sessions, filtered to each step and the sale · Filters: Country = home country, Hostname = own and conversion addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: as GA13.1 · Saved: as GA13.1 · Read: `analyticsProducts` · Worked out: the lesser of sale and step; the greater of 0 and step − sale | GA13.1 |
| GA13.5 | Chart: products | Up to 10 products, fewer in a small category: Left in basket, Products sold, Selling more or Selling less | Source: Google Analytics website · Report: E-commerce purchases, Item name · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen, compare to the preceding period · Figure: Items purchased, Items added to cart | Fetched: as GA13.3 · Saved: as GA13.3 · Read: `analyticsProductChart` · Worked out: Left = added − bought; a move = bought now − before (`CHART_ROWS = 10`). Names that start the same show the part that differs (`src/lib/tellApart.ts`) | GA13.6 |
| GA13.6 | Table | Product (category under it) or Category, Bought, % of items sold, Added | Source: Google Analytics website · Report: E-commerce purchases, Item name with Item category as a second dimension · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Items purchased, share of all Items purchased, Items added to cart | Fetched: as GA13.3 · Saved: as GA13.3 · Read: `analyticsProductList` · Worked out: share = row ÷ every item sold; categories add products up, blank ones under "(not set)". Download: the whole list, read a part at a time (`analyticsProductListAll`, `DOWNLOAD_PART`). Names that start the same show the part that differs | GA13.3, GA13.5, GA9.5 |

- **The table:** opens on Bought, most first; every heading sorts the whole list. A product row looks for its page
  (`bestPageFor`: at least 0.75 of the address's words and 3 words) and opens GA9, else GA8 searched for the name. A
  category row opens nothing. Download: Product, Category, Items bought, Items added, Items left in baskets, Share of
  items sold (%), Items bought {before}.
- **Every chart:** each has a hover. No chart has a Compare with; Selling more and less compare with the dates before
  only. Bars open nothing.
- **Links:** product rows → GA9 or GA8; the eye's links to GA8, GA7, GA4 and GA10.
- **States:** not a shop (`connection.shop` not true): the "not a shop" notice. No steps or sale: "pick steps". The
  product list not built: a notice, and the table spins for ever. A device not built: the boxes and step chart show
  nought or "No visits at these steps", the table says "No products in these dates." while its bar says "Still being
  collected…". A failed row read silently opens GA8's search. A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Reports → Monetisation → E-commerce purchases, Item name with Item
  category, standard filters. The boxes and step chart need Explore (Event name by Sessions). Known gaps: items are
  quantities, the boxes are sessions; a basket filled in one visit and bought in another counts as left in the first;
  one item name can split across categories; thresholding and "(other)" are never shown.
- **The eye:** entry `googleAnalytics.products` (`screenEntries/googleAnalytics.ts:203`); rule box
  `utils/sees/analyticsProducts.ts:productsSees`; own findings `own/googleAnalytics.ts:productsFindings`; fixture
  `googleAnalyticsPeriods.test.ts:268`. `keep` is on.
- **Limits:** `googleAnalyticsProductReads.ts:CHART_ROWS = 10`, `PAGE_WORDS_SHARE = 0.75`, `PAGE_WORDS_LEAST = 3`;
  `googleAnalyticsShopSteps.ts:MOST_STEPS = 8`, `LONGEST_NAME = 100`; `googleAnalyticsLists.ts:SHOP_STEPS`;
  `utils/sees/analyticsProducts.ts:MANY_ADDED = 20`, `RARELY_BOUGHT = 0.1`, `FEW_FINISHED = 0.5`.

### GA14. Google Analytics → Services

- **Address:** `/app/analytics/<siteId>/services?classification&group&show&lines&against&services&channels&dots&doing&across&up&dotChannels&count&colour`
  plus `q`, `sort`, `dir`, `p`, `rows` · **Opened from:** the section menu "Services" (listed on every website), back
  from GA9
- **Reads:**
  - `googleAnalyticsServiceReads.ts:analyticsServices` (siteId, period, device, country) → the website's `SERVICE`
    classifications, slots `page`, `landing` and `total`, NOW and BEFORE (Every device when the device's `page` slot is
    missing). On Every device only, it also reads `landingChannel` and `landingAssistant`. Trailing-slash pairs are added together
  - `analyticsServiceDays` (services ticked, channels) → slots `total` (every device), `googleAnalyticsPageSeries` list
    page for the device chosen (no fallback), lists landingChannel and landingAssistant and the website's day lines
- **Controls:**
  - Boxes: pressing one sets or clears `group`.
  - Month chart: Show (`show`: Visits, Events, Events for every 100 visits, Page views), Services (`services`, a tick
    list, the 5 busiest to start), Channels (`channels`, Every device only, not with Page views), Lines (`lines`: one
    for each service, one for each channel, just one), Compare with (`against`: No comparison, the dates before named,
    Your whole website). No last year.
  - Dots: Count (`dots`: Visits, Visits that started here, Page views), Show (`doing`: Getting in touch, Staying a
    while, Scrolling to the bottom), Channels (`dotChannels`), Visits from (`across`) and Events from (`up`): half, the
    middle, twice. These move the group lines, so the boxes, the table's group, the map and the eye change too.
  - Map: Count (`count`), Colour shows (`colour`), Show (`group`).
  - Table: search (in the browser), Show (`group`, a tick list since 18 December 2026), Classification (`classification`, only with
    more than one Service classification, narrows the whole page), sort, pager, Download.
- **Automated tests:** `A/servicesPage.test.tsx`; `convex/googleAnalyticsServiceReads.test.ts`,
  `convex/utils/serviceGroups.test.ts`; fixture `convex/utils/sees/servicesPeriods.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass on its visits; its dots not checked. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA14.1 | Four boxes | Services in each group (more or fewer visits, more or fewer events for every 100), with the group's lines | Source: none, Hakken's own · Check: the visits line is the middle service's visits (tidied), the events line the website's events × 100 ÷ its visits; sort three services by hand | Fetched: `collectPeriod` (lists page, total) · Saved: `googleAnalyticsPeriods` · Read: `analyticsServices` · Worked out: `utils/serviceGroups.ts` (`serviceSplit`); the four add up to the services with visits | GA14.5 |
| GA14.2 | Chart: the month chart | Lines from each service's page series, by channel or as one line | Source: Google Analytics website · Report: Explore → Free form, rows Date, filter Page path = the service · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Event count, Views | Fetched: the page series steps (list page) · Saved: `googleAnalyticsPageSeries` · Read: `analyticsServiceDays` · Worked out: a missing day is nought; past 92 days the step's average; "Your whole website" is a dashed grey line | GA14.5 |
| GA14.3 | Dots | Each service by count (across) and events for every 100 visits (up), log scales | Source: none, Hakken's own · Check: each dot is GA14.5's row; a nought is drawn at 0.5 | Fetched: as GA14.1 · Saved: as GA14.1 · Read: `analyticsServices` · Worked out: the 4 busiest and 4 best named | GA14.5 |
| GA14.4 | Map | Up to 40 services sized by the count, orange up and grey down | Source: Google Analytics website · Report: Pages and screens, the service pages, compare to the preceding period · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, Views or Event count | Fetched: as GA14.1 · Saved: as GA14.1 · Read: `analyticsServices` · Worked out: `eyeData/googleAnalyticsServices.ts:MAP_SERVICES = 40` | GA14.5 |
| GA14.5 | Table | Service, Visits, Up or down, Events (per 100 visits under it) | Source: Google Analytics website · Report: Pages and screens, Page path (Sessions by page only in Explore) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen, compare to the preceding period · Figure: Sessions, Event count of the ticked events on the page | Fetched: `collectPeriod` (list page) · Saved: `googleAnalyticsPeriods` (slot `page\|…`) · Read: `analyticsServices` → `readServices` · Worked out: the slash pair added; Events = counted events on the page (Sessions for once-a-visit events); greyed under 100 visits | GA8.8 |

- **The table:** opens on Visits, most first; all four headings sort the whole list; Up or down sorts by now − before. A
  row opens GA9. Download (every filtered row): Service, Address, Group, Visits, Visits before, Events, Events before,
  Events for every 100 visits, Visits that started here.
- **Every chart:** each has a hover. The month chart (320 high) compares with the dates before (dashed, same colour) or
  the whole website (dashed grey); no last year. The dots (420 high) have no comparison and open nothing. The map (380
  high) colours against the dates before; a box opens GA9.
- **Links:** boxes filter the page; rows, addresses and map boxes → GA9; the eye's links to GA8, GA4, GA7 and GA10.
- **States:** loading shows nothing under the header. No services: a notice, with no eye. Collecting, and also not
  connected: "These dates are still being collected…". A device not kept: the every-device notice, while the month chart
  still reads the device's own series. One ticked service with no series held turns the whole chart into "Still being
  collected." No visits: the dots and map say so, and the chart says "Tick a service…". A failed read shows the
  dashboard's error screen.
- **Against the source:** Google Analytics → Reports → Engagement → Pages and screens for the service addresses,
  standard filters; Sessions by page and events by page need Explore. Known gaps: one visit counts on every service page
  it saw; slash pairs are merged; events count on the page they fired on; thresholding is never shown.
- **The eye:** entry `googleAnalytics.services` (`screenEntries/googleAnalytics.ts:132`); own findings
  `own/googleAnalyticsServices.ts:servicesFindings`; fixture `utils/sees/servicesPeriods.test.ts` (Ronins).
- **Limits:** `googleAnalyticsServiceReads.ts:MOST_SERVICES = 1,000`, `MOST_CHARTED = 50`;
  `eyeData/googleAnalyticsServices.ts:MAP_SERVICES = 40`, `FIRST_TICKED = 5`; `utils/sees/analyticsServices.ts:EYE_SERVICES
  = 25`; `serviceGroups.ts` lines at 0.5, 1 and 2 times.

### GA15. Google Analytics → Visits

- **Address:** `/app/analytics/<siteId>/visits?view` plus `q`, `sort`, `dir`, `page` · **Opened from:** the section menu
  "Visits", the old `/visitors` address, GA2's Visits box, the eye's links
- **Reads:**
  - `googleAnalyticsVisitorReads.ts:analyticsVisitors` (args) → `readFor` NOW for visitorType, browser, age and gender,
    visitorType BEFORE and the `total` slots NOW and BEFORE
  - `analyticsVisitorGroups` (the eye), `analyticsVisitorDays` (the line chart: `readDayPoints` visitorType; nothing
    until `historyFilled` includes visitorType or when the dates start before what's held), `analyticsVisitorBars`
    (the list chosen, NOW and BEFORE)
  - `analyticsPageKindViews` (the map)
  - the table: `analyticsListPage` with the visitor list, plus "Lands most on" (`withVisitorLands` →
    `readVisitorMap`); `analyticsListAll` for the download
  - writes: `hakkenAdvice.noteAdvice` once a day on viewing (`keep` on)
- **Controls:** Show (`view`, a drop-down since 17 December 2026): New or returning, Browser, Operating system, Age, Gender, Interest;
  the bar chart's By menu shares it. Compare with on each chart (kept while open): the dates before or Nothing; no last
  year. Search (`q`, on the server), sort (opens on Visits), pager, Download.
- **Automated tests:** `A/googleAnalyticsSecondRoundLook.test.tsx` "15 · Visits"; `convex/googleAnalyticsReads.test.ts`,
  `convex/googleAnalyticsHistory.test.ts`, `convex/googleAnalyticsSecondRoundLoad.test.ts`;
  `convex/utils/sees/pageFindingsPeriods.test.ts` (moreHandlesVisits). No test file for `visits/page.tsx` itself.
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass, fault 8. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA15.1 | Box: Visits | Every visit, with its change | Source: Google Analytics website · Report: Traffic acquisition, total · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (list total) · Saved: `googleAnalyticsPeriods.visits` · Read: `analyticsVisitors` · Worked out: sum | GA2.1 |
| GA15.2 | Box: New visits | Visits from new people | Source: Google Analytics website · Report: Explore → Free form, New / returning by Sessions · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, new | Fetched: `collectPeriod` (list visitorType: newVsReturning) · Saved: `googleAnalyticsPeriods` (slot `visitorType\|…`) · Read: `analyticsVisitors` · Worked out: the "new" row | GA15.8 |
| GA15.3 | Box: Returning visits | Visits from people who came before | Source: Google Analytics website · Report: Explore → Free form, New / returning by Sessions · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions, returning | Fetched: as GA15.2 · Saved: as GA15.2 · Read: as GA15.2 · Worked out: the "returning" row. New plus returning can be a little off GA15.1 ("(not set)") | GA15.8 |
| GA15.4 | Box: Visits a person | Visits ÷ people | Source: Google Analytics website · Report: Explore, Sessions and Total users · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions ÷ Total users (Google's own card uses active users) | Fetched: `collectPeriod` (list total) · Saved: `.visits`, `.people` · Read: `analyticsVisitors` · Worked out: the ratio | none |
| GA15.5 | Chart: New and returning visits each day | Two lines, the dates before dashed grey | Source: Google Analytics website · Report: Explore, rows Date and New / returning, Sessions · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectDays` (list visitorType) · Saved: `googleAnalyticsDays`, `googleAnalyticsHistory` · Read: `analyticsVisitorDays` → `readDayPoints` · Worked out: a point a step; a week on Monthly is shared as GA2.5 | GA15.2, GA15.3 |
| GA15.6 | Map: What people looked at | Views by classification. Each is named once: in its box, or in the line under the map where the box has no room (as GA3.9) | Source: none, Hakken's own · Check: add All pages' views by classification | Fetched: `collectPeriod` (list page) · Saved: `googleAnalyticsPeriods` · Read: `analyticsPageKindViews` · Worked out: views summed by kind | GA8.8 |
| GA15.7 | Chart: Who visits, by … | Bars of visits for the list chosen, grey for before; age, gender and interest leave unknowns out. With no grey bars, and a line saying so, where Google knew under half as large a share of the visits in one set of dates as in the other (`googleAnalyticsVisitorShare.ts`, since 18 December 2026). Google has sent no interests for any website since 4 December 2026 | Source: Google Analytics website · Report: Reports → User → Demographic details (Age, Gender, Interests) or Tech details (Browser, Operating system) · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Sessions | Fetched: `collectPeriod` (lists browser, system, age, gender, interest) · Saved: `googleAnalyticsPeriods` · Read: `analyticsVisitorBars` · Worked out: rows with visits, most first; "", "unknown" and "(not set)" are one Unknown bar (`byVisitorGroup`), as GA15.8's row; interests cut to 8; where Google names nobody, the chart and the table say so, never "No visits" | GA15.8 |
| GA15.8 | Table | Visitor (or Browser, Operating system, Age, Gender, Interest), Visits, Engaged, Conversions, Change. Lean since 17 December 2026: People and Lands most on are in the CSV, and Lands most on is on GA19. Change is a dash where GA15.7 draws no grey bars | Source: Google Analytics website · Report: as GA15.7 · Filters: Country = home country, Hostname = own addresses, Device category as chosen · Dates: as chosen · Figure: Total users, Sessions, Engagement rate, Event count of the ticked events | Fetched: as GA15.7 · Saved: as GA15.7 · Read: `readListPage` → `readAnalyticsList` → `withVisitorLands` · Worked out: "", "unknown" and "(not set)" folded into one Unknown row, "(other)" kept apart; on Age, Gender and Interest, a 0 reads "–" with a line above the table where the list holds fewer conversions than the website (`heldBackConversions`, since 18 December 2026); Lands most on as GA19.4 | GA15.7 |

- **The table:** opens on Visits; Lands most on doesn't sort; Conversions shows a count over "{rate} of visits". A row
  opens GA19 for that group, keeping `view`. CSV: Name (the raw label), People, Visits, Engagement rate (%), Conversions, Change in visits (%), Lands
  most on.
- **Every chart:** each has a hover. Compare with offers the dates before or Nothing only.
- **Links:** only the eye's, to GA4, GA7, GA8 and GA10.
- **States:** the shared gate with no `newestDay`. visitorType not built: the "preparing" notice. A list answering
  "LIVE": the bars wait. No day points: the chart's empty words. Every age and gender unknown: the "signals off" notice. A failed read shows the dashboard's error screen.
- **Against the source:** Google Analytics → Reports → User → Demographic details and Tech details, standard filters,
  Sessions. New and returning need Explore (New / returning). Known gaps: Google withholds groups under its thresholds,
  above all age, gender and interests, and the screen never says so; unknowns are folded; people don't add up across
  lists or days.
- **The eye:** entry `googleAnalytics.visitors` (`screenEntries/googleAnalytics.ts:218`); rule box
  `utils/sees/analyticsVisitors.ts:visitorsSees`; own findings `own/googleAnalytics.ts:visitsFindings`; fixture
  `pageFindingsPeriods.test.ts` (moreHandlesVisits). `keep` is on.
- **Limits:** `A/_components/VisitsCharts.tsx:MOST_INTERESTS = 8`; `googleAnalyticsVisitorReads.ts:EYE_GROUPS = 8`;
  the visitor map's `MAP_GROUPS = 8` and `MAP_KINDS = 7`.

### GA16. Google Analytics → Tracking health

- **Address:** `/app/analytics/<siteId>/tracking-health?figure&result&q&sort&dir&page` · **Opened from:** the section
  menu "Tracking health", the eye's links on other screens, GA17's back
- **Reads:** `googleAnalyticsConnect.ts:googleAnalyticsStatus` → `googleAnalyticsConnections.health` (`checkedAt`,
  `checks`). Nothing else. The checks are worked out by `googleAnalyticsHealth.ts:runHealthChecks` from saved figures,
  at the end of a first run and of every whole nightly run, after a fill first adds the event list or after Save on GA18. They ask Google
  nothing and fetch nothing from the website. Only the weekly run's `hostVisits` and `hostConversions` asks
  (`googleAnalyticsAgentRun.ts`) reach Google.
- **Controls:** Figure (`figure`, a tick list since 18 December 2026, "Every figure"): visits, came, events, pages. Result (`result`, a
  tick list since 18 December 2026, "Every result"): off, none, good. Search (`q`), sort (Check, Result opening by rank, Affects),
  pager in the browser, Download. No header menus.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "9 · Tracking health" (three tests);
  `convex/googleAnalyticsHealth.test.ts`; `convex/googleAnalyticsCollect.test.ts` (other addresses, counted again);
  `convex/googleAnalyticsReads.test.ts`; `convex/utils/sees/googleAnalyticsTrackingHealth.test.ts`. No direct tests of
  the stopped or sudden fall thresholds.
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Fault 3, fixed in code the same day, on screen after the next nightly run. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA16.1 | Header: "Checked every week, last on {when}" | When the checks last ran | Source: none, Hakken's own · Check: equals the last weekly run's end | Fetched: none · Saved: `googleAnalyticsConnections.health.checkedAt` · Read: `googleAnalyticsStatus` · Worked out: shown as a date | none |
| GA16.2 | Box: Visits | Stopped, Dropped with a share or All good | Source: Google Analytics website · Report: Explore, rows Date, Sessions · Filters: Country = home country, Hostname = own addresses · Dates: the 14 days before the settled day, and the last 7 days against the 4 weeks before · Figure: Sessions | Fetched: `collectDays` (list total) · Saved: `googleAnalyticsDays` · Read: `googleAnalyticsHealth.ts:runHealthChecks` → `health.checks` · Worked out: TRACKING_STOPPED (the settled day, newest − 2, at nought, after 14 days with no more than one at nought, counted back from the last day with visits); SUDDEN_FALL (a fall of 40% or more on 100 visits a week or more) | GA16.6 |
| GA16.3 | Box: Where visitors came from | "{known} in 100" | Source: Google Analytics website · Report: Traffic acquisition (Unassigned) and Landing page ((not set)) · Filters: Country = home country, Hostname = own addresses · Dates: last 30 days · Figure: Sessions | Fetched: `collectDays` (lists channel and landingKind) · Saved: `googleAnalyticsDays` · Read: `runHealthChecks` (TOO_MUCH_UNKNOWN) · Worked out: 100 − round(unknown share × 100); the larger of Unassigned (as Channels shows it, so without the assistants' visits) ÷ the channels' visits and visits with no first page ÷ the first pages' visits, both over the same 30 days (a website holding no first pages by the day: this month's or last month's, out of that month's own visits); fails over 5%. Which of the two it is is kept as the check's only name (`FIRST_PAGE` or `CHANNEL`), and the words under the box, GA17 and the eye say that one | GA4.8 |
| GA16.4 | Box: Events | "{happened} of {total}" | Source: Google Analytics website · Report: Events · Filters: Country = home country, Hostname = own and conversion addresses · Dates: the last 90 days (12 months on a quiet website) · Figure: Event count | Fetched: `collectDays` (list event) · Saved: `googleAnalyticsDays` · Read: `runHealthChecks` (NEVER_HAPPENS) · Worked out: counted events with any count | GA18.2 |
| GA16.5 | Box: Pages | Pages counted again, or All good | Source: Google Analytics website · Report: Pages and screens, Last 3 months · Filters: Country = home country, Hostname = own addresses · Dates: last 3 months · Figure: Views ÷ Sessions by page | Fetched: `collectPeriod` (list page, last3Months) · Saved: `googleAnalyticsPeriods` · Read: `runHealthChecks` (COUNTED_AGAIN) · Worked out: pages of 100 views or more at 1.5 views a visit or more, where half a view a visit or more isn't people coming back (`countedAgainAVisit`): views straight from the page itself, and views coming in beyond the visits that started there, which is a tag firing twice (lists pageReferrer and landing, Last 3 months). The top 3 named | GA17.4 |
| GA16.6 | Table: the 15 checks | Check, Result, What it found, What it affects | Source: none, Hakken's own · Check: each rule in `googleAnalyticsHealth.ts` worked by hand on the saved figures (see the list below) | Fetched: as each check · Saved: `googleAnalyticsConnections.health.checks` · Read: `googleAnalyticsStatus` · Worked out: `eyeData/googleAnalyticsTrackingHealth.ts:healthResult`: good when passing, none for STRANGERS and NO_VALUE, off for the rest | GA16.2 to GA16.5 |

- **The 15 checks** (`googleAnalyticsSchema.ts:HEALTH_CHECKS`): NOTHING_COUNTED (no event ticked); NO_VALUE (counted
  events with no value, their times over 35 days); TRACKING_STOPPED; SUDDEN_FALL; SELF_REFERRAL and PAYMENT_REFERRALS
  (from 30 days of channel days); TOO_MUCH_UNKNOWN; STRANGERS (other hosts in `hostVisits`, every country);
  COUNTED_AGAIN; SOMETHING_ELSE (a counted event copying link clicks day for day); ENQUIRY_UNCOUNTED; NEVER_HAPPENS;
  CONVERSIONS_ELSEWHERE (from `hostConversions`); COUNTED_TWICE (two events counting nearly the same each day in any 30 days of the 92 kept, and still within half of
  each other in the newest 30: `countedTwice`);
  STEP_COUNTED (a basket or checkout step counted as a conversion).
- **The table:** Check, Result (`StatusLabel`), What it found (wraps, doesn't sort), What it affects (`TagLabel`). A row
  opens GA17. CSV: the same four.
- **Links:** each box → this screen with `figure` set; rows → GA17; the eye's links to failing checks, GA18 `?change=1`,
  GA10 and GA4.
- **States:** no health yet shows no checks (the words unconfirmed). All good. Some failing. Filters with no match: an
  empty table.
- **Against the source:** Google Analytics → Admin → Data streams and Key events; Reports → Acquisition for Unassigned
  and referrals; Explore with Hostname by Sessions for other addresses. Known gaps: the checks use Hakken's kept days
  (home country, own addresses), except `hostVisits`, which is every country.
- **The eye:** entry `googleAnalytics.trackingHealth` (`screenEntries/googleAnalytics.ts:240`); own findings
  `own/googleAnalyticsTrackingHealth.ts:trackingHealthFindings`. `keep` is off.
- **Limits** (`convex/googleAnalyticsHealth.ts`): `FALL_SHARE = 0.4`, `FALL_FLOOR = 100`, `UNKNOWN_SHARE = 0.05`,
  `DAYS_READ = 100`, `STEADY_DAYS = 14`, `COUNTED_AGAIN_FLOOR = 100`, `COUNTED_AGAIN_NAMED = 3`, `SOMETHING_ELSE_DAYS =
  5`, `UNCOUNTED_FLOOR = 10`, `SILENT_VISITS = 300`, `LATEST_DAYS = 7`, `HEALTH_PARTS_READ = 10`, `EVENT_DAYS = 30`,
  `EVENT_DAY_RECORDS = 280`, `COPY_DAYS = 3`, `NEAR_DAYS = 10`, `NEAR_FLOOR = 30`, `NEAR_SHARE = 0.8`, `STILL_NEAR = 0.5`,
  `AGAIN_A_VISIT = 0.5`, `BEFORE_PARTS_READ = 40`, `ELSEWHERE_FLOOR = 3`, `SUPER_ADMINS_READ = 500`, `UNREAD_READ = 200`; `utils/sees/analytics.ts:COUNTED_AGAIN = 1.5`.

### GA17. Google Analytics → Tracking health → a check

- **Address:** `/app/analytics/<siteId>/tracking-health/check?key=<CHECK>&show` · **Opened from:** a row on GA16, the
  eye's links
- **Reads:** `googleAnalyticsStatus` → `health.checks`, `events`, `hostVisits`, `hostConversions`
- **Controls:** Show (`show`, a tick list since 18 December 2026): the events named, or all. An admin sees "Choose your events" → GA18
  `?change=1`.
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "9 · a tracking health check's own screen…"
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Fault 3, fixed in code the same day, on screen after the next nightly run. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA17.1 | List: found, why, affects | The check's words | Source: none, Hakken's own · Check: matches the rule's result on GA16 | Fetched: none · Saved: `health.checks` · Read: `googleAnalyticsStatus` · Worked out: as saved | GA16.6 |
| GA17.2 | Table: named events | Event, In Google Analytics, Last 30 days | Source: Google Analytics website · Report: Reports → Engagement → Events · Filters: Country = the main country, Hostname = the website plus its ticked addresses · Dates: the 30 days before the events were read · Figure: Event count | Fetched: `googleAnalyticsConnect.ts:readWhatCounts` · Saved: `googleAnalyticsConnections.events[].lastThirtyDays` · Read: `googleAnalyticsStatus` · Worked out: sorted by times | GA18.2 |
| GA17.3 | Table: named addresses | Address, then Visits or Events | Source: Google Analytics website · Report: Explore, Hostname by Sessions (every country) or by Event count (home country) · Filters: none for visits; Country for events · Dates: last 30 days · Figure: Sessions, Event count | Fetched: the weekly run's `hostVisits` and `hostConversions` asks (top 50) · Saved: `googleAnalyticsConnections.hostVisits`, `.hostConversions` · Read: `googleAnalyticsStatus` · Worked out: as saved | none |
| GA17.4 | Table: named pages | Up to 3 pages | Source: Google Analytics website · Report: Pages and screens, Page path · Filters: Country = home country, Hostname = own addresses · Dates: last 3 months · Figure: Views ÷ Sessions by page | Fetched: as GA16.5 · Saved: `health.checks` · Read: `googleAnalyticsStatus` · Worked out: the top 3 | GA16.5 |

- **Links:** event rows → GA12; pages → GA9 (`PageLinkCell`); address rows open nothing; back → GA16.
- **States:** a check that passes shows its passing words; an unknown key shows no check (unconfirmed words).
- **Against the source:** as GA16.
- **The eye:** entry `googleAnalytics.trackingHealthCheck` (`screenEntries/googleAnalytics.ts:249`); own findings
  `own/googleAnalyticsTrackingHealth.ts:trackingCheckFindings`.

### GA18. Google Analytics → Connection

- **Address:** `/app/analytics/<siteId>/connection?change&kind&q&sort&dir&page` · **Opened from:** the
  section menu "Connection", the gate panels ("Go to Connection"), `NothingCounted`'s "Choose what counts", GA16's and
  GA17's links, the reconnect banner
- **Reads:** `googleAnalyticsConnect.ts:googleAnalyticsStatus` (`canManage`, `configured`, `owned`, `host`, the
  connection: status, events, addresses, problem, `readAgainAt`, attempt)
- **Controls and who may press them:**
  - Connect or Add Google Analytics (admin): Google's sign-in; the callback reads account summaries and data streams.
  - Use this property (admin, while choosing): schedules `readWhatCounts` (asks Google). A changed property clears the
    events.
  - Try another account (admin): a new sign-in.
  - Opening `?change=1` (admin, connected): `changeWhatCounts`, about 5 asks of Google, on opening.
  - Save · {n} counted (`saveWhatCounts`, admin): the first Save starts the first collection, and clears every figure
    if another property was used before. Moved addresses start a whole new collection. Later Saves rerun the health
    checks.
  - Cancel (admin). Disconnect, then a yes or no (`disconnectGoogleAnalytics`, admin): keeps the figures, stops
    collecting.
  - Events table: Kind (`kind`, a tick list since 18 December 2026, "Every kind"), search (`q`), sort, Download. Its Save leaves
    the addresses as they are.
  - A failed read tries again by itself at 5 minutes, 30 minutes, 2 hours and 6 hours (`READ_AGAIN_MS`).
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "11 · not connected yet…", "12 · choose the property…", "13 ·
  choose what counts" (five tests), "14 · Connection", "17 · the first 92 days coming in";
  `convex/googleAnalyticsConnect.test.ts`
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. Pass, one day behind on its events. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA18.1 | How it works lines | Status, last update, history held, the account and property, what's counted, what's left out | Source: Google Analytics website · Report: Admin → Property details and Data streams · Filters: none · Dates: fixed (now) · Figure: Property name and ID, stream addresses | Fetched: the sign-in callback and `readWhatCounts` · Saved: `googleAnalyticsConnections` (status, property, addresses, `lastCollectedAt`, `historyFrom`) · Read: `googleAnalyticsStatus` · Worked out: as saved | GA1.1, GA1.4 |
| GA18.2 | Table: events | Event, Tick (Counts), Kind, Last 30 days (with a meter), Value each. Since 17 December 2026 the Worth knowing note is on the name's hover and on the event's own page (`useEventNote`), and in the CSV | Source: Google Analytics website · Report: Admin → Key events and Reports → Engagement → Events · Filters: Country = the main country, Hostname = the website plus its ticked addresses · Dates: the 30 days before the events were read · Figure: Event count; the key event's counting method | Fetched: `readWhatCounts` / `changeWhatCounts` (Admin API key events, then runReport by address) · Saved: `googleAnalyticsConnections.events[]` (`lastThirtyDays`, `keyEvent`, `perVisit`, `analyticsValue`, `hakkenValue`) · Read: `googleAnalyticsStatus` · Worked out: as saved; values 0 to 1,000,000 | GA17.2, GA16.4 |
| GA18.3 | Row: Your addresses | Opens GA22, where the addresses are since 18 December 2026 | Source: none, Hakken's own | none | GA22.1 |

- **The tables:** events sort on name, kind (opening) and times; a row opens the event's own page (not while ticking); CSV: event, google, kind, times,
  note.
- **Links:** Connect → Google's sign-in; "Choose your events" opens edit mode.
- **States:** no connection or connecting: an attempt note (declined, missing scope, no property, failed) and the
  connect card. Choosing: one match ("Use this property", "Not this one? See them all") or a list; disabled for anyone
  but an admin. Counting: the first notice and the events to edit. Connected: the lines, the events read-only and
  Disconnect. Needs reconnecting and Disconnected: the layout's banner, "kept to {day}".
- **Against the source:** Google Analytics → Admin → Key events and Data streams; Reports → Engagement → Events for the
  last 30 days, with Country and Hostname set. Known gaps: the 30-day counts are fixed when the events were last read,
  not rolling.
- **The eye:** none on this screen. The connect card has its own (`screen="connect"`).
- **Limits:** `googleAnalyticsConnect.ts:MOST_VALUE = 1,000,000`, `READ_AGAIN_MS = 5 minutes, 30 minutes, 2 hours, 6
  hours`; `googleAnalyticsAddressReads.ts:MOST_ENQUIRY_EVENTS = 20`; Google's page sizes 200 accounts, 50 streams, 200
  key events.

### GA19. Google Analytics → Visits → a group

- **Address:** `/app/analytics/<siteId>/visits/group?view&key` · **Opened from:** a GA15 table row. Built on
  17 December 2026.
- **Reads:** `analyticsListPage` with the list chosen, `q` = the group's name, A to Z, 100 rows (`GROUP_LOOKUP`), then
  the row whose label is the key. The same read and row as GA15.8, so its figures match that row. A device whose list
  isn't built reads every device's, as GA15 does.
- **Controls:** the header's Dates, Device and Country. Back returns to GA15 as it was (`from`, `useBackTo`): its list,
  table page, sort and search. Opened another way, Back goes to GA15 on `view`.
- **Automated tests:** `A/googleAnalyticsSecondRoundLook.test.tsx` "15 · a group of visitors' own page";
  `convex/utils/sees/own/googleAnalyticsVisitorGroup.test.ts`; `pageFindingsPeriods.test.ts` (groupPage).
- **Checked against the source:** 18 Dec 2026 on ronins.co.uk, Last month against October. New visits only. Pass. [results/2026-12-18-google-analytics-ronins.md](results/2026-12-18-google-analytics-ronins.md)

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA19.1 | Box: Visits | The group's visits, with its change, none where GA15.7 draws no grey bars. Opens GA15 searched for the group | As GA15.8, Sessions | Read: GA15.8's row · Worked out: before is the row's `visitsBefore` | GA15.8, GA15.2 |
| GA19.2 | Box: Engaged | Engagement rate | As GA15.8, Engagement rate | Read: GA15.8's row | GA15.8 |
| GA19.3 | Box: Conversions | Ticked events, the conversion rate as a % in its (i), as GA15.8's Conv. rate. Opens Conversions | As GA15.8, Event count of the ticked events | Read: GA15.8's row; "–" where GA15.8 says "–" | GA15.8 |
| GA19.4 | Box: Lands most on | The classification most of its visits start on, and its share of the visits whose first page is known. The (i) says how many those are when some aren't. "No page recorded" is never the answer. Opens All pages for that classification | Source: none, Hakken's own | Read: `withVisitorLands` → `readVisitorLands` (every group, since 18 December 2026) | none |

- **The eye:** entry `googleAnalytics.visitorGroup`; data `eyeData/googleAnalyticsVisits.ts:visitorGroupEyeData`; own
  findings `own/googleAnalyticsVisitorGroup.ts`; chat app `chatAppEyes/googleAnalytics.ts` (key `<list>:<group>`).
  `keep` is off. Its findings: visits up or down, engaged visits (from 10 visits), where its visits start. Not yet
  pressed for real.
- **States:** the shared gate. Loading: the four boxes with dashes. List not built: Visits' "preparing" notice. A
  device's list not built: the collecting notice, every device's figures. A key not in the list: the "none" words, and
  the eye is handed the group with no visits.

### GA20. Google Analytics → Campaigns → a campaign

- **Address:** `/app/analytics/<siteId>/campaigns/campaign?key=<campaign, U+001F, source / medium>&from&show&did` ·
  **Opened from:** a GA6 row, map box or square. Built on 18 December 2026.
- **Reads:** `googleAnalyticsCampaignReads.ts:analyticsCampaignPage` → slots `campaign|<period>|NOW` and `BEFORE`, the
  slots GA6 reads; `analyticsCampaignChart` with `campaign`. Nothing asks Google.
- **Controls:** the header's Dates, Device, Country and Chart step. Day chart: Show (`show`) and Compare with, as GA6.5.
  What people did: Count (`did`: times, for every 100 visits, or the share of visits that did it) and Compare with (the
  dates before or No comparison; none for the share, as the visits that did a thing aren't held for the dates before). No
  last year.
- **Automated tests:** `A/rowPages.test.tsx`; `convex/googleAnalyticsReads.test.ts` "a campaign's own page reads what its
  row in the table reads"; `convex/utils/sees/own/googleAnalyticsCampaignPage.test.ts` on eight periods.
- **Checked against the source:** not yet. Its row on GA6 was, on 18 Dec 2026.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA20.1 | Box: Visits | The campaign's visits and their move; the (i) has its share of all campaign visits. Opens GA6 searched for it | As GA6.8, Sessions | Read: `figures.visits`, `allVisits` | GA6.8 |
| GA20.2 | Box: Left at once | Visits not engaged ÷ visits, and what it was before | Source: Google Analytics website · Report: Traffic acquisition, Session campaign · Filters: as GA6.8 · Dates: as chosen · Figure: 1 − Engagement rate | Read: `figures.engaged` | GA6.6's hover |
| GA20.3 | Boxes: Bought and Conversions (a shop), or Events and Per 100 visits | Counted as GA6.8 counts them | As GA6.8 | Read: `figures.bought`, `figures.conversions` | GA6.8 |
| GA20.4 | Chart: its visits each day | GA6.5 for this campaign alone | As GA6.5, filter Session campaign = the campaign | Read: `analyticsCampaignChart` with `campaign`. Its days add up to within 1% of GA20.1, as Google estimates each | GA20.1 |
| GA20.5 | Chart: What people did | A bar for each counted event, now and before, the most done first. One thing counted twice, as a sale sent under two names is, has one bar, as on GA6.7 | As GA6.7, this campaign's row | Read: `did`; a shop's purchases are the list's own count. The times add up to GA20.3's Conversions less any thing counted twice | GA6.7 |

- **The eye:** entry `googleAnalytics.campaign`; data `eyeData/googleAnalyticsCampaignPage.ts`; own findings
  `own/googleAnalyticsCampaignPage.ts`; chat app key: the campaign's name. `keep` is off. Not yet pressed for real.
- **States:** loading, four boxes with dashes. No visits now or before: "No visits came from this campaign in these
  dates." A device's list not built: the collecting notice and every device's figures.

### GA21. Google Analytics → All pages → a page → a source

- **Address:** `/app/analytics/<siteId>/all-pages/page/source?key=<the page's ~number>&source=<channel, U+001F,
  source>&from&show` · **Opened from:** a GA9.11 row. Built on 18 December 2026.
- **Reads:** `analyticsPage` for the address, `analyticsPageStory` for the sources: the read GA9.11 reads. Nothing asks
  Google.
- **Controls:** the header's Dates, Device and Country. Show (`show`): Visits, Pages seen, Time spent, Read any page, Came
  back, Conversions. No dates before are kept for a source, so there's no comparison.
- **Automated tests:** `A/rowPages.test.tsx`; `convex/utils/sees/own/googleAnalyticsPageSource.test.ts` on eight periods.
- **Checked against the source:** not yet. Its row on GA9.11 was, on 18 Dec 2026.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA21.1 | Boxes: Visits, Pages seen, Time spent, Conversions | The source's row on GA9.11. The (i) has its share of the page's visits, and what the page's other sources had, each by its visits | As GA9.11 | Read: `story.sources` · Worked out: `eyeData/googleAnalyticsPageSource.ts:othersAverage` | GA9.11 |
| GA21.2 | Chart: This page's sources | The page's ten busiest sources (`SOURCES_DRAWN`), this one always among them and in orange. A name said twice has its channel beside it | As GA9.11 | Read: `story.sources` · Worked out: `sourcesDrawn` | GA9.11 |

- **The eye:** entry `googleAnalytics.pageSource`; data `eyeData/googleAnalyticsPageSource.ts`; own findings
  `own/googleAnalyticsPageSource.ts`; chat app key `<page>|<source>`. `keep` is off. Not yet pressed for real.
- **States:** loading, four boxes with dashes. The story not built: "Still being collected…". A source with no visits: the
  "none" words.

### GA22. Google Analytics → Connection → Your addresses

- **Address:** `/app/analytics/<siteId>/connection/addresses?change&q&page` · **Opened from:** the row under GA18's events.
  Split off GA18 on 18 December 2026.
- **Reads:** `googleAnalyticsStatus`. Opening it with `?change=1` asks Google nothing, unlike GA18.
- **Controls and who may press them:** search (`q`), pager. Change, Save and Cancel (admin). Save
  (`saveWhatCounts` with `addressesOnly`) leaves the events as they are and never connects a website still choosing them.
  On a connected website a moved tick collects every figure again. **Never press Save in a test.**
- **Automated tests:** `A/googleAnalyticsLook.test.tsx` "13 · choose what counts: a shop on its own address ticked…";
  `convex/googleAnalyticsConnect.test.ts`.
- **Checked against the source:** as GA18's addresses, 18 Dec 2026.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GA22.1 | Table: addresses | Tick, Address, What it is, Times | Source: Google Analytics website · Report: Explore, Hostname by Event count · Filters: Country = the main country · Dates: last 30 days · Figure: Event count | Fetched: `readWhatCounts` (`googleAnalyticsAddressReads.ts`) · Saved: `googleAnalyticsConnections` addresses and conversion addresses · Read: `googleAnalyticsStatus` · Worked out: as saved | GA17.3 |

- **The eye:** none, as on GA18.

## Forwards

Old addresses that only forward, each with its choices kept (`router.replace` in the browser):

- `/app/analytics/<siteId>/landing-pages` → GA7 `/app/analytics/<siteId>/funnel`
- `/app/analytics/<siteId>/landing-pages/page` → GA9 `/app/analytics/<siteId>/all-pages/page`
- `/app/analytics/<siteId>/visitors` → GA15 `/app/analytics/<siteId>/visits`
- `/app/analytics/<siteId>/events` → GA10 `/app/analytics/<siteId>/conversions`
