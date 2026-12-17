# The new look on every client screen: the work, and how it's checked

Written 17 December 2026. Anthony answered its three questions the same day (below). Nothing in it is built yet. It
waits for his go.

## What Anthony asked

- "how big a job is it to roll out the design system to each of the user screens on the user frontend"
- "do you need to make a plan to follow to validate"
- "Write it"

The look is the one he chose that day, Way 4. It's written down in `docs/design-system/`.

## Where it stands

The new look went into the shared parts on 17 December 2026, so most of each client screen has it already. Every
table, button, drop-down, header, figure, notice and tick box is in the new look, on every screen that uses it. The
client pages lost their own round corners the same day.

Overall, the client screens are about 85% there. What's left is the pieces a page draws for itself, rather than take
from a shared part. They're listed under The work.

**Built on dev on 17 December 2026, not committed: steps 2 to 7.** The automatic checks (A) pass. Still to do: the
screens by hand in Chrome (B), the fresh helper (C) and the results file (D). The light look waits on Anthony's yes to
the pictures sent in step 1.

This plan doesn't redraw any page. A page's layout, the way the Dashboard was redone with numbered parts, is a
separate job: a canvas and Anthony's yes for each page.

## What done means

A client screen is done when all of these hold. They're the design system's own checks (`docs/design-system/README.md`,
"Before you show a board or call a screen done"), plus the table rules agreed on 17 December 2026.

1. Every corner is square.
2. No part has a box, card or fill behind it. Thin lines split the page. Only an open menu and a pop-up have a fill.
3. Every word is Inter. Only numbers are JetBrains Mono.
4. Every colour comes from the theme. None is typed into the page.
5. There's one cream button on the page at most.
6. There's no pill. A state is an icon and plain words.
7. There's no row of buttons that switches a view. A drop-down does it.
8. A table's search and filters sit in a box of their own above it, with a gap.
9. A table has no count line over it, such as "1 website". The footer says it.
10. Table headings are in small capitals and never wrap.
11. A row that opens a page is opened by the whole row, which ends in an arrow. Its words aren't links.
12. A tick box in a table fills its cell. A click anywhere in the cell ticks it and never opens the row.
13. Every page of a website is named by its address in blue, such as `/ai-agency/`.
14. Every chart is full width and has a hover.
15. At 1,330 wide nothing wraps, and no table scrolls sideways.
16. At 3,200 wide no chart stretches, and the page fills the screen.
17. It looks right in the dark look and in the light look.

A click still opens what it opened before, and no figure changes. So the parts of the page checklist about figures
and dates don't apply (`docs/developer/page-checklist.md`, parts 2 and 4). Part 3, every link and click, and part 5,
the fresh audit, do.

## The work

About 3½ days of building, then about 1½ days of checking. That's about 5 days in all. It was 4 to 4½ days before
Anthony's answers added the round shapes and the 15 pages no menu reaches.

### 1. Show the light look first (an hour)

The light look has colours but Anthony hasn't seen it. Before anything else, he gets pictures of three screens in it:
the Dashboard, Search Console → Keywords and Settings → ronins.co.uk → Countries. Nothing is checked in the light look
until he says yes.

### 2. Settings boxes become lines (about a day)

`SettingsCard` draws a box with a title, and the new look has no boxes. It's one shared part, so it changes in place.
Its box goes, and a title bar with lines above and below takes its place, like the Dashboard's `SectionBar`.

It's in 24 client files. It's in 20 more, and nearly all of those are admin pages. They change with it, as Anthony
asked on 17 December 2026: "anywhere they are used they are updated immediately". Settings → ronins.co.uk → Countries
uses it. So do Keyword research → a look-up, Usage → Credits and Microsoft Clarity → Connection.

### 3. Filled boxes, odd corners and round shapes (most of a day)

18 grey-filled boxes are typed into 11 client files, and 5 files still have a round corner. Each moves onto a line or a
shared part. The 33 round shapes go square too, as Anthony answered ("Square them").

