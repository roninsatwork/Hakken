# Search Console on morehandles.co.uk, every period: results, 17 December 2026

- **Run by:** Claude (Opus 5.5), which didn't build these screens. On Anthony's "Can you turn on more handle and audit
  that", then "Search console". The second website after ronins.co.uk
  ([2026-12-16-search-console-ronins.md](2026-12-16-search-console-ronins.md),
  [2026-12-16-search-console-ronins-periods.md](2026-12-16-search-console-ronins-periods.md)). Anthony's view:
  Ronins is a small website, More Handles a large one and kordatackle.com in the middle.
- **Code:** commit 06cc4f0f, plus the Ronins runs' fixes and the one fix below. None of it is committed.
- **Websites:** morehandles.co.uk only (Period House Group)
- **Newest day held:** Search Console 15 Dec 2026
- **Dates:** every period the Dates menu offers, each against the dates before, on 17 Dec 2026: This week 14 to 15
  Dec, Last week 7 to 13 Dec, Last 2 weeks 2 to 15 Dec, This month 1 to 15 Dec, Last month November, Last 3 months 16
  Sep to 15 Dec, Last 6 months 16 Jun to 15 Dec, Last 12 months 16 Dec 2025 to 15 Dec 2026. Web results, United
  Kingdom, unless a row says otherwise.
- **The source:** Search Console's own Performance report for `sc-domain:morehandles.co.uk`, read in Anthony's Chrome,
  with the same dates, country and filters as the screen. Google holds figures for this website only from 23 Apr 2026.
- **How rows were compared:** as on Ronins. Figure by figure for short lists, and a fingerprint of every row's name,
  clicks, impressions and position for long ones. Google's table holds 1,000 rows at most, so a long list is set against
  every clicked row and every row over a number of impressions. Two reading slips were taken out before comparing:
  Google's page cells hold the words of their hover buttons ("Copy URL to clipboard"), and Google writes one address
  with a comma where Hakken keeps `%2C` (see "Seen, not faults").
- **Not run, and why:**
  - A keyword's and a page's own screens (SC6, SC7, SC9, SC10), Tracked keywords and Tracked pages (SC2, SC3),
    Keyword cannibalisation (SC23), custom dates and the Device filter: they ask Google when opened.
  - Pages (SC8) and Countries and devices (SC14) screens: they ask Google once for each ticked row when opened. Their
    lists were read through the same reads the screens use (`searchConsoleListPage`, `searchConsoleSplitList`), run
    with `npx convex run` as Anthony, and set against Google's report.
  - Indexing (SC11, SC12): index checks for More Handles only began this morning, when Search Console was switched on.
    Corrected later the same day: they began again. They ran every day from 18 Nov to 10 Dec, so every page known
    already has Google's answer (below).
  - Google updates (SC18), Rich results (SC20) and Connection (SC24): not opened.
    SC6, SC7, SC9, SC10, SC3, SC18, SC20 and SC23 were checked later the same day (below).

## What this run changed and asked Google

- **Search Console switched on for Period House Group**, in Admin → Companies → Period House Group → Features, at
  about 07:29 on 17 Dec. Anthony's account had switched it off with seven other sections on 11 Dec at 08:34. The
  other seven stay off.
- **606 asks** for More Handles' catch-up, started by hand (`searchConsoleFirstCollection:collectOneNow`) at 07:29:50.
  It ran 13 steps and saved 1,900,174 rows by 07:47:42, with nothing refused. The periods were rebuilt by 08:00:29. It
  filled 10 to 15 Dec, the full lists from 17 Sep and the lists fetched before Google had finished their days. Lines
  now start on 17 Sep, and nothing more is due (`searchConsoleListsAt:listsDueDays` returns none).
- **Index checks started again for More Handles** with it (they had run from 18 Nov to 10 Dec): up to 1,600 of its pages a day asked of Google's URL inspection,
  inside Google's 2,000 a day for the website. That's what the nightly run does for any website with index checks on.
- **Anthony's Chrome workspace** was set to Period House Group ("Impersonate Workspace") to read its screens, and set
  back to Ronins at the end.
- **No screen asks.** Every Hakken figure was read from what Hakken saved. Reading Google's own report in Chrome uses
  none of Hakken's allowance.
