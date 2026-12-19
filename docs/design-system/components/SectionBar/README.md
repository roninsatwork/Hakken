# SectionBar

A numbered bar that starts each part of a page. It's new.

**Every page has them, not only the Dashboard** (Anthony, 17 December 2026, of the Dashboard's "02 Search Console" bar: "these section headings need to go into the pages to make a visual separation between the rows"). Under a page's header and its four figures, each chart and each table starts with its own bar: 01, 02 and on down the page. A chart's name goes on the bar ("01 VIEWS EACH DAY") with its Download on the bar's right, its one line under the bar, then its drop-downs, then the chart. A table's part is the same: the bar, the line, then `ControlsBox` and the table, with nothing over the table inside its box. The chart keeps no title of its own under the bar (Anthony, 17 December 2026, of "Views each day": "please make it look like the dashboard style"). Parts are 36px apart, as on the Dashboard.

- 44px tall, with a `line` above and below and nothing behind it.
- On the left, the section's number in JetBrains Mono, 11px, `text-muted`, such as 01, split from the rest by a line.
- Then the section's icon in cream and its name in spaced capitals (`label`, white).
- A one-line description may sit under the bar in `body-sm`, `text-secondary`.
- What the section holds, a chart or a table, starts 22px under the bar. Sections are 36px apart.
- Numbers count down the page from 01. They help a person say where they are.

It's `SectionBar` in `src/ui/components/screens/SectionBar.tsx`, a shared part new in this build. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.

**A table with no title of its own has no bar** (Anthony, 17 December 2026, asked whether the 88 such tables should take their page's menu name as their bar: "leave"). A titled table's title is its bar (`DataTable`), with Download on the bar's right.
