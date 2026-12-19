# AccountMenu

The person's menu, opened from their name in the top bar.

- Four rows, 38px each: My Profile, Dashboard, Admin and Logout. Admin shows to super admins only.
- Each row has its icon in grey, then its words in white. Logout is red, icon and words, so it reads as leaving.
- The panel is 240px wide on `bg-sidebar`, square, with a `line-control` edge and `shadow-menu` under it. Rows are split by `line`.
- It drops from under the person's block, lined up with its right edge.

It's the profile menu in `src/ui/components/layout/Header.tsx`, with the same four rows. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