- **From tonight**, the nightly run takes in More Handles again: about 20 asks a night, and about 6 more for the day
  that settles.

## Faults

Worst first.

1. **Fixed and retested. Brand's "Out of every 100 clicks" box moved a tenth less than it should.** SC19.3, Last 3
   months against the 3 months before. The box took one rounded share from the other: 3.3 less 2.7 said "▲ 0.6 more".
   The shares are 632 of 19,040 clicks (3.32) and 637 of 23,903 (2.66), which is 0.65 more, so 0.7. The change is now
   worked out from the shares as they are (`brandShareMove` in `BrandParts.tsx`), as the click-through rate box
   already does, held by `BrandParts.test.ts`. Chrome now shows "▲ 0.7 more than the 3 months before". The eye was
   already right: it works from the clicks.
2. **Fixed later the same day (below). New and lost kept keywords Google dropped.** SC16, Last 3 months. The same fault as
   Ronins' fault 5. 8 of 48,580 rows have no impressions. Search Console has none for them in 12 months, in any country:
   - "knop door": new on 1 Dec, then lost on 15 Dec.
   - "window fittings uk" and "modern kitchen cupboard door handles": new on 9 Dec.
   - "athena hardware", "coin release lock", "cup handle for kitchen" and "what are handles made of": lost between 8
     and 10 Dec.
   - The choice is Ronins' A, B or C, and covers both websites.
3. **Fixed later the same day (below). Last 6 months said the days before "aren't held yet", and they never will be.**
   SC4.1 to SC4.3, and every box that uses `DaysBeforeChange`. The 6 months before (16 Dec 2025 to 15 Jun 2026) begin
   before 23 Apr 2026, the first day Google holds for this website, so there is nothing to compare. "Yet" says Hakken
   will fetch them. The line picks between "not held yet" and "Google keeps 16 months" by the 16-month limit alone
   (`SearchConsoleFigures.tsx`, `status.historyFrom`), and never by the first day Google holds for the website, which
   the notice above the boxes already knows (`searchConsoleFirstDayHeld`). The fix is new words, so it waits for
   Anthony: say the day, as the notice does, such as "Google only holds this website's figures from 23 Apr 2026".

## Anthony's answers and the fixes, later on 17 December 2026

He answered the open points: "1 Agree / 2 - agree / 3) this is not us but incldue it / 4) Use Ipressression or
shorten to IMP for busy tables / 5) yes agree". Each was fixed the same day and checked in Chrome, on More Handles and
Ronins.

