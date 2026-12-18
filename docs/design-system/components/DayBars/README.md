# DayBars

The small chart under a figure, with an upright bar for each day. It's new.

- One bar a day across the period chosen in Dates, 40px tall, the width of the figure's cell.
- Bars take the figure's own chart colour at full strength: Clicks blue, Visits orange.
- A day of nought gets a 1px stub, so the gap still reads as a day.
- Pointing at a bar shows that day and its figure in the app's readout. Every chart has a hover.

It's `DayBars` in `src/ui/components/screens/DayBars.tsx`, a shared part new in this build. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.

**Every small chart in a box is bars, never a line** (Anthony, 18 December 2026, of an SEO Report's three Clarity boxes: "can we make these hero boxes vertical bar charts instead of lien graphs", then "Everywhere"). The line part, `Sparkline`, was taken out that day. Its five places now draw `DayBars`: an SEO Report's "How people read your pages", Microsoft Clarity's first page, Visibility → Overview's figures, a keyword's own page (its 12 months of searches) and Admin → Content → Analytics (each row's trend). A new box with its days under it uses `DayBars`.
