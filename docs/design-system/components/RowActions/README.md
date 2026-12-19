# RowActions

Small buttons at the end of a table row, such as change and delete. Agreed on 17 December 2026 for the admin pages, and built the same day.

- Each is a square 28px button with only its icon, grey, and its name read out to a screen reader.
- It gains a thin `line-control` edge when pointed at. Nothing is filled.
- Delete is the one red icon. It always asks yes or no in a pop-up first.
- A row that opens its own page ends in an arrow instead, as `DataTable` draws. A row has one or the other, never both.

It's `RowActions` and `RowIconButton` in `src/ui/components/screens/Table.tsx`, used by 38 admin files.
