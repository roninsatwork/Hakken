# Insights → Cannibalisation: build plan (16 December 2026)

Anthony, 16 December 2026, after the wireframe canvas "Insights, Cannibalisation wireframe"
(`docs/plans/assets/insights-keyword-cannibalisation/`): "build the cannabalisation". Earlier the same day he agreed in
principle to moving Search Console's Keyword cannibalisation into Insights and making it stronger with more sources
("i agree with everythign you are saying too"), and asked for it to be called Cannibalisation ("Can we call this
Cannibalisation").

## What it is

Three pages inside Insights, as the three wireframe boards draw them. Every figure comes from what a section already
saves, read through the same read its own screen uses. Insights asks Google nothing.

1. **Cannibalisation** (`/app/insights/<site>/cannibalisation`), in the Insights menu after Pages. Pairs of the
   website's pages that Google showed for the same keywords, a row a pair, not a row a keyword. Four boxes: pairs of
   pages, keywords they share, days Google swapped pages and the clicks they got. One table: Pages, Keywords, Swaps,
   Impressions, Clicks and Position, with a search box and two tick lists (Swaps, Google page one).
2. **A pair of pages** (`…/cannibalisation/pair?a=<page>&b=<page>`). Four boxes: keywords they share, days Google
   swapped them, keywords on page one and keywords where a tracked website is above both. A chart of which page Google
   showed each day, the two pages' figures side by side (AgainstBars), what each page says (its last page read) and
   one table of the keywords they share, each opening the keyword's page.
3. **A keyword they share** (`…/cannibalisation/keyword?a=…&b=…&q=<keyword>`). Four boxes: impressions, clicks,
   days Google swapped them and position. A chart of which page Google showed for it each day, and one table of
   Google's results down to the website's pages, from Visibility's last check, when the keyword is tracked there.

No page says which page should win. That's advice, and advice is only written when the eye is pressed (12 December
2026). The eye on each page reads that page's figures.

## The rule

The same rule Search Console's Keyword cannibalisation uses (`convex/utils/cannibalisationRule.ts`): the home page
and searches for the website's own name are left out, a page and its section links are one page, and a keyword counts
when two or more pages each take at least 1 in 10 of its impressions (`SPLIT_SHARE`). A pair is two pages that both
count for a keyword. A keyword split three ways belongs to three pairs.

## Where each figure comes from

Every figure is one a section already saves. Insights asks Google, the page reader and the search supplier nothing.

| Figure | Section | Read through |
|---|---|---|
| Pairs, keywords they share, impressions, clicks | Search Console | the "competing" list its Keyword cannibalisation screen reads (`pairColumnsOf`), joined into pairs (`convex/utils/cannibalisationPairs.ts`) |
| Position | Search Console | the "query" list its Keywords screen reads (`keywordColumnsOf`): the website's own average for the keyword, as Search Console counts it |
| Swaps, and which page Google showed each day | Search Console | the keyword-and-page lines it keeps a day at a time for 90 days (`forEachKeptPart`, "pair"), as Insights → Pages reads a page's keywords |
| Clicks from Google, visits, conversions, scroll depth, questions AI cited it for | every section | each page's own Insights page read (`readPageDetail`), so the two pages show what their own pages show |
| A tracked website above both, and Google's results for a keyword | Visibility | the newest results page it kept for a keyword on the company's own list (`siteSerpPages`), as its own keyword screen reads it |
| Title, main heading, words, place on the topical map, links in and their words | Topical Maps | the page reads it makes each month for the website's map (`topicPageReads`), and the map's pages (`insightMapPages`) |

A keyword shared by three pages is in three pairs. The list's boxes count each keyword, and each page's share of it,
once (`totalsOf`).

Swaps count from the 90 days Search Console keeps a day at a time. For the last 3, 6 and 12 months the list and a
pair's table show none, as Search Console's own screen does, and the chart says it starts 90 days back.

## Every limit

Each is a named constant, with what it would mean for Ronins (ronins.co.uk) on dev, 16 December 2026.

- `MOST_PAIRS_SENT` (5,000): the most pairs the list sends the screen, the most impressions first. Ronins has 129 pairs
  in November and 212 over the last 3 months, so nothing is cut. Past it the table's count says how many were left off.
- `PAIR_KEYWORDS_MOST` (8,000): the most keywords a pair's table holds. Ronins' biggest pair,
  /app-developers-london/ and /mobile-app-developers/, shares 162 in November.
