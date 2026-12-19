---
product: Hakken
documentation_type: Developer guide
feature_area: shared screen kit, hooks and theme checks
audience: frontend developers and platform maintainers
source_repository: roninsatwork/Hakken
source_path: docs/developer/screen-kit.md
last_reviewed: '2026-10-26T10:48:18+00:00'
reviewed_against: current implementation
status: Current
---
# Screen Kit Developer Guide

> **Product:** Hakken · **Document type:** Developer guide · **Feature area:** shared screen kit, hooks and theme checks
> **Reviewed:** 26 October 2026, 10:48:18 GMT (Europe/London)
> **Source path:** `docs/developer/screen-kit.md` · **Status:** Current


The screen kit provides the table, pagination, modal, detail-layout, settings-section, empty-state, save-feedback, rule-list, and schema-builder patterns used across Hakken. Use them before adding another page-specific table, modal, confirmation flow, or settings block.

**It serves both halves of the app.** The kit began inside the admin folder and moved to `src/ui/components/screens/` on 2026-08-16 so the screens under `/app` — the ones a client actually uses — can reach it too, and so a product cloned from this repo inherits a kit rather than rebuilding one. Nothing here is admin-only; a name carrying `Admin` means the part is genuinely specific to an administration surface. See [Every Screen Is Built From The Same Parts](../plans/completed/shared-screen-kit-plan.md).

**The new look** (17 December 2026): square corners, thin lines instead of filled boxes, labels in small capitals and numbers in JetBrains Mono. It's set out in [the design system](../design-system/README.md), with its parts and their record in [which version where](../design-system/which-version-where.md). Every part here wears it, so a page that uses the kit wears it too. Change a part in place, never fork one for a new look.

**Drawing a screen, or building one from a drawing?** Read the [drawing guide](./drawing-guide.md) first: the look's one record (`hakken.theme.json`) and the drawing kit built from these parts.

Read this before changing `src/ui/components/screens/**`, `src/hooks/useServerPagedTable.ts`, `src/ui/components/feedback/HakkenModal.tsx`, `src/ui/components/feedback/HakkenEmptyState.tsx`, `src/ui/components/settings/JsonSchemaBuilder.tsx`, or any page that repeats table/search/pagination/form patterns. For the route and role model around admin pages, see [Administration](./administration.md). For global styling guidance, see [Frontend](./frontend.md).

## Where A Kit Component Lives

**One directory: `src/ui/components/screens/`.** Every part of the kit lives
there whether it is a primitive or a composite. There is no atoms tier.

There used to be. `src/ui/atoms/` held four modules — `Button`, `StatusPill`,
`typography`, `statusTone` — while the components that are primitives by any
reading (`Checkbox`, `Select`, `Field`, `CursorPagination`) sat in `screens/`
next to `DataTable` and `DetailLayout`. The split never reached the checks,
which read both folders as one namespace, so all it did was leave the next
person guessing: `Button` went one way and `Checkbox` the other, for no reason
either could state. That is the gap this kit exists to close, so on 2026-08-25
the four moved and the folder went.

A new part goes in `screens/` with its test beside it. Nothing else to decide.

## Component Map

Core components live under `src/ui/components/screens/`:

