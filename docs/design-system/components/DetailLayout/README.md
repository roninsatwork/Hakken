# DetailLayout

The header and tabs at the top of a record, such as one company in Admin. Agreed on 17 December 2026 for the admin pages, and built the same day.

- A quiet back row on its own line at the top: an arrow and the list's name, such as Companies. It replaces the second button, Back to Companies.
- Then the cream icon, the title at 24px and a one-line description, as `PageHeader`.
- The page's one action on the right, as the main cream button, such as Step into this company. No glow behind it.
- The tabs sit in a strip with a `line` above and below and nothing behind them. The open tab has white words, a cream icon and a 2px cream line under it. The others are grey.
- A tab with more pages under it ends in a small arrow. It opens a square menu on the dark fill, with a shadow. The page you're on in the menu has a thin cream bar on its left, as the side menu does.

It's `DetailLayout` and `DetailTabs` in `src/ui/components/screens/`. Admin uses it on 6 record pages, such as a company and an agent.
