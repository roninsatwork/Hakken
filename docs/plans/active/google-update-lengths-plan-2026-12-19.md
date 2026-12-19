# How long each Google update ran, on every chart over time: the plan, 19 December 2026

Status: **built on dev on 19 December 2026 on his go ("can you build all of this"), not committed.** Step 5b, the past
updates, was built into the overnight run the same day ("Yes, add it", then "build it"). Its first real night is 20 December at 1am
on dev. The full tests wait to run once for this and the other agent's work. The drawing was agreed the same day
("ok i think this is good do you need to make this into a repo plan").

- **The drawing:** https://claude.ai/artifact/He8gsKCBy3A5WySFVMMMHG, saved in `docs/plans/assets/google-update-lengths/`.
  The three ways he chose from are in `three-ways/` there. The figures on the agreed board are made up.
- **Size:** about 24 man-days. It's an estimate from reading the code, and step 1 will firm it up.

## What he asked for, in his words

| He said | What it means here |
|---|---|
| "it would be good to show the length of each update on any chart over time ... to see if the site was hit during an update" | Grey behind the chart from the day an update started to the day it finished |
| "i think this is my fav style" (of Way 3) | The change during each update is written above its grey |
| "a new drop down to turn these on and off and we can default these to off" | A drop-down on each chart, opening on Off |
| "just call this google updates" | The drop-down's name |
| "update all charts over time to have the same functionality and % up down" | Not only charts of clicks |
| "all single line charts have to look like this", "they have to be solid when there is only 1 line" | The chart's own line and fill never change. One line has one solid fill under it |
| "this will apply to all charts over time anywhere in the app outside of hero boxes" | The scope, next |

(His typing is tidied in the table. The words are his.)

## Scope

**In:** every chart over time, anywhere in the app. That takes in the charts that leave the Gs out today, the SEO Report,
Usage and the admin screens.

