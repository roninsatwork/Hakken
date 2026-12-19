# Drawn or built, and where each part lives

This design system is published in Claude as "Hakken Design System": https://claude.ai/artifact/QU76Ccc3y4ZakS74nqR75F

The new look is drawn on the canvas "Hakken's new look, the Dashboard four ways" (https://claude.ai/artifact/HNZihgtrC7SqCepVfgP7rF), Way 4. **Built on dev on 17 December 2026, not committed.** This page says where each part is drawn, which file it lives in and what the new look changed. Each part is built by changing the shared part in place, so every page that uses it changes at once. Update a row when its part is built.

## The parts

| Part | Drawn on | Lives in | What changed | Built |
|---|---|---|---|---|
| `SidebarNavigation` | Way4, Way4Parts | `src/ui/components/layout/SidebarNavigation.tsx` | 240px, as before (Way 4 drew 232px). A thin cream bar on the page you're on, not a solid block. Lines, no rounded items. "Viewing as" over the company | Yes |
| `Header` | Way4, Way4Parts | `src/ui/components/layout/Header.tsx` | Page name in spaced capitals. Square eye and bell. Profile picture, square. Name and email open the account menu | Yes |
| `AccountMenu` | Way4Parts | `src/ui/components/layout/Header.tsx` | Same four rows. Square, on the menu's dark fill, with a shadow | Yes |
| `PageHeader` | Way4, Way4Parts | `src/ui/components/screens/PageHeader.tsx` | Cream icon beside the title. Dates sits on the right | Yes |
| `SectionBar` | Way4, Way4Parts | `src/ui/components/screens/SectionBar.tsx` (new) | A bar with lines above and below, its number, icon and name | Yes |
| `Figure` | Way4, Way4Parts | `src/ui/components/screens/Figure.tsx` | Four in a row inside thin lines, no box. Number 32px Mono | Yes |
| `DayBars` | Way4, Way4Parts | `src/ui/components/screens/DayBars.tsx` (new). Every box's small chart since 18 December 2026; `Sparkline` taken out | A bar a day under a figure, with a hover | Yes |
| `RankRows` | Insights page canvas, part 07 | `src/ui/components/screens/RankRows.tsx` (new, 18 December 2026) | A row per keyword, a dot per website at its position, yours orange, with a hover. No screen uses it yet | Yes |
| `ReachRings` | Harmonic Centrality canvas, Way 3 | `src/ui/components/screens/ReachRings.tsx` (new, 19 December 2026) | A page in the middle with a ring for 1, 2 and 3 clicks and a dot a page, with a hover | Yes |
| `ConstellationMap` | Harmonic Centrality canvas | `src/ui/components/charts/ConstellationMap.tsx` (moved out of the Wiki map, 19 December 2026) | Pages in 3D, with a search, a card and a hover. The Wiki map and Insights share it | Yes |
| `Button` | Way4Parts | `src/ui/components/screens/Button.tsx` | Square. Main is solid cream. Second, danger and download are outlined | Yes |
| `Select` | Way4Parts | `src/ui/components/screens/Select.tsx` | Square. A label and value split by a line | Yes |
| `TickSelect` | Way4Parts | `src/ui/components/screens/TickSelect.tsx` | Square, square tick boxes | Yes |
| `DatesMenu` | Way4, Way4Parts | `src/ui/components/screens/DatesMenu.tsx` | Square. Same periods | Yes |
| `StatusLabel` | Way4Parts | `src/ui/components/screens/StatusLabel.tsx` | The same icon and words, at 13px with a 15px icon. It was already this | Yes |
| `Notice` | Way4Parts | `src/ui/components/screens/Notice.tsx` | Square corners. Its icon and action are split off by lines | Yes |
| `ConfirmationModal` | Way4Parts | `src/ui/components/screens/ConfirmationModal.tsx` and `src/ui/components/feedback/HakkenModal.tsx` | Square, on the menu's dark fill, with a shadow. Its buttons sit under a line | Yes |
| `DataTable` | Way4Parts, then the SEO Reports canvas | `src/ui/components/screens/DataTable.tsx` | Square. Square page buttons. Its search and filters in `ControlsBox` above it, with a gap. Headings in small capitals. A row that opens a page ends in an arrow, its words plain. Its title bar (`TableBar`) has no grey band. All on 17 December 2026 | Yes |
| `SectionMenu` | Every lean and row board of "Seven tables made lean" | `src/app/(dashboard)/app/_components/SectionMenu.tsx` | A thin line under each heading | Yes |
| `ControlsBox` | The SEO Reports canvas | `src/ui/components/screens/ControlsBox.tsx` | New. The search fills it, each drop-down a cell split off by a line | Yes |
| `Field` | Way4Parts | `src/ui/components/screens/Field.tsx` | Square, 38px tall | Yes |
| `Checkbox` | Way4Parts | `src/ui/components/screens/Checkbox.tsx` | Square, cream when ticked; in a table the whole cell ticks (`fillsCell`) | Yes |
| `SettingsCard` | Not drawn, follows Way 4's section bar | `src/ui/components/screens/SettingsCard.tsx` | No box. Its name sits in a bar with a line above and below, in small capitals, its fields under it | Yes |
| `Switch` | Not drawn | `src/ui/components/screens/SettingsCard.tsx` | Square track and knob (Anthony: "Square them") | Yes |
| `Leaderboard` | Not drawn | `src/ui/components/screens/Leaderboard.tsx` | Every picture square. Its `shape` choice is gone | Yes |
| `SiteMark` | Not drawn | `src/app/(dashboard)/app/sites/_components/SiteMark.tsx` | Both square. Your website's is filled, a competitor's has a line round it | Yes |
| `Meter` | Not drawn | `src/ui/components/screens/Meter.tsx` | Square ends | Yes |
| Ask Hakken's parts | Not drawn | `src/ui/components/chat/` | Square buttons, chips and dots. Its menus use `MENU_PANEL`, and red comes from the theme | Yes |
| `DetailLayout`, `DetailTabs` | DetailLayout | `src/ui/components/screens/DetailLayout.tsx`, `DetailTabs.tsx` | The way back to the list on its own row above the title, in place of a second Back button. Tabs between two lines, nothing behind them. The open tab has white words, a cream icon and a cream line under it. A tab's menu marks your page with a thin cream bar | Yes |
| `Notice` tones | NoticeTones | `src/ui/components/screens/Notice.tsx` | `problem` (a cross) and `done` (a tick) beside `warning`. The tone is in the icon and a 2px line on the left only | Yes |
| `ArrowLink` | ArrowLink | `src/ui/components/screens/ArrowLink.tsx` (new) | White words and a cream arrow, no box | Yes |
| `CompactList` `framed` | CompactList | `src/ui/components/screens/CompactList.tsx` | One thin line round it, rows split by fainter ones, a linked row ends in an arrow | Yes |
| `SettingRow`, `SettingSwitch`, `FieldHint` | SettingsCard | `src/ui/components/screens/SettingsCard.tsx` | Rows split by a faint line. Hints in grey at 12px | Yes |
| `SaveError`, `SaveFeedback` | SettingsCard | `src/ui/components/screens/SaveControls.tsx` | A `Notice` in the problem or all-well tone, never a coloured box | Yes |
| `RowIconButton` | RowActions | `src/ui/components/screens/Table.tsx` | Square, 28px, a thin line when pointed at, never a fill. Delete is the one red icon | Yes |
| `CodeBlock` | CodeBlock | `src/ui/components/screens/CodeBlock.tsx` (new) | A thin line, a bar with its name and Copy, the data in Mono, wrapped | Yes |
| `HakkenEmptyState` | EmptyState | `src/ui/components/feedback/HakkenEmptyState.tsx` | A grey icon with no box round it, a short title and one line | Yes |

## His marks of 17 December 2026, part by part

The library's pictures of `Figure`, `SectionBar`, `DataTable`, `ControlsBox`, `Select` and `SectionMenu` are cut from those boards, and draw with the drawing kit's stylesheet (`components/kit.css`, copied from `docs/design/drawing-kit/build/kit.css`), so the library and the boards are one drawing.

Drawn on every lean and row board of "Seven tables made lean" (https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu). Where each stands in the app:

| Mark | Part | In the app |
|---|---|---|
| Download above the search and filter box, outside the table's box | `DataTable` | Built 17 December 2026. The look tests of 90 screens hold it |
| A thin line under each side menu heading | `SectionMenu` (`src/app/(dashboard)/app/_components/SectionMenu.tsx`) | Built 17 December 2026 |
| Hero boxes just numbers, with an (i) holding what the number means, no wash behind one. Under the number only the move; every name on one line, said short with the whole name in the (i) | `Figure`, `ChangeLine`, `FigureNote` | Built on dev 17 December 2026, every box on the site; tests hold it (`figureRule.ts`) |
| Every drop-down labelled, as Dates is | `Select` in page headers and charts | Not yet |
| A numbered bar over every chart and table, with Download on its right | `SectionBar`, `ChartCard` | Not yet |
| One line a row. A dash means not checked, and "Not on the map" is "Off map" | `DataTable` cells | Drawn. Screens that break it are fixed as each is redone |

## Pages

| Page | Drawn on | Lives in | Built |
|---|---|---|---|
| Client Dashboard | Way4 | `src/app/(dashboard)/app/page.tsx` and `src/app/(dashboard)/app/_dashboard/` | Yes |
| Every other client page | Not drawn | `src/app/(dashboard)/app/` | No round corners, blur or see-through boxes, and their loading blocks use `LoadingBlock`. They wear the new parts wherever they use them. Each is redrawn when it's redone. The rollout and its checks are in `docs/plans/active/new-look-rollout-plan-2026-12-17.md` |
| Admin pages | Not drawn | `src/app/(dashboard)/admin/` | They wear the new shared parts, and keep their own boxes and corners until each is redone |

## Parts the build added

| Part | Lives in | What it is |
|---|---|---|
| `ControlFace` | `src/ui/components/screens/ControlFace.tsx` | The face `Select`'s chip, `TickSelect`, `DatesMenu` and a table's filter share: label, a line, then the value. `MENU_PANEL` is every open menu's panel |
| `LoadingBlock` | `src/ui/components/screens/LoadingBlock.tsx` | The grey block a part shows while it loads. Square, with no box |
| `TickCell` and `TICK_COLUMN` | `src/ui/components/screens/TableTicks.tsx` | A table's tick box that fills its cell. A click anywhere in the cell ticks it and never opens the row. Every tick column uses it |
| `ImpsHeading` | `src/ui/components/screens/ImpsHeading.tsx` | A table's heading for impressions: IMPS, with the whole word on hover and said in full to a screen reader. Every table with an impressions column uses it |
| `SaveAction`, `SaveError`, `SaveFeedback` | `src/ui/components/screens/SaveControls.tsx` | Save on a settings page, and what it says once saved or failed. Save is the page's main cream button (agreed for admin on 17 December 2026, and so on every page). Saved and failed are in the theme's green and red, in a line with no fill |

## Old ways

Ways 1, 2 and 3 on the same canvas were the other choices. Keep them for reference. Don't draw or build from them.
