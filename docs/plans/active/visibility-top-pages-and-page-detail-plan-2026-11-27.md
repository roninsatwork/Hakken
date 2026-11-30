# Visibility's Top pages, and a page's own page as Way 3

**Asked for:** 27 November 2026. Anthony showed Top pages and a page's own page (Visibility → Organic search → Top pages → one page) and said "lets do the same exercise to these two pages please on canvas first, update the wording and lets look at the ui of the page detail page ... the pages overview page is good". On the canvas he asked for Way 3's chart to be a line chart. Then he picked "Way 3" and said "remember to wire up the page to What Hakken sees too".

**Drawn on:** the canvas "Top pages and a page's own page, new look" (https://claude.ai/artifact/UdZssX7ZurBbpv5ANodejE), version 6. The boards and everything that drew them are in `docs/plans/assets/visibility-top-pages-and-page-detail/`:

- `Main.dc.html` is Top pages, and `Page3.dc.html` is the picked page. `Page1.dc.html` and `Page2.dc.html` are the ways not picked.
- `shots/` holds a picture of each board.
- `board.tsx.txt` is the React source that drew them from the app's real parts, with the build, render and data scripts beside it.
- `data.json` holds More Handles' real figures. It's a public repo, so keep that file out of commits unless Anthony says.

**Status:** built on `dev` on 27 November 2026 ("Yes, build it"), not committed. See "Built" below.

**Progress:** the Visibility cut overall, about 25%. These two pages: built, checked and their eyes pressed, waiting to be committed.

## The words

Every line copies the screens redone with Anthony, kept short (`copy-redone-lines-first`). He turned down the first version as long and clunky ("they look fucking shit"). A fresh reader signed off each line, and a fix never made a line longer.

## Top pages, top to bottom

Today's layout stays. This is binding, and a change to it is drawn and agreed again first.

1. **Header.** "Top pages", then "Every page of yours that ranks on Google. Click one to see everything about it."
2. **Ranking pages**, today's chart. Hint: "Pages that rank, and their estimated visits, from 28 May to 27 November." The dates are the dates chosen. The lines are "Ranking pages" and "Estimated visits".
3. **The table**, lean. Its search box and two tick lists sit inside the table's box. The tick lists are "Folder" ("Every folder") and "Category" ("Every category"), each with every choice ticked to start. The columns are:
   - Page
   - Category, with Classification on hover. This copies Search Console's redone Classifications.
   - Visits, with "Estimated visits a month" on hover
   - Searches, with "Searches it ranks for" on hover
   - Best, with "Best position" on hover

**Gone from today's table:**
- The share line under each Visits figure ("4.7% of traffic"). One line a row.
- The Linking websites column. It was a supplier's count of websites that can't be listed (`back-up-every-stat`). It said 4 for /cupboard-handles-knobs.html, where the links found come from 1 website.

## A page's own page (Way 3), top to bottom

This is binding.

1. **The website header** gets the dates menu (`SiteDateRange custom`). Today this page has none: add `keywords/pages/page` to `DATED_SEGMENTS` in `sitePages.ts`.
2. **The page's header.** "Back to Top pages", the page icon and the page's address. Then "A page on morehandles.co.uk." (copied from Analytics' redone page). The page's classification sits under it, with "Open the page ↗" on the right.
3. **What Hakken sees** (the eye), wired in the same build. See below.
4. **Four boxes**, each for the dates chosen:
   - **Searches it ranks for.** The count at the newest check in the dates. Under it "▲ 2 more than 5 October", "▼ … fewer than …", "No change since 5 October", "Checked once, on 5 October" or "Not checked in October".
   - **Best position.** Under it "▲ 1 place better than 5 October", "▼ … places worse than …", "No change since 5 October" or "Checked once, on …".
   - **Estimated visits a month.** Under it "On 15 November". Visits are known for the newest check only, so on other dates it shows "–" with "Only known for 15 November".
   - **Websites linking to it.** The websites whose links still point at the page, from the links found. Under it "5 links". Lost links don't count. Pressing the box opens the links (below).
5. **Its searches on page one**, a line chart. It shows how many of the page's searches each website had on page one (positions 1 to 10) at each check in the dates, all on one scale. "This page" is a solid orange line, and each tracked website is dashed in its own colour, with amber left out. A "Tracked websites" tick list sits above it, every one ticked to start, as on the keyword page. It lists only the tracked websites with a page-one place on these searches. Hint: "How many of this page's searches each website had on page one, at each check from 28 May to 27 November." Anthony asked "i think we need to make this a line chart", then "can we add a multi select drop down to this chart - for the tracked sites". On More Handles on 15 November, the page had 48, handles4u.co.uk 41, doorhandlecompany.co.uk 19 and handlestore.com 18. A tracked website's place is known only for its top 1,000 searches, so its line can only count those.
6. **Its searches**, a lean table with its search box inside its box. Under the title: "At the check on 15 November." The columns are:
   - Keyword
   - Position. The table lists the searches the page ranks for at the newest check in the dates, so every row has one.
   - Up or down, with "Position, up or down since 5 October" on hover
   - Searched, with "Estimated searches a month" on hover
   - Visits, with "Estimated visits a month" on hover. On other dates it shows "–", with "Only known for 15 November" on hover.

   Each row opens the search's own page.
7. **About this page**, full width, each a row:
   - Biggest search: kitchen cupboard door handles, then "12,100 searches a month" with Estimated on hover
   - Folder
   - Page strength: "154 out of 1,000"
   - Site audit: "Not reached yet", or what it found
   - AI answers: "None link to it yet", or how many
   - In the keyword list since: 5 October
   - Checks: "5 October and 15 November", or "None in these dates"

**Gone from today's page:**
- The two-to-a-row cards. Every card is full width.
- The "Strongest links to it" list, with its two-line rows. The links open from the fourth box instead.
- The box's supplier counts of 4 websites and 39 links.

## The data

- **Each check's positions for the page.** This is a new read, beside `siteGoogle.searchPositionsAcross`. It takes the page's searches: those it ranks for now, those it ranked for at earlier checks (`previousPage`), and lost ones still kept. It reads each search's checks in the dates (`pointsBetween`, list checks only), keeps the ones whose page is this page, and buckets them by check. It returns, for each check, how many searches the page ranked for, its best position, and how many it had on page one. For each tracked website, it returns how many of those same searches the website had on page one at its own checks. It also returns each search's position at the first and newest check in the dates. Five searches on More Handles moved from this page to another page between the two checks, and they count for 5 October. A page with very many searches needs a cap, which will be named to Anthony with its number before it's set.
- **Links still pointing at the page.** Count the page's `siteBacklinks` rows that aren't lost, and their websites, from all of them, not the ten the record lists today (`LINKS_SHOWN`). The box opens All backlinks narrowed to the page's links that still point at it, as the box counts them. That needs a `pageTo` filter on `listBacklinks`, carried in the address so Back returns to the page.
- **Visits and the page's facts** are known for the newest check only, as `siteRecords.pageRecord` returns them today.
- **The ranking pages count on 5 October** was saved as 0, because that check never counted pages. The chart leaves out a count that wasn't taken, never draws it as 0. Find where `siteCharts.siteSeries` writes it, and fix it there.
- Nothing new is bought.

## What Hakken sees, and Ask Hakken

Anthony: "remember to wire up the page to what hakken sees too". These are AGENTS.md's eye rules.

- **Its own findings, ranked, for whatever dates are chosen** (`pageRecordSees` and the page's eye data). These are the move in searches it ranks for, its best position, searches that moved most up or down, a shift between bands, and links lost. A bar only keeps out what is too small to trust.
- **Tested on every period the dates menu offers**, this week to the last 12 months, on More Handles' saved figures. Use a fixture under `src/test/fixtures/`, read with `readFixture`, in the shape of `pageFindingsPeriods.test.ts`.
- **Every read loads on every period**, checked on the dev deployment with `npx convex run … --identity` before handing back.
- **The chat apps' read** (`chatAppEyes/visibility.ts`, "visibility.pageRecord") reads the same new figures. **The page's description** for the eye (`screenEntries/visibility.ts`) says what the page now holds.
- **Top pages' eye** (`pagesSees`) stops speaking about linking websites, since the column is gone.
- **One real press of the eye** on each page, its words and its run log read, with the cost said first. A press is about 4 cents, and needs Anthony's OK.

## Steps

1. **Words** (half a day). `sites.pages` and `sites.pageRecord` in `messages/en.json` and `it.json`, to the lines above. Then `check:words`, `check:reading` and a fresh read.
2. **Top pages** (half a day). The lean table, the tick lists, the chart's missing count, a look test of the outline, and the table rules.
3. **The page's data** (a day). The read of each check's positions, the live links count and the backlinks filter, each with tests, including one that refuses another company's website.
4. **The page** (a day). Rebuild `keywords/pages/page/page.tsx` in the order above from the kit's parts, with every figure following the dates. Then page tests and a look test.
5. **What Hakken sees and Ask Hakken** (a day). The findings, the every-period test, the chat apps' read and the description.
6. **Check** (half a day). `npm run check`, then a look in Anthony's Chrome on Last 6 months and Last month, a second company (Korda), and one press of each eye if he says yes.

About 4.5 working days.

## Built (27 November 2026, on `dev`, not committed)

- **The page's checks:** `convex/sitePageChecks.ts`, `pageChecks` and `readPageChecks`, with tests in `convex/sitePageChecks.test.ts` (including one that refuses another company's website). It finds the page's searches now, lost ones among them, in the website's compact keyword copy. It finds those that moved to another page since through a new index, `by_site_previous_page` on `siteKeywordRanks`. Then it reads each one's saved checks in the dates. Tracked websites come from their own keyword copies, then each held search's checks. No read takes 1,000 rows or more at once, as the bounded-reads rule asks.
- **A truer count than the drawing:** the read counts searches lost since a check too. On 5 October the page ranked for **322** searches, not the 269 the boards showed, so the box says "▼ 51 fewer than 5 October". The boards had read the current list, which leaves lost searches out.
- **Caps, named:** at most **500** of a page's searches are read, the most searched first, from the website's compact keyword copy. The biggest page on More Handles has 271. Past 500, where the dates end at the newest check, the table and the first box say "The 500 most searched, of {total}". On earlier dates the 500 are still the cut, unsaid. Searches that moved to another page are read up to 500 by the new index. Links are counted from the compact copy of every link, with no cap. While that copy is being built, the box says "Loading…".
- **The 5 October count:** a check that saved no searches held while Google's total says there are some is "not counted" (`listNotCounted` in `convex/siteFigures.ts`, tested in `convex/siteFiguresUncounted.test.ts`). Its searches, pages and bands are left off every chart, never drawn as 0.
- **Top pages:** the lean table, Folder and Category tick lists (`listPages` takes `sections` and `pageTypes`), and new words. Its line came off the frozen one-choice filter list, and its eye no longer reads the linking websites count. Tests are in `siteClassifications.test.tsx` and the look test `pagesLook.test.tsx`.
- **The page detail:** `keywords/pages/page/page.tsx` in Way 3's order, with the dates menu (`DATED_SEGMENTS`). Tests are in `page.test.tsx` and the look test `pageLook.test.tsx`. The links box opens All backlinks with `?to=<page>` (`listBacklinks` takes `pageTo`), which says "Every link to {page}." and hides its one-or-every menu.
- **What Hakken sees and Ask Hakken:** `pageSees` (`eyeData/visibilityKeywords.ts`) and the page's own findings (`pageRecordFindings` in `own/visibilityLinks.ts`). These are its searches moved, its page-one searches beside the tracked website with the most and a typical one, its own and a tracked website's page-one move, and the searches that rose and fell most. The every-period test `pageRecordFindingsPeriods.test.ts` runs on More Handles' saved figures (`src/test/fixtures/moreHandlesPageRecord.json`). Periods with both checks find the headline and at least four things. One check sets the page beside its tracked websites. No check says nothing. The chat apps read the same (`vis.pageChecks`, "visibility.pageRecord"), and the page's description for the eye is updated.
- **Looked at in Anthony's Chrome:** /cupboard-handles-knobs.html on Last 6 months and Last month, its links on All backlinks (5 still pointing at it), and Top pages, all and narrowed to /hinges/. Also Korda's kordatackle.com home page, with Chrome switched to Korda and back: 17 searches, "▲ 1 more than 27 September", 9 websites with 201 links, three tracked websites on the chart, and the site audit's four problems.
- **One real press of each eye** (his yes, 27 November 2026), on Last 6 months. Both were true to their pages, with six findings each and nothing thrown away.
  - **The page detail:** $0.055 (4,684 tokens in, 2,409 out), run `kn752cz3njkk7zjz28zw1k0ft18k0wqp`. It led with "ranks for 271 searches, down from 322 at the check before". Then "48 searches on Google's first page, ahead of 11 for a typical tracked website", the biggest climb and drop, and the site audit not reaching the page.
  - **Top pages:** $0.052 (4,055 in, 2,399 out), run `kn7dec6r1es9myg6hxetm4gsy18k1ms6`. It said estimated visits fell to 9,905 from 11,820, the brass door handles page brings 6.1%, and Buy By Brand brings 13.3% of visits from 4.4% of searches.
  - **Left for the rest of Visibility:** each eye's "Do first" sends a single search to "Who ranks above you", which covers only tracked searches, where the search's own page would serve better. And Visibility's shared measure word says "estimated visitors from Google", where these screens now say "visits". Both are shared across Visibility, so they're fixed in the shared parts with the rest of the cut, not page by page.

## Later the same day

- **Top pages is now "Pages"** (Anthony: "Can we rename Top pages to just Pages"). It changed in the menu, the page title, the page detail's "Back to Pages", the empty page's help line, the eye's link name and the admin description of page types, in English and Italian. Analytics' own "Top pages" and the chat-app settings belong to other sections and stay as they were. The saved looks were updated to the new name.
- **Position bands lost its "Closest to page one" table** (Anthony: "on the position bands page remove this table"). Its eye no longer reads those searches. Its findings now always set page two's share against a typical tracked website's, which the page's Page two box shows. The Page two box still opens every search on page two.

## Open, for Anthony

1. **The cap on a page with very many searches** is set at 500 (above). Say if it should be different.
2. **"Hinges"**: a reader faulted the word on another board. Here it's one of More Handles' own classification names, so it stays.
