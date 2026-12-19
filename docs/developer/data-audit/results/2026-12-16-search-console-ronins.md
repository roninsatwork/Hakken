# Search Console on ronins.co.uk: results, 16 December 2026

- **Run by:** Claude (Opus 5.5), which didn't build these screens
- **Code:** commit 06cc4f0f, plus work not yet committed: yes (the two fixes below)
- **Websites:** ronins.co.uk only
- **Newest day held:** Search Console 15 Dec 2026 (still filling in on the day of the run)
- **Dates and country:** Last month (November 2026) against October, web results, United Kingdom, unless a row says
  otherwise. The day totals were checked over every day held, 16 Aug 2025 to 15 Dec 2026.
- **The source:** Search Console's own Performance report for `https://www.ronins.co.uk/`, read in Anthony's Chrome,
  with the same dates, country and filters as the screen.
- **Not run, and why:**
  - SC11 and SC12 (Indexing): index checks are off for ronins.co.uk, so there is nothing to compare.
  - Last week, Last 3 months and Last 12 months for the lists: left for the next run.
  - The mobile and desktop click rates on SC21, and the score and "moved 5 places" count on SC17: Hakken works these
    out itself, and Search Console has no report to set them against.
  - morehandles.co.uk: not covered by this run.

## What this run asked Google, with Anthony's yes

- **404 asks** to fetch ronins.co.uk's lists again for 16 Oct to 15 Dec, after the fix for fault 1. None were refused.
- **About 12 asks** from opening a keyword's and a page's own screens and their countries, which ask Google live.
- **About 3 asks** from opening Tracked pages, whose chart asks Google on opening. That was before Anthony's yes: my
  mistake. It confirms code-reading fault 9.
- **Tonight's run at 04:00** will fetch again the early days of the other websites, about 2,766 asks over 8 websites.
  It's the fix for fault 1 at work, and Anthony was told.

## Faults

Worst first.

1. **Fixed and retested. Lists saved before Google finished them were never fetched again.** SC5, SC14 and every
   screen built from the keyword, page, pair, country or device lists. Google adds to a day's lists for two or three
   days after it ends. The nightly run fetched each list once, and fetched it again only when the day's totals moved.
   The totals settle first, so 13 of the 90 days kept held about 80% of their keywords' impressions.
   - **Before:** of the 259 November keywords checked, 147 were short of impressions, 2.9% short in all. "ai
     consultant" had 549 impressions, where Search Console says 616. Every keyword's clicks were right. Countries
     were a little off: India 4,932 impressions against 4,931, the United States 22,987 against 22,986, South
     Africa 4 clicks against 5.
   - **The fix:** each day now notes when its lists were fetched (`listsAt` on `searchConsoleDays`). A day's lists
     are fetched once more three days after the day ends, then never again (`LISTS_SETTLE_DAYS`,
     `listsDue` and `listsDueFrom` in `convex/searchConsoleRunDays.ts`). `convex/searchConsoleListsAt.ts` noted the
     days already held, 436 days over 11 websites and countries, so the nightly run knows which to fetch again.
   - **After:** all 263 keywords checked match Google: clicks, impressions and position. November now has 10,292
     keywords, where it had 9,862. Countries add up to 500 clicks and 375,826 impressions, as in Search Console, and
     India (28 / 4,931), the United States (27 / 22,986) and South Africa (5 clicks) match.
2. **Fixed the same day, with Anthony's yes. The Connection screen said the lists go back further than they do.**
   SC24 said "Each search and page goes back to 8 Jul 2026". That is `oldestDay`, and it never moves. ronins.co.uk's
   lines begin on 17 Sep 2026, as `dayLineOf` says. This confirms the sheet's unconfirmed note. The screen now reads
   `dayLineOf` through its own small read (`searchConsoleLinesFrom` in `convex/searchConsoleConnect.ts`), so the
   other screens' status read doesn't wait on it. A fresh reader found "goes back to" untrue with the new day: Last 3,
   6 and 12 months keep their own lists of every search and page. So the line now says "Each search and page is kept
   day by day back to 17 Sept 2026", read and signed off by a second reader.
