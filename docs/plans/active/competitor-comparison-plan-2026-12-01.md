# Competitor comparison: Side by side redone, and a competitor's own page (1 December 2026)

Anthony, 1 December 2026, on Side by side: "it needs a new UX to look at this / charts over time / search and filter
tables / too much on one screen", then "one table line per row etc etc / all the usual stuff including the wording".
He picked Way 3 ("i think way 3"), asked "are there any detail pages missing before we go ahead", and on the drawing of
a competitor's page: "i absolutely hate two tables on a page like this", then picked the one-table version ("this one").
Then: "ok i have picked can we build this and integrate into the eye".

**Status:** approved to build on 1 December 2026; built on dev the same day, not committed.

**The approved drawing:** https://claude.ai/artifact/AGLydhtTxo1SWWSxHbztdj, saved in
`docs/plans/assets/competitor-comparison/`. `Way3` and `RivalNew` are the build; `Main` and `Rival` are today; `Way1`,
`Way2` and `RivalNew2` were not picked.

## What gets built

### Competitor comparison (`competitors`, Side by side until 1 December 2026)

- **The name** is Competitor comparison, the name agreed for Side by side on 30 November, in the title and the menu.
- **No dates menu.** The chart is the last 12 months and the moves are last month, whatever the dates.
- **A 12-month chart** (`YearChart`) of you and your competitors, opening on Competitors and organic traffic. Show:
  Organic traffic, Organic keywords, Referring domains, Domain rank. Compare: Your website only, Competitors, Last year.
- **One lean table**, its view switch (`SiteViewSwitch`) picking Where you stand or Last month, a search box and a
  Traffic tick list (Up, Down).
  - Where you stand: Website, Traffic, Up or down (since the month before the newest check), Keywords, Ref. domains.
    The Rankings column was taken off on the canvas ("we dont need this column its obvious").
  - Last month: Competitor, New, Climbed, Fell, Up or down.
- A competitor's row opens its own page. Your own website's row opens nothing.

### A competitor's own page (`competitors/rival`)

- `DetailHeader`: back, its icon, its name, whether it ranks above or below you, on how many of your tracked keywords,
  the day it was last checked, and a link to see everything about it.
- Four figures, yours under each: Organic traffic, Organic keywords, Referring domains, Domain rank.
- A 12-month chart of it and you.
- Last month: its new keywords, keywords that climbed and fell, each beside your competitors' average, and its biggest
  new keyword.
- **One table**, its view switch picking It ranks above you, You rank above it, Every keyword you share, or Its pages AI
  answers cite. The keyword views gain a search box (`siteRecords.sharedSearches` takes a search); the pages view has a
  search box and a Cited by tick list.

### Shared parts

- `YearChart` and `useYearSeries` can open on Competitors.
- The up or down part (`Change`) says "1 place", not "1 places", everywhere.

### Ask Hakken on both pages

- Each eye reads the 12-month chart's months and last month's moves. The competitor's page gains a rule for its moves
  against your competitors' average. Both entries take the agreed terms and never say "rival". The chat apps' readers
  read the same.

## Done when

- `Way3` and `RivalNew` match the built screens on ronins.co.uk in Chrome.
- Each page's eye finds its headline and four things, and a real press reads well.
- Type check, lint, the guards and the affected tests pass; the full check before any commit.

## Built (1 December 2026, on dev, not committed)

Everything above, on ronins.co.uk in Chrome, with these differences from the drawing:

- **Way 3's view switch is the app's `SiteViewSwitch`**, as the competitor page uses, not the Show menu drawn.
- **A tick list's chip never names what's ticked** (Anthony, mid-build: "this drop down should not show the selected in
  the headings like this, this is awful ux"). `TickSelect` shows its every words while all are ticked and its label
  alone, grey, once one is left out, on every screen. Channels, Events, Volatility, Keyword cannibalisation and the
  12-month chart's Show menu all changed with it.
- **A competitor's figures for last month** come from `siteRivalMoves.rivalMoves` for last month, whatever the dates;
  the average is over every competitor tracked, this one included.
- **The words were read fresh**, and the build's own lines (empty states, a month not yet checked) with them.

Real presses on ronins.co.uk: Competitor comparison ($0.059, four things found) and chilliapple.co.uk's page ($0.117,
six things, written twice after its own check). Both used "competitor", never "rival".

The full gate passed on 1 December 2026, with the removal of Organic and Suggested competitors in the same tree:
`verify:env`, `lint:all`, `check` (1,240 files, 10,644 tests), `test:coverage`, `coverage:check`, the smoke tests and the
build in a copy of the folder. `git diff --check` found two files ending in a blank line, fixed and clean after.

## Change, 3 December 2026

The header no longer says how many of your tracked keywords the competitor ranks above you on. Anthony: "Remove it, don't want it in the app, is a duplicate, we can see that in positions." The table's It ranks above you view, which lists those keywords with both positions, stays, and so does the Ahead or Behind label beside the name. The same count also came off Keyword research and Admin's tracked competitors list.