- `src/ui/components/screens/Table.tsx`: search bar, table shell, header rows/cells, loading row, empty row, row action wrapper, icon action button, pagination footer, and load-more footer.
- `src/ui/components/screens/ConfirmationModal.tsx`: destructive confirmation wrapper around `HakkenModal`.
- `src/ui/components/screens/CompactList.tsx`: compact table-semantic row lists that live inside a panel that already introduced itself.
- `src/ui/components/screens/ModalForm.tsx`: modal form field, error, action, input, and textarea helpers.
- `src/ui/components/screens/DetailLayout.tsx`: detail-page header, actions, tabs, and content shell.
- `src/ui/components/screens/DetailTabs.tsx`: horizontal icon tabs with root-route and nested-route active behavior. A tab's `count` is a quiet number after its label ("History 12"), and a tab's `matches`, when given, alone decides whether it's open, for tabs that are views of one page and differ only by `?tab=` (a wiki page's own tabs, 2026-11-21).
- `src/ui/components/screens/PageHeader.tsx`: list-page title/description/action header and primary action button.
- `src/ui/components/screens/TitleSwitch.tsx`: a page title that opens the list of records of its kind — the name, a quiet arrow, the native select laid invisibly over it. Added 2026-10-15 for a website in Google Analytics (`ga-header-plan.md`); it goes in a `DetailHeader`'s `title`.
- `src/ui/components/screens/Select.tsx`: styled select control; with `chip`, a compact filter that names itself ("Position", then "Position: 1–3" in grey behind a lighter border) and is as wide as its words. `changed` says whether the chip is drawn grey: a chart's toolbar of settings passes false (and so does its `TickSelect`), so every chip looks the same and the words say the choice.
- `src/ui/components/screens/ChartExplorer.tsx`: a configurable chart — a toolbar of dropdowns, the line chart and its hover table, in one card. Every chart a reader can explore is built on it; see Configurable Charts below. Its rule (steps from the dates, whole steps, a year before) is `chartExplorerRule.ts` beside it.
- `src/ui/components/screens/PageMap.tsx`: a map of pages that went up or down (All pages, 2026-11-04) — each box a page, the bigger the more it had; orange went up and grey went down, deeper for a bigger move, with the arrow saying it too. The box under the mouse lights up with an outline, the rest step back, and its figures follow the mouse. Built on `SiteTreemap`. Put the card round it, with `ExplorerToolbar` for its menus; `AllPagesParts.tsx` is the one to copy.
- `src/ui/components/screens/DaysChart.tsx`: a chart of figures over time on real dates (Campaigns, 2026-11-05), by the day, week or month the page's Step says, with the dates before as a dashed grey line. It adds days into weeks and months, draws a week held whole as its average, and says what's coarse. A screen hands it `lines` of plain points and reads nothing through it. Visits, All pages, Funnel and Campaigns each draw theirs on it, so never write the adding up again. `daysChartRows` is plain code with tests of its own. With `upright` it draws a pair of upright bars a step in place of lines, with no key, for a figure that breaks into gaps as a line (Clarity's "How far down people read, each week", 18 December 2026); `perColumn` adds each `per` line's count to the hover.
- `src/ui/components/screens/GainLossCard.tsx`: what was gained and what was lost, step by step, either side of a line, in its card (Search Console's New and lost, 2026-11-19, on Anthony's word: "we need to ensure the component is built as a shared component"). It draws `SiteGainLossChart` inside `ChartCard` with the caption every downloaded chart carries (website, dates, step, platform), its Show menu with `ticks` (every one ticked as it opens), a waiting shape with `loading`, words in place of the chart with `empty`, and the kit card's "fills in" note with `filling`. Search Console's New and lost and Visibility's New and lost both draw it. Searches, pages, links, products: anything that came and went.
- `src/ui/components/screens/BarsCard.tsx`: named things as bars along, with their menus, each bar saying its figure, a download, and a hover naming every series, on `ChartExplorer` (Campaigns, 2026-11-05). Visits' who, a page's who looks and its visitors, and both of Products' charts draw theirs on it. A card that needs more in its hover hands over `readout`.
- `src/ui/components/screens/MapCard.tsx`: a map in its card (Campaigns, 2026-11-05): the title and hint, its menus, the boxes (`PageMap` or `SiteTreemap`, as `children`) and a line under them saying what's left out. `message` stands in place of the boxes when there's nothing to show. It's given what to show and reads nothing.
- `src/ui/components/screens/ListTable.tsx`: a list as every redone screen draws it (Campaigns, 2026-11-05): `DataTable` with `TableBar` as its header, so its count, the words beside it, its download, the table and its numbered pages come as one. It reads nothing, so each screen keeps its own read and download. `TableBar` shows `summary` only when there's no `title`.
- `src/ui/components/screens/LiveDot.tsx`: a small pulsing dot: this figure is live (Live, 2026-11-06). It stops for anyone who asks for less motion, and says nothing to a screen reader, so the words beside it must say it's live. Goes in `Figure`'s `mark`, or before a line of words.
- `src/ui/components/screens/MinuteBars.tsx`: one bar for each step of a short run of recent figures, the oldest first, the newest lit and pulsing, each saying its figure (Live, 2026-11-06). Each `bar` keeps its `key` as it moves along, so as a new step comes in the bars slide and only the new one appears. Drawn in real pixels; `measure` says what a bar counts in the hover.
- `src/ui/components/screens/AgainstBars.tsx`: a bar for now and a mark for what's usual, each row on its own scale, so very different figures can sit together (Live, 2026-11-06). For any figure against a usual or a target. Each row gives its figure, what the mark means, a `Change` for how far apart they are, and its hover's lines. `usual: null` shows the bar alone.
- **Movement:** a `transition-*` class works, at 300 milliseconds unless it names a `duration-*`, and stops for anyone who asks for less motion. Until 2026-11-06 it did nothing: the theme's rule in `src/app/globals.css` sat outside any layer and outranked every class, and a test that read the class passed all the same (`docs/plans/active/movement-classes-note-2026-11-06.md`). `src/motion-classes-drift.test.ts` holds the rule in its layer. Check that a part moves in a real browser, not by its class name.
- `src/ui/components/screens/DotGroups.tsx`: dots in four named groups with a menu above them, each dot a page, on a scale that stops close to the dots (`SiteScatterChart`'s `scale="tight"`). A few dots can say their names, and those stay out of the key. Built on `SiteScatterChart`. No page uses it yet; it was drawn on All pages' Way 4.
- `ExplorerToolbar` in `ChartExplorer.tsx`: a chart's row of dropdown chips on its own, for a card that isn't a line chart.
- `src/ui/components/charts/ChartReadoutTable.tsx`: a chart's hover as a small table — a row a line with their total, a column a figure, the figure the chart is about on its own band — on the wide hover panel. `ChartExplorer` draws its hover with it; any chart whose hover has several figures a line may too.
- `src/ui/components/screens/TickSelect.tsx`: `Select`'s chip opening a panel of tick boxes, for any mix of choices — a chart's conversions and channels (page-conversion-explorer-plan.md, approved 2026-10-20). Says "Every channel" while every one is ticked, and its label alone once one is left out; "Select all" and "Deselect all" head its panel (nothing ticked is allowed — the screen says what to tick); closes on Escape or a click outside.
- `src/ui/components/screens/SeriesTicks.tsx`: `useSeriesTicks`, which lines or bars of a chart are drawn, picked in one `TickSelect` on its toolbar (Anthony, 18 December 2026, of fifteen channels ticked in two rows over a chart: "Too many boxes like this is banned these need to be in a multi select drop down"). Gives the lines to draw (`shown`), the menu for the card's `controls` (`menu`, none where there's one line) and the words in place of the chart with none ticked (`nothing`). Its words are "Show: Every line" unless `words` names them ("Channels: Every channel"). `src/chart-ticks-drift.test.ts` fails a chart that draws its own tick boxes.
- `src/ui/components/screens/Field.tsx`: labelled field wrapper for typed form controls that must carry an accessible label.
- `src/ui/components/screens/Checkbox.tsx`: shared checkbox/tick-box control, including hidden-label table-cell use.
- `src/ui/components/screens/TableTicks.tsx`: tick boxes down a table whose ticks choose what else the page shows, as parts to take whole: `tickColumn` for the first column, `TickCount` ("10 of 10 on the chart") as `TableBar`'s children, `TickActions` (Clear all, Select top N, as buttons) in its `actions`, beside the download. Select top takes the first rows in the table's order, so a reader can sort first. The page keeps the ticks; Funnel and All pages keep them in the address. The whole tick cell is the tick (Anthony, 17 December 2026: "i find the tick boxes very hard to click on - and often click on the row"): `tickColumn` draws `Checkbox` with `fillsCell` in a positioned cell, so a click anywhere in the cell ticks and never opens the row, and the cell lights when pointed at.
- `src/ui/components/screens/Leaderboard.tsx`: ranked or unranked compact lists for repeated "who used the most" panels.
- `src/ui/components/screens/SettingsCard.tsx`: settings card, field label, field hint, segmented choice, setting switch, and setting row (label and explanation on the left, any control on the right — the agent Settings page is built from it).
- `src/ui/components/screens/AccessLevel.tsx`: the read/write context, `useCanWriteHere`, and the write-gated button. Table, page header, modal form and save controls all consult it, so a read-only viewer loses write affordances without each screen checking.
- `src/ui/components/screens/SaveControls.tsx`: save button, inline error, animated success/error feedback, and the feedback label.
- `src/ui/components/screens/ImpsHeading.tsx`: a table's heading for impressions, IMPS, with the whole word on hover and said in full to a screen reader (Anthony, 17 December 2026: "called impressions IMPS"). Give it `hover` when the table says what the column counts. Only a heading is short: a figure box, a chart and a download say Impressions.
- `src/ui/components/screens/StatusLabel.tsx`: a status as a small line icon in the status's colour, then plain words — the only way a status is drawn. See Status Labels below.
- `src/ui/components/screens/TagLabel.tsx`: a kind rather than a status (a category, a count, a plan's name) as plain words in the quiet colour.
- `src/ui/components/screens/AssistantLogos.tsx`: the AI assistants' logos in a row, in the words' colour, each one's name on hover and for a screen reader; give it the engines' keys (`chatgpt`, `ai_mode`). Added 4 December 2026 for Buyer questions' Named you (Anthony: "make these logos to save space"). An assistant with no logo shows its name.
- `src/ui/components/screens/CountFilters.tsx`: counts you can press to filter a table, each a plain word and its number, the one in force underlined, a count that asks for something in the warning colour. No box, fill or rounded ends. The platform's Unanswered list uses it (All, Platform, Companies). Brought over from Sonae on 2026-11-21.
- `src/ui/components/screens/FactsList.tsx`: a few facts about one record, each label over its value, as a real description list, at 13px. For facts that are words or dates, such as a wiki page's kind and when it was last verified; a headline number is a `Figure`. `columns` sets how many go across on a wide screen. A wiki page's own screen shows its facts on it, in the side column. Brought over from Sonae on 2026-11-21 as a shared part, on Anthony's word (wiki-sonae-catch-up-plan-2026-11-21.md, S5).
- `src/ui/components/screens/SectionLabel.tsx`: the small capitals heading over one part of a screen that has no card round it ("Pinned by staff", "Tags"), in a settings card's own title words, so a part keeps its heading once the card is gone. A real `h2`, or `h3` with `as`. A wiki page's own screen heads its parts with it. Brought over from Sonae on 2026-11-21 as a shared part, at Hakken's 13px rather than the upstream's 11px typewriter face (S5).
- `src/ui/components/screens/StepProgress.tsx`: how far background work that moves in whole steps has got. One thin segment a step, the finished ones lit, the one under way lighter and pulsing, with the step's name on the left above it and what it has done on the right. Read out as a progress bar. Theme colours only, never orange. The wiki's Check-up shows its run on it. Brought over from Sonae on 2026-11-21 as a shared part, on Anthony's word (wiki-sonae-catch-up-plan-2026-11-21.md, S8). Not for a share of a whole, which is `Meter`.
- `src/ui/components/screens/DropArea.tsx`: a place on the page to drop files, with a button to choose them instead, never an upload pop-up or a bare file input. `layout="row"` is one line (anything in `leading`, the button, then the words); `stack` is the larger area with its words above the button. A dashed outline that lightens while a file is dragged over it, theme colours only. The wiki's Add to the wiki takes files and vaults through it. Brought over from Sonae on 2026-11-21 as a shared part, on Anthony's word (wiki-sonae-catch-up-plan-2026-11-21.md, S6).
- `src/ui/components/screens/FormSection.tsx`: one part of a page with no card round it: a `SectionLabel` heading, a rule above, an optional `hint` line under the heading and an `action` at its right, then what it holds in a grid (`columns` 1 to 3). The first part on a page drops its rule. Leave out `title` for a part with no heading. The wiki's Waiting on you heads its imports and its open questions with it. Brought over from Sonae on 2026-11-21 as a shared part, on Anthony's word (S6).
- `src/ui/components/screens/DecisionLabel.tsx`: a Decision's name and certainty as a status label, opening to the spread of answers.
- `src/ui/components/screens/TableControls.tsx`: table-search controls used where a page needs the kit's input styling without a full `DataTable`.
- `src/ui/components/screens/CursorPagination.tsx`: cursor-based pagination helper for lists that page by cursor rather than count.

Added 2026-10-03, when Sites, Search Console and the websites admin — all
three new since the clone — were found drawing their own copies of each
(Anthony: "we need to keep a ui standard app wide"; "i dont mind adding to
the set but i need to be told"):

- `src/ui/components/screens/Figure.tsx`: `Figure` — one headline number: label, value, the line under it (a change, or what it means); with `href` it opens the records behind it and says so with an arrow; `emphasis` for the one figure the eye lands on first; `framed={false}` inside a panel that is already the card. `FigureRow` lays them four (or three, or two) across, or one under another with `columns={1}`. Was Sites' `SiteFigure` and admin's `CostFigure`.
- `src/ui/components/screens/DayBars.tsx`: `DayBars` — the only small chart in a box (Anthony, 18 December 2026: "Everywhere"; the line, `Sparkline`, is gone): a figure's days as small upright bars under it, one a day, the figure's own chart colour at full strength; a day of nought keeps a 1px stub. Its `hover` is required. The Dashboard's four figures wear it (the new look, `docs/design-system/components/DayBars`, 17 December 2026).
- `src/ui/components/screens/RankRows.tsx`: `RankRows` — where each website ranks on Google, a row per keyword: a dot per website at its position, 1 on the left, yours orange, larger and in front, tracked websites in `RIVAL_COLOURS`. A website below `deepest` (30) sits at the end and its readout says its real position. Pointing at a dot shows the website, its position and its page; `hover` is required. A row with `href` opens its keyword's page, the whole row a link ending in an arrow (Anthony, 18 December 2026: "can we build this new component as a standard shared component please that we can reuse"; `docs/design-system/components/RankRows`).
- `src/ui/components/screens/ReachRings.tsx`: `ReachRings` — a page in the middle with a ring for 1, 2 and 3 clicks and a dot for each page that far away, blue for those that link to it. Pointing at a dot shows its clicks and the words it links with; `hover` is required and each dot opens its page (Anthony, 19 December 2026: "way 3"; `docs/design-system/components/ReachRings`).
- `src/ui/components/charts/ConstellationMap.tsx`: `ConstellationMap` — pages in 3D, turned, zoomed, searched and watched growing, shared by the Wiki map and Insights' Harmonic Centrality. `clicksLayout.ts` places a website's pages by their clicks from home (`docs/design-system/components/ConstellationMap`).
- `src/ui/components/screens/SectionBar.tsx`: `SectionBar` — the numbered bar that starts each part of a page: a thin line above and below, the part's number ("01") in the numbers' face, its icon in cream and its name in small capitals, an optional line under it. Numbers count down the page from 01. The Dashboard's parts wear it (`docs/design-system/components/SectionBar`).
- `src/ui/components/screens/LoadingBlock.tsx`: `LoadingBlock` — the grey block a part shows while it loads, square with no box; `className` gives its height only. Use it rather than writing `animate-pulse` by hand: client pages wrote seventy-four, each a rounded grey box, until 17 December 2026. It isn't a `data-part`, so a screen's approved look reads the same loaded or not.
- `src/ui/components/screens/ControlFace.tsx`: `controlFrame` and `ControlWords` — the face every drop-down wears: square, 34px, a thin line, the label in small capitals, a line, then what it shows ("DATES | Last month"). `Select`'s chip, `TickSelect`, `DatesMenu` and a table's `TableFilterSelect` share it, so they change together. `MENU_PANEL` is every open menu's panel: square, on the menu's dark fill, a thin line and a shadow.
- `src/ui/components/screens/Notice.tsx`: the explanation box — a line or two above a list or in a panel, with an Info icon (`info`) or a warning triangle (`warning`), and a button of its own when it has one. Its box is a thin grey outline with no fill for both tones, and only the icon takes the warning colour (Anthony, 2026-11-24, look 3 of the "Six looks for the notice" canvas; `docs/plans/assets/notice-look/`). Was `ListNotice` and about five hand-drawn boxes.
- `src/ui/components/screens/ChartCard.tsx`: one chart in its card — title, hint, drop-downs, the chart, and the PNG/SVG/CSV download; words instead of a flat line when there is too little to draw. Without `exportName`, the same card for a panel of figures with no download. Sites' `SiteChartCard` and Search Console's `SearchConsoleChartCard` wrap it with their own captions.
- `src/ui/components/screens/ChartReveal.tsx`: every chart's entrance, played in about half a second when it appears and again when `replay` changes — `revealKey(rows)`, so new dates replay it and a tick box does not. `motion` says how: `wipe` from the left for lines, bands and gains and losses; `rise` for upright bars, each growing from its line; `along` for bars lying along, growing from the left; `fade` for pies, the treemap and scatter dots. Each kind's Recharts layer moves as one, so a stack rises as one block, and the axes, grid, legend and Google updates stay still. The chart is drawn whole and the browser plays the entrance over it, so one that cannot play leaves the finished chart; a computer set to reduce motion gets the chart at once. Recharts' own entrance stays off (`isAnimationActive={false}`), since it wedged charts blank on React 19 (2026-08-18). `src/chart-drift.test.ts` fails a chart outside it, or a series with Recharts' animation on. Added 2026-10-03.
- `src/ui/components/screens/TableBar.tsx`: the bar across the top of a records table, inside its card (`cardHeader`): the exact count in the table's own noun, what it is compared with, and its download on the right. Was `SiteTableBar`; `src/pagination-drift.test.ts` requires it on every Sites and Search Console table.
- `src/ui/components/screens/DownloadButton.tsx`: the quiet download button every table bar wears, saying what it is doing while the file is made; `saveTextFile` hands the file to the browser.
- `src/ui/components/screens/NoFigure.tsx`: `NoFigure` — a figure a row has none of, as a muted dash in the tables' figure size (12px). Use it rather than writing a dash: eighteen screens wrote their own and left it at the page's 16px, taller than the numbers beside it (audit, 2026-10-04). `Change` draws it for no change.
- `src/ui/components/screens/Change.tsx`: `Change` — a move in a table cell, "▲ 12", "▼ 0.8 places", "New", or a dash; `ChangeLine` — the colour rule for a figure's change sentence. The arrow carries the meaning; the colour only repeats it.
- `src/ui/components/screens/Meter.tsx`: a share as a thin bar, always beside its number, coloured from `chartPalette.ts`. `then` adds a lighter second band for work under way but not done — a collection's requests out, beside those back (Collection pipeline, 2026-10-05). `parts` draws a whole split into parts side by side, each in its own colour with a hair between them, a part with no colour left as the track; `lit` and `bind` give its parts a page's hover readout, and `size="lg"` is the tall bar a chart card shows on its own. Position bands' page-one bar and the Overview's branded and other searches use it (2026-12-02, both drawn by hand before).
- `src/ui/components/screens/Ring.tsx`: `Ring` — a share of a whole as a ring under the figure that says the number, filled clockwise from the top in a palette colour, named to a screen reader by `label`. The Overview's Website strength and Home page strength, out of 1,000 (2026-12-02, drawn by hand before).
- `src/ui/components/screens/FromToGrid.tsx`: `FromToGrid` — how many went from one place to another: where they were down the side, where they went along the top, each count a square painted at full strength in its move's colour (its number in whichever ink reads on it, `inkOn`), opening its records; a count that stayed is a plain number, and the key names each colour in words. Position bands' "What moved between bands" (2026-12-02, drawn by hand before with its squares at a fifth of their colour) and a topic's "Who covers each subtopic". Its `readout` is required: pointing at a count outlines it, steps every other square back, lights its row's and column's names and opens the readout below the mouse (`MouseReadout`'s `below`), so it never covers the names along the top. Both screens hand it a `ChartReadoutTable` listing every column for the row pointed at (Way 3 on the Topics canvas, 2026-12-07; until then each count said a sentence in `Tooltip`).
- **Every chart is as bright as the next** (2026-12-02): how strongly a chart paints comes from `CHART_STRENGTH` in `chartPalette.ts`, never a number of its own, and `src/chart-brightness-drift.test.ts` fails a fill, a gradient stop or a colour mixed to a tint written into a client chart.
- `src/ui/components/screens/HakkenSees.tsx`: `HakkenSees` — **What Hakken sees**: two or three sentences saying what the page means for the business, then "Do first" and up to three numbered steps, each with a quiet link to where it is done. Since 2026-10-30 (the Conversions canvas, board "Sees") it is a **speech bubble** hanging from the eye in the top bar, over the page (`SeesBubble`, with its tail on the eye, 22px below it, growing with its words and scrolling inside itself past the screen); `HakkenSees` itself draws nothing and only publishes the screen's words to the store. Its words come from fixed rules over what the page already reads, as codes (`convex/utils/hakkenSees.ts`); Sites' `SiteSees` turns them into the screen's words and links. Added 2026-10-10 (discovery-detail-and-hakken-sees-plan.md §2; Anthony: "I love the what hakken sees addition"). It folds away (search-console-volatility-plan.md §8, HS1–HS3; Anthony: "so once you read it you can minimise it"): its title is the button, folded it is one row with its first sentence, remembered per screen in the browser (`hakkenSeesFold.ts`) and opened again by itself when its advice changes — pass `advice={seenAdvice(seen)}`, the box's codes and quoted names, never its numbers.
- `src/ui/components/screens/SidePanel.tsx`: `SidePanel` — **a panel sliding over the right of any page**, the page dimmed behind it (Anthony, 2026-10-31: "Are you making the slide out as a core component we can reuse"). A head with its title, an optional icon, optional quiet buttons (`actions`) and a close button; a body that scrolls; an optional foot fixed at the bottom. Escape, the close button or a click on the page behind closes it; 480px wide, the whole screen on a phone; drawn into the page's body so no bar's layer traps it, at `LAYER.OVERLAY`. It decides nothing about what goes inside. Reuse it for any slide-out; never draw a second. Added 2026-10-31 (canvas "Conversions page, four ways", board "Panel").
- `src/ui/components/screens/SeesPanel.tsx`: `SeesPanel` — **What Hakken sees as a panel**, inside `SidePanel`, opened by the eye on every page that has a box (2026-10-31, in place of the speech bubble): what the figures show (code's findings, `seesFindings`, at once, each a line icon and a plain sentence, numbers in JetBrains Mono, clicking one fills the question box); what it means (`SeesWriting.tsx`: while a press writes, `SeesProgress` lists each real stage as it happens, saved by the run, `convex/utils/sees/stages.ts`; then `SeesWords`, a sentence to a line with figures in JetBrains Mono, the team's words coming in like a teleprompter once per answer, at once for a rule's words or a computer set to reduce motion); then asking about the page (`SeesChat.tsx`: an Ask Hakken conversation for the page's website, started with the page as its starting point, drawn with Ask Hakken's own `ChatMessage`, the box at the foot with Ask Hakken's disclaimer). A super admin alone also has a refresh button in its head (`seesAsk.refreshSees`): the words written again now, inside the three hours, charged to no one's credits, with a new chat under them. `SeesBubble` stays for the drawing kit's old board only.
- `src/ui/components/screens/HakkenSeesEye.tsx`: `HakkenSeesEye` — **the eye** (option 7 on the canvas of 2026-10-29, sees-header-and-rolling-dates-plan.md): a bordered 38px button with the eye in the brand colour in the top bar, before the bell (moved there from beside the page title on 2026-10-30, the Conversions canvas), then how many of the box's steps are new ("2 new") until the box has been opened on this advice. The top bar (`src/ui/components/layout/Header.tsx`) is the one place that draws it, from what the screen's `HakkenSees` publishes to `hakkenSeesStore.ts`; a screen with nothing to say has no eye, and no header part draws one. The box is closed on every screen until the eye opens it; the box's chevron or the eye closes it again. `SeesEye` is the eye as drawn, for the kit.
- `src/ui/components/screens/Tooltip.tsx`: `Tooltip` — the app's own tooltip, above a control while the mouse rests on it or it has focus, named to a screen reader with `aria-describedby`; Escape hides it. Wrap one control. Added 2026-10-29 for the eye, which lost it on 2026-10-30 (Anthony: "remove it" — at the top of the page it opened under the browser's toolbar); icon buttons elsewhere still use the browser's `title`. `side="below"` (2026-12-06, the Topics canvas) opens it under its control and keeps it inside the nearest box that clips, for a table's heading, where the table's own box hides a tip above. The Topics tables' `HeadingHint` is it, with a dotted line under the heading saying there's one to see (Anthony: "i think we need descriptive hover states over the table titles as i dont understand them").
- `src/ui/components/screens/StepList.tsx`: `StepList` — **what to do as steps**: one heading a row, numbered, each opening its fuller instruction of two to four paragraphs, the first open to start, more than one open at once. Every What to do is one (Anthony, 2026-12-06: "a list of headings one per row with an accordion drop down with a decent description against each one for the instructions", then "its a standard component we can re-use we need to fix it across everything"). It takes words, never figures of its own; the Topics screens' advice and briefs are its first users.
- `src/ui/components/screens/DatesMenu.tsx`: `DatesMenu` — **the Dates menu** every section shares (board 1 of the canvas of 2026-10-29, sees-header-and-rolling-dates-plan.md): a filter chip naming its choice, opening the seven periods — This week to Last 12 months — with the days each covers to the section's newest day beside it, then Custom dates (a first and a last day, shown on Show). `value` is a `DateChoice`; a section that cannot answer custom dates yet passes `custom={false}` and only ever gets a period back. Never a plain `Select` of periods: `src/calendar-periods-drift.test.ts` fails one.
- `SettingsCard` gained `fold`: a card read once and then wanted out of the way folds to one row — its title as the button, a `summary` cut to the line, the chevron Search Console's side menu draws — and its contents are not drawn. What Hakken sees is it. Added 2026-10-10.
- `SegmentedChoice` (in `SettingsCard.tsx`) gained `size="compact"`: as wide as its choices, for switching between views of one card or table. Sites' `SiteViewSwitch` is it. **Retired on 2026-12-01** (Anthony: "we dont allow these switches"): never draw or build one, as a view switch or as a form choice. A table that shows one view at a time picks it from a `Select` whose chip says "Show: …". The screens that still use it (Competitor comparison, a competitor's page, Site structure) wait for his word (AGENTS.md, "No view switches").
- `Switch` (in `SettingsCard.tsx`): the switch `SettingSwitch` draws, on its own, for a row that says what it is elsewhere — a table's "On" column whose switches act at once. A website's Schedules (website-schedules-plan.md, WS3) is it; Anthony approved the switch in a table there on 2026-10-15. It names itself to a screen reader and in its tooltip. Added 2026-10-15.

