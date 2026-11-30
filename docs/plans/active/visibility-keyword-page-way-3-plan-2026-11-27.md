# Visibility's keyword page: building Way 3

**Asked for:** 27 November 2026. Anthony showed today's keyword page (Visibility → Organic search → Keywords → one search) and said "it def need looking from a ui perspective ... lets add this to a canvas with a new look". On the canvas he asked for the chart to follow the dates menu, for "rivals" to be called tracked websites, for the Your page and Where else panels to come off, and for the estimates to say so. Then: "ok way 3 it is".

**Drawn on:** the canvas "A keyword's page, new look" (https://claude.ai/artifact/Jh1N88vwMA2iTzzXrXYcbL), version 11. The picked board and everything that drew it are in `docs/plans/assets/visibility-keyword-page-way-3/`:

- `Keyword3.dc.html` is the board.
- `keyword3-1600.png` is a picture of it.
- `board.tsx.txt` is the React source that drew it from the app's real parts, with `nav.tsx.txt`, `opening.ts.txt`, `build.mjs.txt` and `render.mjs.txt` beside it.
- `data.json` holds More Handles' real figures for door handles. It's a public repo, so keep that file out of commits unless Anthony says.

**Status:** built on `dev` on 27 November 2026, not committed. See "Built" below.

**Progress:** the Visibility cut overall, about 20%. This page: built and checked, waiting only to be committed.

**Already built (uncommitted on `dev`):** Organic search sits straight after Site in Visibility's side menu (`SITE_PAGE_GROUPS` in `src/app/(dashboard)/app/sites/_components/sitePages.ts`).

## What the page holds, top to bottom

This is binding. A change to it is drawn and agreed again first.

1. **The website header**, as every Visibility page has it, with the section's dates menu (`SiteDateRange custom`).
2. **The search's own header.** "Back to Keywords" on its own row, a magnifying glass beside the keyword, then one line: "What Google shows for this search, and where this website and your tracked websites ranked in the dates chosen." The Commercial label sits under it.
3. **Three boxes**, each for the dates chosen:
   - **Position.** The position at the newest check in the dates. Under it: "No change since 5 October", "3 places better since 5 October", "2 places worse since 5 October", "Checked once, on 5 October" or "Not checked in October".
   - **Estimated searches a month.** Under it: "Google's figure for an average month in the last year".
   - **Estimated visits a month.** Under it: "Visits Google sends this website from this search". It's known only for the newest check, so on other dates it shows "–" with "Only known for the newest check, on 15 November". Anthony kept it on 27 November.
4. **Position over time**, today's chart, with your line solid orange and each tracked website's line dashed, all on one scale. Hint: "Where this website and your tracked websites stood at each check from 28 May to 27 November. Higher on the chart is better. Position 1 is the top of Google." The dates in the hint are the dates chosen, said as Mentions' chart says them ("in October", else "from … to …"). A **Tracked websites** tick list sits above the chart, every website ticked to start, and your line always stays. It lists only the tracked websites with a position.
5. **Tracked websites on this search**, a standard lean table: Website, Position, Page. Your row is lit and reads "morehandles.co.uk · This website". The best position comes first, and websites with no position come last, showing "–" with "Not in the 1,000 searches that bring it the most visits" on hover. Description: "From the newest check in the dates chosen, on 15 November", or "…the only one in the dates chosen" when the dates hold one check. Pages are known for the newest check only, so on other dates the page cell is "–" with the same "Only known…" hover.
6. **About this search**, full width, in the house style:
   - How hard it is to get onto page one: 3 out of 100
   - Advertisers paying to show on it: Lots / Some / A few
   - What searchers want: To buy or book / To find something out
   - What Google shows beside the plain results: each one its own label, in Google's names (Popular products, People also search for, People also ask, Find results on, Map pack, Images, Related searches)
   - Searches each month in the last year: the small line, then "Between 40,500 and 60,500 a month"
   - First found in this website's keyword list: 5 October
   - Checked in the dates chosen: 5 October and 15 November

**Gone from today's page:** The page that ranks (its link counts can't be backed up from the saved links, `back-up-every-stat`), Where else it shows on Google ("remove this panel"), and the "How we sort it" row, since the header already says Commercial.

**Kept from today's page, unchanged:** the eye (`SiteSees`), and the special cases. Those are a search only the AI answers ran (`fromAi`, `SearchAnswers`), a search checked once, a search the website doesn't rank for, and a list held only in part.

## Two changes to shared parts

Both were drawn on the board and named to Anthony. Both reach every screen that uses the part.

1. **`SiteLineChart`: a lone line on a position scale shades below the line, not above it.** Position 1 is at the top, so today the shading fills the space above the line. The board adds `baseValue={reversed ? "dataMax" : undefined}` to the shading's `Area` (`src/app/(dashboard)/app/sites/_components/SiteCharts.tsx`). Every Visibility position chart changes with it, so look at four of them before and after.
2. **`TickSelect`: with empty "every" words, the chip shows its label alone.** Today every tick list reads "Label: what's picked". Here it reads "Tracked websites" when every website is ticked, and "Tracked websites: handlestore.com, handles4u.co.uk" when some aren't (`src/ui/components/screens/TickSelect.tsx`). Nothing else changes unless a screen passes empty words.

## The data

- **Positions at each check**, yours and each tracked website's: `siteGoogle.searchPositions` already returns them per website. The page needs them for every tracked website in one read, either by passing it several websites or with a small query of its own. Today it reads only yours.
- **The checks in the dates chosen** come from those positions, filtered by `parseSitePeriod`.
- **Pages, visits and Google's results-page details** are known for the newest check only, as `siteRecords.keywordRecord` returns them today.
- Nothing new is bought.

## Steps

