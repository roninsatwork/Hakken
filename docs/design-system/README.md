# Hakken Design System

Hakken's new look, set out so every agent draws and builds it the same way. It's Way 4 on the canvas "Hakken's new look, the Dashboard four ways" (https://claude.ai/artifact/HNZihgtrC7SqCepVfgP7rF), which Anthony chose on 17 December 2026. It's Way 1's menu with Way 3's page.

**It's built on dev, not yet committed** (17 December 2026). Every shared part below wears it, so every page that uses one does too, and the client Dashboard is built in full. Client pages lost their own round corners. Admin pages keep their own boxes and corners until each is redone. `which-version-where.md` says where each part is up to.

**Each part is built once, as a shared part, and every page uses it** (Anthony, 17 December 2026: "anywhere they are used they are updated immediately"). A part that exists today, such as `Button` or `DataTable`, is changed in place, so every page that uses it takes the new look at once. A new part, such as `SectionBar`, goes in the shared kit first, then onto pages. The side menu and top bar change on every page at the same time. Never copy a part into one page to restyle it.

**A change he asks for in one place goes everywhere at once** (Anthony, 17 December 2026: "i ask for things and they are not rolled out everywhere only in one place", then "we need consistency which is the whole point of the design system"). A mark on one board or one part is the standard for every board and for the shared part in the app, in the same piece of work. Write it into the part's page here, redraw every board with it and change the part in the app.

**The reference boards are "Seven tables made lean"** (https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu). Its 14 lean and row boards wear every mark he made on 17 December 2026: a line under each side menu heading, every drop-down labelled, hero boxes that are just numbers with an (i), a numbered bar over every chart and table with Download on its right, nothing over a table inside its box, one line a row and parts 36px apart. Copy a page from them. Each board's first column, "today", is a copy of the app as it was that morning.

The look in one line: square, ruled and dark first. Thin lines split the page, not boxes. Words are in Inter and numbers in JetBrains Mono.

## What is here

| File | What it holds |
|---|---|
| `README.md` | This brand book: words, colour, type, layout, parts, charts and the checks before you show a board |
| `never.md` | What never to do with the look, and what to do instead |
| `which-version-where.md` | Each part, where it's drawn, where it lives in the code today and what changes |
| `tokens.json` | Every colour, font, size, space, corner and shadow, each with a note on where it's used |
| `components/<Part>/README.md` | How a part looks and when to use it |
| `components/<Part>/preview.html` | The part drawn from the Way 4 board's own code |
| `components/bundle.css` | The ground and fonts the drawings sit on |

The same pages are published in Claude as a Design System page, so agents in other tools can read them. Its link is at the top of `which-version-where.md`.

## Where the values come from

- **Colours** come from `hakken.theme.json` at the root of the repo. `npm run theme:pull` copies it from Admin → System Settings → Global Aesthetics. It's the one record of the look. `tokens.json` copies it, and if the two ever differ, `hakken.theme.json` wins.
- **Chart colours** come from `src/ui/components/charts/chartPalette.ts`. The new look leaves them as they are.
- **Lines, sizes and spaces** come from the Way 4 boards, `Way4.dc.html` and `Way4Parts.dc.html` on the canvas.
- **Fonts** are Inter and JetBrains Mono, from Google Fonts.

Never take a colour or size from an old canvas or from memory.

## Words

Every word on a screen follows `docs/developer/writing-guide.md`. In short:

- Hakken's reading age is 12. Measure every line with `scripts/reading-age.mjs`.
- Short plain lines about people and Google. Hakken never talks about itself.
- Headings use the words the trade uses, such as Impressions, Clicks and Position.
- No em dashes, and no comma before the "and" that ends a list.
- Sentence case everywhere. The small spaced capitals in this look are made by the font settings (`text-transform: uppercase`). The words are still written in sentence case.
- A page is named by its address, such as `/ai-agency/`, in blue. Never by its title.

## Colour

Hakken is dark first. The light look exists in `hakken.theme.json` but hasn't been drawn in the new style yet.

| Token | Dark | Where |
|---|---|---|
| `bg-main` | `#222224` | The page behind everything |
| `bg-sidebar` | `#18181A` | The side menu, an open menu and a pop-up |
| `bg-card` | `#2C2C2E` | Not used by new parts, as the look has no cards |
| `text-primary` | `#FFFFFF` | Titles, figures and table cells |
| `text-secondary` | `#A1A1A6` | Descriptions, labels and headings |
| `text-muted` | `#737373` | Hints and a section's number only |
| `brand` | `#E8E4DC` | Cream. See below |

**Cream is the only brand colour.** It goes on the main button, the thin bar beside the page you're on, a ticked box, the chosen row in a menu and the icon beside a page's title. A page has one cream button at most.

**Status colours always come with words.** Green (`success`) means up or connected. Red (`destructive`) means down or failed. Amber (`warning`) means it needs a look. Anthony is red and green colour blind, so an icon's shape and a word carry the meaning. The colour only helps.

**Lines, not boxes.** Three strengths of thin white line split the page:

- `line-faint`, 8%: the side menu's lines and the lines between table rows.
- `line`, 14%: round the figures, above and below a section bar, round a table and under the top bar.
- `line-control`, 22%: the edge of a drop-down, field, search box or open menu. A second button's edge is a little stronger, at 30%.

Code never types a colour. It uses the theme's names (`bg-card`, `text-secondary`, `border-dim`), as `AGENTS.md` sets out.

## Type

Every word is in **Inter**. Every number is in **JetBrains Mono**. Table headings, labels and the top bar are Inter too (Anthony, 17 December 2026: "can we use the inter font for table headings - not mono space").

| Style | Font | Size | Where |
|---|---|---|---|
| `page-title` | Inter 600 | 24px | A page's title |
| `section-title` | Inter 600 | 16px | A table's or chart's own title |
| `body` | Inter 400 | 14px | Reading text |
| `body-sm` | Inter 400 | 13px | Descriptions, buttons, cells and menu rows |
| `table-heading` | Inter 500 | 13px | Table headings |
| `caption` | Inter 400 | 12px | A page's address and small notes |
| `label` | Inter 500 | 11px, spaced capitals | A figure's name, Dates, the top bar's page name |
| `figure` | Mono 500 | 32px | A figure's number |
| `number` | Mono 400 | 12.5px | Numbers in a table, right aligned |
| `number-sm` | Mono 400 | 11px | A section's number and the bell's count |

The page title follows the Heading Text Size setting in Admin (1.5rem today).

## Layout

- **Square corners on everything.** Buttons, menus, fields, tables, pop-ups and profile pictures. There is one corner size, `radius-none`.
- **No box behind a block.** Thin lines split the page. Only what floats over the page gets a fill and a shadow: an open menu and a pop-up.
- **The tests hold it on client pages.** `src/new-look-drift.test.ts` fails a client page, or a part one draws, that brings back a round corner, a blur or a see-through box. What was left on 17 December 2026 is frozen in `scripts/new-look-allowlist.json`: a chart's own marks, the dim behind a pop-up, labels over the arcade game and parts only admin pages draw. That list may shrink, never grow.
- **The frame.** The side menu is 240px wide. The top bar is 64px tall. The page sits 32px in from each edge and fills the rest of the screen. Way 4 drew 232px and 35px; the app keeps its own 240px and 32px. Never put a fixed width on a page or a section.
- **A page reads top down.** The page header, then four figures in a row, then numbered sections. Each section has a bar with its number and name, then its chart or table.
- **Charts are full width**, just under what they explain. Never two side by side.
- **One table a page.** A table has its name and five more columns at most, one line a row. More detail goes on the row's own page.
- **Nothing hidden.** Every name, row, page and figure opens its detail.

## Parts

Each part has its own page under `components/`.

| Part | What it is |
|---|---|
| `SidebarNavigation` | The side menu, with a thin cream bar on the page you're on |
| `Header` | The top bar: page name, the eye, the bell and the person |
| `AccountMenu` | The person's menu, opened from the top bar |
| `PageHeader` | A page's icon, title, description and Dates |
| `SectionBar` | A numbered bar that starts each part of a page (new) |
| `Figure` | One figure: its name, number, change and a bar a day |
| `DayBars` | The small chart under a figure, a bar a day (new) |
| `Button` | Main, second, danger, unavailable and download |
| `Select` | A drop-down that picks one thing |
| `TickSelect` | A tick list that narrows a list, or picks a chart's lines |
| `DatesMenu` | The periods a page can show |
| `StatusLabel` | A state as an icon and words |
| `Notice` | A line that tells you something, with its action |
| `ConfirmationModal` | A pop-up, only for a yes or a no |
| `ControlsBox` | A list's search and filters, in a box above its table (new) |
| `DataTable` | A table, its headings in small capitals, the whole row opening its page |
| `Field` | A text field |
| `Checkbox` | A tick box |
| `DetailLayout` | A record's header and tabs, with the way back to its list above the title |
| `Notice` tones | A notice that warns, says something failed or says all is well |
| `ArrowLink` | A link to a whole list, at the end of a section's bar (new) |
| `CompactList` | A short list of things to open, each row a way in |
| `SettingsCard` | A settings section: its bar, a setting a row, a field and saving |
| `RowActions` | Small square buttons at the end of a table row |
| `CodeBlock` | Raw data shown as it is, with a copy button (new) |
| `EmptyState` | What a list or a page shows when it has nothing in it |
| Words | How every line reads: the voice, reading age 12 and the words we use. In `words.md` |

## Charts

The charts stay as they are today. The new look changes what's round them, not the charts. Three things are new:

- Every chart over time marks each Google update with a G.
- Every chart over time has a "Google updates" drop-down, last in its row, that opens on Off (Anthony, 19 December 2026). On, it shows grey
  for as long as each update ran and the change above it. A hero box's small bars never have one, and neither does a chart drawn from a monthly check.
- The small chart under a figure has a bar for each day, not a line (`DayBars`).

Every chart still keeps the rules in `AGENTS.md`:

- It has a hover, and no key under it.
- With one line, it has one solid fill under the line, light and the same all the way along. With two or more lines, it has none.
- It's full width.
- It's drawn in real pixels, so it never stretches.
- It's as bright as the next chart.

## Logos

There's no logo file yet. The side menu shows Hakken's icon in cream beside the word Hakken in Inter. A logo saved in Admin → System Settings takes the place of both.

## Before you show a board or call a screen done

Go through this list, and say that you did.

1. Every corner is square.
2. No part has a box or card behind it. Lines split the page.
3. Every word is Inter. Only numbers are JetBrains Mono.
4. Every colour comes from `tokens.json` or the theme's names. None is typed.
5. One cream button on the page at most.
6. No pill. A state is a `StatusLabel`.
7. No row of buttons that switches a view. Use a drop-down.
8. The table is lean. Its search and filters sit in a box of their own above it, with a gap. There's no count line over it.
9. Every page is named by its address, in blue.
10. Every chart is full width and has a hover.
11. Every link and row opens its own page.
12. A pop-up only asks yes or no.
13. Every line reads at age 12, with no em dash and no comma before a list's last "and".
14. `npm run check:drawing` passes on every board.
15. You looked at the page 1,330 wide and 3,200 wide.

## Adding a part

1. Look for the part in `docs/developer/screen-kit.md` and `src/ui/components/screens/` first. Change what's there rather than make a second one.
2. If it's new, tell Anthony its name and what it's for before you draw it.
3. Draw it on the canvas in this look and agree it with him.
4. Add `components/<Part>/README.md` and `preview.html` here, and a row in `which-version-where.md`.
5. Build it as a shared part in `src/ui/components/screens/`, never inside one page. Every page that needs it uses that one part, so a change to it reaches them all.

## Keeping it current

- When a colour changes in Admin, run `npm run theme:pull`, then update `tokens.json` to match.
- When a part is built in the new look, update its row in `which-version-where.md`.
- When a part changes on the canvas, change its page here in the same piece of work.
- After any change here, publish the Design System page again.
