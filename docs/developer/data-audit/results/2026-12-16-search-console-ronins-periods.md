# Search Console on ronins.co.uk, every period: results, 16 December 2026

- **Run by:** Claude (Opus 5.5), which didn't build these screens. The day's second run, overnight, on Anthony's "Can
  you finish this without me as I need to sleep". The first run, Last month against October, is
  [2026-12-16-search-console-ronins.md](2026-12-16-search-console-ronins.md). Faults here are numbered on from its four.
- **Code:** commit 06cc4f0f, plus the first run's fixes and the three below. None of it is committed.
- **Websites:** ronins.co.uk only
- **Newest day held:** Search Console 15 Dec 2026
- **Dates:** every period the Dates menu offers, each against the dates before, worked out on 16 Dec 2026: This week
  14 to 15 Dec, Last week 7 to 13 Dec, Last 2 weeks 2 to 15 Dec, This month 1 to 15 Dec, Last month November, Last 3
  months 16 Sep to 15 Dec, Last 6 months 16 Jun to 15 Dec, Last 12 months 16 Dec 2025 to 15 Dec 2026. Web results,
  United Kingdom, unless a row says otherwise.
- **The source:** Search Console's own Performance report for `https://www.ronins.co.uk/`, read in Anthony's Chrome,
  with the same dates, country and filters as the screen.
- **How rows were compared:** figure by figure for short lists. For long ones, a fingerprint of every row's name,
  clicks and impressions (and position, written to one decimal), worked out the same way from Hakken's read and from
  Google's table, so one figure out anywhere shows. Google's table holds 1,000 rows at most, so a long list is set
  against the rows both sides must hold: every clicked row, and every row over a number of impressions.
- **Not run, and why:**
  - A keyword's and a page's own screens (SC2, SC3, SC9, SC10), Tracked pages and custom dates: they ask Google when
    opened. Tracked keywords wasn't opened.
  - SC11 and SC12 (Indexing): index checks are off for ronins.co.uk.
  - SC18 (Google updates) and SC20 (Rich results): not opened again. The first run passed both.
  - morehandles.co.uk, the plan's second website: Search Console, Google Analytics and six other sections were
    switched off for More Handles on 11 Dec 2026 at 08:34, so its figures end on 9 Dec and the nightly run leaves it
    out (`collectionOf`, FS8). That's the switch at work, not a fault. The other websites connected on dev are other
    clients', which this run wasn't asked to read.

## What this run asked Google

- **2 asks**, from opening Keyword cannibalisation twice on Last 3 months. Its chart asks Google for the first
  keyword's pages each day whenever the screen opens (`searchConsoleKeywordPagesByDay`, nothing kept). I hadn't read
  that before opening it: my mistake. It's the same as code-reading fault 9, which found it on Tracked pages.
- Nothing else. Every other Hakken figure was read from what Hakken saved, on the screens or through the same reads
  run with `npx convex run` as Anthony. Reading Google's own report in Chrome uses none of Hakken's allowance.
- **The nightly run at 04:00 on 17 Dec asked 2,278 times, against about 70 on a usual night.** About 1,550 of those
  came from fix 1 of the first run, on three other clients' websites. I didn't warn of it: my mistake. See "The
  nightly run on 17 December" below.

## Faults

Worst first.

5. **Not fixed: Anthony to choose. New and lost keeps keywords Google dropped.** SC16. Google's figures for its
   newest days still change, and it drops some searches once a day settles. The register of each keyword's first and
   last day (`searchConsoleSeen`, `noteSeen` in `convex/searchConsoleSync.ts`) is only ever widened, so a keyword in
   the first figures for a day stays. On Last 3 months, 9 of 15,876 rows have no impressions. Search Console has none
   of them on any day in 12 months, in any country:
   - "web agancey": new on 21 Nov, then lost on 5 Dec.
   - Seven new on 15 Dec, such as "ai agent professional services firms" and "ai consulting statups". They'll turn
     lost on 29 Dec.
   - The fixes change what is noted, so they wait for Anthony. A: note a day's keywords only once it settles, so a
     new keyword shows three days later. B: take a keyword out when a settled day no longer has it and no other day
     does. C: leave it.
6. **Fixed and retested. A position on an exact half read 0.1 more than Google.** SC5, SC8 and every screen that
   writes a position. Search Console rounds a half to the even tenth: 9.25 is 9.2 and 8.75 is 8.8. Hakken rounded
   every half up, so 9.25 read 9.3. Three of 527 pages and one keyword ("ai agencys", 3.25) were out. `formatPosition`
   in `searchConsoleFormat.ts` now rounds as Google does (`roundingMode: "halfEven"`), held by
   `searchConsoleFormat.test.ts`. After it, the positions of every page on Last week, Last 3 months and Last 12 months
   (675 rows) match Google's, and Keywords shows "ai agencys" at 3.2 in Chrome.
