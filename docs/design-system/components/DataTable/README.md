# DataTable

A table in its own box, with its search and filters in a box of their own above it.

- The title (`section-title`) and a one-line description sit above the box.
- The search and filters sit in `ControlsBox`, above the table's box, with a 16px gap (Anthony, 17 December 2026: "split the table out onto 2 boxes with the gap between them", then "that's the new style - and every table should follow this style"). Inside the table's box they read as one more row. A title, if the table has one, sits at the top of the table's own box, with no grey band behind it.
- **Headings are small capitals on every table** (Anthony, 17 December 2026: "We need to standardise this across the board, suggest upper case"). Inter 11px, weight 500, spaced `0.08em`, `text-secondary`, as the names over the figures. The sorted heading is white with a small arrow. A `line-control` under the headings, a little brighter than the rows' lines.
- **Never a long heading** (Anthony, 17 December 2026: "this is far too big a heading, we need a rule to never have headings this long - it's destroying the table and I can't see the website names"). A heading is the industry's short name, Traffic rather than "Estimated visits a month", with the whole name on hover. None on the canvas is over 14 letters.
- **Download sits above the search and filter box, on the right** (Anthony, 17 December 2026: "lets put download CSV above the search and filter bar", then "this is not where i asked them to be on our table component"). On a page whose parts have numbered bars, it's on the right of the table's bar. Elsewhere `DataTable` draws it in a row of its own above `ControlsBox` (`table-download`), with any button that acts on the whole list beside it, such as Tick keywords to track them. The table's title stays inside its box.
- **No bar of buttons inside the table's box** (Anthony, 17 December 2026, of All pages' lean table: "the buttons, table style, lines, footer, everything is badly wrong"). Download goes on the part's numbered bar. Buttons that act on a chart, such as Select top 5 and Clear all for the pages drawn on it, sit in that chart's row of drop-downs, on the right.
- **No count line over the table** (Anthony, 17 December 2026: "i dont want the 1 website line on the table going forward"). The footer's "Showing 1-1 of 1" is the count. A title bar (`TableBar`) is drawn only when it holds a title, what the list is compared with or a download.
- **The whole row opens its page** and lights up when pointed at, with an arrow at its end (Anthony, 17 December 2026: "i dont want that text clickable only the row"). Its words stay plain: no underline. Every table whose rows open a page does this.
- The name column comes first and keeps at least 160px, cut to one line with "…". A page is its address in blue (`info`, 12px), the title on hover.
- Each cell has 12px each side (Anthony, 17 December 2026: "smaller gaps"), so a busy table fits a laptop's width.
- Impressions is IMPS in a heading, with the whole word on hover (Anthony, 17 December 2026: "called impressions IMPS").
  It's `ImpsHeading`. A figure box, a chart and a download still say Impressions.
- Numbers are JetBrains Mono 12.5px, right aligned. Rows are split by `line-faint`.
- The name and five more columns at most, one line a row. More detail goes on the row's own page, which the row opens.
- **One line a row, in every cell** (Anthony, 17 December 2026, of Google Business Profile's map table: "we have a rule one line per row. Why is this not followed"). A dash in a number column means it wasn't checked. "Not on the map" is "Off map" in grey, the whole words on hover (Anthony, 17 December 2026: "make these shorter and leave more room in the table"), so a dash never means two things. Words never sit in Mono. A cell of words is cut to one line with "…", whole on hover. Another website's page is its website and address, rival.co.uk/door-handles/, never with http://.
- The footer has square page buttons and "25 rows per page". The current page is cream.
- One table a page.

It's `DataTable` in `src/ui/components/screens/DataTable.tsx`, with `ControlsBox` above it. Drawn on Way 4 of the canvas, then on the SEO Reports canvas, then on every lean and row board of "Seven tables made lean" (https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu). Built in the new look on 17 December 2026, the download's place included.
