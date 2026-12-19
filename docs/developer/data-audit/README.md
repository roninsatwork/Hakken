# The Data Audit And Test

One document to test the client's app on real data: every figure, every chart, every drop-down, every table and
every link. It checks two things. Is each figure **correct**, meaning the screen works out the right thing from what
Hakken saved? Is it **accurate**, meaning what Hakken saved matches the source's own report? Run all of it, one
section or one page. Anthony asked for it on 16 December 2026: "an audit and test document that we can reference and
reuse anytime we want a full test or a test of a section or page".

**Why.** No figure on any screen is trusted yet. Anthony, the same day: "I don't trust any of the data on any of the
screens … the point of this exercise is to take a first pass from beta to proper software". So every figure starts
as unchecked. It's trusted only once a test has set it beside the source's own figure, outside Hakken's code, and
written down that they match. Two screens showing the same number proves nothing: both may read the same wrong list.

It grew from [page-checklist.md](../page-checklist.md), the list for building or changing one page. That list says
what a new page must do. This document says how to check every page already built, and how to write down what was
found.

## The sheets

Each section has a sheet listing every screen, every part on it and how to check each one. Every screen and part has
an id, such as `SC4` for a screen and `SC4.2` for a part on it, so a test can name exactly what it ran.

| Section, as the menu names it | Prefix | Sheet | Screens | Parts |
|---|---|---|---|---|
| Search Console | SC | [search-console.md](search-console.md) | 24 | 127 |
| Google Analytics | GA | [google-analytics.md](google-analytics.md) | 18 | 129 |
| Microsoft Clarity | CL | [clarity.md](clarity.md) | 7 | 73 |
| Visibility | VI | [visibility.md](visibility.md) | 40 | 246 |
| Visibility → Keyword research | KR | [keyword-research.md](keyword-research.md) | 14 | 92 |
| Generative Search | GS | [generative-search.md](generative-search.md) | 24 | 162 |
| Insights | IN | [insights.md](insights.md) | 22 | 109 |
| **All seven** | | | **149** | **938** |

Listed in the order they're tested (see "The whole app"). Counted on 16 December 2026.

A new section gets a sheet copied from [sheet-template.md](sheet-template.md), and a row here.

## The four checks

Every part on every screen goes through the four, in this order. A sheet's row says how for that part, in three
columns: **Truth from the source**, **Trace inside Hakken** and **Also shown on**
([sheet-template.md](sheet-template.md) says how each is written).

1. **It matches the source.** This is the check that counts. Read the same figure, for the same dates and filters,
   where the sheet's "Truth from the source" says: Google's Search Console website, Google Analytics' reports,
   Clarity's dashboard, a saved supplier answer, a real Google search or a saved AI answer. Work it out yourself,
   never with Hakken's code. Each sheet lists the known reasons the two can differ, such as Google hiding rare
   searches. A gap that no listed reason explains is a fault.
2. **Each step on the way holds.** Where the screen and the source differ, follow "Trace inside Hakken" to find the
   step that broke. What was fetched matches the source. What was saved matches what was fetched. What the read
   returns matches the saved rows (run it on dev with `npx convex run`, below). What the screen shows matches the
   read. Write down the first step that's wrong: that's where the fix goes.
3. **It agrees with itself.** A figure box equals the sum or count of the chart or list behind it. A hover shows the
   same figures as the point it sits on. A change is worked out again by hand: (now − before) ÷ before. The dates a
   comparison names are the dates it used.
4. **It agrees with the rest of the app.** The same figure on the screens in "Also shown on" is the same number, for
   the same page, dates and country. A difference is a fault, but agreeing proves nothing on its own.

A figure that passes check 1 is trusted for the website, dates and day it was checked on. Each screen's line
"Checked against the source" in its sheet says when it last was. A screen whose line says "never" is still beta.

Check 1 for figures from a supplier or an AI reads what Hakken saved from it, because asking again costs money. Its
truth is the supplier's own answer as it came in, never Hakken's working-out from it.

Check 1 for Insights is the section screen showing the same figure, once that screen has passed check 1 itself. "The
whole app" below says why, and which Insights figures are checked against the source instead.

## Google updates, on every chart over time

Every chart over time has a Google updates drop-down (19 December 2026). It's one shared part, so it's checked here and not
in each sheet. On each chart a sheet lists, turn it On and check:

