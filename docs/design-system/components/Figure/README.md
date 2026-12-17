# Figure

One figure at the top of a page: its name, its number, how it moved and a bar a day.

- Four figures sit in a row inside one `line` box, split by lines. No fill and no rounded corners.
- Each cell is 18px from the top, 20px from the sides and 16px from the bottom.
- The name is in small grey capitals (`label`). A small arrow sits on the right, as the whole cell opens the list behind the number.
- **The name is one line, never cut** (Anthony, 17 December 2026: "one line headings only"). It fits beside the arrow at 1,330 wide, where a box on a page with a side menu has about 147px. "Scrolled to the bottom" needed 171px and was cut with "…". Pick a shorter name and measure it.
- **An (i) beside the name holds what the figure means** (Anthony, 17 December 2026: "i want to add a (i) button to each hero box which contains the text that's underneath the numbers - we can then remove the second text from the hero boxes", with X's "Mentions ⓘ" as the example). Pointing at it, or tapping it, opens a box under the name, left-aligned with it: the figure's name in small capitals, then the text in Inter 13px with a line height of 1.55, 280px wide, inside a thin `line` edge with 16px at the sides and 14px top and bottom (Anthony, 17 December 2026, of the app's centred `Tooltip` there: "this is really hard to read - this needs better spacing, left alignment etc"). On the last box of a row it opens to the left instead. Under the number there's the change line and nothing else, on one line, such as "▼ 2.4% fewer". What it's compared with, "than November", goes in the (i) too. "33.0% of all your visits", "Of people who saw it" and "Similar pages: 16.7%" go in the (i). The name still fits on one line with the (i) beside it.
- The number is `figure`, JetBrains Mono 32px.
- The change line is Inter 12.5px, green when up and red when down, and always says the change in words or with an arrow.
- A page's figures are just numbers, with no `DayBars` under them (Anthony, 17 December 2026: "we don't have to overuse the bars for all hero boxes. we can leave those out to just numbers"). The page's chart shows the days. The Dashboard keeps its bars, on every figure in its rows, so the feet line up.
- **No fill on any figure** (Anthony, 17 December 2026, of the page board's boxes: "this is not our hero box design please amend it"). The `emphasis` wash came off. Every figure is the Dashboard's: lines between, nothing behind.
- The arrow sits top right only when the figure opens a list. A page's own figures that open nothing have the (i) and no arrow. A figure that opens a list has both: the (i) beside its name, the arrow at the right of the same line (Google Business Profile's Reviews and Local pack).
- **No sentence under the number.** "Your competitors average 5.0", "Of these visits" and "No new reviews in the last 30 days" go in the (i). In the app, a grey line a screen hands `Figure` as its `detail` goes into the (i) by itself, and a screen can say it with `about`.
- Drawn on the "Seven tables made lean" canvas, "A page's own screen (/)", from Anthony's marks of 17 December 2026: https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu

It's `Figure` and `FigureRow` in `src/ui/components/screens/Figure.tsx`. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
