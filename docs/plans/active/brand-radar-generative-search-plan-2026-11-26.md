# Brand radar in Generative Search: building the picked ways

**Asked for:** 26 November 2026. Anthony looked at Visibility's three Brand radar screens and said "i think we move all 3 but its not a straight move". He asked for three ways of each page on a canvas, detail pages too. He commented his picks on the canvas, then said "yes im happy with this make this a rule and make a plan".

**Drawn on:** the canvas "Brand radar, three ways" (https://claude.ai/artifact/94kcky7mfPwX3m1Qo8X1X3), version 11. The boards are saved in `docs/plans/assets/brand-radar-three-ways/`. `board.tsx.txt` is the React source that drew them from the app's real parts, with `nav.tsx.txt`, `opening.ts.txt` and `build.mjs.txt` beside it. `data.json` holds the figures they were drawn with.

**Status:** built on 26 November 2026, on `dev`, the same day he said "please build that and make any new components new shared components". Not committed. See "Built" at the end.

**Progress:** built, checked locally. Every page has its pick: the Overview's came last ("way 1 for the brand radar").

## What moves

Brand radar's three pages leave Visibility and join Generative Search. They keep their names, in a group of their own called Brand radar, under AI answers and Your questions:

- **Overview** (today `/app/sites/[siteId]/radar`)
- **Websites AI cites** (today `/radar/sources`)
- **AI Overview gaps** (today `/radar/gaps`)

Their new addresses are `/app/generative-search/[siteId]/brand-radar`, `/brand-radar/websites` and `/brand-radar/gaps`. The old addresses send people to the new ones, so saved links still work. Visibility's menu loses its Brand radar group.

Each page opens its own detail pages, on top of the page, as Generative Search's other records do (the `records` list in `generative-search/[siteId]/layout.tsx`):

- a question's page, `/brand-radar/question`
- a website's page, `/brand-radar/website`
- a page's page, `/brand-radar/page`
- a search's page, `/brand-radar/search` (new: today a search opens Visibility's keyword record)

A business row opens the Businesses page's business, which Generative Search already has.

## What he picked

