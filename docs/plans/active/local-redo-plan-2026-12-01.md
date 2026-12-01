# Local redone: three pages, charts over time and a page for every row (1 December 2026)

Anthony, 1 December 2026, on Visibility's Local section: "tell me if its useful, we do really need it and how can we
enhance it". Then, on the answer: "can draw it pleases - the usual rules apply - one line for row, redo the words,
details screens and graphs over time". On the canvas: "we need the detail pages these click through to", "we dont do
switches in charts or tables - we do drop downs" and "this needs to be a lot better its not in our design standard".
On the redraw to that standard: "Yes, closer". Then: "can you make this into a plan please", and to the eight
decisions below: yes to each, with "Citations" for the setup page's name.

**Status:** built on dev on 1 December 2026, after his go ("when he's finished you can build this"). Not committed. The full check, smoke tests and build in a copy have not run. See "Built" at the end.

**The drawing:** https://claude.ai/artifact/5X7cQ2kFSK75GBgC4pyqiV ("Local, redone"). Today's pages sit beside each
redone one. The boards are copied into `docs/plans/assets/local-redo/` once he approves them.

**The standard it follows:** Competitor comparison's picked board, Way 3
(`docs/plans/assets/competitor-comparison/Way3.dc.html`). A page title and one line under it, one full 12-month chart,
then one lean table whose bar gives only its count, with its search box, a "Show:" drop-down and tick lists inside it.

## Decisions

