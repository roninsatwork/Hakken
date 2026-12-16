# Dimmed while loading, on every screen: plan (16 December 2026)

Anthony, 16 December 2026, after Insights → Pages → one page's fade was explained to him: "ok can we make a repo plan
to apply this to ecery page page on teh user front end".

Status: **plan only, waiting for his go.** Nothing in this plan is built yet. One screen has the fade today (below).

## What it does

Say Anthony is on Search Console → Keywords for ronins.co.uk, on Last month. He picks Last 3 months from the Dates
menu. Today the figure boxes turn into grey blocks and the table shows its loading row. Then the new figures come in.

With this plan, Last month's figures stay on screen while the new ones load. After a moment they fade. The words above
them still say Last month, so nothing old looks current. When the new figures come, they show at full strength, under
words that say Last 3 months.

## Where it is today

One screen has it: Insights → Pages → one page, built on 15 December (commit `f36115e3`, on GitHub's `dev`). Anthony
asked for it there first: "I like this idea can we try it on this page please to see what it's like ahead of a
possible rollout".

- `Updating` (`src/app/(dashboard)/app/insights/_components/pages/Updating.tsx`) fades what it holds. It waits 150
  milliseconds first, so a quick answer never blinks.
- The page keeps its last answer while new dates load (the `kept` lines in `insights/[siteId]/pages/page/page.tsx`).
  It never keeps one page's figures for another page.
- The day-by-day chart does the same on its own (`PagesChart`, `dimWhileLoading`).
- A test holds it: "stays up while the dates change, keeping what Show has ticked" (`insights/pagesLook.test.tsx`).

## How every other screen loads today

Every section reads its figures with Convex's `useQuery`. When the dates change, the read has nothing to give until
the new answer comes. So each screen draws what it draws when it first opens:

- **Grey blocks that pulse** (`animate-pulse`), in 69 files of the user screens.
- **A table's loading row** (`DataTable`). Most tables get it from `useSitePager`, in 102 files.
- **An empty chart.** `DaysChart`, `BarsCard` and `ChartExplorer` draw nothing while their `waiting` is `undefined`.

Tables that fetch a page of rows at a time (`useSiteListPage`, 16 files) already keep the rows on screen while the next
page of the same list comes. They don't fade them, and a new search, sort or dates still shows the loading row.

So the work has the same shape on every screen. That's why most of it goes into shared parts first.

## The rules

1. **Only for the same thing.** The old figures stay when the dates, Compare with, a filter, a search, a sort or a
   page of a table changes. Switch to another website, page, keyword or record, and the screen loads as it does
   today. Switching Search Console → Keywords from ronins.co.uk to another website never shows Ronins' keywords
   under the other website's name.
2. **The words stay with their figures.** Titles, hints, figure boxes and the eye name the dates of the figures on
   screen until the new ones come. This stops a fault the page checklist names: boxes that named the new comparison
   over the old figures.
3. **One look everywhere.** Every screen fades through the same part, by the same amount, after the same wait (see
   "Every limit").
4. **What you picked stays picked.** Show ticks, a table's sort, its search and its rows per page stay as they were.
   The screen isn't cleared, so nothing goes back to how it opened.
5. **A failed read says so.** If the new figures fail to load, the old ones go. The screen says the figures didn't
   load, as it does today. Old figures never stay up as if they were the answer.
6. **First opening is unchanged.** With nothing on screen yet, the grey blocks show as they do now.
7. **Not by colour alone.** A faded part is marked busy for screen readers (`aria-busy`). The fade dims the part and
   leaves its colours alone, so it reads the same to colour-blind eyes.
8. **Faded parts still work.** A faded row can still be clicked. It opens on the dates now chosen, which the address
   carries.
9. **Rows kept between pages fade too.** Page 1's rows that stay while page 2 loads fade like everything else.

## How it's built

### Phase 1: the shared parts (1 day)

- **`Updating` moves into the screen kit** (`src/ui/components/screens/Updating.tsx`), and the Insights copy goes. Its
  wait, speed and strength become named constants.
- **A new hook keeps the last answer** (`src/hooks/useKeptWhileLoading.ts`). It takes the answer, what it's for (the
  website, page or keyword) and the choice it was asked with (the dates). It gives back the figures to show, whether
  they're old and the choice they were for.
- **Three copies become one.** The page screen's `kept` lines, `PagesChart` and `useSiteListPage` each keep a last
  answer their own way today. All three move onto the hook. Three copies is when AGENTS.md says to share it.
