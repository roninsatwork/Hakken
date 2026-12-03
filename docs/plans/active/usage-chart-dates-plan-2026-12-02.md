# Usage chart dates: build plan

**Asked:** Anthony, 2 December 2026, of Usage → Overview's "Credits each day": "i need a date range selector on it and its only showing current month". Then, with Way 2 on screen: "this is good please build it".

**Drawn on:** the canvas "Usage Overview, dates two ways" (https://claude.ai/artifact/5NuYz1P4ek6B1SSKLtyin1). Way 2 is the approved board. It is saved in `docs/plans/assets/usage-chart-dates/` (`Way2.dc.html`, with `canvas.json` and the board's source as `.txt`). Way 1, the Dates menu for the whole page, is saved beside it as `Main.dc.html` and is not built.

## The approved look (binding)

- The month menu above the page stays. The boxes, Usage's menu and Credits by website follow it, as before.
- The chart has its own Dates menu, in the chart card's toolbar (`BarsCard`'s `controls`, a `select`), its chip "Dates: …". The choices are This month, Last month, Last 3 months, Last 6 months and Last 12 months. It opens on This month and is kept in the address as `chart=`.
- The bars follow the dates' length, by the app's one rule (`stepOf` in `convex/utils/calendarPeriods.ts`): a bar a day for This month and Last month, a bar a week for 3 and 6 months, a bar a month for 12.
- The title says the bars: Credits each day, Credits each week, Credits each month. The hint names the dates: "How many credits you used each week in the last 3 months." A month is named ("in December").
- The hover's heading is the day in full ("Tuesday 2 December"), "Week starting 1 September", or the month ("November 2026"), then the credits. One line each.
- A month shows all its days, the days still to come empty, as today. Credits still being counted add to today's bar, as today.
- The download is the bars, its first column Day, Week starting or Month.

## The read

`creditUsage.usageDays({ from, to })`: the company's `creditDayTotals` from the first day to the last, at most 400 days, and the credits being counted now. Scoped to the caller's company (`tenantQuery`). The days are UK days, as `creditDayOf` writes them.

## Not in this build

- Way 1.
- Ask Hakken's `read_usage` still reads a month at a time.
- Credits by website counts its "Not tied to a website" row as a website ("6 websites"), as today. A fresh reader found it on the canvas. It's kept, and Anthony was told.

## Built

Built on dev on 2 December 2026, the evening of the approval. Not committed.

- **The chart:** `src/app/(dashboard)/app/usage/_components/CreditsChart.tsx` (`CreditsChart`, `chartSpan`, `chartBars`, `useChartPeriod`). The Overview (`usage/page.tsx`) draws it in place of its month-only chart.
- **The read:** `creditUsage.usageDays` in `convex/creditUsage.ts`.
- **Words:** `usage.overview.eachWeek`, `eachWeekHint`, `eachMonth`, `eachMonthHint` and `weekStarting`, in English and Italian. The Dates menu's own words come from `common.periods`.
- **The look:** the Overview's saved outline moved to `docs/plans/assets/usage-chart-dates/look/Way2.txt` and gained the chart's Dates menu. `usageLook.test.tsx` holds it.
- **Tests:** the chart's dates and bars (`CreditsChart.test.ts`), the menu and its titles (`usageLook.test.tsx`), and the read's days, counting, refusals and other companies (`convex/creditUsage.test.ts`). The screen tests run on 20 October 2026, the day their figures end.
- **Checked:** in Anthony's Chrome on Ronins Agency's real credits, on This month, Last 3 months (a bar a week, the hover "Week starting 30 November") and Last 12 months (a bar a month, "December 2026").
