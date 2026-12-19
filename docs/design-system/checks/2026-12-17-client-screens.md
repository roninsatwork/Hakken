# The new look on the client screens: results, 17 December 2026

This is part D of `docs/plans/active/new-look-rollout-plan-2026-12-17.md`. It says what was checked, what was found and
what's still open. Nothing here is committed yet.

## How it was checked

- **The automatic checks** (part A) pass: the type check, lint, the guards and all 3,714 screen tests. The approved
  looks changed in one place only, Who to follow, where the search and its two filters now sit in their own box.
- **Every client page, in Anthony's Chrome, on ronins.co.uk, in the dark look.** 232 pages, opened 1,330 wide. Each was
  read for round corners, blur, a table that scrolls sideways and an error page. The pages a change touched were also
  looked at by eye: Ask Hakken and its menus, Team, Profile, Who to follow, Search Console → Keywords, Fan-out queries,
  Google Analytics → Connection, a website's Collection, Governance, Agentic testing and both arcade games.
- **Tick boxes** were measured in four tables. Each box's area is its whole cell, 50 to 150 pixels wide and 48 to 56
  tall.
- **The light look** isn't checked yet. It waits on Anthony's yes to the pictures sent in step 1.

## What was found

| Section | Pages | 1,330 wide, dark | 3,200 wide (Anthony) |
|---|---|---|---|
| Dashboard | 1 | Right | |
| Ask Hakken | 1 | Right. Its menus are square, on the menu panel | |
| Insights | 18 | Right | |
| Visibility | 78 | Four tables scroll sideways (below) | |
| Keyword research | 5 | Right | |
| Generative Search | 26 | One table scrolls sideways (below) | |
| Search Console | 23 | Seven tables scroll sideways (below) | |
| Bing Webmaster | 9 | Right | |
| Google Analytics | 22 | Three tables scroll sideways (below) | |
| Microsoft Clarity | 7 | One table scrolls sideways (below) | |
| Reading room and Who to follow | 4 | Right | |
| Usage | 5 | Right | |
| Settings and Team | 23 | Right | |
| Profile | 4 | Right | |
| Pages no menu reaches | 6 | Right | |

No page showed an error or a "not found". Nothing is blurred. The only rounded shapes left are a chart's own marks: the
dots on Clarity's lines, the marks on a page's bars, the colour keys on New and lost and the hundred squares on the
Overviews. They stay, as charts weren't part of this.

## Tables that scroll sideways at 1,330

