# Competitor overview: Market map renamed, lean, and an organic competitor's own page (1 December 2026)

Anthony, 1 December 2026, on Market map: "this is our next page to optimise and reword / I like it but / the chart needs
to be a drop down selector / the table is too busy and breaks our one row per line rule - it needs a detail page / I'm
happy with the design though / We need to rename this Competitor Overview and make it the first menu option in
competitors". Then, of the canvas drawn for it: "Yes, build it".

**Status:** approved to build on 1 December 2026; built on dev the same day, not committed.

**The approved drawing:** https://claude.ai/artifact/Qy3v8KoeiZq65yxGC52nAf, saved in
`docs/plans/assets/competitor-overview/`. `CompetitorNew` and `WebsitePage` are the build; `Main` is today.

## What gets built

### Competitor overview (`competitors/map`, the address kept)

- **The name** is Competitor overview, written as every other page title is, and it is first in the Competitors menu.
  The 30 November terms list named the page Competitive map; that name stays on the chart.
- **The chart's tick box becomes a Show menu**: Competitors only, or Every website. It sets the table too, as the tick
  box did. Its title is Competitive map, its axes Organic keywords and Organic traffic, its key Your website, Your
  competitors and Organic competitors.
- **The table is lean**: Website, Who, Keywords, Traffic and In common, with Organic keywords, Organic traffic and Common
  keywords on hover. One line a row. Kind leaves the table for the website's own page. Who is a tick list.
- **Rows open a page**: an organic competitor its own new page, one of your competitors its page under Side by side, as
  today. Your own website's row opens nothing.

### An organic competitor's own page (new, `competitors/map/website`)

- `DetailHeader`: back, the website, Organic competitor, a line saying what kind of website it might be and the day it
  was last checked, and a link to open the website.
- Four figures: Organic traffic and Organic keywords with yours under each, Common keywords, Average position.
- A bar chart against you and your competitors, its Show menu picking Organic traffic, Organic keywords or Common keywords,
  this website in orange.
- A new record kind, `organicCompetitor` (key `host`), and a read, `siteCompetitors.organicCompetitorRecord`, that reads
  only the company's own hold. The 137 keywords in common can't be listed: only their count is saved.

### Ask Hakken on both pages

- Competitor overview's eye takes the new names. Its step for a website above you that you don't track opens that
  website's own page.
- The new page gets its box rules, an eye entry, its own rules, a period test, a chat-app entry and a Usage name.

## Done when

- Both boards ending `New` and `WebsitePage` match the built screens on ronins.co.uk in Chrome, at 1,440 and 3,200 wide.
- Each page's eye finds its headline and more on its own figures, and Ask Hakken answers from them.
- Type check, lint, the guards and the affected tests pass; the full check before any commit.

## Built (1 December 2026, on dev, not committed)

Everything above, on ronins.co.uk in Chrome at 1,440 wide, with these differences from the drawing:

- **A fresh read changed nine lines.** The Who tick list says "Everyone" when all are ticked, so "Every website" means only the
  Show choice. A website the judgment couldn't place says "Can't tell what kind of website" at every level of certainty, as
  the app's "Cannot tell". The downloads head their column Common keywords. The chart's title stays "Against you and your
  competitors", as drawn, though the terms list keeps "Competitor comparison" for Side by side.
- **Competitor overview's eye gained two rules.** A real press on Ronins' market found three things: it now also sets your
  organic keywords beside the market's middle, and says how much of your list your closest competitor ranks for too.
  Its step for a website found just above you opens that website's own page.
- **The organic competitor's eye is told two things.** Its first press sent it to Content gap, which lists only what the
  competitors you track rank for, and called the others "rivals". Its entry now rules both out, and the page hands it
  Competitor overview, Organic competitors and Suggested competitors as its steps. The rewrite used neither.

Checked: type check; lint on every changed file; `check:guards`; the eye tests, the Sites screens, Usage, the screen kit,
the chat apps' Visibility eyes, `sites.test.ts` and the drift tests. Real presses on ronins.co.uk: the organic competitor's
page twice ($0.048 the second) and Competitor overview twice. The window here reaches about 1,490 wide, so 3,200 wasn't
checked; both charts draw in real pixels. Every new line read fresh (`words-read.mjs`).

The full gate passed on 1 December 2026: `verify:env`, `lint:all`, `check` (1,240 files, 10,647 tests), `test:coverage`,
`coverage:check`, `git diff --check`, and the smoke tests and the build in a copy of the folder.