Added 2026-12-07 for Insights' SEO Report
(docs/plans/active/insights-seo-report-plan-2026-12-07.md, R15 to R21):

- `src/ui/components/screens/DetailsFold.tsx`: `DetailsFold` — **a part's Details**: one quiet row under a chart, its title as the button and the chevron beside it, closed to start, and its list drawn only once it opens (so a list read from the database is read only then: pass `onOpens`). Its box is `#<id>-details`; a link to that address anywhere on the page opens it and scrolls to it, and `also` names more addresses that open it (Site health's "#not-indexed-details"). Every SEO Report figure box that has a list behind it opens its part's Details this way.
- `FoldButton` (in `SettingsCard.tsx`): the fold's row on its own — title, chevron, an optional `summary` and `controls`, `tone="secondary"` for the quieter row inside a part. `SettingsCard`'s `fold` and `DetailsFold` both draw it.
- `src/hooks/useHashOpens.ts`: `useHashOpens(hashes, then)` — calls `then` when the page opens on one of the addresses, when the address changes to one, and when a link on the same page to one is clicked (Next's links change the address without a `hashchange`).
- `FigureRow` gained `columns={1}`: the boxes one under another at every width, for a summary down the side of a part.
- `keyless` on `SiteLineChart`, `SiteBarChart` and `SiteGainLossChart`: no colour key under the chart, for a chart whose hover names every line (AGENTS.md, "Every chart has a hover"). The SEO Report's charts all draw keyless.
- `ScrollPages` with no `href` on a row draws its name as plain words in the text colour, never a link that goes nowhere.
- `LatestGoogleUpdates` (`src/app/(dashboard)/app/news/_components/NewsFrontPage.tsx`) is exported and takes its rows: `updates`, `today`, an optional `title` and `empty`, `all={false}` to leave out the "All Google updates" link, `beside={false}` for the list alone with no lead story. The SEO Report's Core updates part draws it from `seoReportReads.reportUpdates`; each row still opens its Reading room story.

Added 2026-10-13 for Google Analytics' Channels and a channel's own page
(docs/plans/active/ga-channel-pages-plan.md CH11; Anthony named and approved
both):

- `src/ui/components/screens/ChangeBars.tsx`: `ChangeBars` — what gained and what lost, in two columns either side of a centre line: a gain's bar runs right in orange with its words to the left of the line, a loss's runs left in grey with its words to the right, each as long as its move against the biggest, at the app's bar size; the move is `Change`, the figure's words on hover. "The pages behind the change".
- `src/ui/components/screens/PageFlowChart.tsx`: `PageFlowChart` — how visits moved through a website: landing pages, the next page and the page after, each page a box as tall as its visits, grey bands for the routes, a red tail down a box's edge for the visits that left there, an orange dot for conversions (on a route, or inside a landing page's box), bigger for more. Click a box to follow it: its routes turn orange and the rest fade; it opens with none followed. Landing pages' "How visits moved through your website" (landing-pages-flow-plan.md LF2). `compact` is one line a box, name left and figure right; `scale` fixes the size of a box whatever else is drawn; each box and band can carry a `readout` for its hover; `followOn` carries a followed box's routes on to the last column. It's drawn in real pixels at the width of the page, never stretched: words stay 13 pixels and a box its height on any screen, and a wider page gives wider boxes up to 260 pixels, then longer routes.
- `Figure`'s `named` (2026-11-06): for a box whose value is a name, not a number, drawn at 16px so "Organic Search" stays on one line. Overview and Channels use it. `arrow={false}` takes the arrow off a box that filters the page rather than opening another.
- `src/ui/components/screens/HundredGrid.tsx`: `HundredGrid` (Overview, 2026-11-06) — a figure as whole squares a person can count, out of every 100, or every 1,000 for something rare, with a key beside it, or under it when the part is under 640 wide. It's handed counts and words and reads nothing. Rolling over lights a row, pressing keeps it lit, and only leaving the whole part lets go, so crossing the gap between two squares can't flicker. `convex/utils/outOfTotal.ts` makes counts that always add up. Put it in a `MapCard`.
- `src/ui/components/screens/HundredStrips.tsx`: `HundredStrips` (Overview, 2026-11-06) — two rows of 100 cells, one for each figure, with a band joining each thing's share in one to its share in the other, and every thing named in the list under the chart. Any figure against any other, for any split. The page holds which one is pressed, so it can be followed through the menus. `stripColour(at)` gives the six busiest a colour each, and the rest share grey. Put it in a `MapCard`.
- `src/ui/components/screens/MirrorBars.tsx`: `MirrorBars` (drawn and built for Position bands' Way 3, 2026-11-19, then taken off that page the same day and kept as a shared part on Anthony's word: "keep the shared component as we will use it elsewhere"; first on a screen in Shown but not clicked's Way 2, 2026-11-20: each position on Google, the clicks pages got above the line and the clicks they'd usually get below) — two counts on one scale of steps, one above a line and one below it, each half on its own size, with named zones behind and each bar's figure where it fits. Keywords and clicks at each place on Google; visits and sales each hour or each day of the week. Bars rise above the line and fall below it through `ChartReveal`, and move to new sizes when a menu changes a count. Put it in a `MapCard`.
- `src/ui/components/screens/ShiftLines.tsx`: `ShiftLines` (Position bands' Way 2, 2026-11-19, built as a shared part on Anthony's word) — a row each, a hollow dot where it sat before and a filled dot where it sits now, joined by a line, orange where it got better and grey where it got worse, on one scale with named zones behind; past the scale's end a dot waits at the edge. Any figure with a before and a now: a keyword's place on Google, a page's, a rate. No screen uses it yet. Put it in a `MapCard`.
- `ChartReveal` gained `figures` (2026-11-19): a part drawn without recharts names what it draws with, and each one moves on its own, in the motion it names (`data-reveal`); and the `fall` motion, for bars hanging under a line.
- `src/ui/components/screens/StepFlowChart.tsx`: `StepFlowChart` — the steps to a sale, or any steps a visit can stop at, on `PageFlowChart`: each step a box as tall as its visits, a band to the next and a red tail for those that stopped, its tallest box 120 pixels. Anthony asked for it as a standard part on 5 November 2026 (funnel-way-1-plan-2026-11-05.md, step 4). Channels' How far people got is its first page, inside `MapCard` (2026-11-06).
- `src/ui/components/charts/MouseReadout.tsx`: `MouseReadout` — a hover panel that follows the mouse around a chart that isn't a recharts one, without leaving the page's edge; `SiteTreemap` and `PageFlowChart` use it. `below` (2026-12-07, `FromToGrid`) opens it under the mouse and never above, turning left by its own measured width and sliding in from the edge when it fits neither side; `at` shows it at a part with keyboard focus.
- `src/ui/components/screens/ChannelMap.tsx`: `ChannelMap` — rows across columns, each square a count shaded by its share of its row on the engagement ramp (brighter for more), its conversions beneath, an empty square grey, and a key underneath saying what the numbers and shades mean. Conversions, Campaigns and Channels draw it through `ConversionsMap`.
- FiledBars, the third part named that day, is `SiteBarChart` stacked along — no part of its own.
- `src/ui/components/charts/SiteCharts.tsx`: `SitePieChart` — shares at a glance as a ring, each slice in the series colours (the rest in the comparator grey), and beside it each slice's name, figure and share, so no figure needs a hover. Ask Hakken's pie (ask-hakken-every-chart-plan-2026-10-31.md, drawn and signed off 2026-10-31). Named to Anthony as new to the kit that day.