- Filled boxes: they're on Settings → Team, the website picker, a Reading room story and Ask Hakken's chat and menus.
  Three more are on pages no menu reaches: the arcade game and agentic testing (step 7).
- Round shapes: a person's picture in Settings → Team and on Profile goes square, as the top bar's is. So does the round
  red back behind the warning icon in Ask Hakken's pop-ups. A soft round glow behind a page is taken out, as the new
  look has no glow. The arcade game's round buttons, its labels over the game and its players' pictures go square.
  What the game draws as it plays isn't a part of the page, and stays as it is.
- Round corners: five pages still have one. They are Settings, the guide's story, Search Console → Indexing, Search
  Console → Brand and non-brand and Insights → Cannibalisation → a keyword.

### 4. Tick boxes drawn by hand (half a day)

14 client files draw their own tick box. Where one sits in a table cell, it moves onto the whole-cell tick (`fillsCell`)
that the shared tick column has used since 17 December 2026. Keyword research → a list is one: today only its 16px
square ticks. A tick box beside its own words, as in a form, stays as it is.

### 5. Searches drawn by hand (two hours)

Who to follow and Profile draw their own search over a list. Each moves into the shared box above the table
(`ControlsBox`).

### 6. A check that stops it coming back (two hours)

A new test fails any client page with a round corner, or a box filled with the card colour. Any left on the day it
comes in go on a frozen list, which may shrink but never grow, as with the table rule. Round shapes are caught too,
as Anthony answered "Square them".

### 7. The pages no menu reaches (half a day)

15 client pages aren't on any menu: Governance, Calls, Reception, Tasks, Knowledge, Helpful content, Agentic testing and
the arcade game. Anthony answered "all", so each gets the same work as steps 2 to 5 and the same checks. They're opened
by their address, as no menu reaches them.

## How it's checked

### A. The automatic checks

All of these pass before anything is looked at by hand.

- The new test from step 6.
- Every screen's tests, and the saved outline of every approved screen. An outline that changes is read line by line.
  Only the change the step meant may show.
- `npm run check:guards`, which includes the screen kit and word checks.
- The type check and lint on every file that changed.

### B. Every screen, by hand, in Anthony's Chrome

Each screen in the list below is opened from the menu, as Anthony would. It's done in his Chrome at
`http://hakken.localhost:3000`, on ronins.co.uk.

- Every check under What done means, one by one.
- At 1,330 wide, in the dark look and the light look.
- At 3,200 wide, Anthony checks each screen himself, on his own screen ("I'll check myself"). The results file gives
  him a column for it, so he can tick each screen as he goes. Before he does, the charts' own test
  (`src/chart-size-drift.test.ts`) must pass, as it fails a chart that stretches.
- Each screen gets one click on a row, and one on a tick box if it has them. Each should open, or tick, what it did
  before.

The 15 pages no menu reaches are checked the same way, opened by their address (step 7).

### C. A fresh helper checks it again

This step is required, as the fresh read of new words is. A helper agent that didn't do the work gets the list under
What done means, the screen list and the address. It doesn't get my notes or my results. It goes through every screen
and lists each fault with the screen and what shows it. I fix what it finds. If I keep anything it faulted, I tell
Anthony which and why.

### D. The results

The results go in `docs/design-system/checks/2026-12-<day>-client-screens.md`. Every screen in the list has a row: what
was checked, any fault found and whether it was fixed. The fresh helper's faults are listed apart, with what was done
about each.

The data audit sheets (`docs/developer/data-audit/`) don't change, as no figure, chart, drop-down or link does. If one
does, its row changes with it.

## The screen list

Every screen on the client's menu, by the name on the menu, and every page a click on it opens. Each is checked on
ronins.co.uk.

