# The new look: shared parts first, then the Dashboard

Dated 17 December 2026. Not started. Waiting for Anthony's go.

## What Anthony asked

- "im loving way 4", then "create a design system document in the same way as conterra and then build the new client dashboard page before we move onto the next page which will have more components".
- "i want these all to be built or adapted as re-usable components, so anywhere they are used they are updated immediately".

The design system is written: `docs/design-system/`, also in Claude as "Hakken Design System" (https://claude.ai/artifact/QU76Ccc3y4ZakS74nqR75F). The look is Way 4 on the canvas "Hakken's new look, the Dashboard four ways" (https://claude.ai/artifact/HNZihgtrC7SqCepVfgP7rF).

## The rule this build follows

Every part is built once, as a shared part, and every page uses that one part. A part that exists today is changed in place. A new part goes in the shared kit first. Nothing is restyled by copying it into one page.

So when a shared part changes, every page that uses it changes at once. That includes the admin pages, as they use the same parts. Today's counts of pages and parts that use each one:

| Part | Used in | What changes |
|---|---|---|
| `PageHeader` | 326 files | Cream icon, Dates on the right, line under |
| `DataTable` | 224 files | Square, Inter headings, square page buttons |
| `Button` | 159 files | Square. Main cream, the rest outlined |
| `StatusLabel` | 150 files | 13px words, 15px icon |
| `Notice` | 118 files | Square, icon and action split off by lines |
| `Figure` | 114 files | Four in a row in thin lines, no box |
| `Select` | 103 files | Square, label and value split by a line |
| `Field` | 76 files | Square, 38px |
| `Table` | 70 files | As `DataTable` |
| `TickSelect` | 47 files | Square, square tick boxes |
| `HakkenModal` and `ConfirmationModal` | 38 and 36 files | Square, dark fill, buttons under a line |
| `Header` (top bar and account menu) | every page | Square eye and bell, profile picture, account menu |
| `SidebarNavigation` | every page | Thin cream bar on the page you're on, lines, "Viewing as" |
| `Checkbox` | 28 files | Square, cream when ticked |
| `ChartCard` | 27 files | No box. Its title sits over the chart |
| `DatesMenu` | 14 files | Square, same periods |
| `Sparkline` | 6 files | Kept for lines. Figures move to `DayBars` |

Two parts are new: `SectionBar` (the numbered bar that starts each part of a page) and `DayBars` (a bar a day under a figure, with a hover).

## What changing the shared parts doesn't reach

Some pages type their own corners and boxes, rather than use a shared part. Those don't change when the shared parts do. There are about 240 such places in the client's pages and about 750 in the admin pages.

For example, on Usage, the "See credit packs" link is typed into the page as its own rounded button (`src/app/(dashboard)/app/usage/page.tsx`). Once `Button` changes, Usage's other buttons go square, but that one stays rounded until it's moved onto `Button`.

This is the one choice for Anthony, below.

## The steps

| Step | What | Days |
|---|---|---|
| 1 | Theme. Add the three line strengths as theme names, with light look values. Set the theme's corner sizes to square | 0.5 |
| 2 | The frame. Side menu, top bar, account menu and the profile picture square, changed in place | 1.5 |
| 3 | The kit. Change the parts in the table above in place, with their tests | 4 |
| 4 | New parts. `SectionBar` and `DayBars`, in the kit, with tests and a hover on `DayBars` | 1 |
| 5 | The Dashboard. Its figures, numbered sections, charts and Reading room in the new parts. Google's name comes off the Reading room's update lines, as Anthony asked | 1.5 |
| 6 | Checks. Every test and drift check. Look at a page from each section at 1,330 and 3,200 wide, in Anthony's Chrome. Press the Dashboard's eye once, cost said first | 1.5 |
| 7 | Records. `docs/developer/screen-kit.md`, the drawing kit, `docs/design-system/which-version-where.md` and a line in `AGENTS.md` | 0.5 |
| | **In all** | **10.5** |

The choice below may add to this.

## Things to know before the go

- **Every page changes at once, admin too.** That's what "anywhere they are used" means. Pages not redrawn yet will show the new parts beside their own older pieces until each is redone.
- **The light look isn't drawn.** Step 1 gives the lines light values worked out from the dark ones. They're shown to Anthony before they're used.
- **Settings cards are left for the next page.** `SettingsCard` (69 files) is a box, and the new look has none. It isn't on the Dashboard, so it changes with the next page, which has more parts.
- **Charts don't change**, as agreed, except for the G marks and the bars under figures.
- **Nothing is committed or pushed** until Anthony asks.

## The choice for Anthony

What happens to the corners and boxes typed straight into pages, such as Usage's "See credit packs" link?

- **"Client pages too"**: in this build, the client's pages move onto the shared parts (about 240 places in about 30 files). Admin pages keep theirs until each is redone. About 2 more days.
- **"Shared parts only"**: only the shared parts change now. A page's own pieces change when that page is redone.
- **"Square everything"**: one theme rule makes every corner in the app square at once, admin included. About half a day. Round dots and on and off switches go square too, and some pages may look odd until redone.

## Anthony's answer

"Client pages too, go" (17 December 2026).

## Built, 17 December 2026

All of it is on dev and none of it is committed. What's built:

- **Theme.** Three line strengths (`line-faint`, `line`, `line-control`) are theme colours, with light values worked out from the dark ones. The page has a plain ground, with no glow. The theme's own corner sizes weren't changed, as that would have squared admin pages too. Corners came out of the parts instead.
- **The frame.** The side menu marks the page you're on with a thin cream bar, and every section's side menu does the same. "Viewing as" sits over the company. The top bar is 64px with square buttons. The profile picture is square, with a person icon when there's none.
- **The kit.** `Button`, `PageHeader`, `DetailLayout`, `Figure`, `Select`, `TickSelect`, `DatesMenu`, `Notice`, the pop-up, the table, `Field`, `Checkbox` and `ChartCard` changed in place. 65 shared part files lost their round corners. A chart has no box, with a broken line between two charts.
- **New parts.** `SectionBar`, `DayBars`, `LoadingBlock` and `ControlFace`, each with tests.
- **The Dashboard.** Numbered parts, four figures with a bar a day, and no "Google" after a Google update's name.
- **Client pages.** Their own round corners are gone (125 lines in 66 files). 74 loading blocks typed by hand use `LoadingBlock`, and filled boxes became thin lines. Usage's "See credit packs" link uses the shared button.

Not done:

- **The light look** has values but hasn't been shown to Anthony.
- **3,200 wide.** The page was checked in Chrome at the screen's own width, about 1,120. Chrome couldn't be made wider here.
- **The eye wasn't pressed.** The Dashboard's eye reads the same figures as before, so a press would test nothing new.
- **Admin pages** keep their own boxes and corners until each is redone.