- **Fault 2, New and lost: fixed (Ronins' "A").** A day's keywords and pages are noted only once Google has finished
  the day (`listsSettled` in `searchConsoleRunDays.ts`), in the nightly run, the one-off refetch and the rebuild. Lost is
  judged from the newest finished day (`newestFinishedDay`). A one-off tidy set every website's register by its finished
  days (`searchConsoleRegisterSettle.ts:settleEverywhere`, no Google asks): 878 keywords and 139 pages taken out on More
  Handles, 338 keywords on Ronins, 277 and 9 on kordatackle.com, 388 and 2 on nec. Most were shown only on 13 to 15
  Dec, still settling, and come back as each day is finished. The rest were ghosts: 10 on More Handles ("knop door"
  and "athena hardware" among them), 1 on Ronins, 2 on Korda, 8 on nec. The two old test websites with no finished days
  were left alone. More Handles' and Ronins' New and lost now hold no keyword with no impressions.
- **Fault 3, Last 6 months: fixed.** The boxes say "Google only holds figures from 23 Apr 2026. There's nothing to
  compare with the 6 months before", once a website's 16 months are in. Where the notice over the page names that day
  already, they say "Nothing to compare with" the dates before, so it isn't said four times (`partHeldSaid`).
- **Ronins' Position bands note: fixed.** The note, and 21 and below unticked, show only when the dates begin over a
  week before the lines: Last 6 and 12 months. Last 3 months shows every band.
- **ronins.ai: no change.** It isn't his company, and he chose to keep counting it as brand.
- **Table headings: Impressions.** Every Search Console table says "Impressions", never "Shown". "IMP" was allowed for
  a busy table, and none is: at 1,349 wide every heading fits on one line, the name keeping 176 pixels or more. Position
  bands' "Up or down" wrapped, but because it lacked the one-line rule the shared column has, which it now has.
- **And, asked during the work: Search Console opens on This month** on every screen, once Google has sent a day of it
  (`openingThisMonth`). On a month's first two or three days it opens on Last month, as This month would be empty.

## Seen, not faults

- **Day totals match Google's on every day held.** All 237 days, 23 Apr to 15 Dec 2026: 57,410 clicks and 7,012,525
  impressions, day by day.
- **One address is kept as Google's data sends it.** An all-products filter page is saved with `%2C` where Google's
  report shows a comma. It's one page, and its figures match once the two are read alike.
- **Click rate by position's mobile and desktop rates** are Hakken's own workings from the device lists, as on Ronins.
  Search Console has no report to set them against. Its overall rates add up from its own table.

## Every part

| Id | Website | Dates | Compare with | Result | On screen | From the source | Step that broke |
|---|---|---|---|---|---|---|---|
| SC1.3 | morehandles.co.uk | Last month | None | Pass | 5,984 clicks, 914,379 impressions, 0.7%, 13.7; updated 17/12/2026 07:47:42 | Search Console, November, United Kingdom: 5.98k, 914k, 0.7%, 13.7 | |
| SC4.1–4.4 | morehandles.co.uk | This week | Same days last week | Pass | 357 ▼4.3%, 66,038 ▲1.2%, 0.5% no change, 13.8 ▼0.1 worse | The day totals, which match Search Console's: 373 and 65,267 on 7 to 8 Dec | |
| SC4.1–4.4 | morehandles.co.uk | Last week | The week before | Pass | 1,109 ▼7.0%, 217,817 ▼1.4%, 0.5% no change, 14.2 ▲0.4 better | Day totals: 1,193 and 221,014 on 30 Nov to 6 Dec | |
| SC4.1–4.4 | morehandles.co.uk | Last 2 weeks | The 2 weeks before | Pass | 2,276 ▼13.3%, 434,735 ▼2.6%, 0.5% ▼0.1, 14.2 ▼0.4 worse | Day totals: 2,624 and 446,226 on 18 Nov to 1 Dec | |
| SC4.1–4.4 | morehandles.co.uk | This month | Same days last month | Pass | 2,458 ▼20.5%, 470,916 ▲9.3%, 0.5% ▼0.2, 14.3 ▼0.4 worse | Day totals: 3,090 and 431,029 on 1 to 15 Nov | |
| SC4.1–4.4 | morehandles.co.uk | Last month | October | Pass | 5,984 ▼16.0%, 914,379 ▲8.5%, 0.7% ▼0.2, 13.7, 1.6 places worse | Search Console, November: 5.98k, 914k, 0.7%, 13.7. October from the day totals: 7,124 and 842,984 | |
| SC4.1–4.4 | morehandles.co.uk | Last 3 months | The 3 months before | Pass | 19,040 ▼20.3%, 2,592,976 ▼4.9%, 0.7% ▼0.1, 12.9 ▼0.3 worse | Search Console: 19k, 2.59m, 0.7%, 12.9. Before from the day totals: 23,903 and 2,727,434 | |
| SC4.1–4.4 | morehandles.co.uk | Last 6 months | The 6 months before | Fault | 42,943, 5,320,410, 0.8%, 12.8; "The days before aren't held yet" | Day totals: 42,943, 5,320,410, position 12.75. Google has nothing before 23 Apr 2026 | Words: fault 3 |
| SC4.1–4.4 | morehandles.co.uk | Last 12 months | None | Pass | 57,410, 7,012,525, 0.8%, 12.9; "Google keeps 16 months" | Search Console: 57.4k, 7.01m, 0.8%, 12.9 | |
| SC4.6 | morehandles.co.uk | Last month, Last 12 months | None | Pass | 4 / 24 / 72 and 3 / 25 / 72 in 100 | 1,641 named clicks of 5,984 in November, brand from SC19 | |
| SC4.9 | morehandles.co.uk | Last month | None | Pass | "300 keywords… 147 had no clicks", middle keyword 329 | The keyword list: the 150th and 151st by impressions are 333 and 329 | |
| SC5.7 | morehandles.co.uk | This week | None | Pass | 56 clicked rows, 73 clicks; 611 rows with 12 or more impressions | Search Console's Queries table: the same fingerprints, positions included | |
| SC5.7 | morehandles.co.uk | Last week | None | Pass | 213 clicked rows, 269 clicks; 663 rows of 40 or more | Search Console: the same fingerprints | |
| SC5.7 | morehandles.co.uk | Last 2 weeks | None | Pass | 407 clicked rows, 578 clicks; 846 rows of 75 or more | Search Console: the same fingerprints | |
| SC5.7 | morehandles.co.uk | This month | None | Pass | 435 clicked rows, 630 clicks; 887 rows of 80 or more | Search Console: the same fingerprints | |
| SC5.7 | morehandles.co.uk | Last month | None | Pass | 909 clicked rows, 1,641 clicks; 975 rows of 300 or more | Search Console: the same fingerprints | |
| SC5.7 | morehandles.co.uk | Last 3, 6 and 12 months | None | Pass | 663 rows over 1 click, 850 over 2, 777 over 3 | Search Console's 1,000 rows, all clicked: the same fingerprints | |
| SC5.1–5.5 | morehandles.co.uk | Last 3 months | The 3 months before | Pass | As SC4 on the same dates; 5,157 named clicks, 13,883 hidden | The keyword list's total, and 19,040 less it | |
| SC8.6 | morehandles.co.uk | This week to Last 3 months | None | Pass | UK pages: 44, 128, 195, 206, 369 and 768 rows, every row | Search Console's Pages table with the Country filter: the same fingerprints | |
| SC8.6 | morehandles.co.uk | Last 6 and 12 months | None | Pass | 485 pages over 1 click (11,258 clicks), 535 (15,577) | Search Console: the same fingerprints | |
| SC13.1–13.6 | morehandles.co.uk | Last 3 months | The 3 months before | Pass | Boxes as SC4; impressions 19, 15, 12, 10, 9, 8 and 27 in 100, clicks 24, 13, 17, 6, 7, 8 and 25 | Boxes from Search Console; each row of squares adds up to 100 | |
| SC14.6 | morehandles.co.uk | Last month | None | Pass | UK 5,984 / 914,379 / 13.7, USA 368 / 53,374 / 8.7, Ireland 247 / 19,116 / 14.3, Australia 96 / 14,281 / 9.4; 7,430 and 1,094,025 in all | Search Console's Countries table: the same, and 7.43k and 1.09m | |
| SC14.6 | morehandles.co.uk | Last 3 months | None | Pass | UK 19,040, USA 1,035 / 8.4, Ireland 750 / 13.3, Australia 299 / 9.1, India 223, Canada 213; 23,372 and 3,146,204 in all | Search Console: the same, and 23.4k and 3.15m | |
| SC15.1–15.4 | morehandles.co.uk | Last 3 months | The 3 months before | Pass | Top 3 5,145 ▲7%, 4–10 15,057 ▲4%, 11–20 14,889 ▼4%, 21 and below 17,074 ▼27%; 52,165 in all | The keyword list: 4,796, 14,416, 15,511 and 23,434 before | Note: Ronins' "five things" |
| SC16.1, 16.2, 16.6 | morehandles.co.uk | Last 3 months | None | Fault | 19,384 new, 29,196 lost; 8 rows with no impressions | Search Console: none of the 8 shown on any day in 12 months | Fault 2 |
| SC17.4 | morehandles.co.uk | Last 3 months | The week before | Pass | 1,093 clicks in the 7 days to 15 Dec, ▼8% | Day totals: 1,093 against 1,183 | |
| SC19.1–19.2 | morehandles.co.uk | Last 3 months | The 3 months before | Pass | Brand 632 ▼1%, other 4,525 ▼25% | Search Console, Query contains "more handles": 591 clicks, 4.2k impressions; contains "morehandles": 41 and 446. 632 and 4,646 together | |
| SC19.3 | morehandles.co.uk | Last 3 months | The 3 months before | Fault, fixed | 3.3 in 100, "▲ 0.6 more" | 632 of 19,040 against 637 of 23,903: 0.65 more | Worked out: rounded shares taken from each other (fault 1). Now "▲ 0.7" |
| SC19.4 | morehandles.co.uk | Last 3 months | None | Pass | 13,883 hidden, 73 in every 100 | 19,040 less 632 less 4,525 | |
| SC21.1–21.3 | morehandles.co.uk | Last 3 months | The 3 months before | Pass | 1 to 3: 2.95 in 100; 4 to 10: 0.42; 11 to 20: 0.16 | Its own table: 1,414 clicks of 47,892 impressions, 2,570 of 607,369 and 1,001 of 616,041 | |
| SC22.1–22.4, 22.6 | morehandles.co.uk | Last 3 months | None | Pass | 368 of 10,671 pages, 783,010 impressions, 1,267 clicks against 2,773 usual | Five rows set against the UK page list, which matches Search Console: /blog/guide-to-bathroom-door-lock-types/ 38,164, 7.1, 33; /hinges/window-hinges.html 6,306, 17.3, 8 | |

## To check on the next run

- The nightly run on 18 Dec takes in More Handles again. Its lists for 13 to 15 Dec settle over the next three nights.
- Index checks: SC11 and SC12 were checked later the same day (below). SC12's redirect line was fixed that day.
- kordatackle.com, the middle-sized website, hasn't been checked against Google yet. Anthony left it out of this run.

## The rest of More Handles' screens, and Ronins' run, later on 17 December 2026

Anthony's answers that afternoon: "1) run tbis thorgh ronins please", "2) do it on ronis now the others can weait",
"4) check this in more handles", "5) lets leave it ths opff for this this run" (Korda Tackle) and "6) thats ok leave it
off" (the eye).

### Ronins' run, now

- **22 asks** at 09:44:26, started by hand for Ronins only (`searchConsoleFirstCollection:collectOneNow`). It took 35
  seconds and saved 17,403 rows for 12 to 16 Dec. Google had 16 Dec by then. The other websites wait for the nightly
  run.
- **What it could fill.** Only 13 Dec had finished settling (08:00 on 17 Dec), so only 13 Dec's searches went into New
  and lost. 14 Dec settles at 08:00 on 18 Dec and 15 Dec at 08:00 on 19 Dec. Each night's run takes them in.
- **Three keywords still ended on 15 Dec** in New and lost: "ai assessment consulting", "ai implementation consultant
  uk" and "appplication development web". Each was first shown in July. The tidy (`searchConsoleRegisterSettle`, now
  naming what it moves) set their last day back to 13 Dec. Every path that notes New and lost waits for a finished day
  (the nightly run, the page refetch and the rebuild), so a run before that was in place most likely wrote them. The
  tidy's dry run reports nothing to drop or move. Run it again after the 18 Dec run to be sure.
