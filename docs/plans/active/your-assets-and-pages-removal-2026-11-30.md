# Taking Your assets and Your pages out of Visibility (30 November 2026)

Anthony, 30 November 2026, culling Visibility's pages: "what do these two screens do - do we need them - i don't see
that offer any value but you tell me". Told what each does and what else shows the same, he said "Remove both".

**Status:** built on dev on 30 November 2026, not committed.

## Why

- **Your assets** listed every place people find the business (the website, Google profiles, review sites, AI apps,
  AI Overviews, directories, press), each with how often it is seen and chosen, the stage where it loses people and one
  fix. Every figure came from another page: Local, Reviews, Generative Search and Web mentions. It stopped at "chosen",
  so the money stage was missing, and on ronins.co.uk both Google profiles said "Not read yet". The idea is Hakken's own
  (PRODUCT.md §1: which assets make money and why the rest don't) and belongs on the Dashboard or Insights once
  enquiries per asset are measured.
- **Your pages** listed every page once, with whether the sitemap lists it, the crawl reached it, Google showed it in
  90 days and it ranks. Search Console's Indexing answers which pages are in Google and why not, with Google's reasons
  and the sitemap; Site audit covers the crawl, Pages the ranking, Google Analytics' All pages the visits. It also put
  Search Console's figures inside Visibility, and shared its name with Generative Search's own Your pages.

## What was built

- **The menu.** Both are off Visibility's Site group, which is Overview then Site audit. Their counts left the site
  header read (`sites.ts`), saving two reads a page.
- **Old addresses forward,** the address kept whole: `assets` to the website's Overview, `your-pages` to Pages
  (`keywords/pages`). Checked in Chrome.
- **The eye.** Both screens' boxes, own findings and entries are gone (`sees/site.ts`, `own/visibilityBandsAndPages.ts`,
  `screenEntries/visibility.ts`, `screens.ts`, `eyeData/visibilityRadar.ts`). Three steps that opened Your pages now
  open Pages, their link "Pages": Questions people ask, one AI page and one Brand radar question.
- **Chat apps.** `visibility.assets` and `visibility.yourPages` and their reads are gone.
- **Asset figures.** Nothing books them after a collection any more (`seoCollectionQueue.ts`). The read for the page
  (`siteAssets.ts`) is gone. `assetSummaries.ts` and its table stay for runs booked before the change, and their stored
  rows are still cleared (`keepRules.ts`, `localSweep.ts`). Both can go once no booked run can be left.
- **The page list stays.** `yourPages.ts` and the list behind it are rebuilt after each collection, and Search Console's
  page checks and Google Analytics' page moves read it. Only `ensureYourPages`, which the page called on a first visit,
  is gone. `listYourPages` stays: the page list's tests read through it.
- **Words.** `sites.assets`, `sites.yourPages`, their eye words and menu names, in English and Italian, with their
  entries on the frozen word lists.
- **Tests.** The two pages' own tests and approved looks (`Assets`, `YourPages`) are gone; the menu, eye, chat-app and
  page-list tests follow; the look drift test lists Your pages as a dropped board.

## Not done

- The full check, coverage, the smoke tests and the build.
- Removing `assetSummaries.ts` and its table, once no booked run is left.