| # | Question | Recommendation | Status |
|---|---|---|---|
| L1 | Which searches does Local rankings check on the map? | Your **20 most searched Organic keywords that show a local pack** on Google, from each office. A search naming one office's town goes to that office only, as today. For Ronins, 289 of 784 keywords show one. Today it checks only the 2 tracked searches. A new Data limit, "Local rankings searches", 10, 20 or 40, opening at 20. | **Agreed**, Anthony, 1 December 2026 |
| L2 | What does L1 cost? | About 8 cents a month for Ronins: 20 searches from each of 2 offices, once a month, at a fifth of a cent each. | **Agreed**, Anthony, 1 December 2026 |
| L3 | Stop buying questions and answers for every profile? | **Yes.** Google closed questions and answers on profiles in November 2025, and the table has been empty since. It saves under half a cent a month for Ronins, but it's a purchase that can never return anything. | **Agreed**, Anthony, 1 December 2026 |
| L4 | Keep each map check for 13 months, not 90 days? | **Yes**, so a search's chart and a competitor's local rank can run a full year. Checks are monthly now, so it's 13 records a search for each office. Every other Local record keeps its 90 days. | **Agreed**, Anthony, 1 December 2026 |
| L5 | Your listings leaves the menu? What is it called? | **Yes.** It's where you set things up, not a report. It opens from a link at the top of Google Business Profile and Local competitors, and gets no eye, as a page without one website's figures has none. The 30 November terms list calls it Citations; "Your offices and competitors" was drawn first. | **Agreed**, Anthony, 1 December 2026. Named **Citations**. |
| L6 | Google Business Profile keeps its four boxes? | **Yes.** He called that board good. The other two pages in the menu have none, as Way 3. | **Agreed**, Anthony, 1 December 2026 |
| L7 | Every office side by side (the office menu's last choice) | Stays as it is for now, and gets its own redraw later. It wasn't drawn. | **Agreed**, Anthony, 1 December 2026 |
| L8 | Check each search from a grid of points round an office, not one address? | **Not in this plan.** It's new buying, about 72 cents a month for Ronins at 9 points, 20 searches and 2 offices. His call, later. | **Agreed**, Anthony, 1 December 2026: not in this plan |

## The menu

Local goes from five pages to three, with the agreed terms (`visibility-seo-terms-2026-11-30.md`):

| Today | Redone | Address |
|---|---|---|
| Business profile | **Google Business Profile** | `local`, as today |
| Map rankings | **Local rankings** | `local/maps`, as today |
| Local market | **Local competitors** | `local/market`, as today |
| Rival activity | merged into Local competitors | `local/activity` forwards to `local/market` |
| Your listings | **Citations**, out of the menu (L5) | `local/listings`, as today |

The numbers beside the menu: Local rankings shows the searches it checks (20), Local competitors the businesses near
the office (165). Rival activity's and Your listings' numbers go.

## What gets built

Every page: no switches anywhere, only drop-downs (AGENTS.md, "No view switches"). Every table has its search box
inside its box, the name column cut to one line, at most five more columns and a bar that gives only its count. Every
row opens its own page. Every 12-month chart has Google's updates on it. Every word in English and Italian.

### Google Business Profile (`local`)

- `PageHeader`: the office drop-down, a link to Citations and Open on Google.
- **Four boxes:** Average rating, Reviews, Local pack and Photos, each beside your competitors' average.
- **A 12-month chart**, Your profile over time. Show: Reviews, New reviews, Average rating, Photos. Compare: Your
  profile only, Competitors. It opens on Competitors and Reviews. Reviews and New reviews come from each review's own
  date, so every month has a figure. Average rating and Photos start on 9 October, when profiles were first read.
- **One table** with a Show drop-down:
  - **Your profile**: Detail, On Google, Check. 11 details. NAP takes the agreed term.
  - **Fixes for you**: Fix, Profile, Status, with a Status tick list. A row opens the fix's own page
    (`drafts/[draftId]`, as today). The fixes move here from the top of the page.
  - **Review sentiment**: Topic, Reviews, Share, Rating. A row opens Your reviews with the topic in its search box.
  - **People also look at**: Business, Rating, Reviews, Photos, Local pack.

### Local rankings (`local/maps`)

- `PageHeader`: one line naming the office and saying the searches are your most searched keywords that show a map.
  The office drop-down.
- **A 12-month chart**, Local rankings over time. Show: Local pack (how many of your searches each business is in the
  top 3 for), Average local rank (drawn with the best rank at the top). Compare: Your profile only, Competitors.
- **One table**, 20 searches: Search, Volume, Local rank, Up or down (since October), Local pack, Position. Tick
  lists: Local pack (In the local pack, Below the local pack, Not on the map, Not checked yet) and Up or down.
  A search not checked yet says Not checked yet. Position comes from Organic search for every row.

### A search's own page (`local/maps/search`)

- `DetailHeader`: back to Local rankings, the search, the office and the day it was checked, its local pack status and
  its search volume.
- **Four boxes:** Local rank, Position, Average rating against the local pack's, Reviews against the local pack's.
- **A 12-month chart**, Local rank over time: you and the top 3, best rank at the top (needs L4 past 90 days).
- **One table**, the 20 businesses on the map: Business, Local rank, Up or down, Rating, Reviews and a Show tick list
  (Competitors you track, Other businesses). Category, Claimed and Google's reason come off.

### Local competitors (`local/market`), Local market and Rival activity together

- `PageHeader`: one line, the office drop-down and the link to Citations.
- **A 12-month chart**, Posts and changes over time, you beside the competitors you track. Show: Posts, Profile changes.
  Posts carry Google's own dates, so every month has a count. Profile changes count from 9 October.
- **One table**, "100 of 165 businesses": Business, Distance, Rating, Reviews, Local pack. Tick lists: Show
  (Competitors you track, Other businesses) and Category. The Watch as a rival buttons come off the rows.
- A competitor you track opens its own page. Any other business opens a business you don't track.
- Questions people ask on Google profiles goes (L3).

### A competitor you track (`local/market/business`, redone)

- `DetailHeader`: back to Local competitors, its name, what it is and how far from your office, "A local competitor you
  track", Visit its website and Open on Google.
- **Four boxes**, yours under each: Average rating, Reviews, Photos, Posts last month.
- **A 12-month chart** of it and you. Show: Posts, Reviews, New reviews, Average rating, Photos.
- **One table** with a Show drop-down: Posts and changes (Rival activity's lines for this business, its words cut to one
  line, with a What tick list), Local rankings (its rank and yours on your searches), AI mentions and Brand mentions.

### A business you don't track (the same address, its own state)

- The same header, with **Track as a competitor** as the page's one main button, replacing Watch as a rival.
- **Three boxes**: Average rating, Reviews, Local pack. A note says tracking it adds its posts, reviews and photos each
  month.
- **A 12-month chart** of its local pack and local rank beside yours (needs L4).
- **One table** with a Show drop-down: Local rankings, AI mentions and Brand mentions.

### Citations (`local/listings`, L5)

- `DetailHeader`, back to Google Business Profile. Find a business stays at the top, with Where to look as a drop-down.
- **One table** with a Show drop-down: Your offices (Office, Where, Reviews, Rating, Added), Competitors you track
  (Business, Office, Reviews, Rating) and Found on Google (Business, Category, Rating, Reviews, This is us or Track as a
  competitor).

## What changes underneath

- **Searches for the map (L1):** `localSteps` (`convex/localPlanning.ts`) takes the website's Organic keywords that show
  a local pack, most searched first, up to the new limit, plus the tracked searches. The keyword copy already holds each
  keyword's results-page features (`SERP_FEATURES`, `convex/utils/rankFacts.ts`).
- **No questions (L3):** the questions and answers purchase is retired in the registry, as Backlinks' were on 30 November.
  The questions already held are left as they are, and no page shows them.
- **Map checks kept 13 months (L4):** `LOCAL_KEPT_DAYS` stays 90 for everything else. `mapChecks` gets its own limit.
- **Reviews by month:** a read that counts each listing's reviews at the end of every month from `listingReviewParts`.
  A competitor's 50 newest are held, so its count for a month is today's total less the ones dated after it.
- **Posts and changes by month:** from `listingActivityParts`, as Rival activity reads them today.
- **Local rank by month:** from `mapPositionWeeks` for your offices and from the kept map checks for every other business.
- **Up or down on a search's page:** each business's rank in the month before, from the kept map checks.

## Shared parts

- **`YearChart`** gains two things, used here first: a measure can be drawn with the best at the top (a rank), and its
  Compare and tick list words can name businesses ("Your profile only", "Businesses") rather than websites. Both go
  in `screen-kit.md`.
- **The view switch goes on these pages.** Each table's views are a `Select` whose chip says "Show: …".

## Ask Hakken on every page

- Google Business Profile, Local rankings, Local competitors, a search's page and both competitor pages keep or gain an
  eye. Each reads its chart's months and its table. Each has its own finding rules (`convex/utils/sees/own/visibilityLocal.ts`):
  the headline and at least four things. The chat apps' readers (`convex/chatAppEyes/visibility.ts`) read the same, and
  `vis.localActivity` folds into Local competitors.
- Citations has no eye. It's a setup page.
- Every finding says competitor, never rival.

## Faults found on the way, fixed in this plan

- Local market says 165 businesses and lists 100. The redone bar says "100 of 165".
- Rival activity's boxes count last month, but its list shows every post back to 2024. The posts move to each
  competitor's page, which has no dates menu.
- A business's page shows two boxes that only ever say a dash. They go.
- Business profile opens with the fixes before its own figures. The fixes become a view of the table.

## Not in this plan

- **"ai agency" shows two positions on 27 November** (agreed on 1 December 2026 to look into on its own). Organic search has position 1, and the tracked check on Google says
  not in the top 100. One of them is wrong. That needs looking at on its own before either figure is trusted.
- **Competitor comparison, a competitor's page and Site structure still use the view switch.** Competitor comparison's
  build swapped the drawn Show menu for a switch ("Built", competitor-comparison-plan-2026-12-01.md). Changing them waits
  for his word.
- Every office side by side (L7) and the grid of map points (L8).

## Done when

- Each redone board on the canvas matches its built screen on ronins.co.uk in Chrome, at 1,440 and 1,330 wide.
- Every row opens its page. No switch on any of the seven pages.
- Each page's eye finds its headline and four things, and a real press reads well, with its cost said first.
- A monthly collection for Ronins checks the 20 searches from each office and buys no questions.
- Look tests for each approved board, words read fresh, type check, lint, the guards and the affected tests pass; the
  full check, smoke tests and build in a copy before any commit.

## How it would be built

| Step | What | Share of the work |
|---|---|---|
| 1 | Data: map searches (L1), no questions (L3), map checks kept (L4), reviews, posts and ranks by month | 25% |
| 2 | `YearChart`'s two additions, the menu, names and forwards | 10% |
| 3 | Google Business Profile, Local rankings and a search's page | 25% |
| 4 | Local competitors, both competitor pages, Citations | 25% |
| 5 | The eye on every page, words in English and Italian, look tests, real presses, the full check | 15% |

Overall: built, about 95%. What's left is the full check, the smoke tests and the build in a copy before any commit.

## Built (1 December 2026)

Built on dev, not committed.

- **Data.** Local rankings checks each office's tracked searches and its 20 most searched keywords that show a local
  pack (`mapSearchesByOffice`, `convex/localPlanning.ts`), with a limit of 10, 20 or 40 (`localRankingSearches`). The
  questions purchase is retired. Map checks are kept 400 days. Each chart's months are a read of their own
  (`profileMonths`, `rankingMonths`, `competitorMonths`), so every page reads within its budget in `code-ratchets.json`.
- **Pages.** Google Business Profile, Local rankings, a search's own page, Local competitors, a business's page and
  Citations, as drawn. Rival activity forwards to Local competitors, and Citations left the menu. Citations' Where to
  look is a compact drop-down, as the pagination rule asks.
- **The eye.** Rival activity's and Your listings' eyes are retired. Google Business Profile drops what reviews talk
  about (it's on Reviews) and reads its chart's local pack. Local rankings no longer says who tops the map, which only
  each search's page shows, and says which searches rose and fell most instead. A search's own page gains its eye, with
  its own rules and every-period test. Every office (L7, the page left as it is) gains its own eye too: an entry, rules
  setting office beside office, and an every-period test, after he asked on 1 December to "wire in what hakken sees".
  The chat apps read the same. The panel now says "1 search" and "1 post", not "1 searches". The local pack has one
  name in the eye and the advice lines ("search in the local pack", never "map box").
- **Words.** Six fresh reads. Every fault they found is fixed, including the old page names left in Reviews, a
  business's page and the admin limits, and Local's older advice lines ("map box", "rivals", "link").
- **Presses.** One real press on each of the six pages with an eye, and two refreshes after rules changed, about 6 US
  cents each (about 50 cents in all). All read well.
- **Checks run.** The type check, lint, the guards and the 2,033 affected tests pass. The look outlines are in
  `docs/plans/assets/local-redo/look/`.
- **Not done.** The full check, the smoke tests and the build in a copy. The "ai agency" two-positions question stays
  separate, as agreed.
