# ControlsBox

The box a list's search and filters sit in, on its own above the table. It's new.

- Anthony chose it on 17 December 2026, on the SEO Reports canvas (https://claude.ai/artifact/1zPjV69Wwjm8PDNF97Fi9C). Inside the table's box the search "looks like one table with three rows". So "split the table out onto 2 boxes with the gap between them", then "that's the new style - and every table should follow this style".
- One `line` round it, 44px tall, square, nothing behind it.
- The search comes first and fills the box. It has no line of its own: a grey magnifying glass, then the words.
- Each drop-down after it is a cell, split off by an upright `line`. Its label is in small capitals (`label`, `text-secondary`), then what it shows in white, then a small arrow. No line round the cell.
- Anything else, such as a Download button, keeps its own look with room round it.
- The table's own box starts 16px under it.

It's `ControlsBox` in `src/ui/components/screens/ControlsBox.tsx`, a shared part. `DataTable` draws one above every table that has a search or filters. A list that isn't a `DataTable` uses it alone. Built on 17 December 2026.