7. **Fixed and retested. Cannibalisation's chart note named the dates as the menu does.** SC23 said "That happened
   on 4 days in Last 3 months". Every other line in the middle of a sentence uses `dates.inNow`; this one used the
   label `dates.now`. It now reads "That happened on 4 days in these dates", and "in November" on Last month.
   `searchConsoleCannibalisation.test.tsx` holds it, and fails on the old line.
8. **Fixed. Connection's line about older dates wasn't true.** SC24 said "For older dates, Google is asked when you
   choose them." Only the eight ready-made periods are read from what's kept (`periodOf`), so any other dates are
   asked of Google, recent or old, and Last 6 and 12 months reach older dates without asking. It now says "For custom
   dates, Google is asked for each search and page when you choose them. Google keeps 16 months." (Italian too).
   The first run's second fresh reader raised it. A fresh reader read the new line: see the end of this file.
9. **Fixed. A downloaded file still rounded every half up.** Every Search Console download that writes a position
   (Keywords, Pages and the other lists, Countries and devices, Google updates, New and lost, Rich results) wrote 9.25
   as 9.3 and a move of -0.75 as -0.7, where the screen and Google say 9.2 and -0.8. `filePosition` in
   `convex/utils/searchConsoleExport.ts` now rounds as the screen does, and `searchConsoleExport.test.ts` holds the two
   to the same tenth for every position from 1 to 100 in steps of 0.05.

## The first run's five things to check

- **Position bands' note: true only on Last 6 and 12 months. Anthony to choose.** SC15 says "21 and below is off at
  first. Older weeks are missing some of its keywords." on every period. It comes from the bands plan of 19 November:
  days past 60 were kept as month books that left out searches with no click below place 20. Day lines are now kept
  back to 17 Sep 2026, and 22 Sep holds its lines as 9 Dec does. So weeks from 17 Sep miss nothing, and only Last 6
  and 12 months reach the older weeks. Showing the line only there, or turning 21 and below on at first where nothing
  is missing, would change a drawn and agreed screen, so it's left for him.
- **Volatility's boxes: pass.** They keep the newest day whatever the dates, as its plan says (§2.1), and every box
  names its days: "Latest day, 15 Dec", "on 15 Dec", "Clicks, last 7 days to 15 Dec".
- **Brand counts ronins.ai searches. Anthony to say.** Brand counts any search with "ronins" in it, as Search
  Console's "contains ronins" does. On Last 3 months that's 8 searches about ronins.ai ("who is the ceo of ronins.ai",
  "how much money has ronins.ai raised"), 536 impressions and no clicks. Whether ronins.ai is Ronins' own decides it.
- **Tracked pages' band "1-3" with no impressions: never shown.** The Tracked screens have no Position filter, the
  band counts skip rows with no impressions, and Position bands writes "–" for them (`row.impressions > 0`).
- **Connection's line: fixed** as fault 8.

## To check on the next run

- **"Shown" or "Impressions" as a table heading.** AGENTS.md says "Impressions, never Shown" (15 December), and the
  same rule says "Shown" on Keywords came from Anthony's "impressions is to long a heading". The writing guide still
  says a heading says "Shown". Every Search Console table says "Shown". Left for him.
- **A country's pages add up to fewer clicks than its boxes.** On Last 3 months Pages and Classifications show 952
  clicks in the boxes and rows adding up to 521. Search Console does the same: with a country chosen, its page rows
  leave out the 431 clicks from searches it hides. Hakken matches it, but only Keywords says why ("2,896 of your 5,640
  clicks came from searches Google names").
- **Three wordings for one thing on Last 12 months.** Performance says "Google keeps 16 months: the days before
  aren't there to compare". Brand and Position bands say "Nothing to compare with the 12 months before".
  Classifications says "Google keeps 16 months, so there's nothing to compare with."
- **Volatility says its parts "start on 21 Sept. Google's figures for each day before then aren't kept."** Lines are
  kept from 17 Sep. The parts start on the first whole week.
- **Bing Webmaster's screens share `formatPosition`,** so their halves now round to even too. Not checked against
  Bing's own report.
- **The run on 18 Dec fetches 13 Dec's lists again for each website, and only that day** (`listsDueDays` says so for
  every website). After 04:00 on 18 Dec, 13 Dec's `listsAt` should read 18 Dec. That's fix 1's first ordinary night.
- **kordatackle.com's Discover lists on 5 days.** Google refused Discover's device list on two steps of the 17 Dec run
  (an error answer, not a quota). Those 5 days keep no list time, so they stay due. They don't make a run reach back on
  their own, as only web days do, but a run that reaches back for another reason asks for them again.

## The nightly run on 17 December

