# TickSelect

A tick list that narrows a list, such as which classifications a table shows.

- Closed, it looks like a `Select` with only its label.
- Every choice is ticked to start. A ticked box is solid cream with a dark tick, square.
- When it narrows the list, the label alone shows in grey. It never lists the ticked names or a count.
- For a table, it sits beside the search in the box above the table (`ControlsBox`).
- **For a chart, it picks the lines** (Anthony, 18 December 2026: "Too many boxes like this is banned these need to be in a multi select drop down"). It sits on the chart's toolbar with the other drop-downs, named for what the lines are: "Channels: Every channel". A row of tick boxes over a chart is never drawn. `useSeriesTicks` (`src/ui/components/screens/SeriesTicks.tsx`) gives a chart the menu, the lines to draw and the words for when nothing is ticked.

It's `TickSelect` in `src/ui/components/screens/TickSelect.tsx`. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