**Out, by his word:** charts drawn from a check now and then rather than a figure each day (19 December 2026: "leave it off for
thise charts"). Those are the ones in Visibility, Local, Reviews and Generative Search, and You and your tracked websites on
Google on the Dashboard. They stay exactly as they are today, with their Gs and no Google updates drop-down. The agreed drawing
shows the drop-down on the tracked websites chart, and this replaces it.

**Out as well:** the small bars in hero boxes (`DayBars`). Charts that aren't over time too, such as a chart of named things, the
hours of a day, or a pie.

## How it behaves

- **Off, and how every chart opens.** The chart as it is today: its Gs, dashed lines, card and the names under it.
- **On.** Grey from the day each update started to the day it finished, and "▲ 8%" or "▼ 20%" above it. Two updates that
  overlap each have their own grey, and their figures stack so they never touch.
- **The card on a G, with it on.** The update's name, its dates, how many days it took, the figure during it, the figure it's set
  against with its dates, and the change. Google's own words come last. The card opens beside the grey, never over it.
- **What the change is for.** Whatever the chart shows: change Show and the change moves with it. Ticked channels are added
  up.
- **Average position** shows places moved ("▲ 1.2"), never a percentage. A rate or an estimate says higher or lower. A
  count says more or fewer.
- **What it's set against.** The same days of the week, as few whole weeks back as clear the update. November's ran from 10
  to 24 November, so it's set against 20 October to 3 November.
- **An update still running** has grey up to the newest day held, and its card says "so far".
- **An update already running when the chart starts** has grey from the chart's left edge. Today it isn't marked at all.

## The line and its fill

`SiteLineChart` draws one solid fill under a single line (`lineShading`). The grey goes behind it. Nothing in this work may
paint part of the fill more strongly: AGENTS.md, "One line on a chart means one solid fill under it".

## What was built, and what differs from the plan

- **The drop-down and the grey are on every chart over time**, each section on its own figures: the Dashboard, Search Console, Google
  Analytics, Bing, Clarity, Insights → Pages, Cannibalisation, the SEO Report, Usage, the admin screens and Ask Hakken's answers.
- **Search Console's keywords, pages and countries ask Google when the drop-down is turned on**, rather than being saved each
  night. Google keeps 16 months, so every update on such a chart has its change today, with nothing to fetch. It's one ask for each
  line ticked, ten at most, and nothing is asked while it's Off.
- **The whole website's own figures** are read from its days, kept for good. Nothing is saved twice.
- **Saved each night before the days go, for two years:** Search Console's position bands, brand searches and volatility, and every page
  for Insights; Google Analytics' channels, events, campaigns, visitors, classifications and pages; and Clarity.
- **A page's saved total is for every device together.** One device has its change while its days are held, 92 days.
- **Charts that show the grey and no change**, as they hold no figure for each day: Bing's keyword and page charts, the SEO
  Report's quick wins, the admin charts drawn by week or month, rates and page charts in Ask Hakken's answers, and Clarity's recordings
  (a few picked each day). The card says so.
- **Left as they are beside the Visibility ones, for the same reason:** Topical Maps' charts by month and Keyword research's
  searches by month. Both are figures bought or checked once a month.
- **A bar for a month or a week marks an update inside its own bar**, On and Off. An update of 18 August stood between August and
  September before.
- **Two charts had no Gs at all**, as their rows carried no dates: Rich results' clicks each month and Clarity's recordings each
  day. A test now fails a chart named by days or months that doesn't carry them.
- **Lines that can't be added up name the one the change is for**: "Gained ▼ 10%", "Clicks ▼ 26%". With position bands and Brand and
  non-brand, the change is for every line drawn.
- **From none to some shows both figures and no percentage.** Direct's 0 to 5 is a row like the rest, with "–" for the change.
- **On a line of months an update spreads round its own month's point**, so one in the last month shows its length.
- **December's core update is corrected** to 2 to 18 December, 16 days, and the Dashboard's weekly charts start on a whole week.
- **The eye and Ask Hakken** read the same two figures for each update (`googleUpdates` on the eye's data while the drop-down is on;
  `whileItRan` on Ask Hakken's Google updates read).

### Step 5b: past updates come in with the overnight run

Agreed on 19 December 2026. Anthony asked "can these be added to the overnight download", then said "Yes, add it". It replaces the
one-off fetch. Built in `convex/googleAnalyticsUpdateFill.ts` and `convex/searchConsoleUpdateFill.ts`.

- Each website's nightly run collects the day's figures first, then asks for the past updates it's missing, **two updates a night**, so
  eight take four nights.
- An update that's saved is never asked for again. With none missing, the run asks nothing extra.
- Google Analytics keeps a fifth of the allowance back, as the run does. When the hour's runs out it waits for the next hour inside the
  night, then for the next night. Search Console asks two at a time and stops at the first refusal. Either carries on from the last
  total written.
- An update is only asked for when both its days and the days it's set against can be had. Search Console goes back 16 months, so
  December 2025's can be had until spring 2027.
- A website connected later gets its past updates the same way, over its first few nights.
- Clarity's can't be had. hurtwoodhouse.com has to be connected again first.

What it would use:

Counted on 19 December 2026 from last night's runs. It would fill the percentages that are missing on Google Analytics' channels, events,
campaigns, visitors and pages, on Insights' pages, and on Search Console's position bands and brand searches, for the eight updates from December 2025
to September 2026. Clarity's can't be had.

| | Asks for one website | Google's allowance |
|---|---|---|
| Google Analytics | About 700: two spans for each of 8 updates, about 44 asks a span | About 5,000 to 10,000 tokens of the 200,000 a day. Last night's whole run used about 6,000 for ronins.co.uk and 14,000 for kordatackle.com, near 6 tokens an ask |
| Search Console, pages for Insights | About 35 | 1,200 asks a minute are allowed |
| Search Console, position bands and brand | About 300, a day's searches at a time | The same |

Two updates a night is about a quarter of that, 1 to 2% of a day's allowance. It's about 2 man-days to build. The asks are an estimate
until the first website has run.

## What the drawing hid

### 1. Some charts have no figure for each day, so they can't give a percentage the same way

The board's figures are made up, with one for every day. Real charts differ:

| Where | What's kept | What it means for the change |
|---|---|---|
| Search Console, the whole website | Every day since June 2025 | Works for the whole chart |
| Search Console, a keyword, page or other list | Every day for the last 90 days (`DAYS_KEPT`) | Works inside 90 days |
| Google Analytics, day totals | Every day for 183 days (`TOTAL_DAYS_KEPT`) | Works inside 183 days |
| Google Analytics, channels and lists | Every day for 92 days (`ANALYTICS_DAYS_KEPT`), then weeks and months | Works inside 92 days |
| Microsoft Clarity | Scrolling 180 days, splits 90, recordings 30 | Works inside those |
| Visibility, Generative Search, Local, Reviews | A check now and then, about once a month | No daily figure, so these charts stay as they are today |

The figure it's set against reaches back too. A 23-day update needs the 28 days before it started.

#### How it's solved: save the answer, not the days

Agreed with Anthony on 19 December 2026 ("Put it in the plan"). An update's change only needs two figures: the total while it
ran, and the total for the days it's set against. Each section saves those two before its daily figures go. No section keeps any
more days than it does now.

**From now on.** Each section's nightly run does it, for every website:

1. It looks for updates Google says have finished, whose every day is in and whose two totals aren't saved yet.
2. It adds both totals up from the days it already holds, and saves them. It asks the source for nothing.
3. It does this for the whole website and for each thing its charts draw: a channel, an event, a keyword, a page.

What's saved is the parts, never a finished rate, so a rate or an average position is worked out right: clicks, impressions and the
summed positions for Search Console, visits and events for Google Analytics. Several ticked channels are then simply added up.

**Visitors can't be added up from days.** Someone who comes on Monday and Tuesday is one visitor, not two. A chart of visitors
uses its average a day for both spans instead, and the card says so.

An update still running, or finished but not saved yet, is worked out from the days held. It's the same sum either way.

**For the updates already missed.** One fetch of the two totals for each past update, where the source still has them:

| Section | Can the older ones be had? |
|---|---|
| Search Console, the whole website | Already held, back to June 2025. Nothing to ask |
| Search Console, a keyword or page | Yes. Google keeps 16 months |
| Google Analytics | Yes. Two spans of dates for each update |
| Microsoft Clarity | No. It only gives its last three days (`clarityAgentRun.ts`), so updates older than the days held stay grey with no percentage |

- **It waits for his go.** Before it asks Google for anything, he's shown what it will use and how many nights it takes.
- It's spread over nights, reads the allowance left first, and keeps a fifth of the hour and the day in hand (AGENTS.md, "Respect
  Google's quotas"). A refusal stops it until the allowance is back.
- It covers every website connected, never only Ronins. A website connected later gets its past updates in its first fill.

**The grey and the dates always show.** Where a percentage still can't be had, the card says why in one line. It never shows a guess.

### 2. The app has the wrong start for December's core update

Google released it on 2 December and posted about it on 16 December. `convex/utils/googleUpdatesFeed.ts` takes the day of
the post, so we hold 16 to 18 December, 2 days, when it took 16. The note's own words say "on December 2, 2026". This feature
draws that length on every chart, so it's fixed first. Two parts:

- The feed reads a release date out of Google's words when there is one, and keeps the post's day when there isn't.
- The row already saved was wrong too, because `fileFeedUpdate` kept a released update's start. It now takes the release date when
  the start it holds is the post's own day. Corrected on dev on 19 December.

The Sitemap and Freshness plan noted the same fault on 18 December.

## Also found, and worth fixing in the same work

- **The Dashboard's Clicks from Google each week dips at both ends.** Its first and last weeks are cut short: the week of 15
  December 2025 shows 42 clicks and had 101. An update at either end looks like a fall that didn't happen. Start the chart on
  a whole week, and mark a week still going as part of one, as Search Console's charts do.
- **An update that starts after a weekly chart's last Monday isn't marked.** The chart asks for updates up to its last point's
  day, not that week's last day.

## Where it's built

Nearly every chart sits in one shared card (`ChartCard`, which Search Console's and Visibility's own cards are made from) and is
drawn by `SiteCharts.tsx` or `SiteGainLossChart.tsx`. Those two files already draw the Gs through `GoogleUpdateMarkers.tsx`. So the
grey, the change and the drop-down are each built once there, never page by page. What differs from section to section is
the figures, which is why step 5 is the biggest.

## Every limit

His rule is no hidden limits, so these are all the numbers in it.

| Limit | Value | Example |
|---|---|---|
| Days before a finished update is saved | Search Console 4, Google Analytics 2 (`SETTLE_DAYS`), so the source has finished counting them | November's finished on the 24th and is saved on the night of the 28th |
| The longest update that can be saved | About 42 days, as its days and those before it must both be inside the 92 held | The longest so far took 22 days |
| Past updates asked for in a night | 2 for each website, the newest first (`UPDATES_A_NIGHT`). Google Analytics counts each home country by itself | Ronins' eight take four nights |
| Records read for one total | Google Analytics: 50 saved parts (`MOST_PARTS`), and 400 day records (`DAY_PARTS_READ`). Search Console's pages: 64 parts of up to 2,000 pages (`PARTS_READ`) | More Handles' 12,713 pages take 7 parts |
| Updates read for one chart | 200, as today (`MAX_GOOGLE_UPDATES`) | We hold 12, so it's never reached now |
| Narrowest grey drawn | 4 pixels | A 1-day update on a 12-month chart still shows |
| How far back "the same days" go | Whole weeks, as few as clear the update | 15 days go back 3 weeks |
| Days a section holds | As today, in the table above | Nothing is kept longer for this |
| How long an update's two totals are kept | 2 years, as the longest figures are today (`HISTORY_REACH_DAYS`) | November 2026's update keeps its percentage until November 2028 |
| Keywords, pages or countries asked of Google for one chart | 10 (`MOST_ASKED`), the most such a chart lets you tick | Ten ticked keywords ask Google ten times, only when the menu is turned on |
| Lines added up for one Google Analytics chart | 50 (`MOST_LINES`), each up to 200 saved addresses of the same page (`MOST_PAGES`) | All pages ticks 10 at most |
| Lines added up for one SEO Report chart | 50 (`MOST_REPORT_LINES`) | A report lists 15 pages |
| Pages added up for one Clarity chart | 10 (`MOST_PAGES` in `clarityUpdateChanges.ts`) | The chart draws 10 at most |
| Past updates fetched | Every one we hold a start for, as far back as the source goes: 16 months for Search Console, 2 years for Google Analytics | The 12 we hold, back to December 2025 |

No update is left out for having few clicks. June's 2-day spam update reads ▼ 49% on 59 clicks down to 30, so the card always
shows both figures.

## Steps

| Step | What | Man-days |
|---|---|---|
| 1 | List every chart over time in the app with where its figures come from, and test the sums on one of each kind. Correct the size from it | 1.5 |
| 2 | Fix the feed's start dates, the saved December row and the two faults on weekly charts | 1.5 |
| 3 | The shared part (`GoogleUpdateMarkers`): grey, the change above, the new card, updates cut by either edge, overlaps | 3 |
| 4 | The drop-down, built once in the shared chart card and toolbar, opening on Off and kept in the page's address. English and Italian | 2 |
| 5 | The sum itself, one function in `convex/utils/`, the table that holds each update's two totals, and each section's nightly run saving them. Charts read them only when the drop-down is on | 6 |
| 5b | The one-off fetch for past updates. What it will use is measured first and shown to him, and it starts on his go | 2 |
| 6 | Came off on 19 December: charts drawn from checks stay as they are | 0 |
| 7 | Charts that need their own work: the ones that leave the Gs out today, coloured bands, gained and lost, bars with a line, the SEO Report, Usage, the charts in Ask Hakken's answers, and three admin ones drawn without the shared chart (`AICostTimelineChart`, `AICostDistributionCharts`, `GovernanceRunsChart`), where they're over time | 3 |
| 8 | Ask Hakken and the eye: what happened to this page's figures during each update, from the same sum | 2 |
| 9 | Tests, every period and drop-down on real data in his Chrome, and an audit by an agent that didn't build it | 3 |
| | **Total** | **24** |

Steps 2 and 3 come first, and then one page he can look at before the rest: the Dashboard's Clicks from Google each week.

## How it's held in place

- A look test on the shared part, on and off, with the fill under a single line checked in both.
- A test that fails a chart over time with no Google updates drop-down, so a new one can't miss it. The only
  exceptions it allows are hero boxes and the charts drawn from checks, named one by one.
- The sum is tested on an update cut by each edge, one still running, two that overlap, and a chart without enough days.
- A test that the saved totals and the same days added up give the same change, for a count, a rate and an average position.
- A test that a finished update's totals are saved before its days go, and that a save that fails doesn't stop a night's clearing. It's
  tried again each night, and an update is saved about seven weeks before its days go.
- Each changed page's rows in `docs/developer/data-audit/` are updated with it.
- `docs/developer/screen-kit.md` and `docs/design-system/` gain the drop-down and the grey.

## Cost

Each night costs nothing extra to ask, as the totals come from days already held. The one-off fetch for past updates does ask
Google, so it's measured first and waits for his go. It spends Google's allowance, not money. With the drop-down off, a page makes
no extra read. With it on, it reads a few saved figures rather than adding up days.

## Questions for Anthony

None open. The last was what charts drawn from checks should show, and he said to leave it off them.

## Not decided here

- Commits and pushes wait for his word, as always.
- The tool that stops an agent reading real data while drawing (`scripts/real-data-hook.mjs`) came out of the same
  conversation and is built. It isn't part of this plan.
