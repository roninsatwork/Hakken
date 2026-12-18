# Checkbox

A tick box, such as the one in a table that draws a page on a chart, or a setting. A chart's own lines are picked in a `TickSelect`, never in a row of these (18 December 2026).

- 16px and square. Ticked, it's solid cream with a dark tick.
- Its words sit 10px to its right in Inter 13px.
- A tick box on its own sits under a small heading in spaced capitals, such as ON THE CHART.
- **In a table, the whole cell is the tick** (Anthony, 17 December 2026: "i find the tick boxes very hard to click on - and often click on the row"). A click anywhere in the tick's cell ticks it and never opens the row. The cell lights grey when pointed at, the square's line goes white, and the square is 18px. A box that can't be ticked doesn't light, and says why on hover. It's `fillsCell`, which `tickColumn` uses for every table with ticks.

It's `Checkbox` in `src/ui/components/screens/Checkbox.tsx`. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
