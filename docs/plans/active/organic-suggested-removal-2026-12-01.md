# Taking Organic competitors and Suggested competitors out of Visibility (1 December 2026)

Anthony, 1 December 2026, while Competitor comparison was being built: "when you're finished we can remove suggested
competitors", then "and organic competitors".

**Status:** built on dev on 1 December 2026, not committed.

## What they were, and what they bought

- **Organic competitors.** Every website DataForSEO found ranking for the same keywords, most overlap first.
- **Suggested competitors.** The websites AI answers kept naming, then those found ranking for the same keywords, that
  the company didn't track, with a count beside the menu item.
- **What they bought: nothing of their own.** Both read the discovered competitors (`discoveredCompetitors`), which
  Competitor overview reads too, and the AI answers' summary, which other pages read. That purchase stays.

## What was built

- **The menu.** Competitors is Competitor overview, Competitor comparison and Content gap.
- **Old addresses forward** to Competitor overview, the address kept whole (`SiteForward`), and so does Who ranks above
  you's old address, which forwarded to Organic competitors.
- **The reads.** `siteCompetitors.listOrganicCompetitors`, `listSuggested` and the picker behind it
  (`pickSuggestions`), and `siteDiscovery.siteDiscoveryTotal`, are gone. The website's header read (`sites.getMySite`)
  no longer counts suggestions, so it no longer reads up to 300 discovered competitors each time a website opens.
- **The eye.** Both boxes' rules and words are gone (`sees/competitors.ts`), and their chat-app screens. Competitor
  comparison's step when no competitor is tracked, and an organic competitor's page's step, now open Competitor overview.
- **Links.** The Overview's "See Organic competitors" and an organic competitor's page's step links open Competitor
  overview and Competitor comparison.
- **Words.** Each page's words and menu names, in English and Italian, and their entries on the frozen lists. The kinds
  of website (`sites.organic.kinds`) stay: Competitor overview's download names them.

## What stays

- **The discovery purchase and its rows** (`discoveredCompetitors`): Competitor overview and an organic competitor's own
  page read them.

## Checked

- Type check, lint on the changed files, every guard, and the tests the removal touches; then the full gate with Competitor comparison (competitor-comparison-plan-2026-12-01.md).
