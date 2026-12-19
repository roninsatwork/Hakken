# How easy a page is to reach (harmonic centrality), 18 December 2026

Status: **built on dev, 19 December 2026.** This page records what Anthony asked for and decided. How it would be
built is in [internal-links-build-plan-2026-12-19.md](internal-links-build-plan-2026-12-19.md), written on his "Write it".
Where the two differ, the build plan is right. It keeps the links, and takes them from each page's own words.
**`crawlLinks` below is the wrong source:** DataForSEO drops a page's own link when the menu links the same two pages.

On 19 December he settled the choices: "1) way 3", "3) Harmonic Centrality", "4) c", "5) yes", "6) yes".

The canvas is "Insights, how easy a page is to reach, wireframe" (https://claude.ai/artifact/Y4fxZM3Z9Fwd7uunJmqLYD).

## What he asked for

Anthony heard about harmonic centrality on a crawling podcast and asked "could hakken show harmonic
centrality for a website's pages". Two plans were put to him:

- **Plan 1, inside one website.** Each page of a client's website gets a score for how easy it is to
  reach from the website's other pages, worked out from the links Site audit already finds.
- **Plan 2, one website on the whole web.** Common Crawl's web graph ranks 145.6 million domains by
  harmonic centrality. That meant a 2.5 GB download a month, and Common Crawl's terms name no open
  licence and advise legal advice before commercial use.

He chose **Plan 1** ("I like the centrality for the core site", then "Plan 1"). Plan 2 is not going ahead.

## What the score is

For one page, take every other page of the website and count the fewest clicks from it to this page.
Add up 1 ÷ clicks for each: one click scores 1, two score ½, a page that can't reach it scores 0. A
bigger total means the page is easier to reach. Orphan pages score 0.

## What Hakken has today

- **Visibility → Site audit** crawls a website through DataForSEO once a month, up to 1,000 pages
  (`max_crawl_pages`, `convex/dataForSeoCrawlOperations.ts`). Each page keeps its links in
  (`inboundLinks`) and its clicks from the home page (`clickDepth`) in `siteCrawlPages`.
- It does **not** keep which page links to which, so the score can't be worked out from what's saved.
- DataForSEO hands over every link between a website's pages for an audit it ran in the last 30 days,
  at no extra charge (`/v3/on_page/links`, direction internal). The code to read them is already
  written and unused: `crawlLinks` in `convex/topicalAuthorityGather.ts`.

## What would be built

1. **Site audit works the score out when an audit finishes**: reads the links, works out every page's
   score and keeps the score on the page's `siteCrawlPages` row. The links themselves aren't kept.
2. **Site audit's page screen shows it first** (`/app/sites/[siteId]/audit/page`), as Insights reads
   only what a section shows.
3. **Insights → Pages → a page gets a new part, "How easy it is to reach"**, under Visibility beside
   part 07. A strip of dots, one a page of the website, easiest to hardest, this page picked out, each
   dot with its hover (the `RankRows` strip). A line under it, for example "12th easiest to reach of
   290 pages · linked from 46 pages · 2 clicks from the home page".
4. **The eye** gets findings from it, for example "/contact/ gets the most conversions but is one of
   the 20 hardest pages to reach".

Not on the Insights → Pages list: that table has the page and five columns already.

About 3 man-days, starting with a wireframe for him to agree.

## Every limit

- **1,000 pages**: Site audit's crawl limit today (`max_crawl_pages`). A page past it has no score.
- **30 days**: how long DataForSEO keeps an audit's links. Audits older than that can't be scored, so
  the score starts from the first audit after this is built.
- No new limit is proposed.

## Questions for Anthony, to settle on the wireframe

1. **Menu and footer links.** They link every page to every other page, which makes every page look
   easy to reach. Leave them out, count them for less, or count them as any other link?
2. **Site audit's page screen already has five figure boxes** (score, speed, size, words, links in).
   Does the score replace one, or go in a part below the boxes?

## The whole website too (being discussed, 18 December 2026)

Anthony, on the three ways: "shoudl this not be centrakity from teh home page", "i did notg expct this at the
page level but i like it" and "we lao need a new seciotn for the website as a whole as a new page inteh insifghts
section too". So the page part stays ("i think youhave it right on the drawign alreayd") and Insights gets a new page
for the whole website. It was drawn as a wireframe on the same canvas on his "Draw it" the same day, under the working
name Internal Links: the home page in the middle, a ring a click, bigger dots for more links in, and one table of
pages. Its layout and its name aren't agreed yet. On his comment "shall we cal this harmonic centrality", the page part is now
called Harmonic centrality on the boards, and its box and column say Centrality.

- **From the home page is click depth**, which Site audit already saves (`clickDepth`). Harmonic centrality counts
  from every page, and needs the links.
- **ronins.co.uk's audit of 2 December 2026** read 177 addresses. 17 were redirects or missing pages. The other 160:
  the home page, 52 pages at 1 click, 49 at 2, 55 at 3, 2 at 4 and 1 at 5.
- **Menu links matter.** `/ai-agency/`, `/ai-consultancy/` and `/web-design-london/` are each 1 click from home with
  the same 161 links in. If menu links count, the main pages all score about the same.
- Topical Authority's Your pages screen already charts pages by clicks from home (`YourPageViews.tsx`).
- Way 3's home page dot disagreed with its From home box. Fixed by using the real figure, 1 click. Ways 1 to 3 now use
  ronins.co.uk's real 160 pages in place of 290 made-up ones.
- The drawing leaves menu and footer links out of Links in and Reach. That's still a question for him.

## The website page as a 3D map (18 December 2026, drawn, not built)

"i want the isnifht section page to look more liek teh wiki where we can move aroudn a 3d space with it neign all the
nodes ont esitemap", then "i want tthe same contols as teh wiki too, scroll ing ertc". This replaces the flat rings on
the website page. "Keep the three ways" still holds for the part on a page's own screen.

- **It looks and moves like the Wiki map** (`WikiConstellation.tsx`): drag to turn, Ctrl or ⌘ with the wheel or a pinch
  to zoom, + and −, reset, fill the window, search, watch it grow, stop turning and a card for the page you click. A
  page type tick list is new.
- **It differs in one way.** Home is in the middle and distance from it is clicks from home, where the Wiki map places
  pages by what they link to.
- **The nodes are the sitemap's pages**, already saved in `siteSitemapParts`: 142 for ronins.co.uk, read 27 November
  2026, in four types taken from the sitemap's own files. Site audit of 2 December reached 141. It found no link to
  `/creative-digital-agency/`, which floats on its own.
- **The lines are made up on the drawing.** Which page links to which isn't saved. `crawlLinks` can read it free for 30
  days after an audit, so for the 2 December audit until about 1 January 2027.
- The sitemap leaves out 19 pages the audit found, such as author and category pages. They aren't on the map.
- To build it, the Wiki map's drawing moves to the shared kit, so both maps are one part. It's admin only today.
- Big websites need their own answer. One on dev has 5,000 sitemap pages saved, the most Hakken reads, and an audit
  reads up to 1,000.
- The drawing's source is in `docs/plans/assets/page-reach/`.

His comments on the canvas, all done: no Conversions column ("we dont need convrstion column"), From home is now Click
depth and Links in is now Internal links ("name iot better"), on every board. He said "Not yet" to reading the real
links, so the lines stay made up.

**Limits used on the drawing**, not agreed: 14 names shown at once, names cut at 34 letters, zoom from 24 to 1,800.
