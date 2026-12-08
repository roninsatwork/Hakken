# Insights Reports: the SEO Report (7 December 2026)

Anthony, 7 December 2026: "our next task is in the insights section again … this is called the SEO Report and we
will create an agent to generate these reports, these will be for every client and every client gets the same format
report. The report will be cached so it won't have to generate it each time its viewed. A new report will be
generated each month and the older reports will still be visible." (typing tidied)

**Status: built on dev overnight on 7 December 2026, on Anthony's word.** He was asked what an overnight build would
need, and answered each question (R13 to R21). It's built straight from the wireframe, with no full drawing first, so
phase 1's 2 days were left out (R13). The figures on the boards are stand-ins. ronins.co.uk's first real report is
written on dev. Where each phase stands, and what waits on him, is in "Where the build is" below.

Overall: 96%. Build: 43 of 45 developer days, with 1.5 days added on 8 December for Conversions and Tracked pages'
visits. Phase 1 was left out, and the commit waits on open question 10.

Read [insights-vision-2026-12-06.md](insights-vision-2026-12-06.md) first. The report is part of Insights, so its
ground rules hold here.

## Where it is drawn

Canvas "Insights, SEO Report wireframe": https://claude.ai/artifact/5v2G5DZqqjXJ3MCJsn72PY

- **Reports**: the page the menu opens. Every report written for ronins.co.uk, newest first.
- **SEO Report**: one report, written on 4 December 2026. It covers 4 November to 3 December.
- **SEO Report, scrolled to its end**: the same page, scrolled down to its last part, How people read your pages. The
  canvas stops showing a board near 8,000 pixels tall, so the report's last part is on a board of its own.

Those are the only boards. The detail pages drawn earlier on 7 December were taken off, as nothing on the
report opens another page ("drop the detail pages, I don't want them to leave the report").

An earlier full canvas ("Insights, SEO Report") was dropped the same day. Anthony called it "garbage" and said "lets
start again from scratch". Don't build from it.

His two examples, which he wants Hakken to beat ("i want to make them much better than this"):

- His own NEC report for November 2026: 55 slides of screenshots from Ahrefs and Surfer.
- Kando's "Executive briefing" for NEC. Kando is his other app.

## Decided

| # | Decision | His words, 7 December 2026 |
| --- | --- | --- |
| R1 | **One report a month for each website.** A company with five websites gets five. | "Per website" |
| R2 | **Every client gets the same format.** | "every client gets the same format report" |
| R3 | **An agent writes it, on a schedule set in Admin.** You can change the schedule on Admin, Workflows, Schedules. | "the report will run on the agent schedule we set in the admin section - i want it configurable" |
| R4 | **It covers the last 30 days.** That's the 30 days up to the day before it runs. A run on 4 December covers 4 November to 3 December. Figures are compared with the 30 days before. Moving the schedule moves the dates. | "Last 30 days" |
| R5 | **Saved once, never written again when opened.** Older reports stay on the list. | "The report will be cached … the older reports will still be visible" |
| R6 | **On screen only for now.** A PDF comes later. | "screen only at this stage, we will add a PDF version later" |
| R7 | **Interactive, with charts.** Every chart has a hover. The details under each chart fold, closed to start. | "i want the screen report to be interactive with charts"; "close the accordions as default please" |
| R8 | **The pages and keywords it looks at closely** come from Search Console, Tracked: its Tracked keywords and Tracked pages. | "tracked keywords and pages can come from search console" |
| R9 | **The section is called Reports, first in the Insights menu.** It has room for more types of report. The SEO Report is the first. | "Call this Reports - and make it the first option inside insights"; "please allow for more than one report type" |
| R10 | **Drawn as a wireframe and built up one part at a time.** | "create me a new canvas with the page and hero section only please" |
| R11 | **Nothing on the report opens another page.** A figure box opens the details under its own chart. | "drop the detail pages, I don't want them to leave the report" |
| R12 | **Ask Hakken writes the summary last**, from the figures the agent gathered. | "the report is collated by the agent and then it passes the data to Ask Hakken to write the exec summary", "this is a key point and so important" |
| R13 | **Built from the wireframe**, with no full drawing first. | "build it" |
| R14 | **The report never asks Google.** Where it needs a figure Hakken doesn't keep, the section it comes from keeps it. | "if we need more data we strengthen the pillar it comes from - as that's the whole point of hakken" |
| R15 | **Run one real report** for ronins.co.uk on dev, with one press of the eye. | "Yes" |
| R16 | **Named in AI answers counts as Generative Search does.** | "the same as in generative search section" |
| R17 | **The agent is called "Insights: SEO Report Agent".** Anthony sets up its schedule on Admin himself. No schedule is made for him. | "i can set that up if you create the agent Insights SEO Report Agent" |
| R18 | **One report for each website the company owns**, and every one is on Reports. | "1 Report per owned website - and they are all available in the reports menu" |
| R19 | **Google core updates keeps the board's layout, without the story's two links**: the newest update as the Reading room's lead story, the rest beside it, each opening its story in the Reading room. No "Read Google's post" and no "Ask Hakken about this". This was his answer to whether those two links stay, not a call to drop the lead story. The overnight build read it that way and drew the list alone, which he found on 8 December 2026: "this is not the layout i signed off". | "Its just core updates with links to the article in the reading room" |
| R20 | **The summary's four boxes are facts only**, with no links. | "good they are facts only no links" |
| R21 | **Today's look**, and the work is committed on dev, not pushed. | "todays look", "commit and dont push" |

