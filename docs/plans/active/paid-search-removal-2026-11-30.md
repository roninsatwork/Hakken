# Taking Paid search out of Visibility (30 November 2026)

Anthony, 30 November 2026, culling Visibility's pages, straight after Google results came off: "lets remove this
section next and whatever it buys", of Paid search (Summary and Paid keywords).

**Status:** built on dev on 30 November 2026, not committed.

## What it was, and what it bought

- **Summary.** Whether the website advertises on Google, on how many searches and the visits a month those bring,
  with a chart over the dates.
- **Paid keywords.** The searches the website has adverts on, each with its place, searches a month and visits.
- **What it bought: nothing of its own.** Both pages read the adverts that come back inside the keyword purchase
  (`domain_ranked_keywords`), which every Organic search page needs, and which costs the same with or without them.
  That purchase stays. What stops is filing the adverts into their own table (`sitePaidKeywords`).

## What was built

- **The menu.** The Paid search group and its two pages are off Visibility's menu: Site, Organic search, Local, Reviews,
  Competitors, Backlinks, Web mentions. Checked in Chrome on ronins.co.uk.
- **Old addresses forward** to the website's Overview, the address kept whole (`SiteForward`). Checked in Chrome, the
  dates kept.
- **Filing.** An answer's adverts are still kept apart from the rankings by the parser, so an advert is never read as a
  place, but they are no longer filed (`seoCollectionParse.ts`). `convex/sitePaid.ts` is gone.
- **The read and the download.** `listPaidKeywords` and the "paid" download are gone (`siteExports.ts`, `siteShapes.ts`,
  `SiteDownloads.tsx`).
- **The eye.** Both screens' entries, own rules, briefs and box words are gone (`screenEntries/visibility.ts`,
  `own/visibilityMarket.ts`, `sees/paid.ts`, `eyeData/visibility.ts`, `screens.ts`, `codeFirstBriefCeilings.json`). The
  Overview's eye no longer speaks of adverts either: the Overview stopped showing them before this, and its eye entry
  still said it did.
- **Ask Hakken and the chat apps.** The `paid` screen Ask Hakken could read, and the two chat-app screens, are gone.
- **Usage.** Past eye presses on Summary show with no page name, as for any page taken out (`usageNames.ts`).
- **Words.** Each page's words and menu names, in English and Italian, and their entries on the frozen lists.
- **Guides.** The Paid search and Google search tracking guides (developer and user) carry a dated note that the pages
  came off; the API reference drops the removed reads; `docs/index.md` marks Paid search removed.

## What stays

- **The keyword purchase** (`domain_ranked_keywords`): Keywords, the Overview and every Organic search page read it.
- **The advert totals in it** (`paidKeywords`, `paidTraffic`, `paidTrafficCost` on the website's figures): they come in
  the same answer at no cost and are stored as before; nothing on screen reads them now.
- **The adverts already filed** (`sitePaidKeywords`): the table stays, as removing it with rows in it would refuse the
  deploy, and its keep rule still holds only the newest. Clearing them is a separate step.

## Checked

- Type check, lint on the changed files, every guard (`check:guards`), `git diff --check`.
- Every test that imports a changed file (542 files, 5,417 tests), and the drift, docs and edited tests (175 files,
  2,033 tests). All pass.

## Not done

- The full check, coverage, the smoke tests and the build.
