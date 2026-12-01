# Trimming Backlinks to Referring domains and Broken backlinks (30 November 2026)

Anthony, 30 November 2026, culling Visibility's pages: "I think we can trim back back links a lot to a core referring
domain and broken back links only". Told what each of the other eight pages shows, where it is still shown and what
would stop being bought, he said "Yes I agree with you".

**Status:** built on dev on 30 November 2026, not committed.

## What stays

- **Referring domains**, and a linking website's own page, which it opens (`backlinks/domains/domain`).
- **Broken backlinks.**

## What goes, and where it is still shown

| Page | What it showed | Still shown |
|---|---|---|
| Summary | Links, linking websites and strength over time | The Overview's Backlink profile panel, each with its 12 months |
| Compared with rivals | Linking websites and strength per rival | Competitors › Side by side |
| Link quality | Followed against not, spam, lost | Nowhere |
| Where links come from | Countries and kinds of website | Nowhere |
| All backlinks | Every link | A page's own screen lists the links to that page |
| Anchors, and an anchor's own page | The words links use | Nowhere |
| Referring IPs | The servers links come from | Nowhere |
| New and lost links | Links gained and lost each week | Nowhere |

## What changes

- **The menu.** Backlinks holds Referring domains, then Broken backlinks.
- **Old addresses forward** to Referring domains, the address kept whole (`SiteForward`).
- **Purchases.** Three stop: the words links use (`anchors_list`), the servers (`referring_ips_list`) and links gained and
  lost (`backlinks_new_lost`), about $0.11 a run for ronins.co.uk. They are marked retired in the registry
  (`retired`), so answers already bought still file and read, and the month's estimate leaves them out.
- **Kept purchases.** The link totals (`backlinks_summary`: the Overview, Side by side, a rival's page), the linking
  websites (`referring_domains_list`), broken links (`backlinks_broken`), every link (`backlinks_all`: a page's own
  screen) and one link per website (`backlinks_list`: a linking website's page, Web mentions' link check).
- **The Overview.** "Links to you" opened All backlinks; it opens Referring domains.
- **The eye.** The nine screens' entries, own rules, briefs and box words go; Referring domains, a linking website and
  Broken backlinks keep theirs. Eye steps that opened a removed page open Referring domains, or go.
- **Chat apps.** The nine screens go.
- **Words.** Each page's words and menu names, in English and Italian, and their entries on the frozen lists.

## Built, beyond the list above

- **Links that led to removed pages** now lead to Referring domains: the Overview's Website strength and Links to you
  (checked in Chrome), a links draft's Back, and the Overview eye's lost-links step (filtered to the lost ones).
- **A page's own screen** (Organic search › a page) still counts the websites linking to it, but the count no longer
  opens anything: its list was All backlinks, filtered to the page. Its approved look loses that figure's arrow
  (`docs/plans/assets/visibility-top-pages-and-page-detail/look/Page3.txt`).
- **Backlinks' 12-month chart**, built earlier on 30 November (monthly collection part 2, Way 2), lived on Summary and
  went with it, its new test too.
- **The run estimate** leaves the three retired purchases out (`seoRunEstimate.ts`), and collection tests count nine
  site purchases, not twelve.
- **Guides.** The Backlinks guides (developer and user) carry a dated note.

## What stays, not cleaned up

- **The reads behind the removed pages** (`listBacklinks`, `listAnchors`, `listReferringIps`, `topSubnets`,
  `linkChanges`, `anchorFigures`, `serverFigures`, `linkProfile`, `linkProfilesAgainstRivals`, `anchorRecord`) and their
  box rules (`sees/backlinks.ts`) and box words: nothing on screen calls them, but the link filing tests read through
  them. A clean-up can move those tests onto the tables and remove the reads.

## Checked

- Type check, lint on the changed files, every guard (`check:guards`), `git diff --check`.
- Every test that imports a changed file (492 files, 4,964 tests), and the drift and edited tests (174 files, 2,034
  tests). All pass. In Chrome on ronins.co.uk: the menu's Backlinks shows Referring domains (510) and Broken backlinks
  (1); Summary and an anchor's old address forward to Referring domains with the dates kept.

## Not done

- The full check, coverage, the smoke tests and the build.
