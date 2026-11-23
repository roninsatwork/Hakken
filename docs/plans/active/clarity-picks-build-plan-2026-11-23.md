# Microsoft Clarity: building the picked ways

**Asked for:** 23 November 2026. Anthony asked for the Clarity section drawn on a canvas, then three ways for each page. He commented his picks on the canvas, then said "can you build it overnight".

**Drawn on:** the canvas "Microsoft Clarity, redrawn" (https://claude.ai/artifact/EJAPwn8Fso5cJrRn2rGRDu), version 10. The boards are in `docs/plans/assets/clarity-three-ways/`. `board.tsx.txt` is the React source that drew them from the app's real parts. `data.json` holds ronins.co.uk's real figures for 26 October to 1 November 2026.

**Status:** built overnight, 23 to 24 November 2026, on `dev`. Committed locally and not pushed. See "Built" at the end.

## What he picked

| Screen | Way | What it holds |
|---|---|---|
| Overview | Way 1 | Three boxes, each with a small line of its days: Visits, How far down people read, Visits where the page broke. Then the busiest pages as shapes filled as far down as people read. Then each Classification's pages, last week beside the dates before. |
| Pages | Way 3 | "How far down people read, each day" for the pages ticked in the table, up to 5, with the three busiest ticked to start. Then the lean table with tick boxes. |
| A page's own screen | Way 1 | Four boxes. Then "This page beside your whole website" as bars against marks. Then "How far down people read, each day", this page beside the whole website. |
| Errors | Way 1 | Four boxes. Then "Visits where the page broke, each day", this week above the line and the dates before under it. Then the lean table. |
| Recordings | Way 1, with Way 3's chart | "Recordings each day", stacked by what each shows. Then the lean table with the "What it shows" dropdown, not count chips ("to be consistent with the other screens"). |
| Connection | As drawn | Search Console's Connection lines: a status line, then plain sentences, then Disconnect. |

## His rules from this round

- **Every new part is a shared part** ("make sure to add that each new component needs to be built as a shared component"). Anything a screen needs that the kit lacks goes into `src/ui/components/screens/`.
- **Reading age 12 at most** for every word a client reads ("can we change the reading age to 12 and remember that"). Plain words that say what a figure means. "Scrolled each day" meant nothing to him, so it's now "How far down people read, each day".
- **Every chart has a hover**, including the small lines in boxes and the page shapes ("i want hovers on all charts").
- **One line per figure in a hover, always.** Make the hover wider when it needs the room ("make the hover wider if necessary but always one single line per stat").
- **Charts animate in** on the build, with the app's `ChartReveal`.
- Tables are lean (AGENTS.md): the name and at most five more columns, one line a row, short headings with the full term on hover.

## Changes to shared parts

He was told each of these by name on 23 November 2026.

1. **`Change` gets `fewerIsBetter`.** For errors, a fall shows green with a down arrow, and a rise shows red with an up arrow. Today every rise is green.
2. **`Sparkline` gets a hover.** Pointing along it shows the day and the figure, with a dashed mark.
3. **`ScrollPages` gets a hover.** Pointing at a page shows how far down people read it, its visits and the whole website.
4. **`ChartTooltipRow` keeps each figure on one line,** and the hover widens to fit it.

## Words

Every new line is in `messages/en.json` and `messages/it.json` under `clarity`, at reading age 12 or under. The board words were read by fresh readers on 23 November. The last read faulted these lines, and the build uses the fixed versions:

| On the boards | In the build |
|---|---|
| Upper half / Lower half | Above the middle / Below the middle |
| Clicks that broke something | Clicks that broke the page |
| Days something broke | Days a page broke |
| Where the page broke, by browser | Which browsers your pages broke on |

"Updated 03/11/2026, 05:52:10" stays. It's the standard website header agreed on 30 October 2026.

## Figures each screen reads

- **Overview:** `clarityOverview` gains the 8 busiest pages, with their Classification, for the shapes. Its days already carry visits, how far down people read and errors.
- **Pages:** a new read gives each ticked page's days, up to 5 pages, from the days held. The list read stays.
- **A page:** `clarityPage` already has the page's days beside the website's.
- **Errors:** `clarityErrors` gains the dates before, day by day, for the bars under the line.
- **Recordings:** a new read counts the recordings kept for each day, by what each shows.

## Checks

- Every read loads on every date choice on dev (`npx convex run … --identity`), on ronins.co.uk.
- Look tests (`clarityLook.test.tsx`) hold the new outlines, saved in `docs/plans/assets/clarity-three-ways/look/`.
- The eye's own findings still pass on every period (`convex/utils/sees/pageFindingsPeriods.test.ts`, `convex/utils/sees/own/clarity.ts`).
- The full gate in AGENTS.md, then a look at each screen in his Chrome at 1,330 and 3,200 wide.

## Built, 23 to 24 November 2026

All six screens are built as picked, and checked in Anthony's Chrome on ronins.co.uk's real figures for 16 to 22 November against 9 to 15 November.

- **Overview** (`clarity/[siteId]/page.tsx`): three boxes with their days as small lines, the busiest 8 pages as shapes, and each Classification's pages against the dates before, with a Compare with menu.
- **Pages** (`pages/page.tsx`): the three busiest pages ticked to start, up to 5, drawn day by day, or by month past 92 days. The lean table has Page, Visits, Up or down, How far, Left fast and Errors, and sorts by Up or down on the server.
- **A page's own screen** (`pages/page/page.tsx`): four boxes, the page beside the whole website as bars against marks, and how far down people read it each day beside the website.
- **Errors** (`errors/page.tsx`): four boxes where fewer is good news, the visits where a page broke each day with the dates before under the line, and the lean table.
- **Recordings** (`recordings/page.tsx`): recordings each day, stacked by what each shows. Then the lean table, with the "What it shows" menu.
- **Connection** (`connection/page.tsx`): Search Console's Connection lines once connected. The steps to connect are unchanged.
- **Header:** "Updated {date, time}", as Search Console and Google Analytics write it.

**Shared parts changed:** `Change` (`fewerIsBetter`), `Sparkline` (`hover`), `ScrollPages` (each page's `readout`), and `ChartTooltipSurface` and `ChartTooltipRow` (one line per figure, the panel widening to fit). `useTickedRows` moved from Search Console's `TickedDays.tsx` to `app/_components/useTickedRows.ts`, and the ticked lines' colours to `chartPalette.ts` (`CHART_TICKED_SERIES`), so Clarity borrows nothing of another section. Google Analytics' `AnalyticsPanels.tsx` went, as nothing uses it now.

**Reads:** `clarityOverview` gains `busiest`. `clarityErrors` gains `beforeByDay`. `clarityPagesDays` is new, and so is the Pages list's `moved` sort. Each is tested in `convex/clarityScreens.test.ts`.

**Words:** 115 lines in English and Italian, all at reading age 12 or under. Fresh readers signed them off over four rounds.

**Looks:** the outlines are saved in `docs/plans/assets/clarity-three-ways/look/` and held by `clarityLook.test.tsx`. The old Clarity outlines in `agents-and-clarity/look/` were removed.

**Left for later:**
- Dates of only a few days read oddly in some eye lines: "No page broke 3 days so far, since 21 November" (`common.soFar`).
- Every read loads on dev, checked in Anthony's Chrome on Last week, Last month and Recordings. The other date choices were checked through the tests, not on dev by hand, as `npx convex run --identity` needs a Ronins user and Anthony was signed in as Period House Group.
