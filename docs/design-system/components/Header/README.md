# Header

The top bar over every page, 64px tall, with a line under it.

- On the left, the page's icon and name in spaced capitals (`label`, Inter, white).
- On the right, two square 34px buttons with `line` edges: the eye (What Hakken sees) and the bell. The bell's count is in JetBrains Mono, such as 50+.
- Then the person: a square 34px profile picture, their name and email in Inter, and an up and down arrow. The whole block is one button that opens the `AccountMenu`.
- While a person has no picture, the square shows a person icon on `bg-raised`. Never their initials.
- The eye is how a page gives advice. No advice is shown on the page itself.

It's in `src/ui/components/layout/Header.tsx`. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
