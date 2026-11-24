# Generative Search: Share of voice, Way 1

**Asked for:** 24 November 2026, by Anthony ("this is our next page to draw 3 versions on the canvas").
**Picked:** Way 1, the same day. **Approved to build:** the same day ("Yes, build it"). **Built:** the same day, on
`dev`, not committed: `convex/generativeSearch.ts` (`generativeShare`, tested), the page
`app/generative-search/[siteId]/share-of-voice/page.tsx`, the old address forwarding, the eye's
`generativeSearch.share`, and Ask Hakken's Share of voice over the dates. Checked in Chrome with More Handles' figures.
**Drawing:** the canvas "Share of voice, three ways", https://claude.ai/artifact/8N11bpu9GAf4jM7meX4gg5. Way 1 is saved in
`docs/plans/assets/generative-search-share-of-voice/` (`Way1.dc.html`, `way1-1600.png`, and `board.tsx.txt`, the source
that drew all three ways from the app's own parts). The board is the spec: build what it shows.

## What gets built

### S1. The page moves

- Share of voice joins Generative Search's own menu, after Mentions:
  `/app/generative-search/[siteId]/share-of-voice`.
- It comes off Visibility's menu (`sitePages.ts`). `/app/sites/[siteId]/ai/share-of-voice` forwards to the new address
  and keeps the dates, as Mentions' old address does.
- Links into it point at the new address (`convex/utils/generativeSearchPaths.ts` gains `generativeSharePath`).

### S2. The page, as drawn

- Title "Share of voice", "When AI assistants name a business, how often it's you."
- Four boxes (`FigureRow`):
  - Your share, over the dates chosen. The line under it compares the newest check with the first.
  - Your place, out of every business you watch.
  - Closest rival, the business with the biggest share after you.
  - Names you most, the assistant that gives you the biggest share.
- The chart "Your share against your rivals" (`SiteChartCard` and `SiteLineChart`), following the Dates menu and its
  step. It has a line for you and for each rival ticked in the Rivals menu, which opens on the three named most. An
  Assistants menu chooses whose answers count. Lines are solid with no dots. The key says "You" and each rival's
  business name. The scale and the hover read in percent.
- The table "Every business you watch, by share" (`DataTable`, lean). Its columns are Business (icon, business name, a
  "You" tag on your row), Share, Up or down (`Change`, from the first check to the newest) and Named (answers that named
  it). It has search and numbered pages, and opens sorted by share. A row opens that business in Mentions.
- The "Counted against the websites you track only" notice comes off the page. The hint and the boxes say what is
  counted.

### S3. The data, from saved answers only

- A business's share at a check is the times the assistants ticked named it, out of the times they named any business
  you watch. It is read from the list's day rows (`siteListAiDays`) through `readGenerativeMentionsSeries`, as Mentions'
  chart is. There is no new read of answers and no fetch.
- The boxes and the table add up the same rows over the dates chosen, from every assistant.
- Business names come from `websitesOf` (the main name the company saved, else the address).

### S4. Ask Hakken

- The eye on the page reads its own figures: the boxes, each line of the chart, and each business's share and move.
  It is a `generativeSearch.share` screen with Visibility's Share of voice rules, tested on every period.
- Ask Hakken's Share of voice read and its links name the page under Generative Search.

## Checks

- A look test against the saved board's outline.
- Backend tests for the share read: the figures, the steps, another company's website, and the Features switch.
- The full gate in AGENTS.md, a fresh read of every new line, and the page checked in Chrome on
  `http://hakken.localhost:3000`, at about 1,330 wide and at 3,200.

## Limits, said

- A share counts only businesses you watch. An answer that names a firm you don't watch doesn't count.
- Up or down needs two checks in the dates chosen. With one check it shows a dash.
