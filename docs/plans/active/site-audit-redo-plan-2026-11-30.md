# Site audit redo (30 November 2026)

Anthony, 30 November 2026, on the Site audit canvas (https://claude.ai/artifact/WgcUoTUZ3YvSrzYyJQf9n6), after a day of
comments on it: "ok this is good build this please".

**Status:** approved to build on 30 November 2026. Building on dev.

## What the canvas settled

The comments that shaped it, in order:

- "the current page is too long and it does too many things": Site audit shows the newest site audit only.
- "why is this sept 26 and not the last 12 months", then "yes if its last 12 months show the latest 12 months", then
  "when we show graphs over time and say the last 12 months show the last 12 months": a 12-month chart shows all 12.
- "these are not very detailed, these are almost pointless", "surely we get more information than this": a problem's
  page says what it means and what to do, and shows the detail behind each row.
- "or do we need a third level page which you have somehow not drawn yet": a page's own site audit.
- "do we see this over time too, is the site getting worse or better": charts over the last 12 months.
- "maybe this should be a bar chart", "maybe this is best served a stacked bar chart", "where is the over time chart
  for a page, lets make it a stacked bar chart", "make this a bar chart over time": bars, one for each visit.
- "the language is not good, we need to look at the language on each page": the approved SEO terms
  (`visibility-seo-terms-2026-11-30.md`).
- "do we need ai citations if we have moved this out": no, AI answers live in Generative Search.

## What gets built

### 1. Keeping more of each site audit (Convex)

DataForSEO keeps a finished audit's pages and links for 30 days and charges nothing to read them
(docs.dataforseo.com/v3/on_page-pages, …/on_page-links: "Your account will not be charged for using this function").

- **Insecure links.** A second links list, links whose address starts with `http:`, kept beside the broken links
  (`siteCrawlLinks.kind`, "broken" or "insecure"; rows from before have no kind and are broken).
- **The page flags the summary counts.** `broken_links`, `broken_resources`, `duplicate_title`, `duplicate_description`
  and `duplicate_content` are top-level on DataForSEO's page item, not in its `checks`, so no page listed them as a
  problem. `parseCrawlPages` reads them too: Broken links and the three duplicates then list their pages.
- **Which tags repeat** (`meta.duplicate_meta_tags`, tag names only, never their words) and the text share of the page
  (`meta.content.plain_text_rate`).
- **A page over time.** Each visit keeps each page's count of errors, warnings and notices (`siteCrawlPageHistory`),
  kept 13 months. The newest audit's detail is still the only full detail kept.
- **Backfill** from the saved newest audit, so the page charts start with November 2026.

### 2. Site audit

- Header: what the newest site audit found, "Visited 2 Nov 2026 · Uses WP Rocket 3.24". No Dates menu.
- Figures: Site health, Crawled pages, Errors, Warnings, Notices; the last three narrow the list, with no arrow.
- Chart "Problems found": stacked bars over the last 12 months, one bar for each visit, split into Errors, Warnings and
  Notices (the newest visit in each month).
- The problem list: How serious as a tick list, names on one line, no Last checked column; problem names in the SEO
  terms (4xx pages, 4xx and 5xx pages, Redirects (3xx), Redirect chains).
- Gone: the money pages part and its Insights link (Insights still reads them).

### 3. A problem's page

- Its description says what the problem means and what to do, in its own words, for every problem the audit names.
- Chart "Pages with this problem": bars over the last 12 months, one bar for each visit.
- The list: no Answered column. Broken links lists each broken link and its answer, such as Not found (404). Secure
  pages linking to insecure ones lists each insecure link and the address to use instead. A row opens the page's own
  site audit.

### 4. A page's own site audit (new, `audit/page?path=`)

- Header: the page, "What the site audit found on this page, worst first", how many errors, the visit's day, Open the
  page.
- Figures, each with the typical page's under it: Page score, Page speed, Page size, Words, Incoming links.
- Chart "Problems on this page": stacked bars over the last 12 months, one bar for each visit.
- Its problems, worst first, each with what is wrong on this page: the broken link and its answer, the insecure link,
  the tags that repeat, the text share; others the problem's own short line.
- Its own eye, with its own findings.

### 5. A page's own screen under Pages, in the SEO terms

- Organic keywords, Best position, Organic traffic, Referring domains, Keywords in the top 10, Volume and Traffic
  columns, Top keyword, Page rank, First seen.
- "Keywords in the top 10" as bars over the last 12 months, one bar for each check.
- The AI answers row comes off. The Site audit line names Broken links too and opens the page's own site audit.

## Not in this build

- Every other 12-month chart in the app (asked, not answered).
- A Site health line beside the stacked bars (asked, not answered).
- The rest of Visibility in the SEO terms.

## Checks

- Tests for each read and screen; the eye's own findings on every period; drift lists.
- `check:guards`, typecheck, lint, the Sites tests; a fresh reader for every new line in `messages/en.json`.
- Each screen looked at in Chrome on ronins.co.uk.

## Built (30 November 2026, on dev, not committed)

- **Data.** `siteCrawlLinks.kind` ("insecure"), `siteCrawlPages.duplicateMetaTags` and `textRate`, the page flags read
  from DataForSEO's item, and `siteCrawlPageHistory` with its keep rule, purge, clean-out, test reset and storage
  measure. New reads: `siteCrawl.siteAuditYear`, `siteCrawlDetail.crawlPageAudit`; `crawlProblemPages` gained
  `insecureLinks` and the page figures. Ronins' 2 November audit was read again from DataForSEO on 30 November (free
  within 30 days): 10 insecure links, the repeated tags and the text share. The two "web design london" links on the
  board aren't web addresses, so DataForSEO doesn't list them. Every other audited website's page history was filled
  from its saved detail (`fillPageHistoryFromNewest`), so each page chart starts at its newest audit.
- **Site audit** (`audit/page.tsx`): as section 2. The money pages part and `MoneyPagesAudit.tsx` are gone, with their
  words. Site audit is off the Dates menu.
- **A problem's page** (`audit/problem/page.tsx`): its words for all 49 problems (`sites.audit.explain`), the 12-month
  bars, a row per broken or insecure link, and the saved figure for redirects, speed, size, text share, words and
  repeated tags. Rows open the page's own site audit.
- **A page's own site audit** (`audit/page/page.tsx`, record `auditPage`): as section 4, with its eye box
  (`auditPageSees`). The page's figures and typical figures are the newest audit's.
- **A page's own screen** (`keywords/pages/page/page.tsx`): as section 5. The chart is `YearBars`, grouped, with the
  competitors beside the page.
- **Every 12-month chart in Site and Organic search shows all 12 months** (Anthony, 30 November 2026: "can you go
  through site and organic search section and where there is charts over time for 12 months, please make them 12
  months"). `YearBars` and `YearChart` keep every month on the axis; New and lost's gain-and-loss chart leaves a month
  with no check empty (`GainLossStep.empty`); a keyword's own screen fills its dates month by month (`overTheDates`).
  Checked in Chrome: Overview, Keywords, Pages, Position bands, New and lost, a keyword, a page, Site audit, Backlinks.
  Site structure has no chart over time.

## Still to do

Only `npm run build`, which the push check doesn't run. Checked against the code on 3 December 2026:

- The full check, coverage and the smoke tests ran before the push of 7faa8e66 (1 December 2026), which is on `origin/dev`.
- The eye's own findings for a page's own site audit are `auditPageSees` in `convex/utils/sees/site.ts`, in the same commit.