| Section | Pages on its menu | Pages they open |
|---|---|---|
| Dashboard | Dashboard | |
| Ask Hakken | Ask Hakken | A chat |
| Insights | SEO Reports, Topical Maps, Topics Compared, Pages, Cannibalisation | A report, a topic, a topic's page, a topic's links and plan, a page, a keyword, a pair of pages |
| Visibility → Websites | Overview, Site audit, Keywords, Tracked keywords, Pages, Position bands, New and lost, Site structure, Google Business Profile, Local rankings, Local competitors, Reviews, Review sentiment, Competitor reviews, Competitor overview, Tracked websites, Content gap, Referring domains, Broken backlinks | A keyword, a page, a problem, a review, a business, a linking website, a backlink |
| Visibility → Keyword research | Look up, Past lookups, Tracked websites, Research lists | A look-up, its ideas, its results, an AI assistant's answer, a list, a tracked website |
| Generative Search | Mentions, Businesses, Your pages, Fan-out queries, Ask AI assistants, Tracked AI searches, Buyer questions, Overview, Websites AI cites, AI Overview gaps | A question, a business, a page, a website, a search, adding or changing a fan-out query or a tracked AI search |
| Search Console | Tracked keywords, Tracked pages, Performance, Keywords, Pages, Indexing, Classifications, Countries and devices, Position bands, New and lost, Volatility, Google updates, Brand and non-brand, Rich results, Click rate by position, Low click rate, Keyword cannibalisation, Connection | A keyword, a page, each one's countries, an indexing reason |
| Bing Webmaster | Performance, Keywords, Pages, Crawling and indexing, Bing against Google, Connection | A keyword, a page |
| Google Analytics | Overview, Live, Channels, Campaigns, Funnel, All pages, Conversions, Products, Services, Visits, Tracking health, Connection | A page, a channel, a landing page, an event, a tracking check |
| Microsoft Clarity | Overview, Pages, Recordings, Errors, Connection | A page |
| Reading room | Reading room | A story |
| Hakken tasks | Hakken tasks | |
| Usage | Overview, Statement, Credits, each section, each website | A charge |
| Settings | Your websites, then for a website: Names and business, Key topics, Countries, Collection, Classifications, Classify pages, Tracked keywords, Tracked websites, Tracked AI searches. Also Team and Billing | Adding a website, a topic or a classification, and adding, changing or moving what's tracked |
| From the person's menu | Profile and its three connections (ChatGPT, Claude and Telegram), Who to follow | |
| No menu reaches them | Governance and its audit trail, policies and register, Calls, Reception, Tasks, Knowledge, Helpful content, Agentic testing, the arcade game in 2D and 3D | A call, a Knowledge article, a Helpful content article |

## Anthony's answers

He answered all three on 17 December 2026.

1. **Round shapes**: "Square them". Every round shape in the client pages goes square (step 3), and the new test
   catches one (step 6).
2. **Pages the menu doesn't reach**: "all". The 15 pages get the new look and the same checks (step 7). The Visibility
   pages taken off the menu on 30 November 2026 only forward to the website's Overview, so there's nothing on them to
   check.
3. **The 3,200 check**: "I'll check myself". He looks at each screen at 3,200 wide on his own screen, and ticks it in
   the results file (part B).

## Change log

- 17 December 2026: written, after Anthony's "Write it".
- 17 December 2026: his three answers added. Round shapes and the 15 pages no menu reaches are in. He checks 3,200
  wide himself. About 5 days, from 4 to 4½.
- 17 December 2026: steps 2 to 7 built on dev, after his "Go". Every table tick column uses one shared tick cell
  (`TickCell`). The guard is `src/new-look-drift.test.ts`, with its frozen list in `scripts/new-look-allowlist.json`.
  It also catches blur and see-through boxes. The colour ratchet fell from 629 to 599.
- 17 December 2026: the fresh helper's check (step C) and a later review, with what was done about each fault, are in
  the results file (`docs/design-system/checks/2026-12-17-client-screens.md`). Save is the page's main cream button. The guard
  now reads toasts and the error page, and catches a solid card fill too. The download and its row came off the five
  website lists (Anthony: "remove the CSV from this table and lose the row", then "All four").
- 17 December 2026: Anthony chose "smaller gaps amd called impressions IMPS". Every table's cells have 12 pixels each
  side, and an impressions heading is IMPS with the whole word on hover (`ImpsHeading`). 10 of the 17 tables that
  scrolled sideways at 1,330 fit now. The other 7 wait on his say.
