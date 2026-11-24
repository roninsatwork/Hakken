# Generative Search: Fan-out queries, Way 3

**Asked for:** 24 November 2026, by Anthony ("lets make this the next page", then "Yes, draw 3 ways").
**Picked:** Way 3, the same day. **Approved to build:** the same day ("Yes, build it"). **Built:** the same day, on `dev`,
not committed: the page `app/generative-search/[siteId]/fan-out/page.tsx`, its menu item, the old address forwarding,
`listAngles` gated on Generative Search and the Track tick on both sections. The eye keeps today's key
(`visibility.aiSearched`), as there are no Fan-out rules to move yet. Checked in Chrome with More Handles' figures.
**Drawing:** the canvas "Fan-out queries, three ways", https://claude.ai/artifact/CQDkGjSFmxQyHMrPotiB8A. Way 3 is saved in
`docs/plans/assets/generative-search-fan-out/` (`Way3.dc.html`, `way3-1600.png`, and `board.tsx.txt`, the source that drew
all three ways from the app's own parts). The board is the spec: build what it shows.

## What gets built

### F1. The page moves

- Fan-out queries joins Generative Search's own menu, after Share of voice:
  `/app/generative-search/[siteId]/fan-out`.
- It comes off Visibility's menu (`sitePages.ts`). `/app/sites/[siteId]/ai/searched` forwards to the new address, keeping
  its filters, as Mentions' and Share of voice's old addresses do.
- Links into it (the eye's steps, Ask Hakken, the chat apps' screen) point at the new address, through a path helper in
  `convex/utils/generativeSearchPaths.ts`.

### F2. The page, as drawn

- Title "Fan-out queries", "The Google searches AI assistants ran to answer your questions, and where you rank for each."
- The chart "Where you rank for the searches the assistants ran" (`SiteChartCard` and `SiteBarChart`, upright and
  stacked): a bar for each place on Google (In Google's top 10, 11 to 100, Not in the top 100, Not checked yet), split by
  intent, with an Intent menu. Each bar says its figure, and the hover names each part.
- The table "All searches" (`DataTable`, lean, one line a row): Track (the app's tick column, tracking a search on Google
  every run, up to the website's limit, as today), Search, Intent, Seen, Your place. Search, a Question menu, and numbered
  pages. A row opens the search's own page, which keeps the question behind it, its other wordings and the assistants that
  ran it.
- Today's second line under each search (intent and assistants) goes: intent becomes its own column, and the assistants
  move to the search's own page (the table rule, one line a row).

### F3. The data

- From today's read (`siteAngles.listAngles`), gated on Generative Search as well. Nothing new is fetched or bought.
- The tick keeps today's tracking rule (`siteFanOutTracking.ts`): the same limit, the same tracked list.
- A competitor's fan-out queries, opened from the website switch, show without the tick or a place, as today.

### F4. Ask Hakken

- The eye on the page reads its own figures: the searches by place and intent, and the table's rows. A
  `generativeSearch.fanOut` screen with Visibility's Fan-out queries rules, tested.
- Ask Hakken's and the chat apps' links name the page under Generative Search.

## Checks

- A look test against the saved board's outline.
- The table's tests for tracking, the limit, the Question menu and the forward from the old address.
- The full gate in AGENTS.md, a fresh read of every new line, and the page checked in Chrome on
  `http://hakken.localhost:3000`, at about 1,330 wide and at 3,200.

## Limits, said

- The list is held to the length the server keeps today (`cut`), as now.
- Tracking stays up to the website's own limit (200 for More Handles).