Kept from 11 October 2026, for the old Insights reports
([insights-analyst-plan.md](insights-analyst-plan.md) I6, I7 and I17). Anthony was told these would stand unless he
says no:

- **Reports arrive finished.** There's no draft to check and nothing to approve.
- **Reports are kept for two years**, then deleted.
- **No emails while Hakken is in alpha.**

## The pages, part by part

### Reports, the list

- **Reports** is first in the Insights menu, above Topical Authority. It opens this page.
- Title "Reports", with the line "Every report written for ronins.co.uk, newest first. Click one to open it."
- One table, "Every report". Its columns are Written and Report ("written needs to be the first column", "we dont
  need the covers column"). Its search box and a **Type** tick list sit inside the table's box.
- Each row opens its report from its Written day.

### The report

In this order, each part standing on the page as it does on its own screen, with no outer box. Each part's heading
is 18px white words, with its one line under it in the lighter grey ("these fonts are small - are you sure it's
accessible"). The 10.5px grey capitals they replaced stood 3.4 to 1 against the page, under the 4.5 to 1 the web's
accessibility standard (WCAG AA) asks of words that size. White is 15.9 to 1 and the lighter grey 6.2 to 1.

The report draws only what it saved when it was written. It never reads live figures, so an old report never
changes.

1. **The header.** A back link "Reports", the title "SEO Report" and the line "Written by Ask Hakken on 4th
   December 2026 at 06:12". There's no line under the title and no menu of older reports. Those open from the list.
2. **The eye.** No Insights page has the eye today. The report is the first.
3. **Executive summary.** Ask Hakken's words, with four figure boxes down the right side:
   - Organic Search visits, from Google Analytics
   - Conversions, from Google Analytics
   - Clicks in Google, from Search Console
   - Named in AI answers, from Generative Search's Tracked AI searches

   Each box shows the change on the 30 days before. The words say what the figures mean and never repeat them
   ("the user can see the stats"). The board shows six stand-in paragraphs. It's written last (R12) but sits first.
4. **Google core updates.** The Reading room's Google update stories, and only those inside the report's dates
   ("we show what's in scope for the date range"). Never older updates, and never other news. The board shows the
   December 2026 core update Google announced on 24 November, beside the November 2026 core update, 10 to 24
   November. Google's own words stay as Google wrote them. The story's title opens it in the Reading room (R19).
5. **Volatility, last 90 days.** Search Console's own chart, drawn day by day, with its Show tick list and its hover.
   Its line says what the chart is, not what it shows. 90 days was asked on 7 December: "can we make this chart last
   90 days as its search console data". Day by day across all 90 was agreed the same day ("yes").
6. **Leaderboards.** Not called leagues ("lets not call them leagues at all"). Four tables in a 2 by 2 grid, not one
   ("i dont want one table - i thnk we need 4"). Under the heading is his line, "Your website compared with each of
   your tracked websites." Each table ranks this website and every tracked website on one figure. Position is the
   first column, then the website, then the figure ("place needs to be the first column", then "Place is
   Position"). Your row is lit in the brand colour ("our site row needs to be highlighted"). There's no count beside
   the title, since the table shows it ("We don't need 8 websites anywhere, we can see that on the table"). Every
   heading sorts. There's no search box ("we don't need the search bar in these league tables"). The four sit well
   apart, most of all side by side ("we need a bit better visual separation between the leaderboards"). Rows open
   nothing (R11). The four titles, in Anthony's words:
   - **Domain rank** ("domain authority is good")
   - **Estimated organic traffic**, its column headed Traffic
   - **Keywords in the top 3 positions**, its column headed Keywords
   - **Mentions in AI Overviews**, its column headed AI Overview. It counts the searches whose AI Overview links to
     the website.

   Four tables break the one-table rule. Anthony chose that for this page only ("Four tables, rule aside").
7. **Performance** ("a chart of pages and keyword traffic from search console for the last 90 days so we get an
   overview of the site's performance before we drill down into specifics"). It opens on Google Analytics, visits
   each day from every channel for the last 90 days, with the 90 days before dashed under them ("should this be
   traffic from google analytics with drop down in the chart to choose between GA and search console and then
   secondary menus off that", "overall traffic is good to see alongside site traffic"). A From menu switches to
   Search Console. The Show menu is each source's own page menu. For Google Analytics, the Overview's day chart
   (`OverviewParts.tsx`): Visits, Page views, Pages a visit, Seconds a visit, Stayed, Left straight away, Events and
   Events for every 100 visits. For Search Console, its Performance chart (`PerformanceDaysCard`): Clicks,
   Impressions, Click-through rate and Average position. Compare with turns the dashed line off. It's a chart alone,
   as the summary's boxes already give its totals.
   - **Conversions**, added 8 December 2026 ("i think we need add conversions to the seo report - under performance
     and above pages up and down", then "just build it", with Google Analytics' Conversions map as the spec). The
     same card, built straight into the code with no drawing: each conversion down the side and a square for each
     column, with its Count, Columns and Compare menus. Columns are Classification, channel, device and country. The
     30 days are the report's, and Compare names the 30 before by their dates. Google Analytics' map reads a period's
     ready-made lists, and the report's 30 days are no period, so asking for them would ask Google (R14). The report
     adds up the days Google Analytics keeps instead, as the map's lines by kind do (`conversionsGridFigures`). A
     square opens nothing, as nothing on the report leaves it. A report written before 8 December has no
     Conversions part.
8. **The next seven parts**, in Anthony's order ("lets start with these", then "in that order"). Backlinks are left
   out ("backlinks - no"). Each part has figure boxes, then a chart of the last 90 days ("charts are always good for
   the reports and please use 90 days for the charts"). Under each chart its details fold open in a table ("under
   each chart we need to see the details"). Each fold starts closed ("close the accordions as default please").
   Open, the board stood 14,834 pixels tall and the canvas showed only about the first 8,000. Each figure box opens
   its part's fold, on the same page (R11). Rows are plain and open nothing.

   That sets the one-table rule aside again on this page, on his word. Each table pages the Sites tables' way
   ("the table needs pagination in our standard way"): numbered pages, 25 rows to start, a choice of 25, 50, 75 or
   100, and an exact total, each keeping its own page. No count goes beside a table's title ("remove 8 keywords, i
   hate all these additional texts you add"). The total sits in the footer only. Every chart shows its hover.
   - **Pages up and down.** Search Console's clicks to each page, against the 30 days before. Boxes for pages up,
     pages down and the biggest rise. The chart draws the five pages that moved most, week by week, with a Show
     menu for Pages up or Pages down. Details: each page, its clicks and its move.
   - **Keywords won and lost.** Search Console's New and lost, as its kit chart draws it, week by week. Boxes for
     keywords won and keywords lost. Details: each keyword, won or lost, and its position.
   - **Quick wins** ("we need a better phrase like - quick wins"). The searches Search Console has the website 4th
     to 15th for, as Topical Authority counts its near misses (`isNear`, `convex/utils/topicalAuthority.ts`). The
     chart counts them each week beside the searches in the top 3.
   - **Leads**, from every channel ("lets report on all the channels"). Google Analytics' conversions by channel,
     with the channels' own names. Boxes for conversions, the top channel and the conversion rate. The chart stacks
     each week's conversions by channel, with a Show tick list.
   - **AI answers** ("ai - yes and for what"). The questions on Generative Search, Tracked AI searches, asked again
     at every monthly check by every assistant the company can ask. That's ChatGPT, Perplexity, Gemini, Claude and
     Google AI Mode with AI apps switched on. With it off, Google AI Mode isn't asked (`aiAskFor`,
     `convex/dataForSeoRegistry.ts`). A paused question isn't asked at all. 90 days holds three checks, so the chart
     shows how many questions each assistant named you for at each one. Details: each question, how many assistants
     named you out of those asked ("3 of 5"), and the same at the check before. The words are Tracked AI searches'
     own: "assistant", never "platform" (Anthony, 7 December: "fix both").
   - **Site health** ("health yes"). The newest site audit's score and problems, and Search Console's pages not
     indexed, with Google's own reasons. The chart shows the score at each of the last 3 audits. Details: a Show
     menu picks Problems or Pages not indexed.
   - **Tracked pages.** Search Console's Tracked pages. The chart draws each week's clicks to the tracked pages you
     tick, five ticked to start. Details: each tracked page and its clicks. On 8 December a From menu came in, as
     Performance's ("this tracked pages chart should have the google analytics and search console switch too - so we
     can see clicks and we can also see visits and conversions"). A switch isn't allowed, so it's a drop-down. From
     Google Analytics, a Count menu picks Visits or Conversions: the visits that started on each page each week, and
     their conversions. They're read from each page's own days and weeks (`googleAnalyticsPageSeries`), under every
     number the page's landing days are kept by (`trackedPageWeeks`). The table and figure boxes stay as they were.

9. **How people read your pages**, the last part ("i think we need another section for microsoft clarity", "how
   far people scroll down the page is a good stat to show"). Anthony's screenshot of Clarity's Overview is the spec
   ("maybe something like this for clarity"), so it's drawn as the Overview draws it (`clarity/[siteId]/page.tsx`).
   Three figure boxes with their small lines: Visits, How far down people read and Visits where the page broke. Then
   "How far down people read your busiest pages", the page shapes (`ScrollPages`), for the report's 30 days. No
   colour key under the shapes, as their hover names each page's figures. Its details fold under it, closed to
   start: each page, its visits, how far down people read it, and the 30 days before. A website with no Clarity
   connected says so, as the Clarity screens do.

More parts are added one at a time, as Anthony asks.

## What the code has today

Checked against the code on 7 December 2026. Paths are from the repository root.

| What the report needs | What's there today |
| --- | --- |
| The Insights menu | One page, Topical Authority (`src/ui/components/layout/SidebarNavTrees.tsx`). It shows while the Insights switch is on, which on dev is Ronins only. `/app/insights` goes to Topical Authority. |
| Somewhere to save reports | `insightReports` (`convex/insightsSchema.ts`) is left from the old Insights. Its kinds are weekly, monthly and board, it has no index, and nothing reads or writes it. It's kept forever (`convex/keepRules.ts`). |
| The agent | "Insights: Report Writer" is a role (`convex/utils/agentRoles.ts`). Its brief is for the old reports. **Every Insights agent's run is ended at once today** (`convex/agentRunStartService.ts`, `insightsRetired.closeRetiredRun`), so a schedule or Run button for it does nothing. Topical Authority's monthly build gets round this with a run of its own (`convex/topicMap.ts`). |
| A monthly schedule on Admin | Admin, Workflows, Schedules can already run one monthly (`convex/workflowScheduleService.ts`). A run starts for the company of the person who made it (`convex/workflowEngine.ts`). |
| Search Console's day totals | Clicks, impressions, click-through rate and position by day are kept forever (`searchConsoleDays`). Performance needs nothing new. |
| Search Console's Volatility by day | Kept 60 days (`DAYS_KEPT`, `convex/utils/searchConsolePacks.ts`), then weeks to 183 days. Its two parts, up and down, start on 20 November 2026. |
| Search Console's page and keyword lists | Kept by day for 60 days. Lists for 90 days are asked of Google in weekly pieces (`convex/searchConsoleLongLists.ts`). One page's days are asked of Google when its screen opens (`searchConsoleKeySeries`). |
| Search Console's New and lost | Its first and last day register reaches back far enough for 90 days, and its chart already draws weeks (`convex/searchConsoleChanges.ts`). |
| Google Analytics by day | Kept 92 days, then rolled into weeks (`ANALYTICS_DAYS_KEPT`, `convex/utils/analyticsHistory.ts`). That covers the last 90 days and the channels' conversions, but not the dashed 90 days before. |
| Microsoft Clarity | Each day's figures are kept 180 days, and each page's too (`clarityFigures`, `convex/claritySchema.ts`). Clarity hands over only its last three days, so a website's figures start when it was connected. |
| AI answers by check | Each tracked list's answers by day are kept forever (`siteListAiDays`), and each question's (`siteListQuestions`). |
| Site audits | Every audit's score and problems are kept forever (`siteCrawls`). Pages not indexed carry Google's own reason (`pageIndexChecks`). |
| Leaderboards | Each website's figures by day are kept forever (`siteDaySummaries`). `siteCharts.siteAndRivals` gives a website and its tracked websites' domain rank, traffic and top 3. It leaves out AI Overview mentions. |
| Google core updates | `googleUpdates.listGoogleUpdatesBetween` reads the updates between two days. The Reading room's list (`LatestGoogleUpdates`, `NewsFrontPage.tsx`) isn't exported. |
| The eye | Not on any Insights page. `SEES_SECTIONS` (`convex/utils/sees/screens.ts`) has no Insights section. |
| Credits | No kind for a report. Topical Authority's builds charge none. |

## The build

Built on dev on 7 December 2026, in this order, but phase 1. Where each stands is in "Where the build is" below.

| # | Phase | Developer days | Share |
| --- | --- | --- | --- |
| 1 | Draw it in full, with ronins.co.uk's real figures | 2 | 5% |
| 2 | Strengthen Search Console and Google Analytics (R14) | 1 | 2% |
| 3 | Where a report is saved | 2.5 | 6% |
| 4 | The agent and its schedule | 3 | 7% |
| 5 | Gathering each part's figures | 8.5 | 20% |
| 6 | Ask Hakken writes the summary last | 2.5 | 6% |
| 7 | New and changed kit parts | 2 | 5% |
| 8 | The Reports list and the report | 12.5 | 29% |
| 9 | The eye and Ask Hakken on the report | 3 | 7% |
| 10 | Words in English and Italian | 1.5 | 3% |
| 11 | Tests and the full check | 3 | 7% |
| 12 | The first real report, for ronins.co.uk on dev | 2 | 5% |
| | **Total** | **43.5** | **100%** |

Each share is rounded to a whole number, so together they come to a little over 100.

### 1. Draw it in full (2 days)

The wireframe rule: once the parts are agreed, bring in the real data and draw in full. Read ronins.co.uk's real
figures on dev for 4 November to 3 December, put them on both boards and take the wireframe mark off. A fresh
reader reads every line, as for any board. Anthony agrees the drawing before phase 8 builds it.

### 2. Strengthen Search Console and Google Analytics (1 day)

The report never asks Google (R14). Where it needs a figure Hakken doesn't keep, the section it comes from keeps it:

- **Search Console** keeps each page's clicks by week, and each week's count of searches in the top 3 and 4th to
  15th, from the weekly pieces its 90-day lists already ask Google for (`convex/searchConsoleLongLists.ts`).
- **Google Analytics** keeps its daily totals for 183 days, not 92, so Performance can dash the 90 days before.

Search Console also keeps its Volatility rows by day for 90 days, not 60. These are the small rows of each day's score and
its two parts (`searchConsoleWeeks`, written in `convex/searchConsolePeriods.ts`). The long lists of keywords and
pages stay at 60 days. Fix the chart note "Shown by week: days are kept for 60 days, and these dates reach further
back." at the same time. It breaks the house rule on colons, and its 60 changes.

Days already dropped can't come back. So the first reports show about 60 days of Volatility, and the chart fills to
90 a month after this ships.

### 3. Where a report is saved (2.5 days)

- An SEO Report kind on `insightReports`, with the report's dates, the time it was written and a body shaped for
  the parts above. Room for more kinds of report (R9).
- The tables' rows saved as rows of their own, so a busy website's long lists never pass what one record can hold,
  and so each table can page with an exact total.
- Indexes by website and by day written, and reads held to the company's own websites.
- Kept for two years, then deleted (I7), with a keep rule in `convex/keepRules.ts` and a job that clears them.

### 4. The agent and its schedule (3 days)

- The Report Writer gets its own start, as Google Analytics' collector has in `convex/agentRunStartService.ts`.
  Every other Insights agent's run still ends at once.
- One row on Admin, Workflows, Schedules, monthly, set up for every deployment. Changing it there moves the dates
  (R3, R4).
- Each run goes over every company with Insights switched on and writes one report for each website (R1). A
  website already written for that month is skipped, so a second run never writes it twice.
- The run hands itself on in steps, as the Collector does (`convex/seoCollectorRun.ts`). Nothing waits on a person.
  Each step is in the run log on Admin.

### 5. Gathering each part's figures (8.5 days)

Code gathers the figures, not a model, so every number is exact and comes from the place the section's own screen
reads it. The parts:

- **Summary boxes.** Organic Search visits and conversions from Google Analytics' days, clicks from Search
  Console's days, and AI answers from the latest check against the one before.
- **Google core updates.** `listGoogleUpdatesBetween` for the report's dates.
- **Volatility.** The 90 days' rows kept in phase 2.
- **Leaderboards.** `siteAndRivals`, which gains AI Overview mentions from `siteDaySummaries`. Every tracked website,
  with no cap but the number tracked.
- **Performance.** Google Analytics' daily totals for 180 days, kept in phase 2. Search Console's 180 days come from
  its day totals.
- **Pages up and down, Quick wins and Tracked pages.** Search Console's weeks kept in phase 2, and its days for the
  30-day lists.
- **Keywords won and lost.** New and lost's own read, for the 90 days.
- **Leads.** Google Analytics' channels by day.
- **AI answers.** The tracked lists' answers at the last 3 checks.
- **Site health.** The last 3 audits and the pages not indexed.
- **How people read your pages.** Clarity's days and pages kept, for the report's 30 days and the 30 before.

A website with no Google Analytics, Search Console or Clarity connected still gets its report. The parts that need it say
it isn't connected, as the section's screens do.

### 6. Ask Hakken writes the summary last (2.5 days)

Once every part is gathered, the figures go to Ask Hakken, on Ask Hakken's own model setting. It writes the summary
from those figures alone. Every number it uses is keyed to a gathered figure and checked against it, as the eye's
words are (`seesFrom`). It doesn't repeat the boxes' figures, and it writes at reading age 12. A summary that fails
the check is written again. The report is saved only once it passes (I6).

### 7. New and changed kit parts (2 days)

- **The fold under a chart**, new to the kit. It uses the fold row `SettingsCard` draws, with no card around it.
  A figure box can open it.
- **The gain and loss chart without a key.** `SiteGainLossChart` always draws one today.
- **A one-column `FigureRow`** for the summary's boxes. It takes 2, 3 or 4 today.
- **Position as a table's first column**, if a check of built tables expects the name first.
- **The Reading room's Google update list exported**, taking the rows to show.
- **A page shape's name as plain words** when it opens nothing. `ScrollPages` draws a name with no link in link blue
  today, which looks like a link that goes nowhere.

### 8. The Reports list and the report (12.5 days)

- Reports first in the Insights menu, and `/app/insights` opening it.
- The Reports list, per website.
- The report, every part in the order above, drawn from what it saved. Each part's chart with its hover, its menus
  and its fold.
- Looked at 1,330 and 3,200 pixels wide, with every fold, figure box, menu and hover tried.

### 9. The eye and Ask Hakken on the report (3 days)

An Insights section for the eye, and the report's own finding rules, reading the saved report
(`convex/utils/sees/pageOwnFindings.ts`). Ask Hakken on the page beside the eye, as the Insights ground rules ask.
One real press read, with its cost said first.

### 10. Words in English and Italian (1.5 days)

Every line in `messages/en.json` and `messages/it.json`, through `check:words` and `check:reading`, and a fresh
reader.

### 11. Tests and the full check (3 days)

Each part's gathering tested on More Handles' saved figures on fixed days. The keep rule, the schedule, the skip of
a website already written, and a refused Google ask. Screen tests for the list and the report. Then the full check
in AGENTS.md before any commit.

### 12. The first real report (2 days)

One report for ronins.co.uk on dev (R15). Every figure is checked against the section's own
screen for the same dates. The cost is measured.

## Where the build is, 7 December 2026

| # | Phase | Where it is |
| --- | --- | --- |
| 1 | Draw it in full | Left out (R13). |
| 2 | Strengthen Search Console and Google Analytics | Built. Search Console keeps each page's clicks by week (`searchConsolePageWeeks`), filled after the nightly build, one ask of Google a website. Until that has run, Quick wins' weekly line is empty. Google Analytics covers 92 days for now. |
| 3 | Where a report is saved | Built. A report written again for the same month takes the place of the one before. |
| 4 | The agent and its schedule | Built. "Insights: SEO Report Agent" is made. No schedule row is made: Anthony sets it in Admin (R17). Run starts every owned website's report, spread out. |
| 5 | Gathering each part's figures | Built, every part. The Not indexed and How people read lists keep 1,000 rows each. |
| 6 | Ask Hakken writes the summary last | Built. Every figure is keyed and filled in. A try at fault is sent back to be mended, never begun again. It aims at reading age 12, and after three tries keeps a paragraph between 12 and 14, saying so in the run log. |
| 7 | New and changed kit parts | Built, written up in `docs/developer/screen-kit.md`. |
| 8 | The Reports list and the report | Built in today's look (R21). |
| 9 | The eye and Ask Hakken | Built. Its own findings (`seoReportFindings`), tested on ronins.co.uk's real report. Its steps open the report's own lists and Topical Authority, never another section. |
| 10 | Words in English and Italian | Built. Four fresh readers read every line, and each fault they found is fixed. |
| 11 | Tests and the full check | Tests written. On 7 December the guards, lint and type check passed, and 10,885 tests passed. 9 failed, all in the Last 2 weeks build, which waits on Anthony's decisions. None is in the report. The coverage run failed on the same 9, so coverage couldn't be measured. The browser smoke tests (19) and the build passed, in a copy. Not committed: see open question 10. |
| 12 | The first real report | Written on dev: ronins.co.uk, 7 November to 6 December 2026. |

## What a report costs

- **DataForSEO:** nothing new. Every figure comes from what Hakken already collects each month.
- **Google:** nothing. The report reads only what Hakken keeps (R14).
- **The model:** one summary, on Ask Hakken's model. A press of the eye is charged as every press is.
- **Measured on ronins.co.uk's report, 7 December 2026:** $0.034 to $0.054 a report, about 40 seconds, the summary
  asked one to three times at about $0.015 a try. A press of the eye cost $0.061 when it passed first time and $0.115
  when its writer was asked twice. No credits are taken (open question 2).

## Risks

- **Search Console runs two or three days behind.** On 4 December its newest day is usually 1 December. See open
  question 1.
- **Volatility's first charts are short.** About 60 days until a month after phase 2 ships. Its up and down lines
  start on 20 November 2026.
- **The new weeks start short.** What phase 2 keeps starts when it ships, unless a section's own collection can fill
  it back.

## Still open

1. **Search Console's dates.** Asked on 7 December. The answer, "yes run it", didn't fit the question, so the build
   chose: the Search Console parts end on Google's newest day, usually two or three days before the rest. It's one
   setting, to change on his word.
2. **Credits.** Asked on 7 December. The answer was about how many reports there are, so a report takes no credits
   for now.
3. **Content gap and Insights topics.** Should they read every tracked website too? Content gap stops at 25 today,
   and topics at 20. Reply words: "go both", "content gap only" or "not now".
4. **The look.** Anthony, 7 December: "i think we need to design a new design system for this page - i hate the
   rounded corners". Built in today's look for now (R21).
5. **One name for each figure.** The report's titles differ from Visibility's names for the same figures:
   Organic traffic, Top 3 and AI Overview. Whether Visibility changes to match isn't settled.
6. **The summary's reading age.** On ronins.co.uk it ends 12.4 to 13.2 after three tries. The dates each paragraph
   must name count as hard words. It's kept when under the checks' line of 14. Reply words: "keep it" or "hold at 12",
   which would leave a month with no report when it misses.
7. **The AI answers boxes count two things.** The summary's box counts answers that named the website, as Generative
   Search does (R16). The AI answers part's box counts questions an assistant named it in, so it never passes the
   number of questions. Reply words: "keep both" or "answers in both".
8. **A website new to Search Console.** When Google holds no figures for the 30 days before, every page counts 0
   before, so every page with clicks shows as up. Say ronins.co.uk had been connected only 40 days. The build leaves
   it for now. Reply words: "say no earlier figures" to show that line instead, or "leave it".
9. **Clarity's dates can run a day or two out.** When Clarity's newest day is before the report's last day, its 30
   days and the 30 before move back with it, while the part still names the report's own dates. How often it happens
   isn't known yet. Reply words: "name Clarity's dates" or "leave it".
10. **The commit.** Anthony said "commit and dont pus" (R21). It's held, because the full check fails on the Last 2
    weeks build's 9 tests, and the report shares files with builds not yet committed: it needs Topical Authority's
    Insights switch, and every build's words are in the same `messages/en.json`. Reply words: "commit everything once
    Last 2 weeks passes", or "commit the report on its own", which means taking it apart from the other builds first.

## Added on 8 December 2026

- **The empty Tracked pages chart.** Anthony: "this is not right google search console tells me this is my highest
  hit page". The 7 December report was written before Search Console's weeks were kept, so it saved a blank for every
  week, and Quick wins did too. The chart drew nothing and said nothing. Now a chart with every week blank says so:
  "This report saved nothing from Search Console for this chart." Ronins' report was written again on dev the
  same day, and /ai-agency/ draws 40 clicks in its first week and 29 in its last.
- **Conversions**, under Performance, and **Tracked pages' visits and conversions**, as the parts above say.
- **The rewrite failed once on its summary.** The first write on 8 December failed: after three tries paragraph 2
  read at 16.2 ("Google ran a core update from 10 November to 24 November, then announced another on 24 November").
  The report before it stayed in place. The second write passed. It bears on open question 6: a month whose summary
  misses three times has no report.

## Done alongside, 7 December 2026

Anthony: "what is the point of tracking a website if we don't track it", then "the cap is the number of tracked
websites". Brand radar, Web mentions' link gap and the comparisons now read every tracked website. Before, each
stopped at a set number. Brand radar stopped at four. Built and checked on dev. Not committed.
