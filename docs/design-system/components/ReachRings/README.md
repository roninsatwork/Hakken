# ReachRings

How many clicks away a page's other pages are. It's new.

- The page is in the middle, in orange. A ring round it for 1, 2 and 3 clicks, each named at its top.
- A dot for each page. The ones 1 click away, which link to it, are blue. The rest are grey.
- A dot is 12 pixels across, with a wider ring round it nobody sees that takes the pointer. A crowded ring's dots get smaller, so they never touch.
- Pointing at a dot, or reaching it with the keyboard, names the page, its clicks and the words it links with. Every chart has a hover, so `hover` is required.
- A dot is a link to its page.
- It's 680 pixels wide at most and in the middle of its box. In less room it gets smaller, words kept at their size.
- Pages 4 or more clicks away aren't drawn. The screen says how many under the chart.

It's `ReachRings` in `src/ui/components/screens/ReachRings.tsx`, new on 19 December 2026: Way 3 of the Harmonic Centrality canvas (`docs/plans/assets/page-reach/`; Anthony: "way 3"). Site audit → a page and Insights → Pages → a page use it, through `CentralityPart`. It's in the drawing kit as `reach-rings`.
