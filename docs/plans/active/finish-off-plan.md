# Finishing off — everything outstanding, 2026-10-05

One list of everything left from the usage credits and collection work of
2026-10-05, in the order to do it, with the days each takes. Anthony: "I think
we need one single plan to finish it all off … with everything outstanding and
man days so we can work through."

Built and saved locally on `dev` today, not pushed: usage credits steps 1, 2,
3 and 6 with UK time (`usage-credits-plan.md`), and collection progress — the
continuous sender, five AI questions at once, $3 a website and $100 a day, and
Collecting now (`collection-progress-plan.md`, commit `87373c41`).

**Status, 2026-10-05, 21:00 — items 1 to 15, 2E and store less round two
built, saved locally on `dev` and run on the dev deployment; nothing pushed
(GitHub was down). Left: item 16, the release, on Anthony's word.** Earlier:
**built and saved locally on `dev`, not pushed:**
items 1, 2 and 13. Item 2's change to the figures already kept is one script,
run on each deployment — counted first (`go: false`), then done (`go: true`):
`npx convex run searchConsoleTidy:tidyKeptFigures '{"go": false}'`. It removes
the copies of a country nearly all of a website's searches, turns every page
address kept into a reference, rolls image search's past days into their
weeks, and builds each website's periods again; it is also item 12's Search
Console part.

## The list

