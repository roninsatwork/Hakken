# DayBars

The small chart under a figure, with an upright bar for each day. It's new.

- One bar a day across the period chosen in Dates, 40px tall, the width of the figure's cell.
- Bars take the figure's own chart colour at full strength: Clicks blue, Visits orange.
- A day of nought gets a 1px stub, so the gap still reads as a day.
- Pointing at a bar shows that day and its figure in the app's readout. Every chart has a hover.

It's `DayBars` in `src/ui/components/screens/DayBars.tsx`, a shared part new in this build. `Sparkline` stays for the places a line is right. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
