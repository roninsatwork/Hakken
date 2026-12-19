# SidebarNavigation

The side menu down the left of every page, 240px wide on `bg-sidebar`.

- The Hakken row at the top is 64px tall, the same as the top bar, with a line under it.
- "Main navigation" sits over the items in small grey capitals (`label`).
- Each item is 40px tall, 13.5px Inter, with its icon. Items are grey (`text-secondary`). A menu with pages under it has a small arrow on the right.
- The page you're on is white, with a faint wash and a thin 2px cream bar on its left. Never a solid cream block.
- Pointing at an item lights it white with a fainter wash.
- A super admin can step into a company. Then the foot of the menu shows "Viewing as" and the company's name. Exit Workspace sits under it as a small second button.
- Lines in the menu are `line-faint`. No item is rounded.

It's in `src/ui/components/layout/SidebarNavigation.tsx`. Section menus (`SectionMenu.tsx`) mark the page you're on the same way, and **each of their headings has a thin `line` under it** (Anthony, 17 December 2026, of Google Analytics' FIGURES and SETTINGS: "add an underline to all menu headings"). Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
