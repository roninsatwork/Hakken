# CompactList

A short list where each row opens a page: its name, a line under it, and where it goes, ending in an arrow. Agreed on 17 December 2026 for the admin pages, and built the same day.

- Rows sit inside one thin `line`, split by `line-faint`. Nothing is filled. The whole row is the link and lights faintly when pointed at.
- Admin drew each row as a rounded card with a fill. Worth doing on the Admin Dashboard is one. It's in 5 files.
- The icon's colour and shape say how pressing it is, as `StatusLabel` does.

It's `CompactList` with `framed` in `src/ui/components/screens/CompactList.tsx`, which admin already uses in 8 files. The counts in the drawing are made up.
