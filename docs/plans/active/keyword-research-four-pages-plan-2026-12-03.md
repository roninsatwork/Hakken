# Keyword research in four pages: build plan

**Asked:** Anthony, 2 December 2026, of Visibility → Keyword research: "Its awful and the page is doing too much, we need to make the UX better and move this into multiple screens", then "can you draw me 3 options of each page on a canvas". He picked Option 2 for every page by comment, asked for click-through pages on Past lookups, Competitors and Research lists, asked for the list page's Page and Worth it columns, and on 3 December said "Yes, build it", choosing "Gap traffic" and "in Google".

**Drawn on:** the canvas "Keyword research, four pages three ways" (https://claude.ai/artifact/VEqimxsu7xC2XZv7ku5rfQ). The approved boards are saved in `docs/plans/assets/keyword-research-four-pages/` (`LookUp2`, `Past2`, `Keyword`, `Tracked2`, `TrackedSite`, `Lists2`, `List`, with `canvas.json` and the boards' source as `.txt`). Labels follow the SEO terms list of 30 November (`visibility-seo-terms-2026-11-30.md`).

## The pages (binding)

Every page sits in one frame: the page's own header, then Keyword research's menu beside the page (Look up, Past lookups, Competitors, Research lists, each list's count beside it), as Usage lays its own out.

1. **Look up** (`/app/keyword-research`). One search line with Look up beside it, then Country and Your website as chips, then the cost: "Each new keyword costs 5 credits. Looking one up again within 30 days is free." Several keywords can go on the line, split by commas, up to the limit. Under it, "Your last lookups": the five newest, each opening its lookup, and "See every lookup on Past lookups".
2. **Past lookups** (`/app/keyword-research/past`). Four boxes: Keywords looked up, Top 10, Not in the top 100, Easy to reach. Then the table: Keyword, Volume, KD, Position, Looked up. Country and Search intent are tick lists in the table's box. The download keeps every column. Each row opens the keyword's own page. The "What Hakken sees" box that was on the old page moves here.
3. **A keyword's own page** is today's lookup page (`/app/keyword-research/[lookupId]`), which already shows what the board drew (search volume, difficulty, intent, position, Add to a list, Google's results) and more. Its back link becomes Past lookups.
4. **Competitors** (`/app/keyword-research/competitors`). A table: Competitor, Gap, Keywords, Above you, Traffic. Each row opens the competitor's own page.
5. **A competitor's own page** (`/app/keyword-research/competitor/[rivalSiteId]`). Back to Competitors. Four boxes: Content gap, Organic keywords, Above you, Gap traffic. The table: a tick box to add keywords to a list, Keyword, Position, Volume, KD, Traffic, with Search intent as a tick list.
6. **Research lists** (`/app/keyword-research/lists`). New list is the page's action. Four boxes: Lists, Keywords in lists, Search volume, Tracked keywords. The table: List, Keywords, Volume, Website, Changed, with Rename and Delete on each row.
7. **A list's own page** (`/app/keyword-research/lists/[listId]`). Back to Research lists, Rename and Delete in its header. Four boxes: Keywords, Search volume, Worth a new page, Improve your page. The table: a tick box to track, Keyword, Volume, KD, Position, Page, Worth it, with Worth it and Tracked as tick lists. A tracked keyword's tick box is greyed out.

## What moves where

- Past lookups' Country and Intent columns become tick lists; each keyword's own page still shows both, and the download keeps them.
- A list's Intent column moves to each keyword's own page, and its Tracked column becomes a tick list and the greyed tick box.
- The one-choice Intent and Worth it filters become tick lists, so their entries come off `scripts/screen-kit-allowlist.json`, and the wide Past lookups and list tables come off `scripts/table-columns-allowlist.json`.

## The reads

- `keywordResearchCompetitors.competitorStarts` gains each competitor's organic keywords and gap traffic, for the Competitors table. Above you comes from `siteCompetitors.listRivals`, as the competitor page reads it today.
- `keywordResearch.researchLists` gains each list's tracked keywords, for the Tracked keywords box.

## Not in this build

- Keyword research has no header eye screen and no Ask Hakken read today. Wiring them is its own piece of work.

## Built

Built on 3 December 2026 on `dev`, uncommitted.

- **The frame.** `_components/ResearchFrame.tsx` puts the four pages in a menu beside each one, with how many past lookups, competitors and lists each holds. Every Keyword research page and click-through sits in it.
- **Look up** (`page.tsx`, `_components/LookUpCard.tsx`). One line takes several keywords split by commas. Country and Your website are chips. The cost line reads the price per keyword from `researchSetup.creditsPerKeyword`. The last five lookups follow, with a link to Past lookups.
- **Past lookups** (`past/page.tsx`). Four boxes, then Keyword, Volume, KD, Position, Looked up. Country and Search intent are tick lists. The download keeps every column. The Keyword research eye's "start" read moved here from the old single page.
- **Competitors** (`competitors/page.tsx`). Competitor, Gap, Keywords, Above you, Traffic. A company with more than one website picks it with a chip kept in the address (`?site=`).
- **A competitor's own page** (`competitor/[rivalSiteId]/page.tsx`). Back to Competitors. The old competitor picker is gone: Competitors is where you pick.
- **Research lists** (`lists/page.tsx`). Four boxes, the table with Rename and Delete row icons, and New list as the page's action.
- **A list's own page** (`lists/[listId]/page.tsx`). One change from the binding list above: a tracked keyword's tick box is not greyed out. Ticking is also how keywords come off the list now (a "Take off" button for the ticked rows replaced the row's own remove column), so every row ticks. A tracked keyword shows a tick after its name instead, and Track counts only the ticked keywords not yet tracked.
- **A keyword's own page** is today's lookup page. Its back link and New list's now go to Past lookups and Research lists. (Superseded the same day: see "A keyword's own page, built to its board" below.)
- **Reads.** `competitorStarts` gained `ranksFor` and `gapTraffic`; `researchLists` gained `tracked`; `researchSetup` gained `creditsPerKeyword`.
- **Above you** reads Visibility's `listRivals.beatsYouOn`, as planned. That counts only the company's tracked keywords, so its words say so ("Your tracked keywords where it's above you in Google"). On ronins.co.uk it is 0 for every competitor, as Visibility's own competitor page says (0 of 4 tracked keywords). Counting every keyword the two share instead (Visibility's "It ranks above you" list, 69 for plugandplaydesign.co.uk) waits for Anthony's word.
- **What Hakken sees.** Every Keyword research page keeps its box, as `src/hakken-sees-drift.test.ts` requires. Look up carries the section's own box again, as the single page did, and so does Past lookups. Competitors shows the competitor box for the competitor with the biggest content gap. Research lists has a new box (`researchListsSees`): how many lists and keywords, then the list with the most keywords not tracked yet, with a step to open it.
- **Cost words.** Look up and a competitor's page give the price in credits. A keyword's own pages still say "about N cents" on Look up again and on a keyword's hover, which is older wording left as it was.
- **Frozen lists.** Three one-choice filters came off `scripts/screen-kit-allowlist.json` and three wide tables off `scripts/table-columns-allowlist.json`.
- **Looks.** `docs/plans/assets/keyword-research-four-pages/look/` holds LookUp2, Past2, Tracked2, TrackedSite, Lists2 and List, held by `keywordResearchLook.test.tsx`. The old Main, StartFrom and List looks were removed. A keyword's own looks changed only in their back link and the "Search intent" filter name.
- **Words.** "Search intent", "Content gap", "KD" and the rest follow the 30 November SEO terms list. The Ideas page's Intent filter reads "Search intent" too, as it shares the word.

## A keyword's own page, built to its board (3 December)

The first build kept today's lookup page for a keyword, which missed the canvas's "Keyword" board. Anthony: "i asked for the whole section to be redesigned", then "i hate the pages". It is now built to the board, on `dev`, uncommitted.

- **The page** (`[lookupId]/page.tsx`). In Keyword research's frame with Past lookups lit, and the keyword's own header (back to Past lookups, the country and the day it was looked up). Four boxes: Search volume, Keyword difficulty, Search intent and the website's Position. Then Add to a list (a List menu with New list, and Add), the search volume of the last 12 months, and Google's top five.
- **One line in each box.** Anthony, the same day: "i only want 1 line in the hero boxes, never 2". The line under each figure is short ("Not in the top 100") and cut with "…" if a narrow box can't fit it, whole on hover (`OneLine`). Whether the shared `Figure` should do this on every page is his call.
- **Lined up by their centres.** "this is not centered": the List menu and Add line up by their middles (`items-center`).
- **Links out.** Google's results, the three kinds of idea and What the AI says are links under the page. Opening the keyword's page buys nothing. The old lookup menu ("This keyword", "Ideas") and `OverviewParts.tsx` are gone, and with them the `keywordResearch.overview` words.
- **Look.** `look/Keyword.txt`, held by `keywordResearchLook.test.tsx`. The page's own test (`[lookupId]/page.test.tsx`) has 12 checks.

## Google's results, Ideas and What the AI says, drawn three ways (3 December)

The keyword's three other pages were still today's design. Anthony chose "Draw them 3 ways each". Three rows were added to the same canvas, under Research lists, each with a note of what is kept and renamed:

- **Google's results.** Option 1 a lean table, Option 2 four boxes then the table, Option 3 a chart of the top ten's traffic then the table, plus a result's own page. The table is Page, Position, Page rank, Ref. domains, Traffic and Keywords. Kind becomes a Classification tick list, and Top keyword moves to the result's own page.
- **Keyword ideas.** Option 1 one table with a Show menu for the kind, Option 2 a page for each kind, Option 3 a chart of easy ideas then every idea with a Kind of idea tick list. Today's three kind buttons are a view switch, which the rules no longer allow. Terms match is renamed Matching terms.
- **What the AI says.** Option 1 four boxes then a table, Option 2 a card for each answer, Option 3 a chart of who's named, plus a platform's whole answer. The words follow the 30 November SEO terms: AI platform, AI mentions, AI citations and Fan-out queries.
- **A question on the canvas.** These three pages buy their figures the first time they open, at 5 credits each. Should a button do the buying instead?
- **Source.** The boards' source is saved here as `more.tsx.txt`, beside the four pages' own (`main.tsx.txt`).
- **Search volume and KD on every keyword page.** Anthony, the same day: "search volume and keyword difficulty is really key", then "Yes, add them". The header of Google's results, Keyword ideas and What the AI says reads the country, the keyword's searches a month, its KD and the day, each with its full name on hover.
- **Which competitors each answer names.** Today's What the AI says has a "Your competitors" column. The lean table drops it, and a platform's own page lists the brands its answer names, in order, with Who beside each.
- **Page rank's scale.** Keyword research shows Page rank out of 100 today, and Visibility out of 1,000. The boards use 1,000, as Visibility does, and the canvas note says so. Building it means the research pages multiply by ten.
- **A rule the keyword page's rebuild touched.** The old keyword page borrowed a helper from Search Console's notices, which made seven Search Console reads count as Visibility's too. With it gone, `src/section-gate-drift.test.ts` asked for them to switch off with their own sections only, so their `module` lists lost `MENU_FEATURES.visibility` (`searchConsoleCatchUp`, `requestSearchConsoleCatchUp`, `beginSearchConsoleConnect`, `searchConsoleStatus`, `searchConsoleCountryChoices`, `searchConsoleKeySeries`, `searchConsoleFirstDayHeld`). `convex/featureSwitches.test.ts` now shows a shared read with the country choices, which Search Console and Google Analytics both show.

The redirect links Google's results showed from 3 December (every result read `google.com`) are a supplier fault, handled in its own session, not part of this redesign.

## Google's results, Ideas and What the AI says, built (3 December)

Anthony didn't pick on the canvas and said "just build it". Each page was built from the board that matches the pages he had already kept: Google's results Option 2 with a result's own page, Keyword ideas Option 2 and What the AI says Option 1 with a platform's own answer. All on `dev`, uncommitted.

- **One header for all three.** Each page has its own `DetailHeader`, back to the keyword's page, with the country, Search volume and KD under the title (`KeywordPills.tsx`), then the day the figures were bought or asked. The old lookup header, its menu and Look up another are gone (`LookupHeader.tsx` deleted, `[lookupId]/layout.tsx` now only shows loading or not found).
- **Google's results** (`results/page.tsx`). Four boxes: Your position, Competitors in the top 10, Highest page rank and Top 10 traffic. Then a lean table: Page, Position, Page rank, Ref. domains, Traffic and Keywords, with Who and Classification tick lists inside its box. Page rank is shown out of 1,000 (`pageRankOf`, the stored figure times ten). Where you are sits under it, as before. A row opens the result's own page.
- **A result's own page** (`results/[position]/page.tsx`). Four boxes (Page rank, Referring domains, Organic traffic, Organic keywords) and About this page: its title on Google, Classification, Top keyword, Who and its address. The description says where Google showed it and on which day, so the box doesn't say the place again. It reads what Google's results bought and buys nothing. Its What Hakken sees box shows the same findings as Google's results, about the whole top ten, as `src/hakken-sees-drift.test.ts` wants a box on every screen. Findings of the page's own are not written yet.
- **Keyword ideas** (`ideas/page.tsx`). A page for each kind, picked by `?kind=` from the keyword's page. Four boxes: the kind's count out of every idea, their Search volume, how many are easy to reach (KD under 30) and how many you rank for. The table is Keyword, Volume, KD, Intent, Position and Page, with Search intent, KD and You tick lists. The three kind buttons (a view switch) are gone, so the ideas page's entry left `scripts/screen-kit-allowlist.json`.
- **What the AI says** (`ai/page.tsx`). The prompt, then four boxes: AI mentions, Name a competitor, Brands named and AI citations. The table is AI platform, You, Named and Citations, and a row opens that platform's answer. Named most and Fan-out queries follow, stacked. Ask again is the header's action, with its price.
- **A platform's answer** (`ai/[engine]/page.tsx`). The answer word for word, then the brands it names in order and the pages it cites, each with Who. It asks nothing, and its What Hakken sees box shows What the AI says' findings across all four answers. To mark a cited page as a competitor's, `lookupAnswers` now returns `rivalHosts`. The eye's "competitor named most" now counts the platforms naming that competitor. It used to count those naming any competitor (`nameARival`).
- **"Name a competitor", not "Competitor mentions".** The 30 November terms list keeps "Competitor mentions" for mentions across the web, so the AI box that counts platforms naming a competitor is called Name a competitor.
- **What went.** Look up again for a finished lookup and the "Measured against" website picker were on the old header, and no board has them. Whether they come back, on the keyword's page, is Anthony's call.
- **Still buys on opening.** Google's results, each kind of idea and What the AI says buy their figures the first time they open, as before. None was opened in a browser to check the build. The two new pages buy nothing. The note under each table said the page cost credits "the first time it opened", but the figures are bought again once they're older than the days a lookup is kept (`researchReuseDays`, 30). It now says "Opening this page costs 5 credits, then it's free for 30 days." Only people who can look up see it: a read-only account buys nothing by opening a page.
- **Words.** New and rewritten lines in `keywordResearch.page`, `results`, `result`, `ideas`, `ai` and `answer`, with Italian to match. Lines now within the rules left `scripts/word-style-allowlist.json` and `scripts/reading-age-allowlist.json`.
- **Looks and tests.** `keywordResearchLook.test.tsx` holds `Results2`, `ResultPage`, `Ideas2`, `Ai1` and `AiAnswer` in `docs/plans/assets/keyword-research-four-pages/look/`; the old `Results`, `Ideas` and `Ai` looks are gone. The pages' own tests: Google's results and a result 17, Ideas 11, What the AI says and an answer 15.

## Above you taken out (3 December)

Anthony: "Remove it, don't want it in the app, is a duplicate, we can see that in positions." The count of your tracked keywords where a competitor ranks above you is gone from every screen that showed it as a figure:

- **Keyword research.** The Above you column on Competitors, and the Above you box on a competitor's page, which now has three boxes. Neither page reads `siteCompetitors.listRivals` any more.
- **Visibility.** The "Above you on 12 of your 40 tracked keywords" line in a competitor's header. The day it was last checked stays.
- **Admin.** The Beats you on column in a company website's tracked competitors.

The count itself (`beatsYouOn`) stays in the backend, where it decides each competitor's Ahead or Behind label, the order Side by side lists them in and the eye's findings. The keywords behind it are still listed, with both positions, in the competitor page's It ranks above you view.