- `MOST_KEYWORDS_TICKED` (5): keywords drawn on a pair's chart at once, as every other chart that draws ticked rows
  (`MOST_TICKED`).
- `PAGE_ONE` (10): a keyword is on Google's first page when its average position is 10 or better. /web-design-london/
  and /custom-web-design-agency/ have 5 of their 109 there in November.
- `VISIBILITY_KEYWORDS_READ` (500): a pair's keywords looked up in Visibility, the most impressions first. Ronins
  tracks 4 searches in Visibility, so most pairs show "None of these keywords is tracked in Visibility".
- `LINK_READS_MOST` went on 19 December 2026: a pair's internal links are Site audit's count of every page
  ([internal-links-build-plan-2026-12-19.md](internal-links-build-plan-2026-12-19.md)).
- `READS_AT_ONCE` (20): page reads read in one go, so a read of the map's pages stays inside what one query may read.
  It changes only how the 59 are read, never how many.
- `LINK_WORDS_NAMED` (3): the link words named for a page, the most used first. /web-design-london/ shows "web design,
  websites, website".
- `FEW_CONVERSIONS` (5): under 5 conversions between the two pages, the conversions row says "too few to tell". Both of
  the pair above had none in November.
- `MOST_KEYWORDS_HANDED` (15): the shared keywords the eye is handed, the most impressions first.
- The eye's own bars (`convex/utils/sees/own/insightsCannibalisation.ts`): `PAIR_KEYWORDS_LEAST` (3 keywords before
  which page Google showed most is said), `SWAP_DAYS_HELD_LEAST` (5 days drawn before swap days are said),
  `SPLIT_IMPRESSIONS_LEAST` (50 impressions before a keyword's split is named), `SPLIT_LOOKED_AT` (the 10 busiest
  keywords looked through for the closest split), `FIGURE_LEAST` (each page's own figure must reach 10 clicks, 10
  visits, 5 conversions or 1 cited question on one page or the other before a gap is said: on This week Ronins' pair
  had 1 click against 0, so nothing is said of them; on Last month 19 against 3 is said), `FIGURE_GAP_LEAST` (one page's figure half as much again as the
  other's before the gap is said) and `SCROLL_GAP_LEAST` (3 points apart in scroll depth).
- `TAUGHT_CHARS_MOST` (12,000 characters, about 3,000 tokens): the most of the global wiki the Keyword cannibalisation
  specialist reads on each eye press, what it learnt from the Reading room articles ticked Teaches the agents
  (`convex/insightsTaught.ts`). The Reading room's two articles on it, 2,364 and 2,504 words, were learnt into shorter pages, so most
  of what they taught fits. The same as the Topical Maps writer reads (`WIKI_KNOWLEDGE_CHARS`).
- `DAY_STEP_MOST` (45): a chart of more days than this draws a week a step, so 90 days stay readable. Ronins' pair on
  Last 3 months draws 13 weeks; on Last month, 30 days.
- `BACK_MOST` (shared with Insights → Pages): the longest way back a link carries, so an address never grows past
  what a browser keeps.
- Search Console's own: its keyword list is cut at `consoleListRows` (25,000 unless changed), and it keeps each day
  for 90 days (`DAYS_KEPT`).

## How it's built

- Reads: `convex/insightsCannibalisation.ts` (`pairsList`, `pairDetail`, `pairDays`, `keywordDetail`) and
  `convex/insightsCannibalisationReads.ts` (`pairSays`, Visibility's results). Each checks the website is the
  company's own and Insights is on, as Insights → Pages does (`ownSite`).
- Screens: `src/app/(dashboard)/app/insights/[siteId]/cannibalisation/` (the list, `pair/`, `keyword/`), the menu's
  front at `/app/insights/cannibalisation`, and the parts in `insights/_components/cannibalisation/`.
- The eye: the pair's page has its own findings (`insights.cannibalisationPair`), written by the Keyword
  cannibalisation specialist. Since 16 December 2026 (Anthony: "make the eye read the learnt articles") the specialist reads what
  it was taught about keyword cannibalisation from the global wiki on each press (`convex/insightsTaught.ts`), so
  Search Console → Keyword cannibalisation's eye, which it also writes, reads them too. The list and a keyword's page use the section's eye, as Insights → Pages' list does.
