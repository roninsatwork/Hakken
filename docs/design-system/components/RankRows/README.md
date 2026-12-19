# RankRows

Where each website ranks on Google, with a row for each keyword. It's new.

- Each row is a keyword. Each dot is a website, placed at its position on Google. Position 1 is on the left.
- Each dot is 14 pixels across and yours 18, with a wider ring round it nobody sees that takes the pointer, so a dot is easy to point at (18 December 2026, Anthony: "make the bubbles bigger so the hover state is easier").
- Yours is orange, a little larger and in front. Your tracked websites take the rival colours (`RIVAL_COLOURS`), at full strength.
- The positions along the top run 1, 5, 10, 20 and 30, up to `deepest` (30 unless a screen says more). A website below that sits at the right end, and its hover says its real position.
- Two websites at the same position stand one above the other, so neither hides.
- Pointing at a dot shows the website, its position and the page Google showed. Every chart has a hover, so `hover` is required.
- A row with an `href` opens that keyword's own page. The whole row is the link, and it ends in an arrow, as a table's row does.
- A screen can add one figure a row with `figure`, in a narrow column between the names and the dots. Its heading is the industry's short name, with the whole name on hover. Part 07 shows each keyword's Volume there (18 December 2026, Anthony: "Add volume"). A row without its figure shows "–".
- It's drawn in real pixels at its measured width, so it never stretches on a wide screen.

It's `RankRows` in `src/ui/components/screens/RankRows.tsx`, a shared part new on 18 December 2026. It was first drawn as part 07, "Tracked websites above you", on the Insights page canvas (`docs/plans/assets/insights-page-tracked-ranks/`). Anthony asked for it to be shared: "can we build this new component as a standard shared component please that we can reuse". Insights → Pages → a page (part 07) and its keyword's own page use it. It's in the drawing kit as `rank-rows`.