Parts shared by one area rather than the whole app, in the narrowest folder their callers reach:

- `src/app/(dashboard)/app/_components/KindBars.tsx`: kinds as deep bars on one scale — pages by kind, keywords by intent — each row answering the pointer and opening its records. Sites' Overview and Search Console's Types.
- `src/ui/components/screens/FoldLines.tsx`: lines opened under a table's row, each lined up with the table's own columns (Topical Maps, 2026-12-11, "go with way 2"). A key topic's pages that sell are the rows, and each opens its guides and case studies beneath it through `DataTable`'s `rowDetail`, with no second table. A column a fold lines up with has a fixed width: its table cell wraps what it shows in `ColumnWidth` and the fold's line gives the same column the same `width`. `PageTable` in `insights/_components/maps/MapParts.tsx` is the one to copy.
- `src/app/(dashboard)/app/insights/_components/map/PageMindMap.tsx`: Topics' mind map with pages in place of topics (Topical Maps, 2026-12-11; named to Anthony and agreed the same day). Something in the middle (a website or a key topic's main page), branches either side that open and close, their pages out from them. A page shows a tick when the website has it and a warning sign when it's to write, so the shape says it as well as the colour. Every box opens its own page, and pointing at one shows its figures in the app's readout. Its layout, shared with `MindMap`, is `map/mindLayout.ts`.
- `src/ui/components/screens/AddBar.tsx` (moved from Admin on 2026-12-05, so Settings can use it): the quiet card a Websites list is added to from — its field, any picker, and an Add button the field's own height.
- `src/app/(dashboard)/admin/content/_components/KnowledgeTick.tsx`: a News story's In knowledge tick and its Words kept — on News and a person's page in Who to follow (content-people-knowledge-plan.md, boards 2 and 4). Added 2026-10-10.
- `src/app/(dashboard)/admin/content/analytics/_components/TrendLine.tsx`: a row's views by day across the period as one small line, the Trend column of Analytics' Articles and People (boards 8 and 10); `ReadingChart` beside it is `ChartCard` with `SiteLineChart`, every day of the period drawn. Added 2026-10-10.

And `src/app/(dashboard)/app/_components/SectionMenu.tsx` (below) gained a page icon per item and an optional jump box, so the websites admin's menu is it too.

Genuinely admin-specific parts stay under `src/app/(dashboard)/admin/_components/`:

- `AdminRulesTable.tsx`: shared AI rule table used by global and company rule screens.
- `AiRuleSafetyWarning.tsx`: prompt/rule safety warning classifier and panel.
- `AdminAvatarPicker.tsx`, `MemoryFields.tsx`, `EvidencePackPanel.tsx`, `PersonalDataPanel.tsx`, `GovernanceDashboard.tsx`, `CompanyMemoryEvidence.tsx`, `CompanySkillCheckboxPicker.tsx`.

Supporting shared UI:

- `src/ui/components/screens/pagination.ts`
- `src/hooks/useServerPagedTable.ts`: the house table footer over a Convex query that pages on the server.
- `src/ui/components/feedback/HakkenModal.tsx`
- `src/ui/components/feedback/HakkenEmptyState.tsx`
- `src/ui/components/settings/JsonSchemaBuilder.tsx`

Shared backend helpers for admin-style listing behavior live in `convex/adminQueryService.ts`. They are used by Convex modules such as `chatAdminService.ts`, `aiModels.ts`, `aiRules.ts`, and `agentLogs.ts` when data has to be collected or enriched before filtering and pagination.

## Tables And Search

**Use `DataTable` for a list screen.** It owns the whole arrangement — shell, header row and cells, loading row, empty row, search box and both footers — and a screen says only what is different about it: its columns, its rows, what its empty state says, and which footer it uses. The loose parts below are what `DataTable` is built from; reach for them only when building something that is not a list screen.

**Tables are lean, and more detail is a click through** (Anthony, 2026-11-17: "no cluttered tables ever, and if we need more detail make a click through"). A table holds the row's name and at most five more columns (`MOST_TABLE_COLUMNS`, `src/ui/components/screens/tableRule.ts`); a tick box that draws a row on the chart (`tickColumn`) doesn't count. Anything more about a row — a second address, a count of pages, a Track box, a rate that's the other figures divided — goes on the row's own screen, which `onRowClick` opens. Each row is one line (Anthony on the lean Keywords board: "its the two lines thats not good", "remove the %"): a move gets its own Up or down column and shows the move alone — `Change`, `UpOrDownCell`'s first line, with no share under it — never a second line under a figure (the old `FigureWithMove`, gone since 30 November 2026); and the name column wears `min-w-[160px]` beside its `CUT_COLUMN` share, as All pages' page column does, with the cell `cut`, so a long name ends with "…", whole on hover, and the figures can never squeeze it to nothing. `UpOrDownCell`'s second line, the share, is on the redone Google Analytics tables: it comes off as each is fixed under the rule. Headings use the industry's own terms: "Impressions", never "Shown" (Anthony, 2026-12-15: "i fail to understand how we can take a industry recognised term and make it unrecognisable"). The ten-letter limit once written here came from one table ("that was one table - that's not a global rule"). The picture to copy is the lean Keywords board, `docs/plans/assets/search-console-keywords-lean-table/TableLean.dc.html`; `npm run check:drawing` fails a board's table with more columns, a cell with two lines or a name that wraps. Why: Search Console's Keywords table had nine columns, and in a window about 1,330 wide its figures kept their width while the keyword got 68 pixels, a word to a line, with its heading run into Clicks; it had been drawn, agreed and built at full width only. `DataTable` tells the tests' setup the shape of each table it draws (`vitest.setup.ts`, `src/test/tableRule.ts`) and a cluttered one fails the test that drew it; `npm run check:drawing` fails one on a board. The tables over the rule are frozen in `scripts/table-columns-allowlist.json` by their column keys (58 on 2026-11-17, 52 once Search Console's 13 lists were made lean the same day); it may shrink, never grow (`src/table-rule-drift.test.tsx` holds the count), and adding an entry is not the fix. To list what's over it, run the screen tests with `HAKKEN_TABLE_REPORT=<file>`: each table over the rule is written there with the test that drew it, and none fails.

**A page is named by its address** (Anthony, 16 December 2026, holding Search Console's Pages, which showed "AI Agency | Agent Automation Company | Lond…", beside Insights' Pages, which showed `/ai-agency/`: "all screens in the app to this standard"). Wherever a screen names a page of a website, in a table, a list, a chart's line or box, a tick box or a link, it writes the page's address and never its title: `pageAddress` (`convex/utils/urlParts.ts`) gives the path on the website's own host, the host too (without `www.`) on any other, with a section link's `#part` kept. A screen about one other website, whose header names it, gives its pages by path. In a table it's `PageLinkCell` (`SiteCells.tsx`): small and blue (`PAGE_ADDRESS_LOOK`, `text-[12px] text-info`), one line cut with "…", a link to the page's own screen, with the page's title over its address on hover when the title is known. A page on another website that Hakken has no screen for is `ExternalUrlCell`, the same look. A chart's line name is `shortAddress`, the address cut to about 28 letters. The home page is "/". The eye's own sentences may still say a page in words. `src/page-names-drift.test.ts` fails a page link written by hand and a title used as a page's name on a screen.

That distinction is not a style preference. Sixty-four screens each imported the loose parts and wired them together, and every fault found while reading thirty of them closely lived in the wiring rather than the parts: a footer that only appeared when there was more to load, a search box drawn inside a second border, a loading state written as a sentence where a row goes, an empty message conditioned so it never showed when the list was actually empty. None of it was visible in the code. The build now fails on a new screen that assembles its own — see below.

Use `TableShell` for admin tables. It supplies the bordered glass shell, horizontal overflow, and optional footer slot. The current default is `min-w-[720px] lg:min-w-0`: the table fits without a minimum width at large breakpoints, while a narrow phone viewport can scroll horizontally. `minWidthClassName` is an implementation escape hatch, not permission to introduce a fixed-width desktop layout. The mobile fallback differs from the broad no-sideways-scrolling wording in the drawing instructions; report that discrepancy before changing either policy or UI.

Use:

- `SearchBar` for search inputs.
- `TableHeaderRow` and `TableHeaderCell` for headers.
- `TableLoadingRow` while Convex data is `undefined`.
- `TableEmptyRow` for empty table states.
- `RowActions` and `RowIconButton` for row hover actions. Pass `alwaysVisible` when the column exists only for its action (Track it / Untrack, Remove on a results tab), so the cell never looks empty.

`RowIconButton` stops propagation before calling its action, so it can sit inside clickable table rows without also triggering row navigation. It supports `tone="danger"` for destructive row actions.

**Headings that sort.** Give `DataTable` a `sort` — the key of the column the list is ordered by, its direction, and `onSort` — and mark the columns that can order it `sortable: true`. Their headings become buttons with an arrow: up or down on the column in charge, a faint two-way arrow on the others, and `aria-sort` on each for a screen reader. The table only draws the order and reports which heading was pressed; the screen decides what that means, and orders the **whole** list on the server, never the rows on screen. The Sites Keywords page is the example (Anthony, 2026-09-26, from Ahrefs): a heading's best first — top position, most searched — then the other way when pressed again, kept in the address, back to page one. A table with no `sort` draws every heading as words, as before.

**Every Sites table sorts this way** (Anthony, 2026-09-26: "it's really key we have consistency across all reporting tables"; `docs/plans/active/sites-table-sorting-plan.md`). The rule is one file, `convex/utils/sortOrder.ts`, shared by the server and the browser as the word search is: blanks last whichever way, ties by the row's name. What sorts is every number and date, a list column by how many it holds, and the name column A to Z; labels with a filter, yes-or-no columns and long text do not. The first press is the best first — a Google position top first, a date newest first, a name A to Z, any other number largest first — and the second turns it round. A table opens on one order, shown by its arrow, and keeps any other in the address (`sort`, `dir`) for links and Back.

- A list paged on the server takes `sort` and `direction` and orders the whole list before `pageOfList` cuts it: its columns are a `ListSorts` beside the query and `listOrder` builds the comparator (`convex/siteListPages.ts`). A column only filled in for the rows on screen cannot sort; hold it in the list's compact copy first, as Top pages holds its best position.
- A screen asks through `useSiteSort` (`src/app/(dashboard)/app/sites/_components/useSiteSort.ts`), which gives the order to ask for and the table's `sort`. A list a page holds whole goes through `useSiteSortedList`, which sorts every row before `useSitePager` cuts the page — hand the sorted rows to the download too — and a day-by-day table's columns come from `dayTableSorts`.
- A page with two tables (Position bands, New and lost keywords, since 2026-09-27) names its second: `table: "closest"` to `useSiteSortedList` and `useSitePager`, or `useSiteSort`'s last argument. That table keeps its order, page and rows under keys of its own — `closest.sort`, `closest.p` (`tableKey` in `useSiteParam.ts`) — so paging or sorting one never moves the other. The first table keeps the plain keys.
- `src/pagination-drift.test.ts` fails a Sites `DataTable` without `sort`, a sort dropdown, and a right-aligned figure column that does not sort, unless it is named there with why; that list may shrink, never grow.