3. **Fixed and retested. Performance's click-through rate box said "▼ 0.0 points".** SC4. November's rate is 0.095%
   and October's 0.122%, both shown as 0.1%, and the move under them read "▼ 0.0 points". A move under 0.05 points
   now reads "No change" (`CTR_STILL` in `SearchConsoleFigures.tsx`). A move of 0.12 points still reads
   "▲ 0.1 points".
4. **Fixed the same day, with Anthony's yes. The boxes on three screens left the month unnamed.** SC4, SC6 and SC9
   said "on the month before" (`common.periods.versus.lastMonth`). Tracked pages and Classifications say "than
   October". The shared boxes (`SearchConsoleFigures.tsx`) now use the same words as those two screens
   (`searchConsole.services.boxes`). In Chrome, Performance and Keywords now say "▼ 13.2% fewer than October",
   "▲ 11.5% more than October", "No change since October" and "▼ 1.9 places worse than October". On Last 3 months
   they say "than the 3 months before". The six lines no screen read any more came out of `messages/en.json` and
   `messages/it.json`. A keyword's and a page's screens use the same part. They weren't opened again, as they ask
   Google live.

## To check on the next run

- **Position bands' note may not be true.** SC15 says "21 and below is off at first. Older weeks are missing some of
  its keywords." on every period, November's day chart included. Every November day has its lines, so nothing may be
  missing there. Read where the note comes from before changing it.
- **Volatility's boxes show the newest day whatever the dates.** SC17 on Last month shows "Latest day, 15 Dec" and
  the last 7 days to 15 Dec. They are labelled, so it may be meant, but it is not the dates chosen.
- **Brand counts any search with "ronins" in it.** In October that took in "how much money has ronins.ai raised" and
  "does ronins.ai have a blog", which may be another company. They had one impression each and no clicks.
- **Connection's next line may not be true for every period.** "For older dates, Google is asked when you choose
  them." Dates chosen by hand are asked of Google live, but Last 3, 6 and 12 months read lists already kept. A fresh
  reader raised it; the line wasn't changed.
- **Tracked pages' row for /ai-services/ai-strategy/** has no impressions but band "1-3" in its data. Whether a
  screen shows it was not checked.

## Every part