Read at 04:45 from what Hakken saved (`searchConsoleConnections`, `searchConsoleRuns`, `searchConsoleDays`,
`searchConsoleListsAt:listsDueDays`). Nothing was asked of Google for this check. The Chrome tabs from the night
before were closed, so I didn't set 15 Dec against Google's report again.

- **ronins.co.uk ran as planned.** One run, 04:00:34 to 04:00:56, 16 asks, no refusals. The newest day held stays 15
  Dec: Google's 16 Dec ends at 08:00 on 17 Dec, UK time, so at 04:00 it isn't whole (`newestWholeDay`). 15 Dec's
  figures had changed, so it was fetched again: 10 clicks and 16,203 impressions. 13 and 14 Dec kept their lists, as
  their figures hadn't changed and Google hadn't finished their lists yet. 13 Dec's are due on 18 Dec and 14 Dec's on
  19 Dec. So each day is fetched once more, after Google finishes it, as fix 1 meant.
- **The other three websites had every day fetched again.** conterraops.com asked 515 times (it keeps two more
  countries), kordatackle.com 1,131 and nec.ac.uk 616. That's 2,262 in all, where a usual night is about 20 a website.
  Every run finished by 04:12, with no errors and no quota refusals. Two things caused it:
  - About 710 asks fetched 17 Sep to 16 Oct, the 30 days each website was missing since days went back to 90 on 16
    Dec. That's the catch-up AGENTS.md describes (`linesMissingFrom`), and it happens once.
  - About 1,550 asks fetched 17 Oct to 12 Dec again, because of fix 1. Each website's lists for a day were fetched a
    day or two after it ended, before Google had finished them, so every day was due once. I checked what the run
    would ask for ronins.co.uk only, which was nothing after its evening refetch. I didn't check the other websites.
    Search Console's API costs nothing per ask, and Google allows 1,200 asks a minute for each website. The busiest
    minute here was about 91, on kordatackle.com. It happens once: from 18 Dec each website fetches one more day a
    night.

## Every part