**Filters on the search row.** A list with several filters gives each one `Select`'s `chip` rather than a full-width dropdown, so the search box and the filters share one line; the list's own count, comparison or download go in the card's top bar (`cardHeader`) rather than on that row. The native select is laid invisibly over the chip, so the keyboard, a screen reader and a phone's own picker behave as any dropdown does. A chip that narrows the list (`choice`) shows the choice after its label once one is chosen — the label dim, the choice in full, a lighter border — and stays grey: never the brand colour, in the user frontend or admin (Anthony, 2026-10-03, "the filters should be grey"). Orange is the page's action; the words say a filter is on, so nobody has to tell a colour apart to see it. `TableFilterSelect` follows the same rule, and both parts' tests fail a chosen filter drawn in the brand colour. A chip that only picks a view — which question, which breakdown, every link or one per website — stays quiet and says what it shows. A long choice is cut short with "…" when the chip is given a width to keep to.

**The search sits in a box of its own above the table** (`ControlsBox`). Anthony, 17 December 2026, on the SEO Reports canvas: inside the table's box the search "looks like one table with three rows", so "split the table out onto 2 boxes with the gap between them", then "that's the new style - and every table should follow this style". It replaces the rule of 26 November, which put the row inside the box. One thin line round it, the search filling it with no box of its own, each drop-down a cell split off by an upright line, its label in small capitals and then what it shows. The table's box starts 16px below. `DataTable` draws it for every table with a search, filters or a view switch (`data-part="table-controls"`); use `ControlsBox` alone for a list that isn't a `DataTable`. `npm run check:drawing` refuses a board with a table's search inside its box.

**No count line over a table.** `TableBar` draws no "1 website" or "11,353 keywords" (Anthony, 17 December 2026: "i dont want the 1 website line on the table going forward"): the footer's "Showing 1-25 of 11,353" says it. The bar is drawn only for a title, what the list is compared with, or a download, and a screen reader still hears the count change.

**Filters are tick lists** (Anthony, 2026-11-26, on the Brand radar canvas: "make this a rule - multi select drop downs"). A filter that narrows a list is a `TickSelect` on the search row, through DataTable's `filters`. Every choice starts ticked, and the chip says "All questions" or "Every kind" until one is taken off. Mentions' Show is the one to copy. The choices are kinds a row is one of, so between them they cover every row. A one-choice `Select` chip with an "all" option, or `TableFilterSelect`, is the old way: `npm run check:screen-kit` counts them per file (`singleFilters` in `scripts/screen-kit-allowlist.json`, 101 across 62 files that day), and the count may shrink, never grow. `npm run check:drawing` refuses one on a board. A picker that shows one thing at a time, such as the dates, which check or which website, isn't a filter and stays a `Select`. A count never sits beside a filter's words, and a view switch names its views without a count ("Questions", never "Questions · 947"): the list's count is the one in its top bar. Keep a filter's ticks in the address with `useTickFilter` (`src/app/(dashboard)/app/sites/_components/useSiteParam.ts`, since 18 December 2026): it opens on every choice, reads an old address that held one value, and gives `picked`, which is undefined while every choice is ticked, so the list is asked for everything. A list filtered on the server takes them with `picksValidator` and `isPicked` (`convex/utils/picks.ts`). An empty list says "Nothing matches what you've ticked." when the ticks are why.

**Every Sites table does both** (Anthony, 2026-09-26, "yes please to both"): its filters are chips, and its card opens with the kit's `TableBar` (`src/ui/components/screens/TableBar.tsx`, `SiteTableBar` until 2026-10-03) — the list's exact total from its own footer, in the table's words (`ui.tableBar`: "807 keywords", "531 linking websites"), anything it is compared with, and its download on the right. A table on a record's screen keeps its title there, with the count beside it. `src/pagination-drift.test.ts` fails a Sites table without the bar, a full-width dropdown on one, and a download on the filter row. Keywords, searches, questions and page addresses are cut short with "…" on one line rather than wrapped, the whole of each on hover: the column wears a `CUT_COLUMN` share (`SiteCells.tsx`) — `max-w-0` lets it give way to the figures beside it however long its words — and the cell `cut`. No column takes all the width: one did, and squeezed the figures and pills beside it until they wrapped a word to a line; a `StatusPill` never wraps.

When building new tables, prefer table semantics instead of div grids for dense admin records. Keep row actions labelled with `aria-label` or `title` and route destructive actions through confirmation modals.

## Pagination

`TABLE_PAGE_SIZE` is `15`. Administrative tables and feeds should use this default unless a specific product requirement says otherwise.

**The client's Sites tables are that requirement** (Anthony, 2026-09-25;
`docs/plans/active/sites-table-pages-plan.md`). They wear the numbered footer
— `‹ 1 2 3 4 5 … 31 ›`, the count, and a choice of 25, 50, 75 or 100 rows
opening at 25 — switched on through `DataTable`'s paged footer with
`numbered: true` and a `rowsChoice`. Nothing outside Sites sets either, so
every other table keeps Previous, Page X of Y, Next. `pageSlots` in
`pagination.ts` decides which numbers show. A Sites list sent whole is paged by
`useSitePager` (`src/app/(dashboard)/app/sites/_components/useSitePagedTable.ts`),
which keeps the page and rows in the address and remembers the rows per page in
the browser; build a Sites table on it, or on the Sites server pager, never on
`TABLE_PAGE_SIZE`. The Search Console section's tables (`/app/search-console`,
2026-09-27) are reporting tables of the same kind, built on the same parts, and
`src/pagination-drift.test.ts` holds them to every Sites table rule.

`paginateItems` safely clamps page values and returns:

- `items`
- `page`
- `pageSize`
- `totalItems`
- `totalPages`

`normalizeSearchTerm` trims and lowercases search input. `matchesSearchTerm` searches across nullable values and treats a blank search as a match.

Backend modules that cannot rely directly on a Convex search index should use `normalizeSearchTerm`, `includesSearchTerm`, and `paginateItems` from `convex/adminQueryService.ts` rather than reimplementing slightly different search or slicing behavior. These helpers do not replace indexed queries for large datasets; use them for bounded admin lists after the module has already enforced authorization and collected the intended candidate set.

Use `PaginationFooter` for offset-style pages. It clamps stale page values, shows `Showing start-end of total`, and disables previous/next controls at bounds or while loading.

Use `LoadMoreFooter` for Convex `usePaginatedQuery` flows. It displays visible row counts and a load-more action when more results can be fetched.

Use `CursorFooter` or the `CursorPagination` helper for lists that can step
forward and backward but cannot cheaply count total rows. Do not fake a total
page count for cursor data.

## Modals And Forms

Use `HakkenModal` for permitted yes/no confirmation surfaces. The repository instruction is that a form with fields belongs on its own route; existing modal form helpers describe retained implementation, not the standard for creating new field editors. It renders through a `document.body` portal, uses a black blurred backdrop, Framer Motion entrance/exit animation, and size classes:

- `sm`: `max-w-md`
- `md`: `max-w-xl`
- `lg`: `max-w-3xl`
- `xl`: `max-w-5xl`

Do not use native `alert`, `confirm`, or `prompt` dialogs in app UI. A current source scan found no app-source native dialog calls; the only `alert(` match is a string fixture in `src/lib/constants/uploads.test.ts`.

Use `ConfirmationModal` for destructive actions. It wraps `HakkenModal`, supports optional warning copy, shows `ModalFormError`, disables cancel/confirm buttons while submitting, and prevents close while submitting.

Existing forms use `ModalFormField`, `ModalFormError`, `ModalFormActions`, `modalInputClassName`, and `modalTextareaClassName`; reuse their field/error behavior when maintaining those existing flows, without treating that as approval for a new modal editor. `ModalFormActions` keeps the submit button typed as `submit` and disables cancel/submit while saving.

## Detail Layouts And Subnavigation

Use `DetailLayout` for detail pages such as companies and agents. It provides:

- leading icon/avatar
- title and optional truncated description
- action slot
- tab row
- flexible content area
- overridable wrapper/header/content classes for dense detail views