| Id | Dates | Compare with | Result | On screen | From the source | Step that broke |
|---|---|---|---|---|---|---|
| SC1 | Every day held | None | Pass | 487 days of totals | The same 487 days in the Performance report. 15 Dec still filling in: 16,199 impressions against 16,204 | |
| SC2 | Last month | October | Pass | "ai agency" 25 clicks, 1,341 impressions, position 2.9; October 31, 1,367, 2.4 | The same in the Performance report, filtered to the keyword | |
| SC3 | Last month | October | Pass | /ai-agency/ 60, 17,398, 20.7; /ai-consultancy/ 8, 29,738, 22.0; /ai-software-development-company/ 1, 3,624, 14.8; boxes 69 clicks (−10%) and 50,767 impressions (+22%) | The same in the Performance report, filtered to each page | |
| SC4 | Last month | October | Pass after fix 3 | 296 clicks, 311,268 impressions, position 22.5; October 341, 279,239, 20.66 | The same in the Performance report | Shown: "▼ 0.0 points" (fixed) |
| SC4 | Every day held | None | Pass | 487 days | The same 487 days | |
| SC5 | Last month | October | Pass after fix 1 | 263 keywords checked; 175 clicks from named keywords | The same 263 in the Queries tab; 175 clicks in its first 1,000 rows | Saved: lists fetched before Google finished them (fixed) |
| SC6 | Last month | October | Pass | "ai agency": 25 clicks (−19.4%), 1,341 impressions (−1.9%), /ai-agency/ 25 clicks ▼6 | The same in the Performance report | |
| SC7 | Last month | None | Pass | "ai agency": 35 countries, United Kingdom 96.2%; Desktop 21 / 986, Mobile 4 / 348, Tablet 0 / 7 | The same in the Countries and Devices tabs | |
| SC8 | Last month | October | Pass | 183 pages, 175 clicks, 312,588 impressions; October 197, 173, 283,340 | The same in the Pages tab | |
| SC9 | Last month | October | Pass | /ai-agency/: 60 clicks, 17,398 impressions, 0.3%, 20.7; 535 keywords, 16 with clicks | The same, filtered to the page | |
| SC10 | Last month | None | Pass | /ai-agency/: 84 countries, United Kingdom 80.0%; devices 51 / 13,444, 9 / 3,556, 0 / 398 | The same in the Countries and Devices tabs | |
| SC11 | | | Not run | | | Index checks off for ronins.co.uk |
| SC12 | | | Not run | | | Index checks off for ronins.co.uk |
| SC13 | Last month | October | Pass | 11 groups adding up to 175 clicks and 312,588 impressions over 117 pages; October 173 and 283,340 | The Pages tab's totals. 183 rows with 66 "#" addresses folded in make 117 pages | |
| SC14 | Last month | None | Pass after fix 1 | Every country: 500 clicks, 375,826 impressions; devices and Translated results 0 / 7 | The same in the Countries, Devices and Search appearance tabs | Saved: lists fetched before Google finished them (fixed) |
| SC15 | Last month | October | Pass | Top 3 655 (+29%), 4–10 2,445 (−3%), 11–20 2,498 (−2%), 21 and below 4,694 (+7%) | Worked out from the keyword list, which matches Search Console: 508, 2,524, 2,542 and 4,377 in October | |
| SC16 | Last month | None | Pass | 2,306 new, 2,193 lost, 4,499 in the table. "a web design company" and "agentic proof of concept consultancy" new on 30 Nov; "accessible design for neurodiversity" lost on 30 Nov with 231 impressions in 12 months | Each keyword's days in the Performance report: last shown 16 Nov, 231 impressions since 16 Dec 2025 | |
| SC17 | Last 7 days to 15 Dec | The week before | Pass | 55 clicks, ▼ 18% | 55 against 67 from the day totals | |
| SC18 | Every update | 14 days before | Pass | 9 updates; each one's clicks, impressions and position before and after | The day totals added up; start and end days as on Google's status page | |
| SC19 | Last month | October | Pass | Brand 7 clicks, other 168 (▲ 1%), 2.4 in 100 clicks, hidden searches 121 (41 in 100) | Searches containing "ronins": 7 clicks, 222 impressions in November; 7 and 303 in October | |
| SC20 | Last month | None | Pass | Translated results 0 clicks, 7 impressions | The same in the Search appearance tab | |
| SC21 | Last month | October | Pass | 1 to 3: 0.82 in 100; 4 to 10: 0.08; 11 to 20: 0.04; position 1 row 377 keywords, 1,016 impressions, 4 clicks | Worked out from the keyword list, which matches Search Console: 53 / 6,457, 53 / 65,890 and 42 / 99,991 | |
| SC22 | Last month | None | Pass | 9 pages, 56,193 impressions, 9 clicks against 29 usual, out of 117 | Worked out by hand from the Pages tab | |
| SC23 | Last month | None | Pass | 902 keywords, 43,207 impressions, 14 clicks, the table adding up to the boxes. "mobile app development company london": /app-developers-london/ 66%, /mobile-app-developers/ 34% | The Pages tab filtered to the keyword: 221 and 114 impressions | |
| SC24 | Today | None | Fault 2, fixed the same day | "Each search and page goes back to 8 Jul 2026", now "is kept day by day back to 17 Sept 2026" | Lines begin 17 Sep 2026 | Worked out: read `oldestDay`, not `dayLineOf` |
| SC24 | Today | None | Pass | The property, Owner access and "figures up to 15 Dec" | The same in Search Console's settings | |

## Code-reading faults this run settled

- **Fault 9 (ticked lines ask Google on opening): confirmed.** Opening Tracked pages asked Google three times.
- **SC24's "goes back to" note: confirmed** as fault 2 above.

## Fixed while the audit ran

The noting helper for fault 1 (`convex/searchConsoleListsAt.ts`) read two tables whole, which two drift tests refuse.
Both reads now take a fixed number of records: a call's three days, and connections 500 at a time.

## Tests after the fixes

- `convex/searchConsole.test.ts`: 47 of 47 pass, three of them new for fault 1.
- Every `convex/searchConsole*` test file: 274 of 274 pass.
- Every Search Console screen test file: 121 of 121 pass, two of them new for fault 3.
- After the two word fixes: the 19 Search Console screen test files, `convex/searchConsole.test.ts` (48, one new for
  the Connection read) and the translation check pass, 174 tests. Every drift test passes, 213 tests.
- `npm run check:guards`, the type check and lint on the changed files are clean. The full check has not been run.