1. **Words** (about half a day). Rewrite `sites.keywordRecord` in `messages/en.json` and `messages/it.json` to the lines above, with "tracked websites" for "competitors". `check:words`, `check:reading` and a fresh read before the turn ends.
2. **The two shared parts** (about half a day). The shading and the bare tick label, each with a test, and a look at four position charts at 1,330 and 3,200 wide.
3. **The page** (about a day). Rebuild `keywords/keyword/page.tsx` in the order above from the kit's parts, with every figure following the dates menu. The tracked websites' positions over time come in one read. Update `page.test.tsx`, add a look test that saves the outline beside the board, and check the table rule (name plus two columns).
4. **Check** (about half a day). `npm run check`, then look in Anthony's Chrome at door handles and 180 degree hinge on This month, Last month and Last 6 months. Then one search on a second company's website.

About 2.5 working days.

## Built (27 November 2026, on `dev`, not committed)

Anthony said "Yes, build it", then "remember to properly wire the page up into ask hakken too".

- **The page:** `src/app/(dashboard)/app/sites/[siteId]/keywords/keyword/page.tsx`, in the order above. The tracked websites' table is a `DataTable` with its own row on one line. The facts are stacked full width. Today's special cases are kept: a search the AI answers ran, a tracked search, a search checked once, and Google's results page.
- **One read for every website's positions:** `siteGoogle.searchPositionsAcross` and `readSearchPositionsAcross` (`convex/siteGoogle.ts`). Each website is read through the caller's own hold. Tests are in `convex/searchPositionsAcross.test.ts`, including one that refuses another company's website.
- **Shared parts:** the shading on a position chart sits below the line (`lineShading` in `SiteCharts.tsx`, tested in `SiteCharts.test.tsx`), and a tick list with empty "every" words shows its label alone (`TickSelect.tsx`, `TickSelect.test.tsx`).
- **Words:** `sites.keywordRecord` in `messages/en.json` and `it.json`, plus `sites.common.features.people_also_search` ("People also search for") and the eye's names `sites.seesNames.trackedTypical`, `trackedAbove` and `trackedMissing`. The old colon fault came off `scripts/word-style-allowlist.json`. A new day format, `formatDayInWords` ("5 October"), was added to `siteFormat.ts`.
- **Ask Hakken:** `searchSees` takes the tracked websites' lines and the dates (`convex/utils/sees/eyeData/visibilityKeywords.ts`). So the eye, and Ask Hakken through it, read every position at the newest check in the dates, every website's line, and visits only where they're known. The chat apps' read (`chatAppEyes/visibility.ts`, "visibility.keywordRecord") reads the same lines through `vis.searchPositionsAcross`, and its test checks it against the page's figures. The eye's description of the page (`screenEntries/visibility.ts`) says what the page now holds.
- **Fixed after the fresh reads and the full check:** a move reads "12 places better since 5 October" (or worse), as Search Console's boxes say it. The first-seen row reads "First found in this website's keyword list". The tracked websites' table sorts by its three headings (`useSiteSortedList`, position top first) and a tracked website's row opens its own page for this search. A tracked website's "–" page names its own newest check, and a website the company owns is never said to be outside a top 1,000. A tracked search outside the keyword list says what the visits figure is, not a day it's known on. The page waits for every website's checks before it shows a figure, so loading never reads as "Not checked".
- **Tests:** `pageWay3.test.tsx` covers the dates, the estimates, the table order, the tick list, the removed cards, the labels and each fix above. The look test `keywordLook.test.tsx` holds the outline in `docs/plans/assets/visibility-keyword-page-way-3/look/Keyword3.txt`.
- **Looked at in Anthony's Chrome:** door handles on Last 6 months and Last month, 180 degree hinge, and antique furniture handles uk (12 places better, the table sorted by Website).
- **One real press of the eye** (his yes, 27 November 2026): door handles, Last 6 months, $0.043 (3,363 tokens in, 1,964 out), answer `vn86xded3bgenz0e2nr8scj8dx8k01kt`, run `kn7f3h0ns7fc2xnvjhx6jy6msd8k0qa8`. It read 21 figures and found 4 things, all true to the page: place 12 behind handlestore.com at 2, a typical tracked website at 4.5, 3 of the 7 tracked websites above. Two faults fixed after it. The share line said "of all the rivals you watch", so the measure `rivalsWatched` now reads "tracked websites" (`measures.ts`, `ui.hakkenSees.measures`). Local listings, which counts rivals' Google profiles rather than websites, moved to a measure of its own, `localRivalsWatched`, which keeps "rivals you watch" from its table's title. And "Tracked websites not in the results" was untrue, since a website missing from the top 1,000 we hold may still be on Google, so it reads "Tracked websites with no place known". Left as it is: the model's own "rivals" in its Do first steps, and a third step about links, which this page doesn't show. That's how Do first picks from every Visibility page.
- **A second company's website** (his yes, 27 November 2026): Korda's kordatackle.com, "zig rig", in his Chrome switched to Korda's workspace and back. On Last 6 months it showed three checks (27 September, 16 October and 1 November), 12 websites best first with 6 positions known, 6 lines on the chart and every fact. On Last month it showed "Checked once, on 16 October", visits "–" known only for 1 November, and the table from the 16 October check.

## Open, for Anthony

1. **The estimated visits box: decided, it stays** (Anthony, 27 November 2026: "i want them i never asked for them to be removed"). All three boxes stay as built.
2. **"Pages Google found for it": decided, it's off** (Anthony, 27 November 2026: "Take it off"). Google gives the count alone, so its pages can't be listed. The eye never read it.
3. **"Tracked websites" elsewhere in Visibility.** Only this page changes now. The menu's "Competitors" group and other Visibility words still say competitors or rivals.