1. **It opens on Off**, and turning it On changes nothing about the chart's own line, bars or fill.
2. **The dates.** The grey runs from the update's start to its finish, as status.search.google.com gives them. One already running when
   the chart starts begins at its left edge. One still running ends at the newest day, and its card says "so far".
3. **The two figures.** Add the chart's own days up by hand, by day, for the update's dates. Then do it for the same days of the
   week before, as few whole weeks back as clear the update: 10 to 24 November is set against 20 October to 3 November. Both
   match the card. An average position is weighed by impressions. A rate is worked out from its parts.
4. **The change** is (during − before) ÷ before, or places moved for a position. It follows the chart's Show menu, its ticked lines,
   the country and the device.
5. **After its days go.** An update older than the days a section holds reads its saved totals (`googleAnalyticsUpdateSpans`,
   `searchConsoleUpdateSpans`, `searchConsoleUpdatePages`, Clarity's `UPDATE` records) and shows the same change as before. With
   none saved, the card says there isn't enough to compare, never 0. Updates from before a website's days were held are asked of
   Google overnight, two a night (`googleAnalyticsUpdateFill.ts`, `searchConsoleUpdateFill.ts`).

The sum is `convex/utils/updateChanges.ts`. Each section's read is `convex/*UpdateChanges.ts`. A keyword's, a page's or a
country's chart in Search Console asks Google when it's turned On, up to ten asks.

## Before you start

- **The app.** Run `npm run dev` and `npm run convex:dev`, and open `http://hakken.localhost:3000` in Anthony's
  Chrome, which is signed in. Never `localhost:3000`: sign-in only comes back to `hakken.localhost`.
- **The websites.** Test on at least two real websites with saved figures on dev, never one alone:
  `morehandles.co.uk`, a big shop that most of the tests' saved figures come from, and `ronins.co.uk`, a small
  service business. Add a third company's website where a section has one. A fault that shows on one website and
  not the other is still a fault.
- **The day.** Write down today's date and each source's newest day, as each section's header shows it. Every result
  belongs to those days. Search Console ends two or three days before Google Analytics.
- **Reading a screen's data.** Only run queries, never a mutation or an action. Check the function is a `query` or an
  `internalQuery` before you run it. Then run it on the dev deployment as the signed-in user:

  ```bash
  npx convex run searchConsoleReads:searchConsolePerformance '{"siteId":"<site id>","searchType":"web","from":"2026-11-01","to":"2026-11-30","period":"lastMonth"}' --identity '{"subject":"<user id>|cli"}'
  ```

  That's the read behind Search Console → Performance's boxes and day chart (SC4). The function and its arguments
  for every screen are in the sheet's "Reads" line. A website's id is in its address in the app
  (`/app/search-console/<site id>`). The user id is Anthony's row in the `users` table (Convex dashboard, Data).
  Keep emails out of results.
- **Read the sheet's top parts first**: where its figures come from, the screens that cost money and its traps.

## What a test never does

- **Ask a source for anything.** No Collect now, no catch-up, no fill, no refresh. Reading Google's or Clarity's own
  web reports in Chrome is fine: that's looking, not asking. Asking Google's API for a figure to check against uses
  the website's allowance, so it needs Anthony's yes, with the asks counted first, as AGENTS.md's "Respect Google's
  quotas" says.
- **Spend money without Anthony's yes.** Each sheet lists its screens that buy data, ask a source or spend credits
  when opened or pressed. Keyword research's look-ups and pressing the eye are the common ones. Ask first, and say
  the cost first.
- **Change data.** Don't submit a form that adds, changes or stops anything (a tracked search, a tracked question, a
  list). Look at the form, and test it only on Anthony's yes.
- **Fix anything.** A test writes down what it finds. Fixes are agreed with Anthony afterwards, as AGENTS.md says.
- **Use a VM or change the Mac's network settings.** AGENTS.md, Mac Studio network safety.

## Running it

### One page

1. Find the screen's id in its sheet, say `GA7`.
2. Open it on the first website, on the period it opens on (Last month).
3. Go down its table of parts. For each one, run the checks its row names and write down the figures you saw.
4. Go through every control on it, every choice, using "The checks for each kind of part" below. A choice that
   changes a figure means the figure is checked again on that choice.
5. Click every link and row. Each must open what the sheet says.
6. Go through its states: loading, a failed read, empty, a source off or not connected.
7. Do the "Against the source" step for at least one figure from each kind of part.
8. Repeat on the second website.

