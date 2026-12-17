# Select

A drop-down that picks one thing, such as which device or what a chart shows.

- 34px tall, square, with a `line-control` edge and no fill.
- With a label, it reads label, a line, then the value: DEVICE | Every device. The label is in spaced capitals.
- **Every drop-down wears its label, as Dates does** (Anthony, 17 December 2026, of a page header's Country, Device and Chart step: "these options in the header don't look like the dashboard standard please align them"; and of a chart's Show: "make it standard"). Never a bare value with an arrow. In a header they sit in one row on the right, 12px apart: COUNTRY | United Kingdom, DEVICE | Every device, DATES | This month, CHART STEP | Daily.
- The open panel is on `bg-sidebar` with `shadow-menu`. The chosen row is cream with dark writing.
- Use a drop-down, never a row of buttons, to switch what a chart or table shows.

It's `Select` in `src/ui/components/screens/Select.tsx`. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