| Page | Way | What it holds |
|---|---|---|
| Overview | Way 1, "Who AI Overviews name" | Four boxes. Then "Who AI Overviews name most", a bar for each business you watch, you lit. Then "Who AI Overviews named for each question", opening on Only rivals. |
| Websites AI cites | Way 3, "You above the line, rivals below" | Four boxes. Then "The 8 websites AI cites most", the times beside you above the line and beside your rivals below it (the kit's `MirrorBars`). Then "Every website AI cites", with a Websites and Pages switch. |
| AI Overview gaps | Way 2, "Where you rank" | Four boxes. Then "Where you rank for your searches": In Google's top 10, 11 to 100 and Not in the top 100, each split by whether the AI Overview cites you, cites others or isn't there. Then "Your searches". |
| A question's page | Way 2, "Where its answer comes from" | Its boxes. Then the kinds of page the AI Overview cited, as bars. Then the pages it cited. |
| A website's page | Way 2, "Who it's cited beside" | Its boxes. Then the times it was cited beside each business, you lit. Then the questions it's cited for. |
| A page's page | Way 2, "Its biggest questions" | Its boxes. Then its biggest questions by how often they're searched. Then all of them. |
| A search's page | Way 2, "The results page" | Its boxes. Then the AI Overview's websites, as Google shows them at the top. Then Google's results, with you lit. |

## His rules from this round

Each is now in AGENTS.md and the screen kit guide, and a check holds it.

- **Filters are tick lists** ("make this a rule - multi select drop downs"). A filter is a `TickSelect`, every choice ticked to start: "Show: All questions". `check:screen-kit` freezes the 101 one-choice filters the app still has, in 62 files, and refuses a new one. `check:drawing` refuses one on a board.
- **No counts beside a filter or in a view switch** ("why do you keep formatting like this when we have rule around this"). The list's count is the one in its top bar.
- **The section's own dates menu** ("This ai section needs to use the same controls"). Every page uses `SiteDateRange custom`, as Search Console, Google Analytics and the other Generative Search pages do. No month or check menu of its own.
- **A table's search sits inside the table's box** ("why is this not in the table FFS i keep asking", then "make this a rule"). The search box, the filters and the view switch go inside the table's box, under its title and count. `check:drawing` refuses a board with them above the table.
- **The app's own words.** "Cites", never "quotes". Mentions' filter words: Only you, You and rivals, Only rivals, Not you or a rival. Tracking says "AI assistants answer it at every check", because tracking asks the assistants, not Google's AI Overview.

## Steps

### 1. The shared table puts its search inside the box

`DataTable` (`src/ui/components/screens/DataTable.tsx:310-329`) draws the search row above `TableShell` today. It moves inside, under `cardHeader`, with a hairline under it, as the boards' `InTable` draws it. This is one change, and **every table in the app moves with it**, the admin screens too.

- `smallScreens.test.tsx:50-65` checks how the row wraps on a phone. It's kept, pointed at the row's new place.
- A new DataTable test fails a table whose search sits outside its box.
- The `anatomy` rule's fix text in `scripts/check-screen-kit.mjs:269-282` says title, description, search, table. Its words change. Its check doesn't.
- `check:drawing`'s pass for "a copy of today's page" ends, because today's page then has the search inside.
- Look at five screens in his Chrome before and after: Mentions, Search Console's Keywords, Google Analytics' All pages, Manage Companies and Subscription Plans.

About 1 day.

### 2. The data follows Generative Search's switch

Brand radar's figures are bought and read under Generative Search, as the AI answers were on 25 November (`data-follows-features-2026-11-25.md`):

- `PART_FEATURE.brandRadar` becomes `MENU_FEATURES.generativeSearch` (`convex/collectionParts.ts:28`).
- `stillWanted` counts `radar_mentions` as Generative Search's (`convex/seoCollectionQueue.ts:175-197`).
- The reads (`siteBrandRadar.ts`, `siteRadarDetails.ts`, `siteAiOverviewGaps.ts`) take `module: MENU_FEATURES.generativeSearch`.
- The credits go to Generative Search in Usage (`sectionOfWork`, `convex/creditKinds.ts:262-265`).
- Tests: a company with Visibility off and Generative Search on still gets Brand radar. One with Generative Search off doesn't, and nothing is bought for it.

Nothing is bought twice, and no data is thrown away. About 1 day.

### 3. The three pages

Built in Generative Search from the kit's parts, as drawn. Each page's search row and filters follow the rules above.

**AI Overview gaps also gets two faults fixed:**

- **Your place comes from the newest check of your tracked searches**, not the estimate (`siteKeywordRanks`). For "gcse courses" the estimate said 2nd. The check on 2 November found 88th.
- **Every website the AI Overview cites is kept**, not the first 3 (`convex/siteAiOverviewGaps.ts:82`). For "home schooling uk online" the first 3 leave out the rival Wolsey Hall Oxford.

About 2 days.

### 4. The four detail pages

A question's, a website's, a page's and a search's page, each its picked way. The search's page is new. It reads the newest Google check of that search (`serpOverviews` and the tracked check), so it shows the AI Overview's websites and Google's results from the same day. The box of the AI Overview's websites is drawn with the kit's `SettingsCard` and `SiteMark`, not by hand as on the board.

About 2 days.

### 5. Each page's eye

Each page reads its own saved figures, as AGENTS.md's eye rules ask:

- The keys move from `visibility.radarOverview`, `visibility.radarSources`, `visibility.overviewGaps`, `visibility.question` and `visibility.website` to `generativeSearch.…`. The page's page and the search's page get keys of their own.
- **AI Overview gaps has no findings of its own today** (`convex/utils/sees/own/`). It gets them: the searches in Google's top 10 that cite others first, then the rival cited most.
- Every page's findings are tested on every period the dates menu offers, each with the page's headline and at least four things.
- One real press per page, its words and its run log read, with the cost said first. That needs his go.

About 1.5 days.

### 6. Words and checks

- Every line goes into `messages/en.json` and `messages/it.json` under `generativeSearch.brandRadar`, at reading age 12 or under, and a fresh reader reads them.
- Look tests hold each picked board's outline, saved under `docs/plans/assets/brand-radar-three-ways/look/`.
- Every read loads on every period against the dev deployment.
- The full check runs, with GitHub's own steps (`test:coverage`, `coverage:check`, `test:e2e:smoke`).

About 1 day.

**In all, about 8.5 working days.**

## Brand radar's figures come once a month

Brand radar is read once a month (`RADAR_DAYS = 30`, `convex/dataForSeoRadarOperations.ts:15-17`). The dates menu offers this week to the last 12 months. Each page shows the newest month inside the dates chosen, and says which month it is. A longer period adds up whole months. A week with no reading in it says so, and names the newest month held.

## Still to decide

1. **Brand radar's price.** One Brand radar request costs about 25 cents and charges 1 credit today, under AI answers. By the rule the other prices use, it would be 25 credits a request. His call.
2. **Which website's figures the eye's tests use.** More Handles has no Brand radar figures. The boards used nec.ac.uk's.
3. **The saved boards hold nec.ac.uk's real figures, and the repository is public.** They stay out of any commit unless he says otherwise.

## Not changing

- The questions Brand radar reads are Google's, not the company's own. Tracking one asks the AI assistants, at 6 credits a check, as today.
- Fan-out queries' search rows still open Visibility's keyword record.
- The 101 one-choice filters elsewhere stay until he asks for them to move.

## Built

Built on 26 November 2026 on `dev`, not committed.

**Step 1, the shared table.** `DataTable` draws the search box, filters and view switch inside the table's box, under its title and count (`data-part="table-controls"`). While a tick list's panel is open the box lets it spill out, so nothing is cut off. Every table in the app moved with it. The 132 saved look outlines that held a search row were rewritten in one run, and each moves only the search row. Looked at in his Chrome on Mentions and Manage Companies.

**Step 2, the data.** Brand radar is bought under Generative Search's switch (`PART_FEATURE.brandRadar`, `stillWanted`), its reads take Generative Search's module, and AI answers' credits go to Generative Search in Usage (`sectionOfWork`). Tests hold both switches.

**Step 3, the three pages** in `src/app/(dashboard)/app/generative-search/[siteId]/brand-radar/`. AI Overview gaps' two faults are fixed in `convex/siteAiOverviewGaps.ts`: the place is the newest check's, and every cited website is kept. On nec.ac.uk's real figures on dev, "gcse courses" now reads 88th from the check on 2 November, and "home schooling uk online" keeps all 8 websites, Wolsey Hall Oxford among them.

**Step 4, the four detail pages.** The page's page and the search's page read `convex/siteBrandRadarRecords.ts` (`pageDetail`, `searchDetail`), new and tested. A search is read only from the company's own list. Track buttons call `generativeAsk.trackQuestion`, new, with Ask's limit and price.

**Step 5, the eyes.** Seven keys, `generativeSearch.brandRadar…`, each with its screen entry. The Overview, Websites AI cites, a question and a website keep the rules they had in Visibility. AI Overview gaps, a page and a search have rules of their own (`convex/utils/sees/own/brandRadar.ts`), held on every period in `brandRadarPeriods.test.ts` on hand-written figures with made-up website names (`src/test/fixtures/brandRadarRecords.json`). No real press was made: that needs his go.

**Step 6, words and checks.** Words in `messages/en.json` and `it.json` under `generativeSearch.brandRadar`. Two fresh readers read them: the first faulted 6 of 151 lines and the second 4 of the 9 fixed ones, and every fault was fixed. Look tests for the seven pages are in `generativeSearch/brandRadarLook.test.tsx`, with outlines in `docs/plans/assets/brand-radar-three-ways/look/`. Visibility's old Brand radar look tests and their eight outlines are gone, and its five old addresses forward here.

**Shared parts, new or extended:** `SiteMarks` takes `most`, the rest a count with their names on hover. `SiteNames` lists websites by name. `shortHost` gives a chart's axis a website's short name. `DataTable` holds its search row inside the box.

**Words changed from the boards:** "Questions where the AI Overview cites it beside a rival" became "…cites it, beside you or a rival", as the table lists both. "The question it's cited for most" became "A question it's cited for", as the read keeps the first it finds, not the most.

**The seven eyes pressed, 26 November 2026** (his "Yes, press them"), once each on nec.ac.uk, in National Extension College's workspace and then back to Period House Group's. Each press cost the company 8 credits on dev, 56 in all, and 48.6 cents of model time: the Overview 5.3, Websites AI cites 5.1, AI Overview gaps 5.1, a question 4.8, a website 9.5, a page 8.4 and a search 10.4. The last three were sent back once each, because their steps linked to places the page doesn't offer, and saved with no "Do first". Each figure was checked against its page. What they showed, and what was fixed:

- **Websites AI cites lost its website header and menu.** Its address starts with a record's, "brand-radar/website". The layout now matches a record's whole address.
- **The eye counted your own website among the websites listed.** It said 352 where the box says 351. It now reads the page's own list.
- **Two of AI Overview gaps' figures named the wrong set**: "1 of the 8 searches showing an AI Overview" for the 8 where it cites others. They now count in `citingOthers`.
- **A question that didn't name you said "Yes, 0th"**, and its eye said the AI Overview named you second. You're listed with no place when it didn't name you. The page and `questionSees` now count only the businesses it names.
- **The page and search pages' rules counted cut lists**: "0 of the 25 questions" for a page cited for 42. The eye keeps a list's first 25 rows, so each page now hands its totals (`eyeData/brandRadar.ts`).
- **Words**: "quoted" became "cited" in a website's figure. Brand radar's own "pages Google's AI Overviews cite" replaced "pages AI assistants cite". The search page now says "Google's top 10", and "In United Kingdom" became "From United Kingdom". A fresh reader signed the seven changed lines off.
- **Charts** use a website's short name on the axis.

**Pressed again the same day** (his "can you fix this" on the two loose ends). A record page in Generative Search draws no menu, so its eye was offered no pages to link its "Do first" steps to, and the checker dropped every step. The layout now hands a record's eye the section's pages itself, as the menu does elsewhere (`useSeesSectionLinks`), and a test holds it. Then the question, the website, the page and the search were pressed again. All four were written first time, each with three "Do first" steps linking to real pages, and every figure matches its page. The question says Wolsey Hall Oxford is the only business named, the page counts 42 questions and 21,140 searches, and the search says 39th on 20 October. Cost: 19.1 cents of model time; 16 credits, as the website and the search were written again with a super admin's refresh, which charges the company nothing. "Pages quoted" became "pages cited" in the question's figure.

**Brand radar's price, decided the same day** ("yeah do that"). A reading, one website's month of Google's AI Overviews, cost 11 to 30 cents on dev: 24 readings, most of them 30, 24 on average. It was charged as one AI answer, 1 credit, against 30 credits by the 80% margin the other prices keep. It's now a kind of its own, `brandRadar`, at 30 credits a reading, set on each Brand radar line as it's planned (`seoCycleLines.creditKind`), in Generative Search in Usage. A website watching 4 rivals reads 5 times a month: 150 credits. AI answers keep their price for what's left in them: the assistants' answers, the fan-out queries and ChatGPT's mentions.

**The saved boards** with nec.ac.uk's figures: he's happy for them to go in with the rest ("yes im happy with the drawings").

