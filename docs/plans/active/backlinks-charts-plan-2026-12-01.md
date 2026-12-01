# Backlinks: charts, lean tables and a backlink's own page (1 December 2026)

Anthony, 1 December 2026, on Referring domains and Broken backlinks: "do we get stats over time what we can add to a
chart - like the others", then "lets draw a new canvas with these page with their detail pages", then, after eleven
comments on the canvas, "ok i think we can build this now and dont forget to wire in ask hakken too".

**Status:** approved to build on 1 December 2026; built on dev the same day, not committed.

**The approved drawing:** https://claude.ai/artifact/1siMRPzDt1mdhnNFbjV2Fz (version 8), saved in
`docs/plans/assets/backlinks-charts/`. The boards ending `New` and `BacklinkPage` are the build; the others are today.

## What gets built

### Referring domains (`backlinks/domains`)

- **Referring domains over time**, Overview's 12-month chart (`YearChart`, undated): Referring domains, Backlinks and
  Domain rank. Compare: your website only, competitors, last year. Figures from `siteCharts.siteSeries`, already saved
  back to August 2019 for ronins.co.uk. Nothing new is bought.
- **New and lost referring domains**, a bar a month (`YearBars`, grouped): the websites first seen and lost each month,
  counted from the newest list's first-seen and lost dates. A new read, `siteLinkLists.referringDomainMonths`.
- **Filters become tick lists** (`TickSelect`): Status (Live, Lost) and Link attribute (Dofollow, Nofollow). The list's
  read takes a Dofollow choice as well as today's Nofollow one.
- **SEO terms** on every label: "564 referring domains", Domain, Domain rank, Backlinks. Description rewritten.
- **Headings never wrap.**

### A linking website (`backlinks/domains/domain`)

- **One column.** "About this website" becomes one line beside the Live status: first seen, pages with nofollow links,
  broken backlinks. "In the list from" comes off; "Last checked" at the top gives the day.
- **Figures** take the terms: Domain rank, Backlinks, Referring pages, Spam score.
- **Against your other referring domains**: bars along for the 10 linking websites with the highest Domain rank, or the
  most backlinks (Show menu), this website in orange (`SiteBarChart`, `highlight`). Read from the list's own read,
  sorted, so nothing new is stored.
- **Backlinks** as a standard table (`DataTable`, `TableBar`, `useSitePager`): Page, Links to, Status, First seen;
  search, Status and Link attribute tick lists, sortable headings, numbered pages. A row opens the backlink's own page.

### A backlink's own page (new, `backlinks/domains/domain/link`)

- `DetailHeader`: back to the linking website, "A backlink from …", its status.
- "About this backlink": Referring page, then two columns: Links to, Anchor text, Link attribute, Where on the page;
  Spam score, Page rank, Backlinks from this page, First seen, Last seen.
- A new record kind `backlink` in `siteRecordLinks.ts`, and a read `siteLinkRecords.backlinkRecord` that checks the
  backlink belongs to the company's website.

### Broken backlinks (`backlinks/broken`)

- **Broken backlinks over time** (`YearChart`, undated), counted since 23 September 2026. Compare: your website only,
  competitors.
- **One line a row**: the Page column shows the referring page's address without https://, whole on hover.
- Headings take the terms: Page, Broken page, Status code, Anchor text, Domain rank. Description rewritten so it gives
  the client no job.

### Ask Hakken on every one of these pages

- Each chart hands its months to the eye, as Pages and Keywords do. The three screens' own rules gain findings from the
  charts (the biggest month for new and lost referring domains, the move over 12 months against competitors).
- The backlink's own page gets an eye entry, its own rules, a period test and a chat-app entry.

## Parts

| Part | Today | Built as |
|---|---|---|
| 12-month series by month | Copied in Overview and Pages | `useYearSeries`, shared in `sites/_components`; the new screens and Pages use it |
| `YearChart`, `YearBars`, `SiteBarChart`, `TickSelect`, `DataTable`, `TableBar`, `DetailHeader`, `SettingsCard`, `SiteFacts` | Shared | Used as built screens use them |

## How long

| Step | Days |
|---|---|
| Shared series hook and the new and lost read | 0.5 |
| Referring domains | 1 |
| A linking website | 1.5 |
| A backlink's own page | 1 |
| Broken backlinks | 0.5 |
| Ask Hakken on every page | 1.5 |
| Words in English and Italian, tests, checks, Chrome | 1 |
| **Total** | **7** |

## Done when

- Every board in `docs/plans/assets/backlinks-charts/` ending `New`, and `BacklinkPage`, matches the built screen on
  ronins.co.uk in Chrome, at 1,440 and 3,200 wide.
- Each page's eye finds its headline and four things on its own figures, and Ask Hakken answers from them.
- Type check, lint, the guards and the affected tests pass; the full check before any commit.

## Built (1 December 2026, on dev, not committed)

Everything above, on ronins.co.uk in Chrome, with these differences from the drawing:

- **Back on a backlink's own page says "Back"**, as it does between any two records in Sites, not "Back to mei.org.uk".
- **Referring domains' website names are cut to one line** (`RecordLinkCell cut`), which the drawing's note listed as a fault kept.
- **The eye's steps** come from `useBacklinkStepLinks` first. A real press on the backlink page linked a lost-links step to
  Organic search's New and lost, and Referring domains linked Reviews' Against rivals. With the hint in each entry's
  `never` and the step links, the presses that followed (a linking website, Broken backlinks) linked the right pages.
  Referring domains and the backlink page weren't pressed again.
- **`SiteLinkList` is gone**: nothing used it once a linking website's backlinks became a table.

Checked: type check; lint on every changed file; `check:guards`; the Sites screens, Usage, the screen kit and every eye
test (`convex/utils/sees`, 153 files and 1,646 tests in one run); `siteLinks`, `siteRecords` and the chat apps'
Visibility tests. Four real presses on ronins.co.uk, about $0.05 each: a backlink's page, Referring domains, a linking
website and Broken backlinks. Every new line read fresh (`words-read.mjs`).

The full gate passed on 1 December 2026: `verify:env`, `lint:all`, `check` (1,240 files, 10,643 tests), `test:coverage`, `coverage:check`, `git diff --check`, and the smoke tests and the build in a copy of the folder. The first `check` failed twice: ten Italian lines that keep the English SEO term (now listed in `IDENTICAL_ON_PURPOSE`), and a code comment naming the builder's own domain.
