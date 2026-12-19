# ConstellationMap

Pages in 3D, to turn round, fly through, search, watch grow and fill the window with.

- Each page is one solid dot with a white ring, in a small cloud of moving dots. Each line has a mote of dust running along it.
- Drag to slide it. The page you take hold of stays under the pointer.
- Hold Shift and drag to turn it, or press Turn slowly. It opens still.
- Click on it and scroll to zoom. What's under the pointer stays there. Move off the map and a scroll moves the page again. A pinch, or Ctrl (⌘ on a Mac) and a scroll, zooms at any time, and so do + and −.
- Clicking a page opens its card: what it is, a button to open it and the pages joined to it. A double-click flies to the page.
- The round arrow goes back to the whole map. Someone who asks for less motion gets a still map.
- Every page is also a link in a list a keyboard and a screen reader can reach.
- `lines` says what the lines are. `joins` are the pages' links, as on the Wiki map. `ways` are the way to each page from home, and a page's links light up once it's picked.
- `readout` gives the hover's figures a line each. `figures` gives one line of words, as the Wiki map has.
- `filters` puts its search, its filters and its buttons in the app's box of controls.
- `clicksLayout.ts` places a website's pages: home in the middle, further out the more clicks they are. 1,000 pages take about half a second.

It's `ConstellationMap` in `src/ui/components/charts/ConstellationMap.tsx`. It was the Wiki map's own drawing until 19 December 2026, when Insights' Harmonic Centrality came to use it (Anthony, 18 December: "i want the same controls as the wiki too"). The Wiki map hands it the same pages, colours and words as before. A change here reaches both, so check both.

These controls came in on 19 December 2026, on both maps (Anthony: "this is really hard to move around with your mouse, a zoom it goes sideways and rotates", then "Change both maps"). Until then a drag turned it, a zoom pulled the nearest page to the middle and it turned on its own.
