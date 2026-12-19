# PageHeader

The top of a page: its icon, title and description, with Dates on the right.

- The icon is cream, 22px, beside the title (`page-title`, Inter 600, 24px).
- The description is one line under it in `body-sm`, `text-secondary`. It says what the page is, never a figure.
- The Dates drop-down sits on the right, lined up with the title block.
- A line runs under the whole header, 24px below the description. It's `line`, white at 14% (Anthony, 17 December 2026: "where has the standard underline gone for the header section"). On the boards every thin line had been drawn in the light look's black at 10%, which hid it, because a board's dark look starts below the page's root. The drawing kit now gives `.dark` its own colours (`scripts/drawing-kit/from-app.mjs`).
- A page has one header. Never write an `<h1>` by hand.

It's `PageHeader` in `src/ui/components/screens/PageHeader.tsx`. Pages inside a section and record pages keep their own headers (`DetailLayout`, `DetailHeader`), as `AGENTS.md` sets out. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