### A section

Start a helper agent that didn't build the section's screens, as page-checklist.md asks. Give it this README, the
section's sheet, the websites and today's date. Don't give it what you think is wrong. It runs every screen in the
sheet as for one page and writes the results file.

Only one agent can drive Anthony's Chrome at a time. Helpers running side by side do checks 2 to 4 with the code and
`npx convex run`. Check 1, against the source, and looking at the screens happen in Chrome, one section at a time.

### The whole app

Run it in three steps, in this order (agreed with Anthony, 16 December 2026). Each step leans on the one before, so a
section is checked against the source once, and the screens that read it are checked against that section.

1. **Search Console, Google Analytics and Microsoft Clarity, against the source.** Their truth is Google's and
   Microsoft's own reports.
2. **Visibility, Visibility → Keyword research and Generative Search, against the saved answers.** Their truth is the
   supplier's answer and the AI's answer as each came in.
3. **Insights, against the sections that passed.** Insights reads what the sections keep, so its truth is the section
   screen that shows the same figure, once that screen has passed check 1 on the same website, dates and day. The
   Insights sheet's "Also shown on" names it. A section screen still at "never" can't be leaned on: check that
   section first.

Some Insights figures have no section screen to lean on. Check these against the source, or by hand:

- **A list no section screen shows**, such as a page's monthly totals for 16 months (`searchConsolePageMonths`).
  Check it against Google's own report.
- **A different country or different days from the section screen.** Insights → Pages' table counts the home country
  only, while its day chart counts every country. Set each beside the section screen that shows the same country and
  days. Where no section screen does, check it against Google's own report.
- **Two sources side by side.** Each can be right on its own while the two cover different days. Check the days each
  covers, as "Figures set side by side" below says.
- **What Insights works out itself**: cannibalisation pairs, topics, topical maps and SEO reports. Work the rule out by
  hand on a few rows, and check the figures each was built from against the section or the source on the day it was
  built.

A fault found in a section shows up again in Insights. Write it once, on the section it starts in, and name the Insights
ids it reaches.

The sections in each step can run side by side for checks 2 to 4. The Chrome checks take turns.

## The checks for each kind of part

A sheet's rows say what each part shows and where its truth is. These checks hold for every part of each kind, on
every screen, so the rows don't repeat them.

### A figure box

- The figure, and the dates it covers, which the header or the box names.
- Its comparison: the figure before, the change, its direction and the period it names, worked out again by hand.
- With No comparison chosen, no change shows.
- The one line under it is true to what the figure counts.
- Pressed, it opens the list behind the figure, and that list's count or sum is the figure.

### A chart

- Each line, bar or band is the read's points, for the dates chosen, in the step the dates set: days up to Last
  month, weeks for Last 3 and 6 months, months for Last 12 months (`stepOf`, `convex/utils/calendarPeriods.ts`).
- A day or month with no figures saved shows as the sheet says, a gap or a zero, never a made-up point. Say which.
- The hover shows every figure at the point and its date, and they match the table or the read.
- A comparison line covers the period it names. A dashed line always means an earlier period.
- Where a section keeps only monthly figures a year back, last year shows as monthly totals beside the chart, never
  as a day by day line.
- A website and its tracked websites are solid lines, the website's own in orange.
- Look at it at about 1,330 wide and at 3,200 wide. It keeps its size and its words don't grow.

### A table

- Its count above it is the exact total, and the rows add up to it across every page.
- Every figure in a row matches the row's own screen and the read.
- It opens on the sort the sheet names. Each heading that sorts does it over the whole list, not only the rows
  showing, both ways, with blanks last.
- The search inside the table's box finds rows across the whole list.
- Filters are tick lists, every choice ticked to start. Untick each one and check the rows and count follow.
- The pager offers what the sheet names, and the total stays exact on every page.
- A row opens its own screen, inside the section.
- A page of a website is named by its address, in blue, with the title on hover only.
- The name and at most five more columns, one line a row.

### A drop-down, tick list or menu

- Every choice, one at a time. Each changes what the sheet says it changes, and nothing else.
- The words on the button say what's chosen.
- The address keeps the choice, so a reload shows the same thing.
- Switching to another website keeps the same screen and choices.

### The Dates menu

- Every period it offers: This week, Last week, Last 2 weeks, This month, Last month, Last 3 months, Last 6 months
  and Last 12 months, from `CALENDAR_PERIODS`.