- **The kit's parts learn to fade.** `DataTable` keeps its last rows, faded, in place of the loading row. `ChartCard`,
  with the `DaysChart`, `BarsCard` and `ChartExplorer` built on it, keeps its last lines, faded. Each takes one
  `updating` flag.
- **Tests for each.** The hook keeps the same thing, drops another thing and drops on a failed read. Each kit part has
  a look test faded and not.

### Phase 2 onwards: section by section

Each section goes the same way:

1. List every screen whose figures change with a choice.
2. Move each of its reads onto the hook, and pass `updating` to its parts.
3. Make its words name the kept dates while the figures are old.
4. Add a look test like Insights' "stays up while the dates change".
5. Check it in Anthony's Chrome on real figures. Try every period in the Dates menu.

| Order | Section, as on the menu | Screens | What reloads them | Days |
|---|---|---|---|---|
| 2 | Search Console | 24 | Dates, Compare with, country and search type | 1.5 |
| 3 | Google Analytics | 22 | Dates, Compare with and filters | 1.5 |
| 4 | Visibility | 79 | Dates and other choices on some screens | 2 |
| 5 | Generative Search | 26 | Dates | 1 |
| 6 | Insights, the rest | 29 | Dates on Pages and Cannibalisation | 0.5 |
| 7 | Dashboard | 1 | Dates | 0.5 |
| 8 | Bing Webmaster and Microsoft Clarity | 9 and 7 | Dates | 1 |
| 9 | Keyword research, Usage, Governance and Settings | 14, 6, 4 and 25 | A few lists and charts with a choice | 0.5 |

"Screens" counts every screen in the section. Many don't change with a choice, like a connection screen or a form,
and those stay as they are. Each phase's first step lists the ones that do.

Tables that fetch a page of rows at a time all share one pager (`useSiteListPage`). Once it moves onto the hook in
phase 1, every one of them fades its rows between pages (rule 9), wherever it is. That takes in the Reading room's
lists, Tasks and Profile too.

Some screens are left out, as no choice reloads their figures. They are Assistant, Calls, Reception, Hakken tasks and
Agentic testing. The Admin screens aren't the user front end, so they aren't in this plan.

### Last phase: keep it from drifting (1 day)

- **A guard test** (`src/dim-while-loading-drift.test.ts`) fails a user screen that reads figures by dates without the
  hook. The screens not done yet are frozen in `scripts/dim-while-loading-allowlist.json`, which may shrink, never
  grow. It's empty when the plan ends.
- **The written rules.** A "While new figures load" part in `docs/developer/screen-kit.md`. A line in
  `docs/developer/page-checklist.md`, under "Check every choice the page offers": change the dates, and the figures
  stay, fade and keep their own dates' words. Switch website, and the old ones never stay.
- **The data audit sheets** (`docs/developer/data-audit/`) get a row in each section for changing the dates.
- **The full check.** Every step the push runs (`.husky/pre-push`) and `npm run build`.

About 10 days of work in all.

## Every limit

| Limit | Value | Example |
|---|---|---|
| Wait before fading | 150 milliseconds | Last month comes back in a tenth of a second, so nothing fades. |
| How long the fade takes | 200 milliseconds | The boxes dim over a fifth of a second, then hold. |
| How faded | 40% strength | As Insights → Pages → one page today. |
| Answers kept | The last one, for each part, while you stay on the screen | Leave the screen and nothing is kept. |

## What it costs

Nothing is bought. No Google asks are made and no AI runs. Every check reads figures Hakken already holds.

Keyword research's results pages buy when they open. They're checked by tests and by reading the code, never opened
to look.

## Risks

- **Words are most of the work.** A title that names its dates has to use the kept dates while the figures are old.
  Each section's words are checked for this, screen by screen.
- **Parts come back at different times.** A screen with five reads fades and comes back in five pieces. The page
  screen works this way today.
- **Custom dates in Search Console ask Google live.** The fade there can last a few seconds. If the ask fails, rule 5
  applies.
- **A kit change reaches every screen.** Each kit part gets its own tests, and a screen only fades once it passes the
  flag.

## Question for Anthony

**Which order?** Say Search Console goes first. Under "one first", Search Console is built, and you try it on
ronins.co.uk before the other sections start. Under "all at once", every section is built in one go and you see them
together at the end. Nothing is bought either way.

Reply "one first" or "all at once".

## Progress

Overall: 5% (one screen done, plan written). Current slice: the plan, done.
