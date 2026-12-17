# EmptyState

What a list or a page shows when there's nothing in it yet. Agreed on 17 December 2026 for the admin pages, and built the same day.

- A grey icon and a short title at 15px. Then one line on what will fill it. Then its action, if it has one, as a second button.
- Centred, inside the list's own line. No box or glow of its own.
- Inside a table it's the table's empty row, which `DataTable` draws already.

It's `HakkenEmptyState` in `src/ui/components/feedback/HakkenEmptyState.tsx`, used by 8 admin files.