| # | What | Why | Days |
|---|---|---|---|
| **Search Console** | | | |
| 1 | **Big websites' figures** — read stored days a page at a time (built, not saved), then find why morehandles.co.uk's rebuild still failed after five minutes, and if it is memory or time, build each period one at a time | morehandles.co.uk's Search Console screens are blank: its 2.88 million rows were stored, but adding them up broke | 0.5–2 |
| 2 | **Store less, lose nothing** — A: each page address once, lines point to it; B: no country copy when that country is nearly all the traffic (the screen says "all countries"); C: image search kept weekly, not daily. D, days into weeks: **kept at 90 days, unchanged**. Today's stored data converted, not downloaded again | about 330 MB for morehandles.co.uk's 90 days, two thirds of it repeats; also what makes item 1 fragile | 2.5 |
| **Credits and real cost** | | | |
| 2E | **Twelve months kept once while it is the 90 days** (agreed 2026-10-05: "yes please") — a website holding no more than 90 days has the same days in both, so twelve months' lists were the 90 days' again: 138 MB of morehandles.co.uk's 453 MB of ready-made periods. Its slot now keeps one empty part saying its days, and the screens read the 90 days | measured on dev after item 2: 608 MB, the periods untouched | 0.5 |
| 3 | **Credits count what came back**, not what was asked for — rows returned, pages crawled — and today's charges counted again | Conterra Ops showed 602 credits for $13 of work; conterraops.com alone 86 for $1.73, because each list was counted as 1,000 rows and each crawl as 1,000 pages | 1 |
| 3a | **10,000 credits a month, for now** (Anthony, 2026-10-05: "make the credits default 10,000 credits per month for the moment") — the platform default raised from 1,000; a "Credits a month" box on Admin → Settings → Credit prices so it can be changed there; and October's plan credits raised to 10,000 for the companies already given 1,000 | a company's monthly credits are its plan's own figure, else the platform default — no plan has one and neither has a box today; October's 1,000 is already granted to Conterra Ops and Period House Group, so the default alone would only show from November | 0.25 |
| 4 | **Usage shows credits while a collection runs**, as "being counted", not nothing until it closes | Period House Group's Usage is empty: its collection waits on one site crawl (corston.com, out since 15:44) | 1 |
| 5 | **A crawl's refund recorded** — DataForSEO takes $1.50 for 1,000 pages and refunds the pages not crawled; record pages crawled × $0.0015 once it finishes | our records say $21 for today's 14 crawls; they really cost about $5.21 | 0.5 |
| **Site crawls** | | | |
| 6 | **Competitors are not crawled** (decided 2026-10-05), and a company's own sites **once every 30 days whatever starts it**, Collect now included. A competitor's Site audit says it is not crawled | Anthony: "we don't need these for competitors — we are benchmarking traffic, keywords, AI search, pages etc for competitors". Those come from other requests; the crawl feeds only a company's own sites' Site audit, page list and AI search checks, each already off for competitors. Today about $5.19 of the $5.21 the crawls really cost was competitors | 0.75 |
| 6a | **Nothing bought again while it is fresh** — Collect now, and a monthly run soon after one, reuse what was bought in the last days rather than buying it all again (agreed 2026-10-05) | a monthly company's run buys everything; Collect now pressed twice in a day buys it twice (about $31 for today's two), and 15 October would buy again what 5 October bought | 0.5 |
| 6b | **Competitors: only what benchmarking needs** (agreed 2026-10-05) — links: the summary and the linking websites only (Anthony: "we don't need every backlink for a competitor, just the linking domains"); keywords: the top 1,000 ("happy with 1,000"); no "who competes with it" | each competitor had all 8 link requests a month, its keyword list bought page after page, and its own competitors asked for | 0.5 |
| 6c | **Less often where the data barely changes** (agreed 2026-10-05) — link lists (linking websites, every link, one per site, broken links, gained and lost) once a month, not weekly, for every website; competitors' keyword lists once a month, not every run; "its competitors" for a company's own site once a month. Unchanged: link totals and keyword totals every run (the trend charts' points), tracked keyword rankings and AI questions every run (they change constantly, and are the product) | measured on ronins.co.uk and four competitors since 1 September: linking websites move about 1–2% a week, links 1–3%, website strength about 0%, keyword counts 2–3%; estimated traffic jumps because it is an estimate. About $4 a month saved for a Weekly company with 7 competitors, a third of its bill, more for a Daily one | 0.5 |
| 7 | **Say when a crawl was turned away** — "crawled 1 page: the website probably blocked the crawler" — rather than an empty site audit | 7 of today's 14 crawls stopped at one page, morehandles.co.uk among them | 0.5 |
| **Loose ends from today** | | | |
| 8 | Usage Overview's two tables sort by their headings | the one Usage gap against the table rules | 0.5 |
| 9 | A keyword lookup that buys nothing is not charged | it is charged today | 0.25 |
| 10 | The Statement reads past 900 lines in a month | it stops at 900 today | 0.5 |
| 11 | The browser smoke tests, before any push | not run: they need port 3000, where the dev server runs | 0.1 |
| 12 | **Clear out what is no longer collected, across every website on the platform** (Anthony, 2026-10-05: every website, not only those added today) — a script, run once on dev and once on production: a count of what it would remove first, then the removal in small pages. Competitors' crawls and their pages; competitors' link lists other than linking websites; competitors' keyword pages past 1,000; competitors' "who competes with it"; Search Console's country copies no longer kept; image search's days once kept weekly. Never a website a company owns, even where another company tracks it | Anthony: "we need to clean out the database too for all the things we are stopping collecting, and that will need a script" | 1 |
| **Found missing, 2026-10-05** | | | |
| 13 | **Tell someone when it stops for a person** — a notification to super admins (the bell, and email) when the Collector stops at the day's ceiling or DataForSEO refuses the account, saying what to do | "Needs you" shows only on Collection pipeline; reached at night, nobody sees it until morning | 0.5 |
| 14 | **Competitors' screens say what is not collected** — the link tabs no longer bought for a competitor (every link, broken links, gained and lost, link words, linking servers) say so, and its keyword list says "top 1,000" | after 6b and 6c those tabs would sit empty, or show months-old figures, with no reason given | 0.5 |
| 15 | **Cost forecasts follow the new rules** — a company's Runs and cost estimate (`seoRunEstimate.ts`) and Usage's Coming up | both forecast from today's rules: weekly link lists, competitors' full link lists and crawls; they would overstate every company's cost | 0.5 |
| 16 | **Release** — push to `dev` (GitHub's check), then a pull request to `main` and the deploy, each on your word; then on production: the Collector's $3 and $100, 10,000 credits a month, the clear-out script (item 12), and every website's Search Console figures rebuilt | production has none of today's work, and its Collector reads its old $15 as a limit per website | 0.5 |
| | **Total** | | **12.85–14.35** |

## Your decisions — no building days

- **Conterra Ops' setup** — it has no AI questions and no tracked keywords, so
  its AI mentions are blank; and the countries its Search Console keeps ready
  are Iraq and Yemen, which looks like a market set by mistake.
- **When to push** — item 16, on your word each time.
- **Credit prices, after item 3** — once credits count what came back, look
  over Admin → Settings → Credit prices: each line's suggested price is worked
  out from its real cost, and some will want to change.
- **Keep only a website's top searches from Search Console?** (asked
  2026-10-05; Anthony: "not sure on this" — nothing built.) Measured on dev
  (`searchConsoleTidy:keptSize`, `searchCapEstimate`): morehandles.co.uk's
  Search Console takes **830 MB** — the ready-made period lists 453 MB, the
  kept search-and-page lines 143 MB for all countries and 126 MB for the UK,
  image search 47 MB, the first- and last-seen register 60 MB. Its last 90
  days hold 64,360 searches and 926,800 lines; only 3,224 searches (5%) were
  ever clicked. Top 1,000: 71% of clicks, 31% of showings, 10% of lines
  (~130 MB). Top 2,000: 84%, 40%, 18% (~190 MB). Every clicked search: 100%
  of clicks, ~20% of lines (~200 MB). Top 5,000: 100%, 64%, 40% (~360 MB).
  The website's and each page's totals stay exact whatever is chosen. About
  1.5 days, plus converting what is kept. The UK is 78% of morehandles.co.uk's
  showings and 73% of ronins.co.uk's — under item 2B's 90% — so no country
  copy is removed on dev today.
- **Parked until the cost audit** — usage credits steps 4 (Purchases, Top up,
  Stripe; about 3 days) and 5 (switching charging on; about 1.5 days), and
  counting other agents' model costs (about 1 day).

## Store less, round two (agreed 2026-10-05, evening)

Measured on dev: morehandles.co.uk's Search Console was 830 MB at the start
of the evening, 608 MB after item 2 and 471 MB after item 2E. Anthony agreed
these five, by the letters he was shown (an image of what each changes on
screen, `C-E-F-explained.png`):

| | What | Saves on morehandles.co.uk (est.) | Days |
|---|---|---|---|
| A | Google Images keeps its totals and pages, not each image search | ~110 MB | 0.5 |
| E | The click-through lists (one search's pages, one page's searches) keep no "period before", so show no % change; the main lists keep theirs | ~40 MB | 0.5 |
| F | "New and lost" kept for web search, all countries, only | ~30 MB | 0.5 |
| C | Page numbers, not addresses, inside the ready-made periods; screens unchanged | ~60 MB | 1.5 |
| D | Keep a search only if it got a click, is tracked, ranks in the top 20, or two or more of the website's pages were shown for it — Almost there and Pages competing stay whole (Anthony: "we need almost there and competing pages; missed demand we don't need") | ~20 MB | 1.5 |

| G | Weeks kept as weeks to six months, then months — was a year of weeks (Anthony: "months 4, 5 and 6 weekly … that will also save space"). Saves nothing today, every website holding 90 days; about 30 MB a year on morehandles.co.uk once it holds more. A chart by week reaching past six months is shown by month, as one by day past 90 days is shown by week | — | 0.25 |

Estimated end: about 210 MB.

**Built — 2026-10-05, evening (local on `dev`, loaded and run on the dev
deployment, not pushed):** A (`LISTS_OF.image` keeps no pairs; the screens
say "Searches aren't kept for Google Images…"), C (one keyword's pages and one
page's keywords keep page numbers; the lists read whole keep addresses —
turning them back on every screen view would read more than it saves), D
(`searchConsoleKeep.ts`), E, F ("New and lost is kept for Web, all
countries…") and G (weeks to six months; a weekly chart past them shown by
month). The tidy (`searchConsoleTidy:tidyKeptFigures`) carries each one's
change to what is kept; on dev it removed 70,092 Google Images search
records, 96,271 New and lost records and 404,824 lines and register rows of
searches not kept. Two faults found on dev and fixed on the way: a kept
record's page numbers were looked up one by one inside a query (the rebuild
outran a query's second), and a period's old parts were read whole before
being replaced (past 16 MB for morehandles.co.uk). The full local gate
passed — `verify:env`, `lint:all`, `check` (6,430 tests), `test:coverage`,
`coverage:check`, the browser smoke tests (19) and `build`. Each is measured on dev as it is built
(`searchConsoleTidy:keptSize`, `searchKeepEstimate`). Not agreed: a
country read as all countries from 75% (B: "the UK searches are 50% of all
countries for ronins").

**D superseded — 18 November 2026.** Anthony dropped D ("You do it", to
"keep every search in the kept lists"). Judged day by day, it left More
Handles' Keywords for October at 26,652 keywords where Google, asked for the
same days, gave 30,962. Every search is kept again, the days kept were asked
of Google again for their searches, and the periods were built again. A, C,
E, F and G stand. The record is PRODUCT.md's change log for 18 November 2026.

## Cost review, first items — built 2026-10-05 (night), and the next

Agreed by Anthony on 2026-10-05 from the list of better ways ("lets do 1 and
4", "and 3 please"):

| # | What | Built | Measured |
|---|---|---|---|
| 1 | The 90-day and 12-month lists added up weekly, the 7 and 30 days nightly | `searchConsoleSettling.ts` (`longPeriodsDue`), `buildSitePeriods({ long })` | Saves the long lists' writing on six nights in seven — nearer 30% of the nightly work than the 55% first estimated: most of it is reading the kept days, still done every night |
| 3 | A day already held fetched again only when Google's totals for it changed | `searchConsoleSync.ts` (`sameTotals`, `heldDayTotals`) | — |
| 4 | The periods added up as one job per kind of result and country, side by side; the last ends the run | `searchConsoleSettle.ts` (`settlePart`), `searchConsoleConnections.settling` | morehandles.co.uk's whole rebuild, all countries and the UK: about 3 minutes, from about 9 (its web job about 2½ minutes, of an action's 10) |

**Next, as Anthony set it out (2026-10-05):** "We collect as per the website
schedule, that's not changing. We rebuild weekly and after each website
collection for that website … and we rebuild when someone opens if it's
stale." Collecting and the rebuild after each collection are as built (1:
the 7- and 30-day lists every time, the 90-day and 12-month ones weekly).
To add: when someone opens a website's Search Console and the lists they
read end before the newest day collected — the 90-day and 12-month ones, up
to six days behind between weekly rebuilds, or any after a failed rebuild —
they are added up then. The screen shows the figures held at once, with a
line and a bar while the newest days are added, and updates itself when
done (the picture sent on 2026-10-05, `catching-up.png`). About 1.5 days;
built that night (below).

**Built, 2026-10-05 night, as Anthony confirmed:** Search Console is still
fetched every night, but adds up nothing but a website's first collection;
lists are added up weekly (`search-console-weekly-rebuild`), after the
website's company's own collection (`afterCompanyCollection`), and when a
screen opens any period behind (`searchConsoleCatchUp.ts`, the line and bar
from the picture). Reports are swapped in whole. Costs as left:
[docs/product/search-console-running-costs-oct-2026.md](../../product/search-console-running-costs-oct-2026.md).

**Changed, 2026-11-26** (Anthony: "the over night collection is important
as this catch up UX is terrible", then "Every period"). "After each website
collection" had been read as the company's Visibility schedule, so the
nightly fetch added up nothing and every screen opened behind for most of
each week. Each website's nightly run now adds up every period, from this
week to the last 12 months, before it ends. The weekly rebuild, the add-up
after the Visibility collection and the catch-up on opening stay, only for
a night whose add-up failed. PRODUCT.md's change log for 26 November 2026
has the reasons and Google's cost.
Not taken: a hard cap of a seventh.

**Next: the DataForSEO side** (Anthony, 2026-10-05: "tomorrow we pick up 2",
then "let's brainstorm and audit it now") — what its stored data and its
rebuilds after each collection cost in Convex, measured the same way, then
the same kind of rules.

## The DataForSEO side — audit, 2026-10-05 night; built overnight 2026-10-06

The plan for it, with steps, days and what each changes on screen:
[dataforseo-cost-plan.md](./dataforseo-cost-plan.md).

Anthony: "this is for the plan only", then "build this overnight and double
check everything". On 2026-10-06 Content gap was taken off storage
altogether — worked out when read, for owned websites only — see the plan's
"Content gap worked out when read". Read from the code (file:line in the audit notes below),
then measured on dev before building: 349 MB of DataForSEO data — what was
built, held and left, and why, is in the plan's "What the night found". All
of it is committed on `dev` and not pushed.

**Found**

- The 03:30 list-copy refresh (`siteListCopies.ts:245-265`) rebuilds every
  copy older than 26 hours — every second night for every website, changed or
  not — and a keyword copy's rebuild sets off a full Discovery rebuild of the
  website (`siteSummaries.rebuildSite`) and its cascade: pages copy, Your
  pages, every content gap in its groups, day figures, AI lines.
- During a collection the full website rebuild runs again and again: after
  every keyword-list page (`siteKeywordList.ts:222`), after every AI answer for
  every website asking it (`websiteTrackingStats.ts:170`), and after each
  site-wide figure (`seoCollectionParse.ts:483`) — most needing only a small
  part of it.
- Kept forever and growing: daily keyword positions (`seoKeywordPositions`),
  full AI answer texts with a search index (`aiAnswerTexts`), Google's full
  results pages (`siteSerpPages`), competitor discovery days.
- Work that grows with the whole platform: each AI answer reads up to 2,000
  companies' brand names (`holdProfiles.ts:49`); the admin run report is
  rebuilt about once a minute during a collection, reading platform-wide
  decision runs (`seoRunReports.ts:355`).
- Rewritten whole though little changed: content gaps (every row,
  `siteContentGap.ts:271`), every list copy (`siteListCopies.ts:119`), sitemap
  pages each collection (`sitemapRead.ts:42`), fan-out angles patched only to
  bump `rebuiltAt` (`fanOutAngles.ts:262`), day figures (`siteSummaries.ts:829`).
- Raw answers kept 30 days, up to 3.6 MB each (`seoPullAnswers.ts`), read once
  more by the purge.

**Group A — nothing a customer sees changes**

| # | Change | Decision |
|---|---|---|
| A1 | The nightly refresh rebuilds only copies out of date with their data, not every copy every second night; a copy still rebuilds the moment its data changes. Before building, check no table shows anything that changes with the calendar alone ("new this week", "lost after 14 days") — such a copy keeps a nightly rebuild | **Agreed** (2026-10-05); **built** on dev overnight, not pushed. On screen: nothing changes; an "updated" date, where shown, says when the data last changed |
| A2 | An AI answer updates only the AI lines, a site-wide figure only the day figures — not a full rebuild | **Built** overnight (agreed as group A), not pushed |
| A3 | Write only what changed: content gaps, list copies, sitemap pages, fan-out angles, day figures | **Built** overnight, not pushed |
| A4 | The brand-name check per answer reads only the companies asking that question | **Not built**: it would change which mentions are found, so it is a customer-visible question |
| A5 | The admin run report rebuilt at most every 5 minutes during a collection | **Built** overnight, not pushed |
| A6 | Raw DataForSEO answers kept 7 days, not 30 | **Built** overnight, not pushed; a re-file or credit recount older than 7 days is no longer possible |

**Group B — customers would notice**

| # | Change | They would lose | Decision |
|---|---|---|---|
| B1 | Daily keyword positions kept 90 days, then weekly | Day-by-day history older than 90 days | **Built** 2026-10-06 on Anthony's "yes", not pushed: each week keeps its last check |
| B2 | Full AI answer wording kept 90 days; who was named and cited kept forever | Reading old answers word for word | **Built**, added 2026-10-06 on Anthony's "yes", not pushed |
| B3 | Google's full results pages kept 90 days; positions kept forever | Opening an old results page in full | **Built**, added 2026-10-06 on Anthony's "yes", not pushed |
| B4 | One rebuild at the end of each collection, not during it | Discovery screens fill in at the end of a collection, not bit by bit | **Built**, added 2026-10-06 on Anthony's "yes", not pushed |

## Next, once this plan is done: what Convex costs (agreed 2026-10-05)

Anthony, 2026-10-05: "It's still a lot of money — we need to look at saving
when the plan finishes." Convex's Professional plan includes 50 GB stored and
50 GB read and written a month, then $0.20 a GB of each
([convex.dev/pricing](https://www.convex.dev/pricing), read 2026-10-05).
Storing is cheap — morehandles.co.uk's Search Console, about 470 MB after
item 2E, is about $0.10 a month. Reading and writing is the cost: each day's
Search Console run reads the website's kept days and writes every ready-made
period again, estimated at half a GB a day for a website that size — about
$3 a month, ~$290 a month for 100 such companies, ~$3,000 for 1,000.
**Estimates: read the real figures first**, on the Convex dashboard's Usage
page (reads and writes by function), then choose among:

- Build again only the periods whose days changed, not every one every day —
  likely the largest saving.
- Page references inside the ready-made periods too (~130 MB of
  morehandles.co.uk's; every screen reading them changes; about 1.5 days).
- Keep only a website's top or clicked searches (see Your decisions).
- A country read as all countries from 75% of showings rather than 90%.
- The same look at DataForSEO's stored data, not yet measured.

## Order

Items 1 and 2 first, together — the screens are blank until they are done,
and item 2 changes what item 1 reads. Then 3 to 5, so the cost audit reads true
figures; then 6 to 7; then the clear-out (12), once nothing collects what it
removes; then the loose ends. One commit per item, the full check
before each, nothing pushed without your word.

## What we buy from DataForSEO, and how often — 2026-10-05

As built on 2026-10-05 (items 6, 6a, 6b and 6c); the rules are in one place,
`convex/seoBuyingRules.ts`, and the planning in `seoCollection.ts` with
`seoHeldAnswers.ts`. A company's cadence is set on its Schedules page. Each
request has its own pace too: one with none comes every run; a monthly one
comes at the run nearest thirty days, never faster.

| What | Request | Daily company | Weekly | Fortnightly | Monthly | Competitors |
|---|---|---|---|---|---|---|
| **For each website — its own, and each competitor** | | | | | | |
| What it ranks for (totals) | `domain_ranked_keywords` | daily | weekly | fortnightly | monthly | same |
| Every keyword it ranks for — the list, up to the company's limit | `domain_ranked_keywords_list` | weekly (its first page daily, for the everyday keywords) | weekly | fortnightly | monthly | its top 1,000 only (one page), once a month |
| Who links to it — the link totals | `backlinks_summary` | daily | weekly | fortnightly | monthly | same |
| Every linking website — the referring domains | `referring_domains_list` | every 30 days | every 4th run (28 days) | every 2nd run (28 days) | monthly | same |
| **For a company's own websites only** | | | | | | |
| Who competes with it | `domain_competitors` | every 30 days | every 4th run | every 2nd run | monthly | not asked |
| Every link to it | `backlinks_all` | every 30 days | every 4th run | every 2nd run | monthly | not bought |
| Every site linking to it (one link each) | `backlinks_list` | every 30 days | every 4th run | every 2nd run | monthly | not bought |
| Links to its broken pages | `backlinks_broken` | every 30 days | every 4th run | every 2nd run | monthly | not bought |
| Links gained and lost (week by week: each answer holds every week since 2019) | `backlinks_new_lost` | every 30 days | every 4th run | every 2nd run | monthly | not bought |
| The words links use | `anchors_list` | every 30 days | every 4th run | every 2nd run | monthly | not bought |
| The servers links come from | `referring_ips_list` | every 30 days | every 4th run | every 2nd run | monthly | not bought |
| A crawl of its pages (Site audit, page list, AI search checks) — one crawl shared by every company whose own site it is | `site_crawl` | every 30 days | every 4th run | every 2nd run | monthly | not crawled |
| **For the company's own lists — its own website only** | | | | | | |
| Google's results for each tracked keyword | `serp_google_organic` | daily | weekly | fortnightly | monthly | — (a competitor's position comes from the same page) |
| Each AI question, asked of each AI engine the company chose | `ai_citation_*` | daily | weekly | fortnightly | monthly | — (a competitor is found named in the answers) |
| What Google's AI Overviews searched for each question | `ai_overview_fan_out` | monthly | monthly | monthly | monthly | — |
| How often those searches are made | `keyword_search_volume` | when new ones appear | | | | — |
| **By hand only, never on a schedule** | | | | | | |
| A keyword looked up in Keyword research | Keyword research agent | each lookup | | | | — |
| Link counts for many websites at once | `bulk_*` | when an agent asks | | | | — |

**Nothing is bought again while it is fresh** (item 6a): an answer a website
already has is served while it is younger than half the cadence it is bought
at — its own cadence, or the company's when that is slower. A Monthly
company's run reuses anything under about 15 days old, a Weekly one under 3½
days, a Daily one under 12 hours; Collect now holds anything a day at least,
so pressed twice in a day it buys once. Google's results for tracked searches
and the AI questions are still bought on every scheduled run — keyed by the
day, so only a second run the same day (Collect now pressed again) is served
them. **The crawl** is never bought again inside 26 days, whatever starts the
run, Collect now included: a month less the room a run on the same date in
February needs (held a full 30 days from its answer, a Monthly company would
skip its crawl in every month of 30 days or fewer).

## Built — 2026-10-05: items 6, 6a, 6b, 6c, 7, 14 and 15

Local on a branch for the lead to merge; not deployed. The rules of what is
bought for whom, and how long an answer is served, are in
`convex/seoBuyingRules.ts`, read by the planner, the ad hoc door and both
forecasts.

- **6 — Competitors are not crawled; own sites once a month.** A competitor is
  never crawled, by a collection or by an agent's request by hand
  (`seoTools.requestSeoPull` refuses it). A company's own website's crawl,
  answered or still out, is held at least 26 days whatever starts the run,
  and one crawl serves every company whose own site it is. A competitor's
  Site audit says "Competitors aren't crawled" and links to the website it is
  measured against (`CompetitorNotCollected`).
- **6a — Nothing bought again while it is fresh.** As in the table's note
  above (`heldForDays`). The one-hour reuse for a manual collection is gone.
- **6b — Competitors: only what benchmarking needs.** Keyword and link totals
  every run, its linking websites, and its keyword list's first page of 1,000
  rows — which queues no second page and never stands for an own website's
  whole list. A competitor's top 1,000 refreshes the list kept for it unless a
  company holds that website as its own.
- **6c — Less often where the data barely changes.** Every link list monthly
  for every website; who competes with an own website monthly; a
  competitor's keyword list monthly. Links gained and lost still come week by
  week. A standing link list is replaced by a whole one after 25 days, not
  28, so this month's list always replaces last month's.
- **7 — A crawl turned away says so.** A crawl that read three pages or fewer
  shows a warning above the Site audit's figures — "Crawled 1 page: the
  website probably blocked our crawler, so this audit is not complete" — or
  the cause DataForSEO names (robots.txt, unreachable, an error page, pages
  asking not to be read, too many redirects); its empty problem list says too
  little was crawled to judge it. A filed crawl keeps DataForSEO's stop
  reason and crawl status (`siteCrawls.stopReason`, `crawlStatus`).
- **14 — Competitors' screens say what is not collected.** All backlinks,
  Broken backlinks, New and lost links, Anchors, Referring IPs and Organic
  competitors show their header and a plain notice on a competitor, with a
  link to the same page for the website it is measured against; a
  competitor's keyword list says it holds its top 1,000, refreshed monthly.
  No approved look's outline changed.
- **15 — Cost forecasts follow the new rules.** A run's report keeps what it
  bought for competitors, and Runs and cost's "a month from now" prices every
  run under today's rules (`boughtUnderTodaysRules`). Reports from before
  have no split: `seoRunReportRebuild:rebuildRecentRunReports` works the last
  45 days' out again, once, after deploying. Usage → Coming up books a
  competitor's checks at the share of their last charge still bought — its
  Site audit at nothing (`creditForecastRules.ts`); and it now reads each
  check from its newest charge, not its oldest (any check with more than two
  turns of history was dropped as stopped).

Left as they are, for a decision: a held answer — the month's crawl, a
monthly list, Collect now's second press — still writes a line on each run,
and today's credit rules charge every line in full (usage-credits-plan.md,
decision 8), so a company is charged credits each run for an answer bought
once a month. That is the credits' rule to change (items 3 and the cost
audit), not the buying.

## Built — 2026-10-05: items 3, 3a, 4, 5, 8, 9 and 10

Items 3, 3a, 4, 5, 8, 9 and 10. **Run once on each deployment after it is
deployed, in this order** (each pages itself; nothing to pass):
`npx convex run creditCorrections:raisePlanCredits`, then
`npx convex run creditCorrections:recountCollectionCredits` (its three
passes book each other; it is done when no `creditCorrections` function is
left scheduled). Both are safe to run again.

### Item 3a — 10,000 credits a month, for now

- The platform's default is 10,000 credits a month (`DEFAULT_PLAN_CREDITS`,
  `convex/creditKinds.ts`). A company's month is its plan's own number, else
  the platform's.
- **Admin → Settings → Credit prices** has a **Credits a month** box beside
  "A credit covers", saved with the prices (`saveCreditPrices`, a whole number
  from 0 to 1,000,000, audited as `planCredits` like every other change). A
  change counts from the next month's grant; a month already given keeps what
  it was given. The approved outline
  (`docs/plans/assets/usage-credits/look/AdminCreditPrices.txt`) gained exactly
  one line for it, `field: Credits a month`, under the same settings card —
  the plan approved the box; nothing else on the screen moved.
- **October's 1,000 raised, once, by hand**:
  `creditCorrections:raisePlanCredits` (no arguments; pages itself). It first
  raises a platform setting still holding the old 1,000 to 10,000 (dev saved
  one beside "what a credit covers"), then raises every open plan batch of
  this month to what its company's plan gives now. Each raise is **its own
  line on the statement** — "October's plan credits raised · From 1,000 to
  10,000 a month", 9,000 in — so the balances before it stay true and the
  ones after it add up. Never lowers a batch; a second run finds nothing to do.

### Item 3 — credits count what came back

- **What came back is counted where the answer arrives**: the Collector
  counts each answer's rows as it keeps it (`rowsReturnedIn`,
  `convex/dataForSeoSlim.ts` — a list's rows, every one sent, including any
  left off the stored copy; a crawl's `pages_crawled`) and records it on the
  request (`seoDataPulls.rowsReturned`).
- **The rule** (`creditUnitsOfAnswer`, `convex/creditKinds.ts`): a list or
  batch counts the rows that came back, never more than it asked for; a crawl
  the pages it crawled; a single answer 1; an AI answer 1 whatever it says.
  Up front, before the answer, a single answer counts 1 and a list or crawl
  **0** — so a run in progress shows only what has come back.
- **Each plan line keeps what it put in its run** (`seoCycleLines.creditUnits`)
  and whether its run waits for it (`creditPending`); when its request is
  answered or fails, the run moves by the difference. A run whose collection
  finishes while a request another collection sent is still out **stays open
  until that answer comes** (`creditCharges.pendingLines`, `closeRunIfDone`),
  so it is charged once, on what came back; the hourly sweep gives up waiting
  after two days. A list's later pages, which have no plan line, now count for
  the run that bought them, rows and cost (`creditListPage`) — before, they
  counted nothing.
- **Decision — a correction is a line of its own, never a rewrite.** A charge
  counted again after it was charged (`recountCreditRun`) keeps its line as
  it was; the difference is a **"Counted again"** line — "Counted again: Site
  audit · corston.com · 1 page came back, not 1,000 · back to October's plan",
  19 in — with credits given back to the batches that paid (or this month's
  plan, where one has ended), or taken, if it came out higher, from the
  batches that end soonest. The month's rollup, every company's month, and
  the day the work was charged on move with it, so the Usage chart, Overview
  and Credit prices still add up. A refund after a recount gives back what the
  charge stands at.
- **The 5 October charges, counted again once, by hand**:
  `creditCorrections:recountCollectionCredits` (no arguments: from the start
  of this UK month; or `{"since": <ms>}`). Three passes, each paged and
  booking the next: what each kept answer brought back (four answers a
  transaction); every request's lines moved to what it counts now, later pages
  counted, requests outside a collection counted again; then each charged run
  that owes a difference counted again once, as above. Running it again
  changes nothing.
- Not counted again: a request still out when it runs (its answer counts it,
  as above), and keyword lookups (item 9 deals with those). A request shared
  with another company counts for that company only on its first page: a
  list's later pages count for the collection that bought them.

### Item 5 — a crawl's refund recorded

- When a finished crawl's summary is recorded (`settleSeoResult`), its cost
  comes down to the pages crawled at the price a page was charged — what was
  charged over `max_crawl_pages`, so $0.0015 a page for today's $1.50 crawls,
  and right whatever the price becomes (`crawlRefundUsd`,
  `convex/seoCrawlRefund.ts`). The reduction is carried through everything
  that holds the cost: the request's `costUsd` (and `refundedUsd`, so it is
  done once), the collection's `totalCostUsd`, the day's `seoDayRollups`
  (platform and company, on the day it was refunded), the website's spend in
  that collection (`seoCycleSpend`, which the $3 limit reads), the running
  price of a crawl (`seoOperationCosts`), the Collector run that sent it (its
  `costUsd`, which the $100 a day reads, and a cost record of the refund
  beside the call's), and the credit charge's `realCostUsd` with its month's
  and every company's month's real cost. A request now records the Collector
  run that sent it (`sentByRunId`).
- **Crawls already filed** are corrected by the item 3 recount
  (`creditCorrections:recountCollectionCredits`, pass 2) — everywhere above
  except the Collector run's cost, because a crawl sent before this change
  never recorded which run sent it. Today's day ceiling therefore still counts
  the full $1.50 for crawls sent before the deploy; that resets at midnight.

### Item 9 — a keyword lookup that buys nothing is not charged

- A lookup is still charged by the keyword when it starts (so, once charging
  is switched on, one is refused at zero before anything is bought). When its
  jobs settle (`settleLookups`, `convex/keywordResearchRun.ts`), it is
  counted again (`creditResearchSettled`): a keyword for which nothing came
  back — every part failed or brought nothing — is not charged, and a lookup
  for which nothing came back at all is given back whole. The statement shows
  it as a line of its own: "Counted again: Keyword research · “web design
  leeds” · Nothing came back, so nothing is charged · back to October's plan".
  A lookup whose parts were already held and fresh is still charged in full:
  its figures came back, from what another lookup bought (decision 8).
- Decided: per keyword, not only all-or-nothing, since a three-keyword lookup
  where one keyword fails has bought nothing for that keyword. Lookups made
  before this change are not counted again.

### Item 10 — the Statement reads past 900 lines in a month

- **A page at a time, never the whole month.** `usageStatement` is a paged
  query (`convex/creditUsage.ts`): the Statement, By work and By website ask
  for 15 lines at a time through the house pager (`useServerPagedTable`,
  extended with `fill` so a page narrowed as it is read keeps reading until it
  is full) and the kit's paged footer. One kind's or one website's lines are
  read by their own index (`by_company_kind_at`, `by_company_website_at`); a
  person or a search narrows each page as it is read, 200 lines a read at most.
- **Figures without reading lines** (`usageStatementTotals`): the opening
  balance and the balance now are the balances on the lines either side of the
  month; In is the month's plan credits and anything bought; Out is what
  opened and came in less what is left, split into ended unused (the batches
  that ended in the month) and used — so "used" is after anything given back,
  and the figure says so. By work's and By website's figures come from the
  month's rollups, which now keep who started work by hand (`byHandUsers`,
  for "Started by 2 people"); the recount's last pass fills it in for charges
  made before (`creditCorrections:recountCollectionCredits`).