Use `DetailTabs` for top-level detail tabs. The root tab is active only on the exact root href; nested tabs are active by path prefix. Tabs that are views of one record on one address (a wiki page's Page, Sources, History and Links) each pass `matches` reading `?tab=`, which then decides alone.

Use `PageHeader` and `PagePrimaryAction` for list pages. `PagePrimaryAction` defaults to `type="button"` and should receive an icon when a clear command exists.

### A section's side menu

A section whose pages are many, grouped and counted — Sites, and Learn since
2026-10-01 — puts them in `SectionMenu`
(`src/app/(dashboard)/app/_components/SectionMenu.tsx`) down the left, beside
the page: "Jump to a page", groups that fold away, a number beside each page,
the page being read lit with the sidebar's own pill, and one drop-down on a
phone. The section says only what its groups, pages, numbers and addresses
are (`SiteMenu`, `LearnShell`); never draw a second side menu by hand. The
grid around it is the Sites layout's: `lg:grid-cols-[240px_minmax(0,1fr)]`,
the menu sticky at the top.

Admin's Artificial Intelligence section has worn one since 2026-11-21
(`admin/ai/_components/AiFrame.tsx`, its pages in `aiMenu.ts`): the
section's `PageHeader` with `divider` above the grid, then each screen's own
`PageHeader` with no `divider`. A page about one record (a rule, an eval, a
wiki page) leaves the frame out and keeps its `DetailHeader`.

## Save And Feedback States

Use `SaveAction` for compact save buttons. It shows a save icon, disables while saving, and can show a short success label.

Use `SaveError` for inline save failures. It returns `null` with no children, so pages can render it unconditionally.

Use `SaveFeedback` for animated success/error banners with title and message. It is used by settings-like pages where the user needs confirmation that a configuration change was persisted.

Use `FeedbackLabel` for smaller success or error messages: a status label — a tick or a crossed circle, then the words — that wraps when the message is a sentence. No box.

## Empty States

Use `TableEmptyRow` inside tables and `HakkenEmptyState` for full-panel empty views. `HakkenEmptyState` accepts an optional Lucide icon, title, description, and action.

Empty states should explain the current result, not speculate. For example, distinguish:

- no records exist yet
- no records match the search
- the current user has no scoped access
- the query is still loading
- the backend returned an error

Keep empty-state copy localized when it is user-visible. Existing docs and tests note some older inline strings; reduce drift when touching those pages.

## Compact Lists And Leaderboards

Use `CompactList` for a short run of rows inside a larger panel: run history,
tool breakdowns, nested line items, widget settings rows, and similar embedded
records. It owns the row rhythm, divider, optional heading row, loading line,
and real table semantics without forcing a full `DataTable` card inside another
panel.

Use `Leaderboard` when the embedded rows have the repeated ranked-list shape:
rank, optional avatar, name/subtitle, and one or more right-aligned measures. It
is built on `CompactList` so repeated AI cost, company usage, provider
breakdown, and settings panels do not each invent avatar fallback, headings,
empty copy, or divider styling.

Do not use `CompactList` as a shortcut for a screen's primary records. If the
screen is the list, use `DataTable` with `PageHeader` or the correct detail
header above it.

**A row that is one link** (added 2026-10-06, insights-helpful-content-plan.md,
IH17): pass `rowLink` — where each row goes, what a screen reader says for it,
and `external` for someone's own page in a new tab. The whole row lights on
hover (`hover:bg-hover`) and a click anywhere on it follows the link; a row
whose `href` is null stays plain. Anything clickable inside a cell sits above
the row's link with `relative` and `LAYER.RAISED`. Reading room's story lists, its
count panels and Who to follow are built this way; Reading room's own panels
(`app/_learn/StoryParts.tsx`: `PANEL`, `PanelLink`) do the same for a story's
column or a lead, without a box.

## Settings Sections

Settings pages use `SettingBlock` and `ColorInput` from `src/app/(dashboard)/admin/settings/_components/SettingBlock.tsx`. Shared settings form types live in `src/app/(dashboard)/admin/settings/_components/types.ts`.

`SettingBlock` provides a glass card, title, subtitle, and animated entrance. Use it for grouped settings sections on `/admin/settings`, not for normal page layout sections.

`ColorInput` renders a label, uppercase HEX display value, and hidden native color input backed by a visible swatch. It emits uppercase values through `onChange`.

A settings screen that is a **list** of on/off switches is a list screen, not a form: `PageHeader`, then `DataTable` with `Checkbox` in a "Switched on" column, as System Security, Developer Options and Self-Improvement do since 2026-08-23. `SettingSwitch` is for a single setting inside a form. A table whose rows each switch on or off **at once**, with no Save — a website's Schedules, one row per source collected — puts the kit's `Switch` in its "On" column (2026-10-15). None of them is a hand-drawn toggle glyph, and the build enforces that.

The broader settings storage and runtime token behavior is documented in [System Settings And Branding](./system-settings-and-branding.md).

## Rule Tables And Safety Warnings

`AdminRulesTable` is the shared rule-list table for global and company AI rules. Its current implementation composes `DataTable`, including loading/empty behavior and a paged footer, with `StatusLabel` priority cells.

Rows are clickable and navigate with `router.push`. Toggle, edit, and delete controls stop propagation so action clicks do not trigger row navigation. Priority values map to visual tones for `CRITICAL`, `HIGH`, `NORMAL`, and fallback priorities.

`AiRuleSafetyWarningPanel` detects risky rule or prompt text before saving. It checks for:

- hidden instruction disclosure
- permission or role-check bypass
- cross-tenant data access

The panel is advisory UI. Backend authorization and tenant isolation must still enforce the real boundary.

## JSON Schema Builder

`JsonSchemaBuilder` builds simple object schemas for agent/tool configuration screens. It supports property nodes with:

- key name
- type: `STRING`, `NUMBER`, or `BOOLEAN`
- description
- required flag

It reads an initial schema with lowercase `type: "object"` or legacy uppercase `"OBJECT"`, plus a `properties` object. Invalid JSON is ignored after logging an error, and the UI falls back to its empty state.

When all properties are removed or blank, it emits an empty string. When properties exist, it emits standard lowercase JSON Schema: `type: "object"` and property types `string`, `number` or `boolean`, with `required` only when required keys exist. Key names are sanitized by replacing non-alphanumeric/underscore characters with underscores.

## Extension Rules

When adding a new screen, under `/admin` or `/app`:

1. Build a list screen in the order set out in [Anatomy Of A List Screen](#anatomy-of-a-list-screen) — header, explanation, search, table, footer, save. The build enforces the header; the rest is the standard the reference screens follow.
2. Use `TABLE_PAGE_SIZE` for tables and feeds — except a Sites table, which pages through `useSitePager` or the Sites server pager (see [Pagination](#pagination)).
3. Use shared table components for searchable/paginated records.
4. Use `HakkenModal` or `ConfirmationModal` for yes/no decisions instead of native dialogs; new field editors belong on their own page.
5. Surface backend errors with `SaveError`, `ModalFormError`, or `SaveFeedback`.
6. Keep row action buttons labelled and stop propagation when the row itself navigates.
7. Keep destructive actions confirmation-gated.
8. Keep English and Italian locale dictionaries in parity for user-visible strings.
9. Add or update component/page tests for loading, empty, error, save, confirmation, and pagination behavior.

Do not put UI cards inside other UI cards unless the component already owns that framing. Avoid page-specific table/modal variants unless the existing shared components cannot express the behavior.

## Status Labels

**There are no pills.** On 2026-09-29 Anthony, looking at "Checked once on Google" and "Commercial" on a search's page, said *"I really don't like lozenges … it's a give away it's AI designed"*, and from four drawn alternatives chose a small line icon in the status's colour followed by plain words. Every rounded, tinted chip on the dashboard went that day. The plan and its record: `docs/plans/active/status-labels-plan.md`.

**A status is a `StatusLabel`.** The tone picks the icon; only the icon is coloured; the words stay the page's text colour.

| Tone | Means | Icon | Examples |
|---|---|---|---|
| `success` | Good | tick | Commercial, Tracked, Done, Active |
| `info` | Information, in motion | "i" | Checked once on Google, Running |
| `warning` | Worth a look | triangle | ronins.co.uk not mentioned, Needs a decision |
| `danger` | Failed | crossed circle | Failed, Refused |
| `neutral` | Nothing to say | dash | Not judged yet, Off, Draft |

```tsx
<StatusLabel tone={toneForStatus(run.status)}>{t(`status.${run.status}`)}</StatusLabel>
<StatusLabel tone="warning" icon="working">{t("processing")}</StatusLabel>
```

- **`size`**: `sm` (12px words, 14px icon) in tables and lists, the default; `md` (13px, 15px) in page headers and detail rows. Nothing else.
- **`icon`** only from the named list in `StatusLabel.tsx` — `working` (a turning circle, for work under way), `approval` (waiting on a person's decision), `waiting` (a clock, for someone else to act — an invitation), `admin` and `member` (a person's role), `pinned` (how many facts are pinned to a wiki page). A new meaning adds a named icon there with a line on why, and a row here; a screen never passes an icon of its own, and the type will not let it.
- **`wrap`** for a sentence rather than a word or two — what happened after an action, a long identifier — so it wraps beside its icon instead of running off a phone.
- **`className`** for layout only: margin, width, alignment. Never a colour, a box, a font, capitals or letter-spacing.
- **Colour is never the only signal.** Anthony is red/green colour blind; the five shapes differ, and the words say it on their own. The icon is hidden from screen readers for that reason.
- Pick the tone with `toneForStatus` for status strings, or pass it when the meaning is known at the call site. Never a local colour map.

**A kind is a `TagLabel`** — "Wiki staff", a category, "3 users", a model's name, "Unlimited": plain words in the quiet colour, no icon and no box.

**Parts built on them are named `…Label`** — `IntentLabel`, `PageTypeLabel`, `LinkStatusLabel`, `RunStatusLabel`, `DecisionLabel`, `DirectoryUserRoleLabel`, `FeedbackLabel` — and render the kit's part inside them.

**What stays rounded and tinted, because it is not a label:** a button (anything pressed), a code snippet or an ID in monospace, a numbered step circle, an avatar's initials, a notice box (rounded and outlined, with no fill since 2026-11-24), an attached file with its × button. The build counts those per file and freezes them (see below).

## Headers

Every screen wears one of three headers. Which one is decided by what the page *is*, not by how it looks — settled on 2026-08-22, when the admin section had two headers pretending to be one: the rule under the title appeared on the AI pages and Connections and nowhere else, the main action was white on some pages and orange on others, and forty-three screens drew the title block by hand, each copy having drifted a token at a time.

**A top-level page** — one that opens from the sidebar. `PageHeader` with `divider`, and at most one brand-orange action.

```tsx
<PageHeader
  divider
  icon={<CreditCard className="w-6 h-6 text-brand" />}
  title={t("title")}
  description={t("subtitle")}
  action={<WriteButton …>{t("newPlan")}</WriteButton>}
/>
```

Orange means *this page's action*, and nothing else. Filters, pickers, secondary buttons and anything that only narrows what is on screen stay quiet grey. A page with two orange buttons has no primary action.

**A tabbed section** — companies, agents, System Settings. `DetailLayout`, which draws title, rule, then the tab strip itself. Do not draw the rule separately; the whole company section lost its line once because one element's classes went missing, and moving the rule inside `DetailLayout` is what gave three drifted AI screens theirs back in a single edit.

**A page inside such a section** — a tab's own content. Its own `PageHeader`, with **no** `divider`: the section's `DetailLayout` has already drawn the rule, and a second one reads as two headers stacked. The company Dashboard, Calls and Features tabs are the examples to copy. A tab whose content is a list needs this — the anatomy rule below requires a header above any `DataTable`.

**A record-level page** — one that opens on top of a record: a rule editor, a script, a schedule, a document. `DetailHeader`. It draws a quiet back row on its own line, *then* the standard title block, so the title starts at the left edge exactly like every other page. Status labels go under the description via `pills`, never woven into the title row. A record whose name runs long (a page's own screen in Google Analytics, titled by its web address) takes `size="small"`, a smaller title; a quiet link to the record itself ("Open the page") goes on its own line under the title through `link` (Anthony, 2026-11-03, page-screen-redo-plan-2026-11-03.md).

```tsx
<DetailHeader
  back={{ label: t("backToScripts"), href: "/admin/settings/scripts" }}
  icon={<FileCode className="w-6 h-6 text-brand" />}
  title={script.name}
  description={script.summary}
  pills={<><StatusLabel …/><StatusLabel …/></>}
/>
```

**A search's page in Sites** — the one record page with a header of its own. `DetailHeader` with `layout="path"`, chosen by Anthony on 2026-09-29 ("B", from a drawing of that page, after *"it looks grown over time and not designed"*). The way back is a quiet path above the title — "Fan-out queries /", from `useRecordBack`'s `page` — the labels share the title's row on the right (`size="md"`), and the sentence under the title is about *this* search, not the kind of page: a search checked once says when and why, and the box that used to repeat its label is gone. No icon. It was asked for on that page alone ("I only asked about one page"): every other record page keeps the stacked header until he says otherwise.

```tsx
<DetailHeader
  layout="path"
  back={back} // { label: "Back to Fan-out queries", href, page: "Fan-out queries" }
  title={record.keyword}
  description={t("checkedOnceNotice", { day })}
  pills={<><StatusLabel size="md" tone="info">…</StatusLabel><IntentLabel size="md" intent={…} /></>}
/>
```

**A website, in any section** — the standard website header. `DetailHeader` with `layout="compact"`, decided by Anthony on 2026-10-30 on the Conversions canvas (*"can we make this a standard header component that we roll out to all pages"*; before it, the compact header of 2026-10-15, `docs/plans/active/ga-header-plan.md`). The website's name has a row to itself, so a long one has the width; the status label (*"Updated 30/10/2026, 05:40:41"*) and the page's filters share the row under it, the filters on the right. It draws no description and no `note`: the property line (*"we don't think we need this, it's connection"*) and the *"figures to"* line were dropped as clutter, and the eye lives in the top bar. With more than one website the title is a `TitleSwitch`, so the name is never said twice. Google Analytics, Search Console, Bing Webmaster, Microsoft Clarity and Discovery all wear it; `src/website-header-drift.test.ts` fails one that drifts.

```tsx
<DetailHeader
  layout="compact"
  back={{ label: t("back"), href }}
  icon={<SiteMark host={host} owned />}
  title={<TitleSwitch label={host} aria-label={t("switch")} value={siteId} onChange={go}>{options}</TitleSwitch>}
  pills={<StatusLabel tone="success">{t("updated", { when })}</StatusLabel>}
  action={<AnalyticsFilters />}
/>
```

**Two things the build refuses**, because a screen missing its line still looks like a screen and no check the repo had could see it:

- A hand-written `<h1>` in a screen. All three components own the title recipe; a fourth copy drifts. Frozen per file and may only fall.
- `border-b border-border-dim pb-6` written by hand. That is the header components' own line — pass `divider`, or use `DetailHeader`/`DetailLayout`. Ordinary borders are untouched, so a card or a table row costs nothing.

The write gate sits on the action, not the header: `PagePrimaryAction` calls `useCanWriteHere` and removes itself for a read-only viewer rather than greying out, because a greyed-out button invites the reader to work out why it will not press. It is the shared primary action, though most screens still use `WriteButton` with their own classes — match the screen you are in rather than converting it in passing. Each header component has tests asserting its own anatomy: the rule is drawn when asked, pills sit under the description, the back row precedes the title, and `DetailLayout` rules off above its tabs.

## Anatomy Of A List Screen

A list screen is assembled in one order, and the order is the standard:

1. **Title and description** — `PageHeader`, or `DetailHeader` for a page that opens on top of a record, or `DetailLayout` for a section whose tabs live in a layout.
2. **An explanation box**, when the screen needs one — the bordered `Info` note used by Plans and Scripts.
3. **The search box** — passed to `DataTable` as `search`. It sits in a box of its own above the table, with the filters and any view switch beside it, and a 16px gap under it (`ControlsBox`; Anthony, 17 December 2026: "split the table out onto 2 boxes with the gap between them"). `DataTable` draws it there for every table.
4. **The table** — `DataTable`.
5. **The footer** — `DataTable`'s `footer`, which is part of the same card.
6. **Save controls**, when the screen saves — `SaveAction` and `SaveError`, below the table.

The wrapper is `flex flex-col gap-5`, or `flex w-full flex-col gap-6 pb-12` for a tab inside a section. Reference screens: Subscription Plans (`src/app/(dashboard)/admin/settings/plans/page.tsx`) and Manage Companies (`src/app/(dashboard)/admin/companies/page.tsx`).

**`cardHeader` is not where a screen's title goes.** It names a table that sits inside a page which already has its own header — a usage log on a person's record, say. `TableShell` renders whatever it is given without padding, so a title placed there sits flush against the card edge while the columns stay indented, and the screen reads as broken. The build enforces this: see the anatomy rule below.

This order was a habit copied between screens and written down nowhere until 2026-08-22, when the workspace Features screen was rebuilt onto `DataTable`, drew nothing by hand, passed every check of the day, and still came out wrong — its title inside the table rather than above the search box. Anthony: *"why are you guessing when we have standards and rules — that's the gap we need to close."* This section and the anatomy rule are that gap closed.

## Configurable Charts

A chart a reader can explore — pick what it shows, tick what counts, choose what each line is, set it against
another span — is a `ChartExplorer`. It was built for a page's "Visits needed for one conversion, by channel" and
locked in as the style on 2026-10-20 (Anthony: "I think this is great, let's lock this in as a component style").
A screen supplies only its own figures and words; the kit draws the rest, the same way every time:

- **The card, in this order**: title, hint, the toolbar, the chart (or words in its place). Nothing under the chart.
- **The title says what the chart shows and what each line is**, from the dropdowns: "Conversions, by channel",
  "Visits needed for one conversion, by kind of conversion", "Conversion rate".
- **The toolbar**: each dropdown a chip saying its label and choice ("Show: Conversions"). Every chip looks the same
  whatever is picked — no grey or highlighted state; the words say the choice ("I don't understand how these button
  colours are supposed to work"). One choice is a `Select` chip; any mix is a `TickSelect`, opening with "Select all"
  and "Deselect all". A dropdown with nothing ticked puts words in place of the chart, saying what to tick.
- **It opens on a whole line**: start on a measure that has a figure every step (conversions, not visits for one,
  which has none on a day without a conversion — "default this to conversions so we always show a full graph").
- **The step follows the page's step menu**, which follows the date menu's calendar period unless changed: days for
  the weeks and months, weeks for the quarters, months for This Year (calendar-periods-plan.md, rule 8). The chart
  has no dates or step of its own, and no chart-type switch.
- **The lines**: each keeps its colour whatever else is ticked; a line breaks where a step has no figure, a step alone
  between two gaps drawn as a dot; a week or month the dates cut is an open ring, its hover naming its days.
- **Against**: nothing, the period before (or its same days, for a period still going), or — for This Year only — the
  same dates a year before, dashed. A year ago only weeks and months are kept, so a week, month or quarter a year
  before would be read from steps that miss them; the quarters compare with a year before in figures and tables only.
- **The hover is a `ChartReadoutTable`**: a row for every line drawn with their total under them ("All four"), every
  row kept and its noughts shown — never folded away; a column a figure, the one the chart is about on its own band
  with an icon, figures worked out from others (visits for one, a rate) in the quieter ink, and the column the lines
  draw marked with a short line; against a span, "was …" under each figure and the span's dates in the heading. The
  app's standard 13px throughout — not 11px, not bigger.
- **0 and –**: 0 is a count of none; – is a figure that cannot be worked out (nothing to divide by).
- **No Up or down table under a chart** (Anthony, 15 December 2026: "Remove it everywhere"). It set each line's last
  day against the day before and its last three days against the three before. On Last month that's a handful of
  visits and nothing about the month picked, and nobody had asked for it: an agent drew it into a design on 20
  October. It came off every chart the same day. Never put a step-by-step scorecard back under a chart; a comparison
  is the Compare with menu's, over the dates picked.

**Span-total bars are also implemented.** `ChartExplorer` accepts `bars` for horizontal totals over the chosen dates, optionally stacked, with the same toolbar and readout table. For line mode, callers supply data, stable series and calendar step; the component does not fetch analytics or infer tenant scope. `waiting` has three states: undefined leaves chart content absent, a string explains unavailable figures, and null admits the normal controls/content. `nothingTicked` replaces the chart with guidance.

The approved look is the page screen's (`docs/plans/assets/analytics-page-screen/look/Page.txt`); the drawings are
on the canvas "Hakken — a page's channels, alternatives", rows "Visits for one conversion: one chart, every
dimension" and "Hover B, following the dropdowns".

## Google Update Markers

Every Sites chart that runs over dates marks the Google updates inside its dates: a dashed line on the day each started, Google's "G" on the x-axis line at its foot, and the update's title, dates and description on hover. The look was approved on 2026-09-30 and is binding — see "Google updates on the Sites charts" in `docs/plans/active/knowledge-news-and-digest-plan.md`, and the picture beside it. Change the plan's table first, with a date, then the code.

- **Nothing to do on a page.** `SiteLineChart`, `SiteStackedAreaChart`, upright `SiteBarChart` and `SiteGainLossChart` read the updates and draw `GoogleUpdateMarkers` themselves. A page only builds its rows with `datedRow(point, values)` (`src/app/(dashboard)/app/sites/_components/datedRows.ts`), which carries each row's `day` and the newest day it covers; a chart whose every row carries a `day` runs over dates. A chart of named things — engines, sites, countries, bars along — carries none and gets no markers.
- **Every chart over time has a Google updates drop-down** (Anthony, 2026-12-19: "this will apply to all charts over time anywhere in the app outside of hero boxes"; `docs/plans/active/google-update-lengths-plan-2026-12-19.md`). It opens on Off, the chart as above. On, the chart shows grey for as long as each update ran, the change in its own figure above it ("▼ 20%"), and both figures in the card. A page gives its card `updates` (`ChartCard`, `SearchConsoleChartCard`, `ChartExplorer`, `BarsCard`, `DaysChart`, `GainLossCard`): `source`, where each update's two totals come from, and `lines`, what the chart draws. Take both from the section's helper: `useConsoleUpdates` and `useConsoleLines` (Search Console), `useAnalyticsUpdates` (Google Analytics), `pagesUpdates` and `reportUpdates` (Insights); a page that holds its own days uses `daysHere` (`src/ui/components/charts/ChartUpdates.tsx`). The card puts the drop-down last in its own row. A chart drawn straight with Recharts goes in `DatedChart`.
  - A rate is worked out from its parts and never averaged, so a line gives `count` and `per`. People counted once a day are `aDay`. Several ticked lines give `together`.
  - A chart with no figure for each day says `source: "noDays"`: the grey shows and the card says why there's no change. One drawn from a check about once a month says `updates="checks"` and has no drop-down; `src/chart-updates-drift.test.ts` names each one.
  - The grey goes behind the chart and never paints part of a single line's fill. On bars for weeks or months an update stands inside its own bar (`daySpot`).
- **One part draws them.** `GoogleUpdateMarkers.tsx` holds the line, the logo on its circle, the hover card and the key; `GoogleMark.tsx` is the only place Google's four colours are written, a sanctioned exception to the theme tokens beside `chartPalette.ts`. No chart draws its own marker, line, logo or card.
- **Held by tests.** A screen's tests fail a chart over time with no `updates`, or one named by days or months whose rows carry no `day` (`src/test/chartUpdatesRule.ts`). `GoogleUpdateMarkers.test.tsx` and `GoogleUpdateLengths.test.tsx` hold every number of the look; `src/google-update-markers-drift.test.ts` fails when a dated chart part stops drawing the markers, a Sites page draws a chart with Recharts directly, a chart row is dated by its label alone, or Google's colours, the line or the card are written anywhere else.

## Approved Looks And Their Look Tests

Approved screens are intended to be held by a **look test**
(design-drift-plan D4, 2026-10-04): the screen, rendered with sample rows in
English, reads as an outline — its kit parts top to bottom, nested as they
nest, each with its title, and each table's column headings — that must equal
the one saved beside the plan's approved drawing,
`docs/plans/assets/<plan>/look/<board>.txt`. Rows, numbers and a record's
name are data and are left out, so the outline changes only when the look
does.

- **Every kit part carries a marker.** Its outer element has
  `data-part="figure"` (or `page-header`, `detail-header`, `back`, `chart-card`,
  `notice`, `search`, `filter`, `select`, `choice`, `checkbox`, `field`,
  `table`, `table-bar`, `table-footer`, `compact-list`, `settings-card`,
  `download`, `save`, `primary-action`, `tabs`, `record-header`), and its title
  `data-part-title` or `data-part-label`. A new kit part gets one the day it
  is written; `src/look-tests-drift.test.ts` checks an explicit list of parts for their marker strings; it is not an automatic inventory of every newly added component. A screen's own part that Anthony approved, like the News front page's
  dateline and lead story, may carry one too.
- **The reader** is `src/test/lookOutline.ts` (`lookOutline`,
  `expectApprovedLook`); the tests sit beside the screens, named `…Look….test.tsx`.
- **A change to an approved look is drawn first** and approved again. Then
  the drawing, the screen and the look file change in the same commit:
  `npx vitest run <its look test> -u` writes the new outline. Never run `-u`
  to make a failing look test pass without that approval.
- **Covered on 2026-10-04:** Search Console's 24 boards, Content gap and the
  News front page. A screen approved from now on gets its look test when it is
  built.
- **Added 2026-10-06:** Admin → Content → Library's three screens — the list,
  Add an article once its page is read, and an article
  (`admin/content/helpful-content/libraryLook.test.tsx`).

## What The Build Enforces

`scripts/check-screen-kit.mjs` fails the build when a file under `src/app/(dashboard)` hand-writes a part the kit already owns, or assembles a list screen in the wrong order. It runs in `npm run check:guards`, which is CI's first step, and has its own test in `scripts/check-screen-kit.test.mjs`.

Fourteen rules. Most ask whether a part was drawn by hand; three count parts per file because they cannot reach zero in one sitting; one asks whether the screen is *assembled* right, which is a different question and the one the others kept missing; and one asks whether two screens copied *each other*, which every other rule answers no to by construction.

- **A hand-written `<table>`.** Use `TableShell` with `TableHeaderRow`, `TableHeaderCell`, `TableLoadingRow` and `TableEmptyRow`. `TableShell` renders the `<table>` element itself — pass it a `<thead>`/`<tbody>`, never another `<table>`. Two governance screens did the latter and shipped a table nested inside an empty one; that defect is the reason this check exists.
- **A hand-written `<input>` that a person types into.** Use `Field`, or `TableSearchInput` for a table's search box, or `ModalFormField` inside a modal. `Field` ties the label to the input and will not let a caller skip it.
- **A table assembled from the loose parts instead of `DataTable`.** Added 2026-08-17. A screen can import every shared part, write no `<table>` and no `<input>`, pass both rules above, and still be one more assembly that drifts. Triggered by a `<thead>` or by importing `TableShell`, `TableHeaderRow`, `TableHeaderCell`, `TableLoadingRow` or `TableEmptyRow` in a file that does not render `DataTable`. `SearchBar`, `PaginationFooter` and `LoadMoreFooter` are deliberately excluded — a screen may legitimately page a list of cards.
- **A hand-written tick box.** Added 2026-08-22. Use `Checkbox` (`src/ui/components/screens/Checkbox.tsx`), with `labelHidden` for a box in a table cell whose row already names it. This rule was deliberately absent until the part existed: flagging a tick box with no shared tick box to move onto would have been a build failure with no correct fix.
- **An on/off switch drawn from `ToggleLeft`/`ToggleRight` glyphs.** Added 2026-08-23. There are two right answers. A **list** of things that are on or off is a table: use `DataTable` with `Checkbox` in the last column, as System Security and Self-Improvement do. A **single setting inside a form** is not a list, and a one-row table would be its own kind of wrong: use `SettingSwitch` (`src/ui/components/screens/SettingsCard.tsx`) inside a `SettingsCard`, as the agent settings and API Keys screens do. Either way a glyph pair is a switch redrawn by eye, and it states itself in colour alone — unreadable to anyone who cannot separate the two colours it picked. Four files frozen: the retention modal's status switch, which is one control in a dialog, and the three schedule screens.
- **A component declared under a name the kit already exports.** Added 2026-08-23, and the first rule about two screens copying *each other* rather than either copying the kit — which is exactly why nothing caught it for months. API Keys and the connector detail screen each held a private `SettingSwitch`, identical to the kit's character for character except that one used `py-3` where the others used `py-4`. The agent observability screen declared its own `StatusPill`, which was not a copy but something different wearing a familiar name. The kit's exported names are read from `src/ui/components/screens/` and `src/ui/components/screens/` at check time, so adding a component protects its name the same day. If yours genuinely is different, name it for what it adds — `RunStatusLabel` — and render the kit's part inside it. **This list starts empty.**
- **A divided list drawn by hand.** Added 2026-08-23. `last:border-0` or `last:border-b-0` on a mapped row is a screen announcing that it draws its own list — "except the last one" is only something you say about a repetition, and both `CompactList` and `DataTable` own their dividers. Use `CompactList` (`src/ui/components/screens/CompactList.tsx`) for a run of rows inside a panel that has already introduced itself — a run history, a list of changes, a page's backlinks — or `DataTable` for a screen's own records. Twelve files carried it when the sweep began; six are frozen, and the six that came off became one shared `Leaderboard` and three `CompactList`s.
- **More raw `<button>`s than a file's frozen count.** Added 2026-08-19. Use `Button` (`src/ui/components/screens/Button.tsx`). Counted per file rather than listed, because a file with eleven raw buttons cannot be asked to reach zero in one sitting — only never to reach twelve. Reads all of `src/app` and `src/ui`, except the movement demos and `Button` itself.
- **More hand-written page headings than a file's frozen count.** Use `PageHeader`, `DetailHeader` or `DetailLayout`, which own the title recipe.
- **The header's underline drawn by hand.** `border-b border-border-dim pb-6` is the header components' own line. Pass `divider` to `PageHeader`, or use `DetailHeader`/`DetailLayout`.
- **A pill.** Added 2026-09-29, when every pill went (Status Labels, above). A class string with the whole recipe — rounded ends or a tag's small radius, a tinted fill, a small word or a chip's tight padding — that nothing can press. Counted per file like buttons, over `src/app/(dashboard)` and `src/ui` (the Arcade games keep their own look): what still matched that day is not a status — code snippets, step circles, an avatar's initials, attached files, the workflow canvas's field names, the side menu's count — and is frozen. One more is the failure. Use `StatusLabel` for a status, `TagLabel` for a kind.
- **A part named as a pill.** Added 2026-09-29. A component declared `…Pill`, `…Badge` or `…Chip` fails by name: that is how the next pill would arrive looking like a shared part. Two names are frozen because neither draws a pill — `AssistantStagePill`, the assistant's turning "Thinking…" line, and `PhotoActionChip`, the photo action card.
- **A kit part's look copied by hand.** Added 2026-10-03, with the parts it protects. Each of `Figure`, `ChartCard`, `Notice`, `Meter` and `Change` had been drawn by hand in Sites, Search Console and the websites admin before it existed, and a copy gives itself away by the part's own classes — the figure's `rounded-2xl … bg-card/40 px-5 py-4`, the chart card's `… p-5`, the notice's `rounded-[12px] border border-border-dim p-4 text-secondary` (or its tinted looks before 2026-11-24, `bg-foreground/[0.015]` or `border-warning/30 bg-warning/5`), the meter's `rounded-full bg-hover` — or by a ▲ or ▼ typed into a screen. One hit per part per file, naming the part. What still matched the day it was written is frozen in `recipes`, each for a reason.
- **A table on a page with no header above it.** Added 2026-08-22, and the first rule about a screen's shape rather than its parts. A file rendering `DataTable` must render `PageHeader`, `DetailHeader` or `DetailLayout` earlier in the file. 46 of the 55 screens rendering `DataTable` already did; the nine frozen are sub-tables whose header lives in the parent page.

A radio, file picker, colour swatch, slider or hidden input is not covered. The kit has no part for those, so flagging one would be a build failure with no correct fix.

`scripts/screen-kit-allowlist.json` freezes the screens that already hand-write one, separately per rule — a screen frozen for its table still fails on a hand-written field. **Each list may shrink, never grow.** Adding an entry is not the fix; moving the screen onto the kit is. When a frozen screen stops hand-writing its part, the check reports the entry as stale and fails until it is removed, so the list cannot quietly stay long.

The scan is brace- and quote-aware because an input's `type` often sits after an event handler, and reading the arrow in `onChange={(event) => …}` as the end of the tag would misread every tick box as a text field.

## Verification

Focused tests include:

- `src/ui/components/screens/Table.test.tsx`
- `src/ui/components/screens/DataTable.test.tsx`
- `src/ui/components/screens/CompactList.test.tsx`
- `src/ui/components/screens/Leaderboard.test.tsx`
- `src/ui/components/screens/Checkbox.test.tsx`
- `src/ui/components/screens/Field.test.tsx`
- `src/ui/components/screens/ConfirmationModal.test.tsx`
- `src/ui/components/screens/ModalForm.test.tsx`
- `src/ui/components/screens/DetailLayout.test.tsx`
- `src/ui/components/screens/DetailTabs.test.tsx`
- `src/ui/components/screens/PageHeader.test.tsx`
- `src/app/(dashboard)/admin/_components/AdminRulesTable.test.tsx`
- `src/app/(dashboard)/admin/_components/AiRuleSafetyWarning.test.tsx`
- `src/ui/components/screens/SaveControls.test.tsx`
- `src/ui/components/screens/pagination.test.ts`
- `convex/adminQueryService.test.ts`
- `src/ui/components/feedback/HakkenModal.test.tsx`
- `src/ui/components/feedback/HakkenEmptyState.test.tsx`
- `src/ui/components/settings/JsonSchemaBuilder.test.tsx`
- `scripts/check-screen-kit.test.mjs`

For documentation-only edits, use focused Markdown validation and `git diff --check`. For separately authorized implementation work, follow the current full verification gates in AGENTS.md. A static drift test, rendered outline and browser acceptance answer different questions; none was run in this documentation pass.

## Shared Hooks And Enforcement Boundaries

The current core source review checked `DataTable.tsx`, `Table.tsx`, `PageHeader.tsx`, `DetailLayout.tsx`, label primitives, access controls, modal confirmation and shared paging/action hooks. The continuation also checked chart step/score rules, marker routing, schema output, rule tables, drawing generation/checking and look-outline tests. This is a review of shared component contracts and their enforcement boundaries; it is not an assertion that every consuming screen or approved image matches its implementation.

`DetailHeader` is exported from `PageHeader.tsx`; it is not a separate `DetailHeader.tsx` module. The stacked, path and compact layouts belong to that implementation. `PageHeader` has an optional divider defaulting false, and `DetailLayout` owns its section rule. Use those explicit props rather than reproducing the border and heading recipe in a caller. `PagePrimaryAction` and `WriteButton` hide according to `useCanWriteHere`; this context is a frontend presentation rule. It does not replace the backend role/company checks, and hidden controls do not prove an endpoint refuses a caller.

`DataTable` renders rows and headings and dispatches sorting intent; it does not fetch an entire dataset or sort all server records for a caller. Its footer variants include paged, cursor and load-more forms. Keep the count source aligned with the chosen pager. An exact backend Sites total and a count of pages loaded through a generic cursor hook are different facts, even when their footers look similar.

`useServerPagedTable` defaults to fifteen rows, fetches the next server page when the reader moves beyond loaded results and resets page state when serialized query arguments change. `loadedCount` is precisely the number fetched, while `totalPages` includes one speculative next page when the backend has more. It is not an exact unseen total. `isBusy` includes both first load and later loading. With `fill: true`, the hook keeps requesting until the visible page is filled or the backend ends, useful when server-side filtering returns short pages. It does not add missing authorization or change what the underlying query filters.

`usePagedRows` provides the same loaded-count idea when a caller already owns accumulated rows and a load-more function. Its `resetKey` is caller-supplied, so changing a search without changing that key need not reset its local page. `useDebounce` accepts a string and delay and cancels its timeout when inputs change or the hook unmounts. It delays a displayed/query value; it does not cancel an already sent backend request. `useNow` starts at the current time and updates every thirty seconds by default, clearing its interval on unmount. A display tick is not a server scheduler or evidence that time-dependent permissions are rechecked at that interval.

`useAdminAction` holds an immediate in-flight set keyed per row or a page-level default. A second same-key call returns a deduplicated failure-shaped outcome without running the operation. Successful and failed calls return an outcome that the screen must inspect; a caught backend failure is converted to user-facing wording and reported. This is local double-click protection, not a durable idempotency key across tabs, page reloads or repeated network requests. Backend destructive writes still need their own concurrency policy.

The hook supports inline error rendering through `suppressErrorToast`, avoiding duplicate text while retaining error reporting. Its background retry suppression is keyed and cleared after success. In the inspected implementation, the already-reported check suppresses the explicit reporter in the inline branch; the normal toast branch still calls `showErrorToast`. Do not promise that `backgroundRetry` universally silences every repeated toast/report path. It also does not itself retry an operation: the caller owns any timer or resubmission.

## Theme Verification Is A Backend Read

`check:theme` reads saved development settings through `readSavedTheme` in `scripts/theme-record.mjs`, which invokes the Convex CLI. On GitHub it exits successfully after a skip message; when a saved development theme cannot be read, it warns and exits successfully without comparison. Therefore an exit code of zero alone is not proof that the file matches a backend setting. Read the diagnostic text and distinguish compared, skipped and unavailable outcomes.

`theme:pull` uses the same saved-setting read and writes `hakken.theme.json`. It is not a harmless Markdown check, and it was not run here. The theme-record drift tests establish a different local source invariant from live saved-setting equality. The documentation-only loop reads those implementations without changing the theme record or contacting a backend. Drawing-kit generation, board publishing and browser comparison remain separately authorized workflows covered by the existing drawing guide.

## Drawing And Look-Test Assurance

The drawing generator compiles `globals.css` with the saved theme record and renders `scripts/drawing-kit/parts.tsx` through esbuild. Its aliases stub navigation, image, localization, animation, Convex and auth providers so the parts can render without starting the application. Those static examples establish the reusable visual parts; they do not demonstrate a live query, permission boundary, keyboard interaction or successful mutation. Generated output stays under the kit build directory rather than becoming a second source of theme truth.

`check:drawing` compares classes and colors against the stylesheet/theme inputs, checks fonts and minimum widths, and refuses canvas branch/repeat tags inside table markup. It permits the existing phone-only minimum width when a large-breakpoint reset is present and recognizes an explicit approved-sideways marker. It is a structural/style check, not a rendered screenshot comparison or a way to grant approval to a new layout. The remaining broad no-sideways wording is a policy-versus-implementation discrepancy, not permission to change the app during a documentation task.

`lookOutline` walks marked DOM parts, skips table bodies and masks numeric title data. It retains hierarchy, selected titles and table headings; it deliberately omits record rows and much visual detail. `expectApprovedLook` compares that outline with a saved plan asset using a file snapshot. The drift test verifies registered markers, that saved looks have matching test source references, and coverage of a particular approved Search Console board set. It does not discover every approved drawing across every external canvas or prove pixel-level equality. Updating an outline without the required design approval would remove evidence rather than fix a layout fault.

Current color controls support optional alpha and default reset: the source can compose eight-digit hex when transparency is enabled. A schema builder's uppercase UI type names are separate from its lowercase wire format. Keep those distinctions when reading an old example or editing a new call site. No drawing, screenshot, browser, theme pull, saved-look update or test was performed by this documentation pass; examples and test declarations were read as implementation evidence.


## Conversions parts

Three shared parts for conversions, agreed on the Conversion charts canvas (conversion-charts-plan.md, 2026-10-29).
Each card is its heading, its dropdowns, the chart and the key, and nothing else.

- `ConversionsMap`: each conversion down the side, a kind across (page kind, channel, device or country), a square
  in visits, as a rate of the column's visits, or in times; brighter for a bigger share of the row or a higher rate;
  with Compare on, each square's change against the span before. Built on `ChannelMap`. A page whose rows aren't
  conversions writes its own squares with `squareOf` (Campaigns, Channels); `rowHref` makes a row's name a link, and a
  column's `hover` says more than its name (Channels' Other groups names what's in it, 2026-11-06).
- `ConversionsByKindChart`: one conversion a day, a line per kind, the lines picked in a menu (`pick`).
- `ConversionsByHourChart`: when people convert — one conversion's times at each hour of the day, a line per day of the week, Monday first, the days picked in a menu (`pick`); the same lines part with the hours across the bottom, so a conversion's screen does not draw a third chart that looks the same (the Conversions canvas, board "Conversion", 2026-10-30). `hourLabel` says an hour as people do: "12am", "9am", "11pm".
- `ConversionsOverTimeChart`: one conversion a day as the share of visits that did it or the visits for one, with the
  span before as a dashed grey line when compared.

Every line chart (`SiteLineChart`) fills the area under a lone line, fading to nothing at the axis; two or more lines
stay bare. The screen reads and chooses (`analytics/_components/ConversionsCards.tsx`); the parts draw.
