# Monthly collection, website by website (30 November 2026)

Anthony, 30 November 2026: tracking data from DataForSEO "should never come more than once a month", because Search
Console and Google Analytics give better data more often. Then "i only want to collect the data monthly in one complete
pull per website" and "only once a month a date we choose at the site level". He said "the screen looks good lets get
this built", and "everyone goes to once a month but ronins is the only one switched on for now".

The screens were drawn on the canvas https://claude.ai/artifact/Dt9wU5j3x6FEGyiPvkvLFu ("The screens that change when
collecting once a month"): seven admin screens, today beside new. He then asked for the website's Sources table to go
lean ("Make it lean now").

## Done before the build

- Collection switched off on 30 November for Hurtwood House, National Extension College, Conterra Ops, Period House
  Group and Korda, from each company's Schedules page. Ronins Agency stays on. Their schedules are kept.

## The build

Backend
1. A collection schedule is monthly only. Each website's day is saved as a monthly interval on day 1 to 28, at 00:00 UK
   time, so the Planner's daily run on that day queues it (`assertCollectionInterval`, `monthlyCollectionInterval`).
   The Insights schedule keeps its own check (`assertSeoInterval`), as Insights is paused.
2. A website without its own day follows its company's day, as now. The company's day is no longer edited on screen.
3. Every saved collection interval is moved to that shape: its day kept, the time set to 00:00 UK.
4. Collect now goes, and so does the Planner's Test mode: every Planner run queues only the websites due that day.
5. No collection opens by hand any more, so the manual trigger and its buying rule go.
6. The agent tools that started a collection or bought one pull go, and so does Generate fan-out now. The monthly pull
   already buys the fan-out queries.
7. `localCollectNow` (bought Local by hand from the command line) goes.

Screens (admin)
8. Company Schedules: no Collect now and no choice of how often. The switch stays. A list of the company's websites and
   competitors with the day each is next collected.
9. A website's Schedules: "Once a month" and a day, no time. A competitor paired with a website is collected with it; one
   not paired gets its own day.
10. The Sources table goes lean: Source, Status, How often, Next, Collected (Last collected on hover), On. One line a row.
    Each row opens the source's own page, which shows what came off: its description and its cost.
11. Manage Companies drops the schedule line. A website under Websites shows "Monthly, day 2" and Next check with no time.
12. The Planner's Settings drop Mode (Weekly Digest keeps it). The Collection pipeline's empty line changes.

## Left as it is, on purpose

- Keyword research, Ask AI assistants, Local's Find a listing and Read a linked profile, Auto Setup and the two-year
  history: a person asks for each on the spot, so they aren't tracking.
- Insights' search volume and difficulty buys (`insightCompeting.ts` → `searchVolumes.ts`). Insights is paused, and the
  plan that moves them onto Visibility's schedule is recorded but not approved
  (`insights-sections-only-plan-2026-10-29.md`, item 9). Flagged to Anthony.

## Built on 30 November 2026 (dev, not committed)

- Items 1 to 12 above, on dev. Dev's backend took them as they were saved.
- The one-off changes ran on dev: `2026-11-30-monthly-collection-days` moved 6 company schedules and
  `2026-11-30-monthly-website-days` 2 websites to their day at 00:00 UK. Every day was kept.
- The Sources table is lean, and its rows open `schedules/[source]`. It came off the frozen list in
  `scripts/table-columns-allowlist.json`.
- The website Schedules page's approved look is now `docs/plans/assets/monthly-collection/look/`. The boards are
  beside it, the new ones copied from the built screens.
- Checked in Anthony's Chrome: company Schedules, ronins.co.uk's Schedules and its Rankings page, pixelfield.co.uk's
  Schedules, Manage Companies, ronins.co.uk under Websites, the Planner's Settings and the Collection pipeline.

## Not in this build

- Part 2, the charts. Drawn on 30 November 2026 on https://claude.ai/artifact/9v9X4WfTSVfNh6DC27snHp ("Charts for
  figures that come once a month"), with Keywords and Backlinks shown today and three ways:
  - Way 1: each page keeps its own chart, always over the last 12 months.
  - Way 2: each page uses Overview's YearBars and YearChart.
  - Way 3: the charts follow the dates, months only.
  Visibility and Generative Search lose the Daily, Weekly and Monthly menu in every way.
- He picked Way 1 on 30 November 2026, in a canvas comment on Keywords Way 1: "i like this version and chart". Its
  Organic positions chart has the Positions tick list, and Backlinks Way 1 has a Show drop-down for its lines (both
  his asks in comments the same day). Nothing is built yet: the build plan comes next, and waits for his go.
- For Backlinks he prefers Way 2 ("i prefer this version", 30 November 2026): Overview's 12-month chart with Compare and
  Show. He asked for both Backlinks charts in the Keywords style, filled in under the line ("i want this chart to be in
  the same style as the keywords page i chose").
- No rule for the rest. Anthony, 30 November 2026: "lets do one screen at a time, i will pick the next one". Each
  screen's chart is drawn and agreed on its own, in the order he picks.
- **Keywords and Backlinks built on 30 November 2026** (dev, not committed), on his "let's build these screens":
  - Keywords' Organic positions is the last 12 months, a point a month, filled in under the bands, with a Positions
    menu (`YearBars` with `areas`).
  - Backlinks' chart is Overview's `YearChart`: Show (Linking websites to start, Backlinks, Domain rank) and Compare.
  - Neither screen offers the Daily, Weekly and Monthly menu any more (`MONTHLY_CHART_SEGMENTS`, `offersStep`). The
    dates still set the figures, the table and the eye.
  - Overview's menu is Compare too, as the part is shared. Its approved look was updated for that one line.
  - Checked in Anthony's Chrome: both screens, every Compare choice and the Positions menu, with no console errors.
- **Pages, Position bands and New and lost drawn on 30 November 2026**, his next three ("Pages, position bands and new
  and lost"), on the same canvas, each today beside its 12-month chart. **Built the same day** on "Yes, build them"
  (dev, not committed), as drawn below. Pages has no Dates menu, and its eye reads the chart's 12 months. Position
  bands and New and lost drop the Daily, Weekly and Monthly menu. Checked in Anthony's Chrome with no console errors.
  - Pages: Overview's 12-month chart opening on Ranking pages. Its table always shows the newest check, so the board
    leaves the Dates menu out. If that is agreed, its eye (which reads the dates) needs a period of its own.
  - Position bands: Keywords' Organic positions chart, five bands filled in. Its hint says "keywords" where the rest
    of the page says "searches": the terms work settles that.
  - New and lost: its own bars, a bar a month, titled "Gained and lost each month".
  - Ronins' ranking pages and new and lost keywords start in September 2026, so those charts show three months for now.
- He asked what "Lines" means, on Overview's 12-month chart menu ("is that your terminology"). It is our word. He agreed
  "Compare" (Your website only, Competitors, Last year) the same day ("agree compare"). It is in the terms list.