- **Changed on the screens** (no kit part or heading added or removed; the
  approved outlines are unchanged): the table sorts by Date only, either way
  — User and Out sorted only the lines on screen, which the table rules do not
  allow, and a month cannot be ordered by them on the server without more
  indexes; the User filter lists the company's people; the count in the bar
  says "so far: more on the pages after" while more pages are to come; the
  opening balance opens the first page and the balance now closes the last;
  the CSV reads every page in turn (up to 50,000 lines). The "more lines than
  one page can hold" warning is gone.

### Item 4 — Usage shows credits while a collection runs

- A run still open — a collection under way — is **being counted**: what has
  come back so far at its price (item 3 counts lists and crawls only as their
  answers arrive, so this is never what was merely asked for). Read by
  company (`creditCharges.by_company_state_at`, `runsBeingCounted`,
  `convex/creditUsage.ts`); not taken from any batch until the run closes.
- **Overview**: "Used this month" counts it in and says "Includes 728 being
  counted" under its meter; "Plan credits left" and "Left on …" take it off;
  today on the chart includes it; "Where they went" says "…, 728 of them still
  being counted"; each website and each check counts it in its Credits, with
  "728 being counted" beneath the figure, and both tables' bars add "includes
  728 being counted". A kind or website with nothing charged yet but a run
  under way now appears (Period House Group's empty Usage). "Each" stays what
  a finished run took.
- **Statement, By work, By website**: a run being counted is a line in date
  order — "Site audit · corston.com · being counted, 1 page so far", its
  credits so far in Out and no balance, since nothing has been taken; "Balance
  now" says "…; 7 more being counted". By work's and By website's "Credits
  this month" count it in and say so.
- No kit part, heading or title changed: the approved outlines stand
  (`usageLook.test.tsx`).

### Item 8 — Usage Overview's two tables sort by their headings

- "Credits by website" and "What ran this month" sort by every heading
  through the Sites tables' own hook (`useSiteSortedList`, the rule in
  `convex/utils/sortOrder.ts`): the first press best first — a figure the
  most first, a name A to Z, How often the most often first — again for the
  other way, over the whole list before it is paged, blanks last either way.
  Work tied to no website stays after every website whichever way. Each opens
  on Credits, the most first, as before; the order is kept in the address
  (`websites.sort`, `checks.sort`), so the two tables keep theirs apart.
