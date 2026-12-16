# Building Or Changing A Page: The Checklist

Follow this for every page you build or change in the client's app, and hand it to the fresh auditor at the end.

To test pages already built, one page, a section or the whole app, use the
[data audit and test](data-audit/README.md). Its sheets list every screen, part and control in each section. A page
you build or change has its rows in its section's sheet written or changed in the same piece of work.

**Why it exists.** On 15 December 2026 Anthony opened Insights → Pages → one page, built by another agent that day,
and found it "riddled with bugs and inconsistencies … a complete train wreck". His example: 4 clicks to the page
from Google, and 0 visits. He asked for "a fresh pair of eyes". The audit that followed found every fault below, and
each one would have been caught by an item on this list. Then he asked: "how do we make sure future agents stay on
track with page requests like this".

The faults it found, so you know what they look like:

- Clicks and visits set side by side over different days. Search Console holds days two or three behind Google
  Analytics, so the last days showed clicks and no visits.
- Last year's visits added up from weeks that ran past the dates chosen, so the dashed line was wrong.
- While new dates loaded, the boxes named the new comparison over the old figures.
- With Search Console switched off, its Clicks box and chart lines still showed.
- A read that failed said "not yet", as if the figures were on their way.
- A hint about last year's line showed when no line it spoke of was drawn.
- The eye wasn't wired in, and limits were missing from the plan.

## 1. Before you build

- **Read the page's plan and Anthony's words for it.** Build only the job he named, on the page he named.
- **Find where each figure already shows.** For every figure, open the section screen that shows it (Search Console,
  Google Analytics, Clarity and the rest) and use the same saved list through the same read. Never add a list only
  your page reads: it starts empty for every website (AGENTS.md, Insights).
- **Name every limit.** Each number that caps what's read, kept, bought or shown is a named constant, in the plan's
  "Every limit" section with a real example, put to Anthony.
- **Take nothing off as a side effect.** A comparison, a list, a box or a link he didn't name stays. Ask first.

## 2. Check every choice the page offers

Go through each of these on real data, in Anthony's Chrome at `http://hakken.localhost:3000`, and with a screen test
for each state.

- **Every period** the Dates menu offers, this week to the last 12 months.
- **Every Compare with choice**: No comparison, the period before and the same dates last year.
- **Figures set side by side cover the same days and the same country.** Each source has its own newest day. Read each
  only to the days it holds, and say so when one ends earlier.
- **Last year comes only from figures that cover the dates whole.** A week kept as one figure that runs past the dates
  doesn't count. Where none do, say there's no line, rather than draw part of one.
- **Each source switched off or not connected.** Its box, its chart lines and every word about it go.
- **While new figures load**, what's on screen keeps naming its own dates and comparison.
- **A read that fails says it failed**, never "not yet" or nothing.
- **A hint shows only beside what it explains.**
- **Every read loads on every period on dev**: `npx convex run <read> --identity '{"subject":"<user id>|cli"}'`.
- **Every figure matches the section's own screen** for the same page and dates. Open both and compare them one by
  one. Clicks with no visits, or the other way round, is the first thing to look for.

## 3. Every link and click

- Everything on the page opens its detail, and the detail page is built in the same piece of work.
- **Every page of a website is named by its address** (16 December 2026), in tables, lists, chart lines, boxes and
  tick boxes: `/ai-agency/`, "/" for the home page, the website too for another website's page. In a table it's
  `PageLinkCell`, small and blue, one line, opening the page's own screen, the title on hover only. Never a title.
- A click stays inside the section. In Insights, a click opens an Insights page.
- Click every link and row yourself before handing back.

## 4. The eye, in the same piece of work

Follow [what-hakken-sees-guide.md](what-hakken-sees-guide.md). In short:

- The page hands the eye its own figures, and code finds the biggest things on it (`convex/utils/sees/own/`).
- The screen entry names the writer, the page's parts and what it never says (`screenEntries/`).
- A fixture from the website's real saved figures on dev, with its domain swapped for `.example`, and a test that
  the eye finds the page's headline and four things or more on every period.
- Every link the eye can give opens a part of the page or its list.
- Then **one real press**, only with Anthony's yes, with the cost said first. Read its words and its run log
  (`seesAnswers`, `agentRuns`, `agentRunSteps`) and check each figure against the saved data. On Insights → Pages →
  one page the first press cost $0.052 of AI and 8 credits (15 December 2026).

## 5. A fresh audit before Anthony sees it

This is a required step, as the fresh read of new words is.

- Start a helper agent that didn't build the page. Give it this checklist, the page's address, its plan and the
  website to test on. Don't give it your conclusions, only the page.
- It works through every item above and lists each fault with the page, dates and figures that show it.
- Fix what it finds. If you keep something it faulted, tell Anthony which and why.
- Hand back with what was checked: the website, the page, the periods and comparisons tried, the press read and what's
  left. A test that passes is not the check; looking at the page on real data is.