- **New and lost after it**: 8,434 new keywords and 6,970 lost on Last 3 months, and none of the 300 with the fewest
  impressions has none.

### More Handles' screens that ask Google when opened

Your workspace was set to Period House Group to read them, and back to Ronins Agency at the end. 9 Hakken asks in all:
2 each for the keyword screen, its countries, the page screen and its countries, and 1 for the cannibalisation
chart. Tracked pages, Rich results and Google updates read what's kept. United Kingdom, November 2026 against October,
unless named.

| Id | Website | Dates | Compare with | Result | Hakken shows | Google shows | Notes |
|---|---|---|---|---|---|---|---|
| SC6.1–6.4 | morehandles.co.uk | Last month | October | Pass | "door handles": 28 clicks, 15,550 impressions, 0.2%, 13.6. 40.4% fewer clicks, 0.5 places worse | 28, 15.6k, 0.2%, 13.6. October 47, 14.2k, 0.3%, 13.1 | |
| SC6.7 | morehandles.co.uk | Last month | October | Pass | 8 pages: /door-handles.html 28, 15,345, 13.4; /handles/wooden-door-handles.html 156; / 130 | The same 8 pages, figure for figure | |
| SC7.1 | morehandles.co.uk | Last month | None | Pass | 63 countries: United Kingdom 28, 15,550; Canada 33; Australia 10 | 63 countries, the same rows | Rows with 0 clicks run A to Z here, by impressions in Google |
| SC7.2 | morehandles.co.uk | Last month | None | Pass | Mobile 16, 12,226; Desktop 8, 2,941; Tablet 4, 383 | The same | |
| SC9.1–9.4 | morehandles.co.uk | Last month | October | Pass | /door-handles.html: 57 clicks, 31,337 impressions, 0.2%, 17.0. 8.1% fewer clicks, 1.5 places worse | 57, 31.3k, 0.2%, 17. October 62, 24.3k, 0.3%, 15.5 | |
| SC9.7 | morehandles.co.uk | Last month | October | Pass | 828 keywords, 15 with a click. door handles 28; more handles 10; door handle 5 | 828 keywords, the same rows | Ties on clicks run A to Z here |
| SC10.1–10.2 | morehandles.co.uk | Last month | None | Pass | 88 countries: United Kingdom 57, 31,337; France 4, 22; Ireland 3, 79. Mobile 36, 19,717; Desktop 17, 11,129; Tablet 4, 491 | 88 countries, the same rows and devices | |
| SC23.1–23.4 | morehandles.co.uk | Last month | None | Pass | 7,914 keywords, 3,430 pages of 6,629, 261,615 impressions, 523 clicks | Rule checked on two keywords below | |
| SC23.6 | morehandles.co.uk | Last month | None | Pass | "handles": 3 pages, 3,738 impressions, 6 clicks, 12.3. "tubular latch": 2 pages, 2,032, 8, 5.4 | "handles": 3.74k, 6, 12.3; without / and /home, 3 pages pass 1 in 10. "tubular latch": 2.03k, 8, 5.4; 2 pages pass | |
| SC20.1–20.3 | morehandles.co.uk | Last month | October | Pass | 3,153 clicks from rich results, 53 in every 100; Product snippet 2,949, 545,888, 19.0; Merchant listings 204, 2,766, 3.3; Review snippet 0, 3 | Search appearance: the same three rows. All clicks 5.98k, so 3,153 is 53 in 100 | |
| SC18.3 | morehandles.co.uk | Last 3 months | None | Pass | November 2026 core update: 3,004 → 2,477 clicks, 13.7 → 14.3. December 2026 spam update: 2,506 before | 27 Oct to 9 Nov: 3k, 13.7. 25 Nov to 8 Dec: 2.48k, 14.3. 24 Nov to 7 Dec: 2.51k, 14.3 | |
| SC3.1–3.4 | morehandles.co.uk | Last month | October | Pass | /door-handles/black-door-handles.html: 0 clicks, 1,420 impressions, 36.8. 168% more impressions, 5.3 places worse | 0, 1.42k, 36.8. October 1, 530, 31.5 | It opened with no row ticked, as none had a click |
| SC2 | morehandles.co.uk | | | Not run | | | No keyword is tracked |

