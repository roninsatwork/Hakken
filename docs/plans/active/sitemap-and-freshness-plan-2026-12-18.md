# Sitemap in Settings and Freshness in Insights, 18 December 2026

Status: **drawn in full, nothing built, not approved to build.**
Canvas: https://claude.ai/artifact/MigettUCZrABGf6eLm5UED (7 boards). The board source is in
`docs/plans/assets/sitemap-and-freshness/` (`figures.ts.txt` is how the figures were worked out; the figures themselves
aren't kept in the repo).

## What Anthony said

- "do we have ask for a wesbites sitemap filke anhywhee in hakken", then "i tnink we need to ask fo rit if we canot find it".
- Of Google's January 2027 core update (https://status.search.google.com/incidents/fU879N8NogSGvAqh2dqp): "i want to
  use it for freshness".
- "we canb get teh latest updae date from teh esitemap file".
- "yes draw the sitemap imput on thje websit eseettign pages", "then the freshbness shoud sit in teh insgihts seciton".
- Of the wireframe: "Draw them in full".
- On the canvas, of the line about Google's January update: "we dont ened this alert section", "remove it form all
  pges", "about the google udpate". It's gone from every Freshness board.

## What's there today

- The sitemap is read after each of a company's collections, for its own websites only (`convex/sitemaps.ts`). It's
  found from robots.txt, then three usual addresses. Nobody is asked for it or told when there isn't one.
- Each page's date (`lastmod`) is saved in `siteSitemapParts` and shown nowhere.
- On dev, 18 December: conterraops.com has no sitemap found. hurtwoodhouse.com couldn't be reached on 20 October and
  hasn't been tried since, though its sitemap is in the usual place. The rest have one.
- More Handles has 1,184 pages dated 27 February 2026, so a date alone can't be trusted.

## What's drawn

1. **Settings → Your websites → a website → Sitemap**, a new page first under Its pages. Four states: none found, the
   address typed doesn't work, they don't have one, found. The address must be on the website itself.
2. **Insights → Freshness**, a new page last in the menu: four boxes, pages by when they last changed, then the pages. A row opens the page's own Insights page. No advice on it, only through the eye.

## What the real figures showed (dev, 18 December 2026, clicks for 1 to 16 December)

- **ronins.co.uk:** 91 pages are over a year old, out of 142 with a date. They got 4 clicks of 90, but 26,808
  impressions. The old page shown most is /app-developers-london/ (1 November 2025), with 10,852. Their long-tail clicks
  are 0.
- **morehandles.co.uk:** 4,405 pages have no date, and they got 625 of the 667 clicks. The sitemap's two limits are why.
  3,734 of the 5,000 dated pages share just 3 dates.
- **conterraops.com:** no sitemap, and 3 pages with any figures.
- Insights is switched off today for Period House Group and Conterra Ops.

## What the build needs

- The address of the sitemap saved (`siteSitemaps` keeps only the files it lists today), and the address a person gives.
- A page's clicks from long searches, added up from Search Console's saved daily search lines (`searchConsoleLists`,
  list `pair`). Google hides rare searches, so it counts only the ones Google names.
- An eye that reads a page's own words. None does today.

## Every limit (the writer's numbers, not yet agreed by Anthony)

| Limit | Number |
|---|---|
| Old | Not changed in a year or more |
| Changed lately | The last 3 months |
| Long-tail search | 5 words or more |
| All at once | 50 pages or more on one day, and at least 1 in 10 of the pages with a date |
| Pages read from a sitemap (today's) | 5,000, changed in Admin up to 25,000 |
| One sitemap file (today's) | 10 MB |

## Still open

- The order the Freshness table opens in: oldest first, as drawn, or pages over a year old by impressions. Asked on 18
  December, not answered.
- Retrying a website that couldn't be reached, so hurtwoodhouse.com mends itself. Not drawn, as nobody sees it.
- The two limits above cut More Handles short. The page says so. Raising them is a separate choice.
- The December 2026 core update is saved as starting on 16 December. Google's note says it was released on 2 December and finished on 18 December
  (`convex/utils/googleUpdatesFeed.ts` reads the note's own date). A small fix, waiting on his go.
- After the January update: compare long-tail clicks before and after it, old pages against changed ones. Not drawn.
