# Topical Maps, the full map: build plan (11 December 2026)

Written on 11 December 2026 on Anthony's "Write the plan". **Nothing in it is built, and nothing is bought.** It needs
his go before any of it starts. About 57 man-days. Overall: the drawing is done, and 0% is built.

This plan takes over from the build order in `topical-maps-build-plan-2026-12-10.md` for every part it changes. That plan
stays as the record of the first, lighter map, which is built on dev.

## Why

Anthony read the first map on 11 December 2026: "are you suire this is what a topical map is - is seeems lightwight and
basic and not suitable for the priduct wualuty vision", then "this needs to be a lot stronger im not happy". The first
map lists about 11 to 14 pages a key topic, from pages the specialist suggests. A topical map as the practice makes it
holds every page a topic needs, in two parts, with a brief for each page, the links between them and an order to do the
work (Ahrefs at https://ahrefs.com/blog/seo-topical-map and the Reading room's Topical Authority articles).

## What he's agreed

- **The parts on the canvas** (https://claude.ai/artifact/Fw9J7fvwjrTFssLHtd3j8A, 10 boards, all wireframes, source in
  `docs/plans/assets/topical-maps/main.tsx.txt`). Of the canvas, after his comments were made: "this is much better and
  a lot more thorought". His comments, each made on the canvas:
  - Ecommerce's list was too small: "why is this list so small - this is not how you createa a topical authority map".
  - One line of hero boxes: "plaese select the best hro boxes for the page and keep on. on eline".
  - Every level on the website's map: "i wamnd all lvel viewable on tis top map".
  - Groups open like accordions: "these shopuld be clockable to see all 3 levels as acfrodains".
- **Searches first** (Anthony: "Searches first"). A map starts from the searches around a key topic, not from pages the
  specialist suggests.
- **No tracked websites** (10 December 2026: "lets not use the competitors").
- **Still standing from the first map:** the specialist learns from the Reading room's Topical Authority topic. A
  person's word on a page wins over Hakken's. Insights stays inside Insights. New data comes from the section that owns
  it ("if we need more data we strengthen the pillar it comes from", 7 December 2026).

## The pages, as drawn

Every page is under Insights → Topical Maps for one website. Each has the eye and Ask Hakken, four hero boxes or fewer
on one line, and opens nothing outside Insights.

| Board | Page | What's on it | Today |
| --- | --- | --- | --- |
| Main | Topical Maps | Boxes: Searches you cover, You have (96 of 371), To write, Changed by you. The website's map, every level opening. The key topics table. | Built, redone |
| Topic | A key topic's map | Boxes. "How much you cover" by month. What to do first. The map, pages that sell on the left and guides on the right. Every page, with the guides that feed each one in a fold. | Built, redone |
| Plan | Your plan, month by month | Boxes. Searches reached each month, stacked bars, with a pages-a-month choice (2, 4, 6 or 8). The plan's pages by month. | New |
| Links | Every link on a map | Boxes. Links each page needs. Every link: from, to, link words and whether you have it, with a Show filter. | New |
| Write | A page that sells, to write | Boxes. Why it's on your map. What the page needs: who it's for, headings, questions, words, proof. Its links. Is this right? Its searches. | New |
| Guide | A guide to write | As Write, with where it sends readers in place of proof. | New |
| Improve | A page you have that needs work | Boxes. Its place on Google by month. What to change. Its links. Is this right? Its searches. | New |
| Have | A page you have | Boxes. Its links. Is this right? Its searches. | Built, redone |
| Pages | Every page on your maps | Every page of every key topic, opened from the boxes. | Built, redone |
| Search | A search on a map | Searches a month, your place, the page it's on. | Built |

## How a map is made, searches first

Monthly, after the website's topic build, as today. Once by hand when a key topic is added or changed. Every step hands
on to the next and is watched, as `topicalMapsRun.ts` does today.

1. **Seeds.** For each key topic, up to 15 searches to start from: its name, what it covers (`keyTopics.covers`) and
   the website's own Search Console searches that name it. Code picks them, with no AI.
   *Changed 11 December 2026, after the first measure* (Anthony: "yes use jev on topical maps", and "Topics Compared uses
   competitors, topical maps does not"). The seeds now come first from the searches Jev sorted into the key topic on Topics
   Compared that the website itself is found for: one from each small topic in turn, the biggest first. Those searches all
   go into the pool too, before the bought ideas. A search only a tracked website is found for is never used. Search
   Console's searches and the key topic's own words fill any room left, and start the map where Topics Compared hasn't
   sorted the key topic yet. A map made the old way is made again, never carried on (`MAP_METHOD`).
   *Changed again the same day* (Anthony: "Use both"). The first measure, from the key topic's own words, had the detail
   he liked ("i lvoe the level of detail its eacegly what i wanted"): Flutter, cross-platform, sectors. The second, from
   Jev's sort alone, found the Android page and the cost guide but lost that detail. So a key topic now starts from up to
   15 searches of its own words and Search Console's, as the first did, then one from each of Jev's small topics in turn,
   up to 30 in all. The specialist gets up to 500 searches, the website's own sorted ones first.
2. **Ideas, bought by Visibility.** For each seed, Visibility's keyword ideas and questions
   (`research_ideas_terms` and `research_ideas_questions` in `keywordResearchCalls.ts`, kept in `researchIdeas`). Each
   comes with its searches a month. A seed bought in the last 90 days, for any company, isn't bought again. They come
   from Google's own figures, never from tracked websites.
3. **Clean, in code.** Leave out searches under the floor (10 a month, to agree), close spellings that share one Google
   figure (the fault found on 8 December 2026), other companies' names and searches already on another key topic's map.
   Each search left out keeps its reason.
4. **Group, by the specialist.** The Topical Authority specialist groups the searches into pages. It names each page and
   its kind (sells, guide or case study), its group (Platforms, Costs and the rest) and the page a guide sends readers to.
   Every search is placed once or left out with a reason. Checked in code: every search accounted for, names under 60
   characters, a guide only with searches and every group one of its key topic's.
5. **Google's first page, bought by Visibility.** For every search on the map, once a month, in Visibility's monthly
   collection (standard queue, kept in `siteSerpPages` with Google's questions and related searches). A search bought
   that month for any company isn't bought again.
6. **Check the groups.** Two searches on one page should share some of Google's top 10. A page whose searches share none
   is sent back to the specialist once, to split or move. This is only a check: grouping by Google's shared results alone
   made no sense for App development on 6 December 2026 (`topical-authority-plan-2026-12-06.md`).
7. **Match the website's pages, as today.** Code ranks the website's pages and Jev decides (`candidatesFor`,
   `oneClaimEach`, `sortOf`, `clientNamed`). A person's word wins (`insightMapChoices`).
8. **Status.** You have this: the page is on Google's first page for its main search. To improve: you have the page,
   and Google shows it past its first page for its main search or most of its searches. To write: no page.
9. **Briefs, by the specialist.** For each page to write or improve: who it's for, the headings to use, Google's
   questions to answer and the words to use, with proof to add or where it sends readers. A page to improve also gets what to
   change, from its own headings (step 3 of the new data, below). A brief is kept until its searches or its page change.
10. **Links, in code.** The rules drawn on the canvas:
    - each page that sells links to the key topic's main page and back;
    - a guide links to the page it sends readers to;
    - guides in one group link to each other;
    - a comparison links to both pages it compares;
    - a case study links to the page for its work.

    Link words come from the page linked to, its main search first, varied so no two links say the same. "You have it"
    comes from the website's own pages read, menu left out, never from Site audit's count alone (it drops a link when
    the menu links the same two pages).
11. **The plan, in code.** Pages to improve come first, as they're nearest Google's first page. Then the rest go by
    searches a month, with a page that sells counting half as much again as a guide. Six pages a month to start. A person
    can choose 2, 4, 6 or 8, and that choice is kept for the website.
12. **How much you cover.** Each month's map saves the share of its searches a month where Google shows the website on
    its first page, from step 5. The chart shows all 12 months. Months before the first map say "not checked yet". The
    canvas draws 12 months filled in: that's a stand-in, and the real chart fills a month at a time.

## New data, from the sections that own it

- **Visibility: ideas for every key topic.** Keyword research buys ideas today only when a person asks on its screen.
  It gains a way to buy them for a key topic's seeds with nobody there, kept and shared as now.
- **Visibility: Google's first page for every search on a map.** Today it's bought for tracked searches and for Topics'
  searches (`serp_google_top20`). The map's searches join the same monthly buy, so Google's questions, related searches
  and the website's place come with them.
- **Site audit: each page's headings and the links in its words.** Site audit keeps counts only today (`siteCrawlPages`:
  words, links in and out). Each month it reads each of the website's own pages, with the reader Topics uses
  (`utils/topicPages.ts`, Firecrawl, menu left out). The reads go where Topics keeps them (`topicPageReads`, by address
  and month), so a page is read once a month whoever needs it. Moving that table under Site audit's name is a tidy for
  later, not part of this build.

## What's saved

- `insightMapBuilds` gains the new steps (SEEDS, IDEAS, GROUP, RESULTS, CHECK, MATCH, BRIEF, LINKS, COVER), its cover
  figure and its spend by step.
- `insightMapPages` gains its group, its side (sells or the guides around them), the page it sends readers to, the
  third status (IMPROVE), its brief and its month in the plan. The three levels of the first map go.
- `insightMapLinks` (new): the build, from, to, link words, whether the website has it and the rule that asked for it.
- `insightMapLeftOut` (new): each search left out and why.
- `insightMapPace` (new): the pages a month a person chose for a website, by whom and when.
- Every read is through the company's hold, as `holdLists.ts` does. Keep rules: the last 3 maps a website, as now.
  Removing a website or a hold removes its maps, links and choices (`purgeHoldMaps`).
- The maps made on dev before this build are removed, and a new map is made once it's built.

## The build, in order

| # | What | Man-days |
| --- | --- | --- |
| 1 | Visibility: keyword ideas for a key topic, bought with nobody there, shared, 90 days | 2.5 |
| 2 | Visibility: Google's first page for every search on a map, in the monthly buy | 2 |
| 3 | Site audit: each page's headings and the links in its words, monthly | 4 |
| 4 | Tables, keep rules and removal | 1.5 |
| 5 | The map's new steps: seeds, ideas, clean, group and check | 5 |
| 6 | The three statuses, with today's matching and a person's word | 1.5 |
| 7 | Briefs and what to change on a page to improve | 4 |
| 8 | The link plan | 2.5 |
| 9 | The plan by month and the pages-a-month choice | 1.5 |
| 10 | How much you cover, month by month | 1.5 |
| 11 | Spend caps, the run log and the cost of each step | 1 |
| 12 | Reads for the 10 pages, at real scale | 3 |
| 13 | Kit: the map open at every level with sides that stay put, and the links chart on a page | 2 |
| 14 | The 10 pages | 10.5 |
| 15 | The eye and Ask Hakken on all 10 pages | 5 |
| 16 | Words in English and Italian, reading age 12, a fresh reader | 1.5 |
| 17 | Tests | 4 |
| 18 | Checked through his menu at 1,330 and 3,200 wide, every chart pointed at | 1 |
| 19 | Measured on one key topic, then Ronins' map, read page by page | 3 |
| | **Total** | **57** |

Step 14 by page: Main 1, a key topic 1.5, the plan 1.5, links 1.5, a page to write and a guide 2.5 and a page to
improve 1.5. A page you have, every page and a search take 1 between them.

Notes on the steps:

- **Step 13.** `PageMindMap` is in the kit. It gains every level opening where it sits, with each branch keeping its
  side. The links chart on a page (`LinkChart` on the canvas) is new to the kit and is named to Anthony before it's
  built. The plan's bars use `SiteBarChart`, stacked.
- **Step 15.** Each page gets its own findings (`pageOwnFindings`), tested on every period the date menu offers. The
  Ask Hakken read is wired the same day. The search page keeps the Insights stand-in, as today.
- **Step 17.** Backend:
  - the build on saved data;
  - every search placed or left out;
  - the person's word kept;
  - the plan's order;
  - the link rules;
  - reads through the hold;
  - a stopped build carrying on.

  The look of each page:
  - links, hovers and the map opening and closing at every level;
  - sides that don't move.

  The drift tests: tables, chart hover and chart size.
- **Step 19.** Nothing is bought for Ronins before one key topic is measured and its price and time are said to him.
  Read every page and every brief on the map before calling it good, as on 11 December 2026, when four rounds of fixes
  came from reading.

## What it costs to run

From purchases already saved on dev (`seoDataPulls`, read 11 December 2026). Nothing has been measured on a real key
topic yet, so every figure here is an estimate until step 19.

| Part | Price saved on dev | Ronins' first map | A month after |
| --- | --- | --- | --- |
| Keyword ideas and questions | about $0.012 to $0.014 a seed, each | about $3.50 | about $1.20 (every 90 days) |
| Google's first page | $0.0006 a search | about $1.50 | about $1.50 |
| The specialist's grouping | about $0.14 a key topic for the first map's pages, more for a bigger ask | about $3 | changed key topics only |
| Jev's matching | about $0.00004 a page | under 1 cent | under 1 cent |
| Briefs | Topics' briefs, $9.78 for 9 topics | about $10 to $15 | new or changed pages only |
| Page reads | not yet measured | measured in step 3 | measured in step 3 |
| **In all** | | **about $18 to $23, plus page reads** | **about $3 to $5, plus page reads** |

The spend cap is $3 a map today (`MAP_MOST_USD`). A first map needs more. The cap he chooses goes in step 11.

**Decided 12 December 2026: making a map charges no credits.** Anthony: "The topical maps generation is part of the core
software fee". What a map buys is marked `coreFee` (`askMapResultsFor`, `askVolumesFor`), and `creditPullSettled` charges
no company for it; its cost stays on each request for the platform's own sums. Until then each of a map's Google searches
was its own line on the statement under Visibility, a credit each: Ronins' first map was charged 3,087 credits for $1.85
of searches. The map's keyword ideas, the specialist and Jev were never charged; the ideas are marked too, so they never
can be. The eye on a map's page is still a press of the eye, charged as one.

Then: "Topics compared is the same", and "The eye press is credits the map generation is not". Topics Compared's monthly
check reads Visibility's saved searches and buys nothing, and its AI was never charged. The Google pages bought live to
draw its canvas (`topicalAuthorityGather.ts`) were charged on 6 December, 649 credits to Ronins; they're marked
`coreFee` now too. In Insights only a press of the eye is charged.

**Decided 11 December 2026.** A first map may spend $50 (Anthony: "$50 for the fist one"; `FIRST_MAP_MOST_USD`). I had set $25 and $8 myself without asking, and he said "i nver asekd for a cap hence asking". A month's map may spend $15 (Anthony: "$15"; `MONTH_MAP_MOST_USD`).

**The time it takes.** Ronins' first map took 23 minutes, most of it waiting for Visibility's figures. Searches first
adds the ideas, Google's results and the briefs, so a first map should take one to two hours. It runs by itself. The
time is measured in step 19 and said to him with the price.

**Measured, 11 December 2026: Mobile apps on ronins.co.uk** (step 19). One key topic costs about $1.60 and takes about 12
minutes: keyword ideas $0.48, the specialist's grouping $0.32, the check against Google $0.21, briefs $0.51 and Google's
first pages $0.05. Only 5 of the website's pages were read for it, so page reads are still unmeasured. Spent in all today:
$1.79, with a first run stopped by hand after grouping. The map made 23 pages (16 that sell, 6 guides and a case study),
22 briefs, 74 links and a plan from January to April 2027.

Found by reading it, and fixed:
- Searches in another word order with one Google figure ("android auto apps", "apps android auto") weren't merged.
- The specialist was handed the most searched overall, so the key topic's name gave 290 of its 300 searches, phone users'
  how-tos, and 233 agency searches were never seen. It now gets a fair share from each starting search in turn: 156 agency
  searches instead of 10.
- The key topic's main page lost /mobile-app-developers/ to "Custom mobile app developers". The address is now matched to
  a page's main search as well as its name.
- "mobile app developer near me", a starting search, was left out as a search for one company's website.
- The specialist wasn't told the business's offices, so nothing kept city pages to places with an office. It's now given
  them from Local's own Google profiles.

Also found: there's no Android page, though Ronins has /android-app-development/, and no cost guide, though 8 briefs
answer "How much does it cost to have an app made in the UK?". The starting searches came only from the key topic's
name, what it covers and Search Console searches that hold its name, so neither was searched for. Fixed by starting
from Jev's sort (step 1). Ronins is found for 184 of the 470 searches Jev sorted into Mobile apps, in 14 small topics,
including 52 cost searches and an Android one. A second measure waits on his word.

## Rules every part follows

- Reading age 12, with no em dashes and no comma before the "and" that ends a list.
- One table a page, and tables lean: the name and five columns at most.
- Filters are tick lists. No view switches.
- Every chart has a hover, and no chart stretches with the screen.
- Nothing hidden: every name, row and box opens its detail.
- No pills. Status is a line icon and words.
- No tracked websites.
- Respect Google's and DataForSEO's limits, and never retry a refusal in a loop.

## Every limit in the map's code

Anthony, 11 December 2026: "why these fuckign caps taht are hidden", then "all the fuckign time hidden". The rule since 13
October 2026 is that a plan names every limit it adds, and this plan named none. Every number below was set by me on 10 or
11 December without his say, apart from the two spend caps. Each is his to keep, change or take off.

What changes what's on a map:

| Limit | Value | Where | What it does |
|---|---|---|---|
| Starting searches | 30 a key topic, 15 of them from its own words and Search Console | `SEEDS_MOST`, `WORD_SEEDS_MOST` | **His, 11 December ("Use both").** Keyword ideas are bought for these only, about 3 cents each. At 15 from Jev's sort alone, Mobile apps' second measure lost Flutter, cross-platform and Sectors. |
| Ideas a starting search | 100 | `IDEAS_A_SEED` | Visibility's keyword ideas taken for each, the most searched first. |
| Searches to the specialist | 500 a key topic | `POOL_MOST` | **His, 11 December ("Use both").** The website's own sorted searches go first, then a fair share from each starting search. The rest are left out. At 300 it cut the second measure's detail. A key topic with more than 500 searches the website is found for would leave no room for new ones: not yet asked. |
| Words in a starting search | 5 at most | `SEED_WORDS_MOST` | "how much does an app cost" can't start a map. |
| Smallest search | 10 a month | `SEARCH_FLOOR` | Under it, a search is left out. |
| Pages, groups | 120 pages, 8 groups a key topic | `FULL_PAGES_MOST`, `GROUPS_MOST` | The specialist is told no more. |
| The website's pages shown | 60, the most clicked | `OWN_PAGES` | Pages that sell the specialist is told about. |
| Pages read | 400 a map | `READS_MOST` | The website's pages read for links and words. |
| Search Console searches | 400 | `CONSOLE_SEARCHES` | Read to match pages and find starting searches. |
| Wait for Google | 1 hour | `RESULTS_MOST_WAIT_MS` | Then the map goes on, and searches with no first page miss Google's check. |
| Ideas kept | 90 days | `IDEAS_FRESH_DAYS` | Then bought again. |
| Plan's pace | 6 pages a month to start | `PACE_START` | Pages given a month in the plan. |
| Links beside a page | 6 | `SIBLINGS_MOST` | Links to pages in the same group. |
| Names | 60 characters, 40 for a group | `NAME_MOST`, `GROUP_NAME_MOST` | Longer names are sent back. |
| The specialist's time | 5 minutes to group, 3 a brief | `GROUP_ASK_MS`, `BRIEF_ASK_MS` | Then it's asked again, and after the last try the key topic is left off. |
| The specialist's answer | 24,000 tokens to group, 12,000 a brief | `GROUP_TOKENS`, `BRIEF_TOKENS` | Longer answers are cut off by the model. |
| Restarts | 2 | `MOST_RESTARTS` | A stuck step begun again twice, then the map stops. |

What's kept: 3 maps a website (`BUILDS_KEPT`), 3,000 left-out searches a key topic (`LEFT_OUT_MOST`), 12 months on
charts and 13 of cover (`CHART_MONTHS`, `COVER_MONTHS`). A map's pages and links have no cap since 12 December 2026:
`MOST_MAP_PAGES` (2,400) and `MOST_TOPIC_LINKS` (4,000) went when the reads were made to go a part at a time.

How much at once, which changes nothing on the map: `RESULTS_AT_ONCE`, `RESULTS_ASKED_AT_ONCE` (400 searches asked for
Google's first page a piece, added 12 December 2026), `SAVED_AT_ONCE`,
`SORTED_A_PART`, `READ_STEP_MS`, `RESULTS_LOOK_MS`, `WATCH_MS`.

His: $50 a first map, $15 a month (`FIRST_MAP_MOST_USD`, `MONTH_MAP_MOST_USD`).

Found by the check (`src/insights-limits-drift.test.ts`) the same day, also set by me and not agreed. Twelve were bare numbers
in the code until then, and now have names.

| Limit | Value | Where | What it does |
|---|---|---|---|
| A brief's ask | 30 headings, 8 Google questions, 10 related searches | `HEADINGS_SHOWN`, `GOOGLE_QUESTIONS_SHOWN`, `RELATED_SHOWN` | What the specialist is given to write a brief from. |
| A brief | 10 headings, 6 questions, 12 words, 5 proofs, 6 changes, 80 characters a heading | `HEADINGS_MOST`, `QUESTIONS_MOST`, `WORDS_MOST`, `PROOF_MOST`, `CHANGE_MOST`, `HEADING_MOST` | The rest of the specialist's brief is dropped. |
| Pages a brief ask | 8 | `BRIEFS_AT_ONCE` | Briefs written in one ask. |
| Google's results | the top 10 | `TOP_RESULTS` | Results read from each first page. |
| Jev's matching | 15 Search Console searches a page; 1,500 pages and 40 searches each read | `CONSOLE_SHOWN`, `SC_PAGES`, `SC_SEARCHES_A_PAGE` | What Jev and the matching see of the website's pages. |
| Examples sent back | 5 | `FAULT_EXAMPLES` | Searches named when the specialist left some off. |
| Page keys | 80 characters | `KEY_LENGTH` | A page's key, made from its name. |
| The first maps | $3 a map, 80 searches a key topic, 24 pages, 8 searches a page, 2 minutes and 6,000 tokens an ask, an hour for figures | `MAP_MOST_USD`, `TOPIC_SEARCHES`, `PAGES_MOST`, `SEARCHES_MOST`, `ASK_MS`, `MAP_TOKENS`, `VOLUMES_LOOK_MS`, `VOLUMES_MOST_WAIT_MS` | The map before searches first, still in the code. |
| Topics Compared read | 100 groups, 400 keywords a small topic | `TOPIC_GROUPS_READ`, `KEYWORDS_A_TOPIC` | For the first maps' asks. |
| The eye on a map | 8 findings, 50 searches and 3 pages at least | `MOST`, `SEARCHES_LEAST`, `PAGES_LEAST` | What the eye says about a map. |
| A removed website | 50 maps, 10 plans | `PURGE_BUILDS`, `PURGE_PACE` | Deleted with it. Its covers, places and choices all go, 500 at a time (since 12 December 2026; `PURGE_COVERS` and `PURGE_PLACES` left some behind). |
| Old covers and places | 50 and 20 at a time | `OLD_COVERS_AT_ONCE`, `OLD_PLACES_AT_ONCE` | Deleted past the months kept, as a map is saved. |
| A dropped map | 500 rows at a time, until none are left | `DROP_AT_ONCE` | Changes nothing. |
| The run's log | 20,000 characters of what was sent | `SENT_KEPT_CHARS` | What's kept of each DataForSEO ask. |
| Jev's check on searches | 6 minutes a step, then it hands on; 12 named in the log | `JEV_STEP_MS`, `LOG_EXAMPLES` | Added 12 December 2026. Every search is still asked: a key topic's step hands on to itself until all are. The log names the 12 most searched Jev left out. |

Not limits: prices (`FIRST_PAGE_USD`, `VOLUME_REQUEST_USD`), a day (`DAY_MS`), how a map's searches were chosen
(`MAP_METHOD`), how much a page that sells and a case study count in cover (`SELLS_WEIGHT`, `CASE_WEIGHT`) and Hakken's
reading age (`WHY_READING_AGE`).

## Open questions

Each is asked when its step starts, with a real example and reply words.

1. **The spend cap for a map.** Today's cap is $3. Searches first needs about $18 to $23 for Ronins' first map and
   about $3 to $5 a month after, with page reads still to measure.
2. **The floor for a search.** A search under 10 a month is left out. A lower floor makes bigger maps and costs more.
3. **Searches left out.** They're kept with their reasons. They aren't drawn on the canvas, so showing them would be a
   new part to draw first.
4. **How often ideas are bought again.** Every 90 days in this plan. Monthly costs about $3.50 a month.

## Progress

Overall: about 75%, 11 December 2026 (end of day). Steps 1 to 18 are built on dev, uncommitted, and tested, and every
page was checked in his Chrome at 1,330 and 3,200 wide. They have only run on the old Ronins map, which has no
briefs, links, months or Google checks, so most of what's new hasn't been seen on real figures. The mind map shows
every level: each main page first in its first Sells group, each page's searches under it, and "Open every level".
The spend caps are his: $50 a first map, $15 a month. Left: step 19, one key topic measured, then Ronins' whole map,
read page by page, with the fixes that reading finds. Open questions 2 to 4 are built with the plan's choices (a floor
of 10 a month, searches left out not shown, ideas every 90 days) and wait on his say.

### The cleaning, 12 December 2026

Anthony asked whether the two ways of starting a map were merged ("we were supposed to be merging them to do both"). They
are: `seedsFor` starts from the key topic's own words and Search Console's searches, then Jev's small topics, method 3. It
has never finished a map. Its only run, for all nine of Ronins' key topics on 11 December, was stopped by hand after
buying ideas for AI, Branding and Ecommerce ($2.75, build `h18svjkg…`).

What it handed the specialist was weak. Read again from the saved ideas, with nothing bought:

- AI: "gimi ai", "gmni ai" and "chaude ai" at 1,000,000 a month each, misspellings Google gives Gemini's and Claude's
  figure. Also "ai checker", "janitor ai" and home automation.
- Branding: "rayban branding", "oreo branding" and "smirnoff branding", graphic design jobs and free logo makers.
- Ecommerce: "pound shops online", "charity online shops", "shopify stock" and "is shopify down".

Most of it comes from the one word starting searches: "ai", "automation", "branding", "shopify" and "online shops".

Fixed in code the same day (Anthony: "Yes, fix it"), tested on the saved ideas:

- A letter typed alone changes nothing: "logo design d" and "design logo s" are "logo design" at 14,800.
- A plural in "ies" is the word: "graphic design agencies london" is "graphic design agency london" at 320.
- A seed or a search the website is found for keeps its own wording when another way of writing it shares its figure.

That merges 73 more repeats across the three key topics and lets other searches into the 500. Tried and taken out: two
words two letters apart counted as one spelling. It caught "gimi ai", but also made "dublin" "dubai", "ikea" "nike" and
"ai agent" "ai agency".

The rest is a judgement code can't make: whether someone searching it could want a page on the business's website.

### Jev's check on each search, 12 December 2026

Built the same day (Anthony: "Yes, build it"). Jev now checks a key topic's searches before the specialist gets its 500.
It's asked "Is this search for the business's work?" (`insights.map-search`, in Admin → Decisions). The seeds and the
searches the website is found for aren't asked about. A no leaves a search out, with Jev's reason. Where Jev isn't sure,
its likeliest answer counts. Its key topic sort works the same way, as nobody is asked in the middle of a map. Where Jev
can't be reached, a search is kept. With the check off, nothing is asked.

Jev's answers are kept with the map (`insightMapFits`). The next map of the website asks only about new searches. A change
to the key topic, the question's words or what the business does asks again. A step asks for 6 minutes, then hands on
(`JEV_STEP_MS`). `topicalMapsFullRun:cleanAgainInternal` cleans a key topic again from the ideas already bought. It asks
Jev and buys nothing. That's how the three below were tried.

Tried on the map stopped on 11 December, from the searches already bought: 2,636 searches asked, $0.068.

| Key topic | Asked | Left out by Jev | Not sure, left out | The 500 |
|---|---|---|---|---|
| AI | 1,276 | 350 | 209 | 115 changed. Out: "gimi ai", "gemini ai", "claude ai", "janitor ai", "liverpool ai", home automation, software testing. In: "what is ai automation", "ai consulting services", "ai chatbots for website". |
| Branding | 915 | 251 | 136 | 158 changed. Out: "rayban branding", "oreo branding", graphic design jobs, courses, free logo makers. In: "how much does logo design cost", "brand audit", "graphic design agency". |
| Ecommerce | 445 | 166 | 67 | 465 became 291, as its ideas ran out. Out: "pound shops online", "shopify share value", "is shopify down", flower and clothes shops. |

Some weak ones are still in, as Jev said yes. AI keeps "copilot ai", "humanize ai" and "ai check". Branding keeps "how to
design own logo". Some good ones went, as Jev leaned no. They include "graphic design agency manchester" (0.38) and
"woocommerce agency birmingham" (0.48). Should an agency in another town be on Ronins' map? Anthony, 12 December 2026:
"Leave them out". Jev's question stays as it is, and nothing was asked again.

### No advice in the map, 12 December 2026

Anthony: "we are NOT fuckgin doing this", then "this is on demand through teh eyey". The full map no longer writes a brief
for any page. After reading the website's pages it goes straight to the links, the plan and the cover. A map stopped at
the old brief step finishes without one. The eye will give a page's advice when it's pressed
(`advice-in-ask-hakken-2026-12-12.md`). Old briefs on maps already made still show until that plan takes them off.

What the full map of Ronins' nine key topics should cost now, from what Mobile apps' finished map spent:

| Part | Mobile apps, 11 December | Ronins' nine now |
|---|---|---|
| Searches bought | $0.49 for 15 starting searches | Up to $4.80. AI, Branding, Ecommerce and Mobile apps are held, so 5 key topics of up to 30 each. |
| The specialist making the map | $0.35 | About $4, for 500 searches a key topic |
| Google's first pages | $0.12 | About $2 |
| Jev | Under a cent | About 20 cents |
| Advice | $0.36 | None |
| In all | $1.31 | About $11 |

### A cheaper model for the specialist, tried, 12 December 2026

The specialist making the map uses Gemini 4 Neon. Gemini 4 Hydrogen costs about half as much. It was asked for Mobile apps'
map from the same 300 searches Neon had on 11 December. Nothing was bought or saved to the map. The two tries cost 19
cents in all.

| | Neon, Low thinking | Hydrogen, Low | Hydrogen, Medium |
|---|---|---|---|
| Cost of the ask | $0.19 | $0.06 | $0.13 |
| Pages | 14 | 16 | 18 |
| Web app searches on the map | 0 | 34 | 0 |
| Reasons too hard to read | 0 | 15 | 3 |
| Pages that share no search with Google's top 10 | 11 | 13 | 11 |

On Low, Hydrogen put a web apps page on the Mobile apps map. On Medium it split "How to build a mobile app" into five
small guides of one or two searches each. With the asks sent back, it would save under $1 on Ronins' nine key topics.

Anthony: "Keep Neon". The specialist stays on Gemini 4 Neon.

### The first full map, 12 December 2026

Anthony said "do it", and Ronins' map of all nine key topics was made from 09:44 to 11:40. It cost $9.65: $3.92 for the
searches, $3.87 for the specialist's grouping and $1.85 for Google's first pages. It has 227 pages: 12 Ronins has, 57 to
improve and 158 to write. The specialist's limit was raised to $12 for the run, and put back to $3 after it.

Google's first page came for 2,575 of the 3,141 searches within the hour the map waits, so the map went on without the
rest. The wait wrote nothing to the run log, and the hourly sweep closes a run silent for 20 minutes, so the run was
closed at 11:36. The check after it then couldn't ask the specialist. On every key topic, some pages had searches that
share none of Google's top 10. They stay as the specialist first grouped them. Asking again for all nine would cost about
$5 to $7, and waits for Anthony's go.

Fixed the same day: each step of a map, a wait included, now marks its run as moving (`stepInternal`,
`convex/topicalMaps.ts`), so a wait can't read as a dead run.

The map's reads of up to 2,400 pages (`MOST_MAP_PAGES`), 3,000 searches left out (`LEFT_OUT_MOST`) and 4,000 links
(`MOST_TOPIC_LINKS`) put 20 reads over 1,000 rows, past the count `src/analytics-read-drift.test.ts` allows (115). They
came in with the full map (8f9de13c). Anthony: "Go", the same day, to reading them in smaller parts. Each now reads a part
at a time as the database hands rows on, keeping only the fields it uses (`eachRow`, `dropEach`, `convex/topicalMaps.ts`).
A page found by its key reads that one row (`mapPageOf`), and a page's links read only its own. Deleting goes 500 at a
time. Nothing is cut short and no limit was added: the page and link caps went. The count is 114.

### The key topic's own words go to Jev too, 12 December 2026

The first paid press on the eye found Ronins' Shopify development agency page counting 201,000 searches a month for
"shopify", which came from Ecommerce's own words ("Online shops, Shopify and WooCommerce"). Those words skipped Jev's
check. Anthony: "Check them". Now Jev is asked about a key topic's name and the parts of what it covers, as about any
other search (`ownWords`, `convex/utils/topicalMapsFull.ts`). The searches the website is found for still stay whatever
Jev says.

Asked on Ecommerce's saved searches the same day, changing nothing, Jev said yes to all four: "ecommerce" 0.94, "online
shops" 0.91, "shopify" 0.84 and "woocommerce" 0.82. Someone typing "shopify" may want to learn what it is, which the
"What is Shopify and how does it work" guide answers. So "shopify" stayed on. Anthony: "I don't think shopify is a target phrase for us alone".

### A single name in what a key topic covers is never a search on its map, 12 December 2026

Asking Jev a stricter question went too far: tried on Ecommerce's 449 searches, it said no to "shopify" (0.07) and
"woocommerce" (0.08), but also to 47 searches about them, such as "what is shopify" (4,400 a month) and "is woocommerce
free". The question was put back as it was. Instead a rule in code: a single word among what a key topic covers, such as
"Shopify" in "Online shops, Shopify and WooCommerce", starts the topic's searches but is left off its map, saying "It's a
product's name on its own. People searching it want the product, not this business." (`bareNames`, `BARE_NAME`). The key topic's own name is never
one. Searches about the name stay: tried on Ecommerce, "shopify" and "woocommerce" were left off, and "what is shopify",
"shopify or woocommerce", "woocommerce agency" stayed.

A key topic that hasn't changed is carried on to the next map without being made again, so the rule is applied to the
carried pages too (`carriedTopicInternal`): the name comes off its page, is listed as left out, and the page's most searched
search left becomes its main one, whose Google first page sets its status as usual. A page the rule would empty is made
again. On Ronins' next map the Shopify development agency page loses "shopify" (201,000 a month) and WooCommerce
development agency loses "woocommerce" (6,600). Today's map is unchanged: both were those pages' main searches, so their
status came from them.

Trying it cost a few cents of Jev's answers: the stricter question was asked of 449 searches, and with the old question
back all 447 were asked again, as Jev's newest answer to each was the stricter one's.