### Index checks

- **They ran before today.** More Handles' checks ran every Pacific day from 18 Nov to 10 Dec, 1,600 pages a day,
  then stopped while Search Console was off. They began again on 17 Dec (422 pages by 08:00).
- **Every page known has an answer.** On the newest day 11,988 pages are indexed and 2,623 have a reason, out of
  14,528 known. The biggest reasons: "URL is unknown to Google" 1,627, "Alternate page with proper canonical tag" 362,
  "Discovered - currently not indexed" 267 and "Page with redirect" 245.
- **Checked against Google later the same day**, on Anthony's "Yes, check it" (below).

### The full check

- The first full run stopped on 3 of 11,605 tests, all from the uncommitted work of 16 and 17 Dec: four code notes named
  the website's address, `searchConsoleListsAt.ts` read every connection round a hold, and it had one plain error.
  The notes now say Ronins, the read goes through `searchConsoleSync.connectionsWithFigures`, and the error is an
  `appError`. The three tests pass.
- The second full run passed every step a push runs, in 9m 47s: 11,604 tests, coverage and the 19 browser smoke tests.

## Indexing against Google, later on 17 December 2026

On Anthony's "Yes, check it". Your workspace was set to Period House Group and back to Ronins Agency at the end. Hakken
asked Google nothing: Indexing reads the saved checks, and November was built. URL Inspection was used 3 times in Search
Console's own website, out of Google's 2,000 a day for the website.

