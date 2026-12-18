# Never, and what to do instead

What never to do with Hakken's look, and what to do in its place. Most of these are Anthony's own words from the redos, and `AGENTS.md` holds the same rules for every agent. Before you show a board or call a screen done, go through the checks in the README.

| Never | Instead | The part |
|---|---|---|
| A rounded corner | A square corner, on every part | every part |
| A box, card or fill behind a block | Thin lines between parts, and a numbered bar over each section | `SectionBar`, `Figure` |
| A pill or lozenge: a rounded chip with a word in it | An icon in the state's colour and plain words, or plain grey words for a kind | `StatusLabel` |
| A solid cream block on the page you're on in the menu | A thin cream bar on the item's left and a faint wash | `SidebarNavigation` |
| JetBrains Mono for words, labels or headings | Inter for every word. JetBrains Mono for numbers only | every part |
| A colour typed into the code | A token, read from `hakken.theme.json` | `tokens.json` |
| Two cream buttons on one page | One main button. The rest are second buttons | `Button` |
| A pop-up with fields in it | Its own page, opened from its list | `ConfirmationModal` for a yes or a no only |
| A row of buttons that switches a view | A drop-down that says what it shows ("Show: Clicks") | `Select` |
| A one-choice filter with an "all" choice | A tick list, every choice ticked to start | `TickSelect` |
| Tick boxes in a row over a chart | One drop-down of ticks on the chart's toolbar, every line ticked to start ("Channels: Every channel") | `TickSelect`, through `useSeriesTicks` |
| A wide table, or a cell on two lines | The name and five more columns, one line a row. The rest on the row's own page | `DataTable` |
| A search box inside its table's box, read as one more row | The search and filters in a box of their own above the table, with a gap | `ControlsBox` |
| A page named by its title | Its address in blue, such as `/ai-agency/`, the title on hover | `DataTable` |
| Initials in a square for the person | Their profile picture, or a person icon while there's none | `Header` |
| A chart beside another chart, or one that stretches | Full width, drawn in real pixels, with a hover | charts |
| Advice on a screen | Advice only when someone presses the eye | `Header` (the eye) |