- A rolling period (Last 2 weeks, Last 3, 6 and 12 months) runs back from the newest day the source holds, not from
  today. With 28 October held, Last 3 months is 29 July to 28 October.
- A week or month runs from its first day to the newest day held, never past its end. Weeks start on a Monday and
  days turn at UK midnight.
- Custom dates where the sheet says they're offered: a span inside what's kept, a span reaching past it, and one day.
- The Daily, Weekly and Monthly menu where it's offered.
- Every read loads on every period, Last 12 months included, on the biggest website.

### Compare with

- Every choice it offers: No comparison, the period before and the same dates last year, named by their dates
  ("November 2025").
- On every period. The same period last year must be offered wherever there's a comparison.
- A whole period is set against the whole period before. One still going, or one the source hasn't sent all of yet,
  is set against the same days of the period before.
- Last year comes only from figures that cover the dates whole. Where none do, the screen says there's no line.

### Figures set side by side

- Two sources side by side cover the same days and the same country. Each source has its own newest day: read each
  only to the days it holds, and the screen says when one ends earlier.
- Clicks with no visits, or visits with no clicks, is the first thing to look for.

### States

- **Loading.** What's on screen keeps naming its own dates and comparison until the new figures come.
- **A failed read** says it failed, never "not yet" or nothing.
- **Empty** says why: nothing saved yet, nothing in these dates, or the source isn't connected.
- **A source switched off or not connected.** Its boxes, chart lines and every word about it go.
- **A hint** shows only beside what it explains.

### Words

- Every line about what a figure counts, where it comes from and which period it covers is true to the code.
- No advice on the page: no What to do, next steps or fix lines. Advice only comes through the eye.

### The eye

- Its screen entry, its own findings and its fixture test are listed in the sheet.
- Pressing it costs money. Press it only with Anthony's yes, cost said first, and read its words and run log as
  [what-hakken-sees-guide.md](../what-hakken-sees-guide.md) says.

## Writing down the results

Each run writes one file in `results/`, named by its date and what it covered: `results/2026-12-17-search-console.md`,
`results/2026-12-17-SC4.md` or `results/2026-12-17-full.md`. A results file is a dated record. Never change an old
one: a run again is a new file.

**Read [results/2026-12-16-code-reading.md](results/2026-12-16-code-reading.md) before a first run.** It lists 151
faults seen while the sheets were written, by reading the code alone, and the questions the code couldn't answer. A run
that confirms or rules one out says so in its own results file.

```markdown
# <What was run>: results, <date>

- **Run by:** <the agent or person>, which didn't build these screens
- **Code:** commit <short sha>, plus work not yet committed: yes or no
- **Websites:** morehandles.co.uk, ronins.co.uk
- **Newest day held:** Search Console <day>, Google Analytics <day>, Clarity <day>, Visibility's last check <day>
- **Not run, and why:** <ids, and the reason: costs money, no yes yet, not connected on either website>

## Faults

Worst first. The figures in this example are made up. Each one names the id, the website, the dates, the comparison and the figures both ways.

1. **SC4.1, morehandles.co.uk, Last 3 months, against the period before.** The box says 1,204 clicks. Search
   Console's own Performance report says 1,377 for the same dates, and so do the chart's weeks added up. The saved
   days and the read are right. The box leaves out the first week.

## Every part

| Id | Website | Dates | Compare with | Result | On screen | From the source | Step that broke |
|---|---|---|---|---|---|---|---|
| SC4.1 | morehandles.co.uk | Last month | Period before | Pass | 3,412 clicks | 3,412 in Search Console's Performance report | |
| SC4.1 | morehandles.co.uk | Last 3 months | Period before | Fault | 1,204 clicks | 1,377 in Search Console's Performance report | Worked out: the box leaves out the first week |
```

Each result is Pass, Fault or Not run. A Pass names the figure on screen and the figure from the source, so it can
be checked again. "Looks right" is not a result, and neither is "matches the other screen".

## Keeping the sheets true

- A screen that's built or changed has its sheet rows written or changed in the same piece of work, as
  page-checklist.md asks.
- A part on a screen with no row in its sheet is a gap. Add the row when you find it, with the next free id.
- Ids never move. A removed screen or part keeps its id, marked "Removed on <date>".
- Each sheet says the day and commit it was written from. Before trusting a line about a screen, read the code
  behind it again.
