# Generative Search, starting with Mentions

**Asked for:** 24 November 2026, by Anthony. **Approved to build:** 24 November 2026 ("this is good lets build this please").
**Drawing:** the canvas "Mentions, redrawn", https://claude.ai/artifact/D2d7EdDG95hUkoH4hrq3Hi. The approved boards are saved in
`docs/plans/assets/generative-search-mentions/` (`GenerativeSearch.dc.html`, `Mentions.dc.html`, pictures at 1,600 wide, and
`board.tsx.txt`, the source that drew them from the app's own parts).

## What he asked for, in his words

- Mentions was hard to read: "i really want to be able to see quickly exactly where we are mentioned and where our
  competitors are mentioned", and "i dont like the same question repeated in the table multiple times".
- "the mentions over time chart has gone and we need that to match the time period drop down at the top of the page".
- "i prefer drop down for the options in a multi select format", and "a tick box as the first column which changes the over
  time chart to those selected".
- On the chart, "a drop down to multi select the competitors and also another one to select the LLM provider".
- "this is not our standard table footer … i want it standard like the others", applied to every table (his pick).
- The You column as "a single digit we dont need the of 4"; the Named column off as "same info twice"; the Rivals column
  "should not be fixed it grow", with room for up to 9.
- "we need to make a new main nav item Generative Search … on this new section will be this as one of the secondary nav
  items", "we are going to work on the other pages after this one", and "we also need to wire this into ask hakken too".
- Choices made on 24 November: only Mentions moves now; it comes off Visibility's menu; the footer change applies to every
  table.

## What gets built

### G1. The section

- `MENU_FEATURES.generativeSearch` in `convex/utils/coreModules.ts`, straight after `visibility`, so it is a Features switch
  like the others (System Settings → Features and a company's Features tab). On unless switched off. No schema change.
- Main menu: "Generative Search" after Visibility, icon `Sparkles`, `/app/generative-search`.
- Top bar: the section's name and icon by path.
- `/app/generative-search`: the company's own websites, as Search Console's list. Columns: Website, Questions, Named you,
  Only rivals. A row opens the website's Mentions.
- `/app/generative-search/[siteId]`: the standard website header (back to Generative Search, the website switch over own
  websites, last checked, the Dates menu), the section's own `SectionMenu` (group "AI answers", one page, Mentions), and
  the page. `/app/generative-search/[siteId]` opens Mentions.
- Server functions gated on the new key.

### G2. Mentions, as drawn

- Chart "How often AI assistants name you and your rivals", following the Dates menu and its step. A solid line for you
  and for each rival ticked in the "Rivals" menu (opens on the three named most), each in its own colour, and an
  "Assistants" menu choosing whose answers count. With questions ticked in the table, only those count. No dots on the
  lines, and no dashed lines, which mean an earlier period on Search Console (Anthony, 24 November 2026: "2, no dots",
  then "same as search console dots are date comparisons"). The key names each line short: "You", then each rival's
  business name ("i dont like too long axis labels").
- Table "Who the assistants named for each question": tick box, Question (all the spare width, one line, whole on hover),
  You (0 to 4), Rivals (their icons, growing with them). Search, and a "Show" tick menu of Only rivals, No one you watch,
  You and rivals, Only you. Opens with "Only rivals" first. A question opens its answers in Visibility's Full answers.
- From each assistant's newest answer for the table, as today.

### G3. The data, from saved answers only

- The table reads the list's rows (`siteListQuestions`, through `convex/holdLists.ts`) and the rivals (`myRivals`).
- The chart with nothing ticked reads the list's day rows (`siteListAiDays`, as `overlayListAi` does) for you and every
  rival, by assistant. Every rival gets a line here, not the five `readSiteSeries` keeps.
- The chart with questions ticked reads those questions' saved answers (`aiAnswers.by_question`, filtered with
  `answersSeenBy` and the group's names, as every other count is). Ticks are limited to 10 questions, so the read stays
  small however long the list.

### G4. Shared parts

- `SiteMarks`: a row of website icons, each naming its website on hover. New part, named to Anthony on the canvas.
- `TickSelect` gains a way to open its panel from its right edge, for a menu at the right end of a row.
- The shared table footer (`NumberedPaginationFooter`, `Table.tsx`) always shows the page numbers and the rows menu, on
  every table. This changes the rule of 25 September 2026.

### G5. Moving Mentions out of Visibility

- Mentions comes off Visibility's site menu. `/app/sites/[siteId]/ai/mentions` forwards to the new address, keeping the
  dates. Links into it (the Overview panel, Share of voice rows, Ask Hakken's links, Hakken tasks, watches) point at the
  new address.

### G6. Ask Hakken

- The eye on the Mentions page, reading the page's own figures (the questions, you and each rival, the chart's lines).
- Ask Hakken's reads, the chat apps' Mentions screen and credits know the page under Generative Search.

## Limits, said

- Up to 10 questions can be ticked at once for the chart.
- The table counts each assistant's newest answer. The chart counts answers on each check in the dates chosen.
- A website's list is capped at 1,000 questions (`MAX_LIST`), as today.

## Checks

- Look test for both screens against the saved boards' outlines.
- Backend tests for the three reads, tenancy (another company's website answers as missing), and the module gate.
- The full gate in AGENTS.md, a fresh read of every new line, and both screens checked in Chrome on
  `http://hakken.localhost:3000`.

## Built

Built on 24 November 2026 on `dev`, not committed or pushed.

- **G1.** `MENU_FEATURES.generativeSearch`, a Features row (System Settings and a company's Features tab), the main menu
  item, the top bar, `app/generative-search/` (`layout.tsx` behind the switch, `page.tsx` the list, `[siteId]/layout.tsx`
  the website header and the section's menu, `[siteId]/page.tsx` forwarding to Mentions).
- **G2 and G3.** `convex/generativeSearch.ts`: `listGenerativeSites`, `generativeMentions` and
  `generativeMentionsSeries`, tested in `convex/generativeSearch.test.ts` (figures, ticked questions, weeks and months,
  another company's website, the 10-question limit, the switch). The page is
  `app/generative-search/[siteId]/mentions/page.tsx`. Checked against dev for morehandles.co.uk: 10 questions, 14 answers
  naming it, 1 question naming only rivals, a line for every rival (tradefit.uk and hiatt-hardware.com included).
- **G4.** `SiteMarks` in `sites/_components/SiteMark.tsx`, `TickSelect`'s `align="end"`, and the shared footer showing
  page numbers and the rows menu on every table (`Table.tsx`).
- **G5.** Mentions is off Visibility's menu (`sitePages.ts`); `sites/[siteId]/ai/mentions` forwards to
  `generativeMentionsPath` (`convex/utils/generativeSearchPaths.ts`), which Ask Hakken's link, the task alert, the
  Watcher's notice, Hakken tasks and Share of voice's rows now use. The eye's own "see Mentions" step and the Visibility
  Overview's assistant links still use the old address and are forwarded.
- **G6.** The eye: `generativeSearch` is a section of its own (`screens.ts`, `screenEntries/generativeSearch.ts`),
  writes code first, is dated, and reads Visibility's Mentions rules and figures (`visibilityMarket.ts`, tested in
  `visibilityPeriods.test.ts`). Credits and Usage count its presses under Generative Search (`creditKinds.ts`,
  `creditSchema.ts`, `usageNames.ts`). Ask Hakken's Mentions read adds each question's rivals by name
  (`assistantVisibilityReads.ts`).
- **Look test.** `app/generative-search/generativeSearchLook.test.tsx`, with the outlines in
  `docs/plans/assets/generative-search-mentions/look/`.
- **Words.** `generativeSearch.*`, `sidebar.generativeSearch`, `admin.features.descriptions.generativeSearch` and
  `usage.sections.generativeSearch`, in English and Italian, all signed off by fresh readers.

- **A rival's hover** is its business name alone, the main one the company saved for it, else its address (Anthony,
  24 November 2026: "the hover state needs to be a competitor name").
- **Checked.** `npm run check` passed whole after the footer's saved outlines were updated (1,213 test files; every
  outline change is the one footer line). Both screens checked in Anthony's Chrome on `hakken.localhost:3000`: the list,
  Mentions with real figures, a ticked question redrawing the chart, the rival hover, and the old address forwarding with
  its dates.

Not done: no press of the eye on the new page was made, as each press costs credits. The chat apps' Mentions screen
still lives under Visibility's name. Coverage, the smoke tests and the build (AGENTS.md's push gate) are still to run
before any push.