Since 17 December a heading never wraps and a row that opens a page ends in an arrow. Before, a long heading wrapped
onto two lines, so these tables fit. 17 tables scrolled sideways. Anthony chose smaller gaps the same day ("smaller
gaps amd called impressions IMPS"). So every table's cells have 12 pixels each side, not 16, and Impressions is IMPS in a
heading. Each table was measured again in Anthony's Chrome at 1,330 wide.

| Table | Before, in pixels | Now |
|---|---|---|
| Visibility → Content gap | 1,326 | 1,185 |
| Google Analytics → All pages | 167 | 167 |
| Visibility → Local rankings | 93 | 45 |
| Google Analytics → Visits | 75 | 19 |
| Google Analytics → Connection | 56 | 8 |
| Search Console → Pages | 55 | Fits |
| Search Console → Keywords | 55 | Fits |
| Search Console → Tracked keywords and Tracked pages | 54 | Fits |
| Visibility → Referring domains | 51 | 3 |
| Visibility → Local offices | 45 | 335 |
| Search Console → Demand by service | 42 | Fits |
| Microsoft Clarity → Errors | 20 | Fits |
| Search Console → Position bands | 15 | Fits |
| Generative Search → AI Overview gaps | 15 | Fits |
| Search Console → Countries and devices | 9 | Fits |
| Search Console → Brand and non-brand | 5 | Fits |

10 of the 17 fit now. The sweep missed Search Console → Keywords, and a later review found it. Local offices was
measured twice more at 335, with every cell at 12. Its first figure was likely read before its rows had loaded. The 7
that still scroll have more columns than the table rule allows, or a long name. Each needs columns moved to the row's
own page, which waits on Anthony.

## The fresh helper's check

A helper that didn't do the work checked every client page against the list in the plan. Here is each fault it found
and what was done.

| Fault | What was done |
|---|---|
| Two lines read wrong once the count line went: a business's reviews and Usage → Statement | Each is a whole line now, in both languages |
| A tick box that can't be ticked looked like one that can | It's dimmed, as the browser's own box was |
| Two cream buttons: Hakken tasks and Ask Hakken's Yes beside Send | Kept. Tasks forwards to the Dashboard, so no one sees it. Ask Hakken's is put to Anthony |
| The tick on a chat's "Searches it ran" table ticked only its square | It fills its cell, as every other tick in a table |
| Toasts and the error page were round and see-through, and the guard didn't look there | Both are square, and the guard now reads them |
| Save, its messages and three quiet links used typed white, red and green | Save is the page's main cream button, and the rest use the theme's colours |
| Rows of buttons switch a view on about 14 pages | Kept. A drop-down changes how a click works, so it's put to Anthony |
| Calls, Governance and Ask Hakken's answer buttons used tinted chips and typed colours | Calls says each state with an icon and words. The rest use the theme's colours |
| Profile's save button and empty picture kept the old look | Both use the kit's parts |
| The content gap's line over its heading groups stopped short | It runs the table's whole width |
| The account menu said it was a menu but had no arrow keys | It's a plain list now, reached with Tab |
| Settings' figure boxes are drawn in lines | Kept. They're lines with no fill, which the new look allows |
| Profile's logins search lost its clear button | Kept. It's the search every table uses now, and none has one |

## A second review

A later review found three more, each fixed.

- Words set in the number font as spaced capitals: Settings → Team's "PND", the empty Settings page and five labels.
  Each is in the words font now. "PND" was written into the code, so it's an envelope now, with no words to translate.
- Ask Hakken's side column and the view switch had typed black fills. Both are lines now.
- The guard missed a solid card fill. It catches one now. Parts that float over the page keep theirs: a chart's hover,
  a hover label, a Google update's hover and the eye's panel. So does a hollow mark on a chart.

## Found on the way, not part of this

- **Settings → Team → Invite someone.** The pop-up's first line leaves out the app's name, so the app logs an error
  (`TeamDialogs.tsx`, `modal.inviteDesc`). Its words are the old style: "Invite Intelligence", "Abort", "Neural Frame".
  It's also a form in a pop-up. A pop-up should only ask yes or no.
- **Settings → Team shows no one** while Anthony views as Ronins Agency, with the search empty. The edits there only
  changed the look, so it comes from the list's read (`users.getPaginatedUsers`). Not looked into.
- **A test about an AI provider's wording fails** on two files changed by other work before this started
  (`convex/chatAppEyes/visibility.test.ts` and `docs/plans/active/dashboard-way-1-plan-2026-11-21.md`).

## Correction, later on 17 December 2026

Anthony found that client pages don't follow the design system ("the whole app is fucked", "it does not follow it at all", with Visibility → Overview's figures and charts). This check looked for round corners, blur and see-through boxes only, so it missed how each page is laid out. What it missed, counted in the code that day:

- Only the Dashboard uses `SectionBar`. Each chart's title in 71 client files comes from `ChartCard`, a plain title with no numbered bar and no lines.
- Only the Dashboard draws `DayBars` under its figures. Others draw a line (`Sparkline`), a `Ring` or nothing.
- `Figure`'s `emphasis` still fills its box, and 9 files set figures in a grid of their own, outside `FigureRow`'s line box (Visibility → Overview among them).
- Tables still have their own Download CSV rows and count lines on some pages.

"Client pages wear the new look" was wrong for everything but corners, fills and fonts.