| Id | Website | Dates | Compare with | Result | Hakken shows | Google shows | Notes |
|---|---|---|---|---|---|---|---|
| SC11.1, 11.2, 11.5 | morehandles.co.uk | Last month | None | Pass | 2,623 not indexed, 11,988 indexed, all 14,611 checked | Indexing → Pages: 1.33m not indexed and 202k indexed, updated 14 Dec | Google counts every address it knows, 1.1m of them filter pages with a noindex tag. Hakken counts the 14,611 on its own list, so lower, as planned. Recompute holds: 2,623 + 11,988 = 14,611, and the 10 reasons add to 2,623 |
| SC11.7 | morehandles.co.uk | Last month | None | Pass | 10 reasons: URL is unknown to Google 1,627; Alternate page with proper canonical tag 362; Discovered 267; Page with redirect 245; Not found (404) 71; Crawled 36; noindex 9; Duplicate, Google chose 4; Duplicate without user-selected canonical 1; Redirect error 1 | Every reason is in Google's report with more pages, except "URL is unknown to Google", which only URL Inspection gives | Google's report says "Alternative page", URL Inspection "Alternate page": Hakken shows Google's words as given |
| SC11.4 | morehandles.co.uk | Last month | None | Pass | 24 clicks on pages not indexed, about 1 in 70 of 1,662 | Pages tab, UK: /ztlka-double-sprung-tubular-latch-architectural-quality.html 5 clicks; /standard-key-hole-draught-excluder-seal-92158.html 4 clicks, 164 impressions | The whole is the clicks Google ties to a page with the UK filter (1,662), not the chart's 5.98k: Google's own Pages table adds up the same way |
| SC12.1 | morehandles.co.uk | Last month | None | Pass | Page with redirect: 245 pages, 241 with another page Google shows | | |
| SC12 rows | morehandles.co.uk | today | None | Pass on reason and main page | /ztlka-double-sprung-tubular-latch-architectural-quality.html crawled 6 Dec; /eurospec-centre-door-knob-grade-316-satin-stainless-steel.html 27 Nov; /dartington-swinford-handmade-oak-cabinet-handle.html 10 Dec | URL Inspection: Page with redirect for all three. Last crawl 15 Dec, 12 Dec and 10 Dec | Hakken asked about them on 8 Dec, 5 Dec and 11 Dec, and Google has crawled the first two since. Each page is asked again about every 9 days on More Handles, and the checks were off from 11 to 16 Dec |
| SC12 row | morehandles.co.uk | Last month | None | Pass | /ztlka-double-sprung-tubular-latch-architectural-quality.html: 5 clicks, 535 impressions | 532, and three copies of the address with a "?" part, 1 impression each | Hakken counts them as one page |
| SC12 box | morehandles.co.uk | Last month | None | Fault, fixed the same day | "Go to a page in Google 222. The other 23 go to pages not checked yet." | From the saved checks: 4 of the 23 have no other page Google picked. 19 go to addresses never checked: 6 on other websites (supplier PDFs on carlislebrass.com, howdens.com, gjohns.co.uk and others), 10 attachment links and 3 product pages not on Hakken's list | "Not checked yet" isn't true: none will be checked. SC11 says all are checked. Fixed on Anthony's "A" (below) |

### Fault left for Anthony, then fixed

1. **SC12's redirect line.** `inGoogleRest` counts every page of the reason not going to an indexed page
   (`indexingFigures.ts:reasonBoxes`, rest = pages − toIndexed) and calls them all "not checked yet". On More Handles
   none are: 4 have no other page and 19 go to addresses outside the website's page list.

   **Fixed, 17 December 2026, on Anthony's "A"** (the line says where the pages really go). The reason's read now works
   out where each page Google picked another for goes (`mainStateOf`, `searchConsoleIndexing.ts`): a page in Google, a
   checked page not indexed either, a page on the website's list not checked yet, an address on the website that isn't
   on its list, or another website. The box counts only the pages Google picked another for, and the line names each
   kind (`elsewhereLine`, `IndexingParts.tsx`). A fresh reader signed off the new lines after two fixes.

   Checked in Chrome on More Handles, Last month: "Go to a page in Google 222. The other 19 go to pages not checked yet
   or to addresses outside your website's pages." The read gives 222 in Google, 3 on the website's list not checked yet
   (two attachment links and /kirkpatrick-casement-stay-1600.html), 10 addresses on the website that aren't on its list,
   6 on other websites and 4 with no other page: 241 picked, as the box beside it says.