| Id | Dates | Compare with | Result | On screen | From the source | Notes |
|---|---|---|---|---|---|---|
| SC4 | Every period | Dates before | Pass | This week 20 clicks ▼31.0%, 33,142 impressions; Last week 64, 102,392, 26.2; Last 2 weeks 122, 216,848; This month 136, 233,517; Last 3 months 952, 937,138, 22.2; Last 6 months 2,136, 2,024,595; Last 12 months 5,640, 4,431,618, 20.9 | The day totals added up for every period. Search Console's cards for Last week, Last 3 months and Last 12 months | Last 12 months: nothing before 11 Jun 2025 to compare with, as the box says |
| SC5 | Last 3 months | 3 months before | Pass after fix 6 | 17,403 keywords; 217 with clicks, 521 clicks | All 217 match. The 996 keywords both sides hold (every clicked one, every one over 204 impressions) match by fingerprint | |
| SC5 | Last 12 months | None | Pass after fix 6 | 34,236 keywords, "The table lists your top 25,000"; 2,896 of 5,640 clicks from named searches | 159 clicked keywords checked one by one: one out by a half ("ai agencys") | |
| SC5 | Last week | Week before | Pass | 8,427 keywords; 25 with clicks, 35 clicks | The 25 clicked and the 397 with 50 or more impressions match by fingerprint | |
| SC8 | Last 3 months | 3 months before | Pass after fix 6 | 231 pages, 521 clicks, 939,387 impressions; /ai-agency/ 180, 50,686, 19.5 | All 231 match by fingerprint | Boxes say 952: see "To check" |
| SC8 | Last 12 months | None | Pass after fix 6 | 296 pages, 2,899 clicks, 4,369,751 impressions | All 296 match by fingerprint | |
| SC8 | Last week | Week before | Pass after fix 6 | 148 pages, 35 clicks, 103,116 impressions | All 148 match by fingerprint | |
| SC13 | Last 3 months | 3 months before | Pass | Groups' clicks add up to 521; Service 71 in 100 impressions and 29 in 100 clicks, AI 15 and 42 | The Pages tab's 521 clicks and 939,387 impressions | |
| SC14 | Last 3 months | 3 months before | Pass | 223 countries; United Kingdom 952, others 749; 106 of 223 with a click; 56 in 100 | 223 countries, 1,701 clicks and 1,163,328 impressions, every country matching by fingerprint | |
| SC14 | Last 12 months | None | Pass | 238 countries, 9,738 clicks, 6,311,773 impressions | Every country matching by fingerprint | |
| SC14 | Last 3 and 12 months | None | Pass | Devices: 802 / 743,350, 148 / 181,527, 2 / 12,261; and 4,657 / 3,517,431, 952 / 880,840, 31 / 33,347 | The same in the Devices tab | |
| SC15 | Last 3 months | 3 months before | Pass | Top 3 1,025 ▲39%, 4–10 3,856 ▲2%, 11–20 4,223 ▲25%, 21 and below 8,299 ▲24%; 17,403 in all | Worked out from the keyword list, checked above. The weeks add up to Last week's 8,427 | Note: see "five things" |
| SC15 | Last 12 months | None | Pass | 2,667, 7,906, 6,721 and 16,942, nothing to compare; 13 monthly bars, December 2025 to December 2026 | Worked out from the keyword list | Charts start 22 Dec 2025, as the chart says (52 weeks, set in Limits) |
| SC16 | Last 3 months | None | Fault 5 | 8,643 new, 7,233 lost, 15,876 in all; weekly bars net +1,410 | 9 rows Search Console doesn't have | |
| SC17 | Last 3 months, Last week | None | Pass | "Latest day, 15 Dec" 4.0; 73 moved 5 places, 22 down and 51 up; 55 clicks ▼18% | The same on both periods, as planned | |
| SC19 | Last 3 months | 3 months before | Pass | Brand 38 ▼37%, other 483 ▼15%, hidden 431, 4.0 in 100 clicks | Searches containing "ronins": 38 / 1,377; before, 60 / 3,749 | |
| SC19 | Last 12 months | None | Pass | Brand 253, other 2,643, hidden 2,744, 49 in 100 | Searches containing "ronins": 253 / 6,340 | |
| SC21 | Last 3 months | 3 months before | Pass | Positions 1 to 3: 1.09 in 100 ▲0.49; position 1 579 keywords, 1,724 impressions, 10 clicks | 162 clicks over 14,827 impressions in its own table. Devices read from what's kept | |
| SC22 | Last 3 months | None | Pass | 19 of 129 pages, 251,228 impressions, 53 clicks against 215 usual | /wordpress-agency/ 19 / 61,870 / 18.6 and /app-developers-london/ 8 / 49,363 / 19.2 in the Pages tab. 231 rows fold into 129 pages | |
| SC23 | Last 3 months | None | Pass after fix 7 | 2,050 keywords, 68 of 129 pages, 170,563 impressions, 34 clicks; "web design agency" 4,245, 48.2 | 4,245 impressions at 48.2; /web-design-london/ 3,081 and /custom-web-design-agency/ 1,214, home page 10 | The chart asks Google on opening |
| SC5 | This week, Last 2 weeks, This month, Last 6 months | Dates before | Pass | 4,906, 10,895, 11,139 and 22,654 keywords; 10, 44, 49 and 372 with clicks | Every clicked keyword matches by fingerprint, positions too. So do the 302, 569, 455 and 754 both sides must hold (over 20, 75, 100 and 700 impressions) | |
| SC8 | This week, Last 2 weeks, This month, Last 6 months | Dates before | Pass | 127, 159, 159 and 258 pages; 11, 71, 81 and 1,152 clicks | Every page matches by fingerprint, positions too | |
| SC14 | This month, Last 6 months | None | Pass | 195 countries, 240 clicks, 278,727 impressions; 234, 3,901 and 2,603,633 | Every country's clicks and impressions match by fingerprint | |
| SC13 | Last 12 months | None | Pass | Boxes 5,640 clicks and 4,431,618 impressions; squares add up to 100 each; "That's 2,899 clicks" | Pages tab: 2,899 clicks | |
| SC22 | Last 12 months | None | Pass | 27 of 156 pages, 1,572,138 impressions, 224 clicks against 1,118 usual; /cro-agency/ 126,061, 17.5, 13 | The 296 UK page rows matched above fold into 156 pages; the 8 rows checked match | |
| SC24 | Today | None | Fault 8, fixed | "For custom dates, Google is asked for each search and page when you choose them." | `periodOf` and `readList` | |

## Tests run

- `src/app/(dashboard)/app/search-console` (22 files with `convex/searchConsole.test.ts` and translation parity):
  177 pass.
- The other screens that write a position (Bing Webmaster, Clarity, Google Analytics, Insights): 335 pass.
- Every drift test (49 files): 210 pass.
- `npm run typecheck`, lint on the changed files and `npm run check:guards`: clean.

## The fresh reader

A helper that didn't write the new Connection line read it against the code and signed it off with no faults
(`node scripts/words-read.mjs sign 51e85e7d33`, reading age 6.8). What it found on the way:

- Custom dates' boxes read the kept day totals and ask Google nothing. Only their lists are asked. The sheet said
  the boxes were asked too, and now says what the code does.
- Volatility and New and lost never ask Google, custom dates included. New and lost shows Last 3 months' list then.
- A keyword's and a page's own screens ask Google on every period, not only custom dates. The line doesn't say
  "only", so it stands.
