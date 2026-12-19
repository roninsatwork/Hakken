# The new look on every admin page: the work, and how it's checked

Written 17 December 2026. Anthony said "Yes, go" the same day, and the build has started.

## What Anthony asked

- "the next task is to apply the design system to the admin section all of it"
- "have a look and see if there are any components in there that needs to be added to the design system and update the design system and show me before we implement"
- Shown the 8 new parts on the Design System page the same day, he said "Yes, plan the build".

The look is Way 4, written down in `docs/design-system/`. The 8 parts he agreed are on the Design System page in Claude
(https://claude.ai/artifact/QU76Ccc3y4ZakS74nqR75F) and in `docs/design-system/components/`: `DetailLayout`,
`NoticeTones`, `ArrowLink`, `CompactList`, `SettingsCard`, `RowActions`, `CodeBlock` and `EmptyState`.

## Where it stands

Admin has 227 pages. Most of each page is built from the shared parts, which took the new look on 17 December 2026.
So every admin table, button, drop-down, header, tick box, notice and pop-up already has it.

What's left is what admin pages draw for themselves. 167 admin files still have a round corner, a filled box, a blur
or a glow. Most are corners typed in pixels, such as `rounded-[8px]` (241 times) and `rounded-[12px]` (135 times), so
changing the theme's corner sizes alone wouldn't reach them. Each file is changed by hand.

Overall, the admin pages' look is about 60% there. Their words haven't been started.

## What this plan doesn't do

- **It doesn't redraw any page.** Each page keeps its parts, its words, its figures and its order. Only the look
  changes, as on the client screens. A page's layout is a separate job, with a canvas and Anthony's yes.
- **The charts stay as they are**, as on the client screens. What's round them changes.
- **Wide tables stay wide.** The admin tables over the table rule are on its frozen list. Making them lean moves
  columns to other pages, which is a redraw.
- **The light look** waits, as it does for the client screens, until Anthony has seen it.

## It starts when the client work is in

The other session is still finishing the client screens, and both pieces of work change the same shared parts. This
starts once that work is checked and committed, so neither undoes the other.

## What done means

The same list as the client screens (`docs/plans/active/new-look-rollout-plan-2026-12-17.md`, What done means), on
every admin page:

1. Every corner is square.
2. No part has a box, card or fill behind it. Thin lines split the page. Only an open menu and a pop-up have a fill.
3. Every word is Inter. Only numbers are JetBrains Mono.
4. Every colour comes from the theme. None is typed into the page.
5. There's one cream button on the page at most.
6. There's no pill. A state is an icon and plain words.
7. A table's search and filters sit in a box of their own above it, with a gap.
8. Table headings are in small capitals and never wrap.
9. Every chart is full width and has a hover.
10. At 1,330 wide nothing wraps. At 3,200 wide no chart stretches, and the page fills the screen.
11. Every word on the page follows the design system's Words page (`docs/design-system/words.md`), at reading age
    12, and a fresh reader has read it. "Abort" becomes "Cancel".

A click still opens what it opened before, and no figure changes.

## The work

About 12½ days of building, then about 2 days of checking. That's about 14½ days in all, with admin's words rewritten (question 2). The 16 pop-ups with fields
stay pop-ups (Anthony's answer below).

### 1. Build the 8 parts (about a day and a half)

Each is built once, in `src/ui/components/screens/`, and every page that needs it uses that one part.

- `DetailLayout`: the quiet back row, the tabs between lines, and the square menu a tab opens.
- `Notice`: two more tones, problem and all well. No fill. The tone shows in the icon and a thin line on its left.
- `ArrowLink`: new. Words and a cream arrow, at the end of a `SectionBar`.
- `CompactList`: rows split by lines, each row one link ending in an arrow.
- `SettingRow`, `FieldLabel` and `FieldHint`: as drawn. `SaveAction` becomes the main cream button. `SaveError` and
  `SaveFeedback` become notices, with no typed colours.
- `RowActions`: square 28px buttons that gain a line when pointed at.
- `CodeBlock`: new. A thin line, the data in JetBrains Mono and a Copy button.
- `HakkenEmptyState`: no box or glow of its own.

### 2. The two dashboards (a day)

The Admin Dashboard (`/admin`) and a company's Dashboard (Companies → a company).

- The figure boxes, such as Projected monthly revenue, become the client Dashboard's `Figure`. Their numbers move to
  JetBrains Mono.
- Each chart loses its round box and sits under a `SectionBar`, full width. Activity and AI spend sit side by side
  today. Each goes full width, one under the other.
- "0 of 6 clients healthy" becomes a `Notice` in the warning tone. Worth doing becomes a `CompactList`.
- Manage plans becomes an `ArrowLink`.
- Back to Companies goes, as the back row above the title does the same.

### 3. Fields, drop-downs and tick boxes made by hand (a day and a half)

19 admin pages make their own drop-down, 19 their own field, 11 their own tick box and 5 their own switch. Each moves
onto the shared `Select`, `Field`, `Checkbox` and `Switch`, so it looks and works like every other. 12 pages draw
their own loading blocks; they move onto `LoadingBlock`.

### 4. Every admin section, page by page (about three and a half days)

The rest of the 167 files, a section at a time, in the order of the admin menu. Each round corner goes, each filled
box becomes a line, each glow and blur goes. Where three or more pages draw the same thing, it becomes a shared part
first, as the rules ask. Each page's words are rewritten to the Words page in the same pass, in `messages/en.json`
and `messages/it.json`.

| Section | Pages | Files with the old look |
|---|---|---|
| Companies | 82 | 27 |
| Artificial Intelligence | 40 | 23 |
| Agents | 21 | 29 |
| Settings | 27 | 12 |
| Content | 24 | 8 |
| Workflows | 7 | 9, and the 9 files of its flow editor |
| Governance | 6 | 7 |
| Websites, Users, Super admins and the rest | 19 | 14 |
| Parts the admin pages share (`_components`, `_features`) | | 36 |

The flow editor (`src/ui/components/workflows/`) has kept its own look until now. Anthony said "all of it", so it's in.
Its boxes on the canvas are its own marks, like a chart's, and become square with thin lines.

### 5. A check that stops it coming back (two hours)

`src/new-look-drift.test.ts` grows to cover the admin pages and the flow editor. It also catches a solid card fill
(`bg-card`), which it misses today. Anything left on the day goes on the frozen list, which may shrink, never grow.

## How it's checked

### A. The automatic checks

- The new-look test, every screen's tests and the saved outline of every approved screen. An outline that changes is
  read line by line.
- `npm run check:guards`, the type check and lint on every changed file.

### B. Every admin page, in Anthony's Chrome

All 227 pages at `http://hakken.localhost:3000/admin`, opened from the admin menu, on Ronins Agency and another
company. Each is read at 1,330 wide in the dark look, for each check under What done means. The pages a change
touched are looked at by eye too, with one click on a row and one on each tab. At 3,200 wide, Anthony checks them
himself, as he does for the client screens.

### C. A fresh helper checks it again

A helper that didn't do the work gets What done means, the page list and the address. It lists each fault it finds.
I fix them, and if I keep one, I tell Anthony which and why.

### D. The results

`docs/design-system/checks/2026-12-<day>-admin-screens.md`: every section, what was checked, each fault and whether
it was fixed. `docs/design-system/which-version-where.md` gets a row for each new part.

## The questions for Anthony

### 1. Pop-ups with fields

**Answered 17 December 2026: "Restyle".** They stay pop-ups and take the new look. No extra time.

**16 admin pop-ups have fields in them.** Super admins → Add a super admin is one: a pop-up with a name and an email
field. The rule says a pop-up only asks yes or no, and anything with fields is its own page. Today those 16 are still
pop-ups.

- **"Restyle"**: they stay pop-ups and get the new look, square with the new fields. No extra time.
- **"Pages"**: each becomes its own page, opened from its list, as Admin → Content's editors are. About 4 days more.

The 16 are in `SuperAdminDialogs.tsx`, `WorkflowDialogs.tsx`, `SkillCatalogDialogs.tsx`, `AgentEvalDialogs.tsx`,
`ToolServerDialogs.tsx`, `CompanyWebsiteDialogs.tsx`, `AddWebsiteDialog.tsx`, `UserDirectoryDialogs.tsx`,
`EditEvalScreen.tsx` and on the pages for an agent's memory, users, a company's users, a company's skills, and a chat's
memory and evals.

### 2. Admin's words

**Answered 17 December 2026: "words too".** Each section's words are rewritten to the Words page as it takes the new look,
at reading age 12, with a fresh reader. The word checks (`check:words`, `check:reading`) grow to cover admin, with
any line left on the day frozen, to shrink only. About 4 days more.

Anthony, 17 December 2026: "i think we need add language and reading age into the design system too. Its as much
about wording style too". That's now the design system's Words page. Many of admin's own words are in the old style
today, and the word checks leave admin out. A company's page says "Manage workspace settings." Users and
Workflows have a button called "Abort", and a field called "Neural Frame (Avatar URL)".

- **"Look only"**: this plan changes the look. Admin's words wait for their own piece of work. No extra time.
- **"Words too"**: every admin line is rewritten to the Words page as each section is done, at reading age 12, with a
  fresh reader. The word checks grow to cover admin. About 4 days more.

## Change log

- 17 December 2026: written, after Anthony's "Yes, plan the build".
- 17 December 2026: the Words page added to the design system, after Anthony's note on wording. Question 2 added.
- 17 December 2026: Anthony answered question 1, "Restyle". The pop-ups with fields stay pop-ups.
- 17 December 2026: Anthony answered question 2, "words too". About 14½ days in all.
- 17 December 2026: Anthony said "Yes, go". Step 1 (the 8 parts) and step 2 (the two dashboards) built the same day.
- 17 December 2026: steps 3 and 4 built for every admin section, by five helpers working on separate folders, then read again by the lead. About 1,700 old-look marks came off (round corners, fills, blur and the old buttons). Every row of buttons that picked a view or a choice on a form became a drop-down, as AGENTS.md asks. Save is a quiet outlined button where Send is the page's cream one. About 1,500 lines of words were rewritten in English and Italian at a reading age of 12, and three fresh readers read them.
- 17 December 2026: step 5 built. `src/new-look-drift.test.ts` reads the admin pages and the flow editor. Three admin files are frozen on `scripts/new-look-allowlist.json`: the chat widget preview, which copies the widget as a client's website shows it; the wiki map's round dots; and the dim behind the wiki quick switcher. `check:reading` and `check:words` read the admin lines too, and none needed freezing. The theme ratchet fell from 515 hard-coded colours to 68. The screen-kit, layering, reading-age and word-style lists lost 125 entries that were no longer needed.
- 17 December 2026: the audit's fixes, in progress, uncommitted. Filters that narrow a list are tick lists, read on the server where the list is paged (Agents, Policies, Model catalogue, Directory's roles, Wiki diary, an agent's runs, Credit prices, Billing, Audit trail). The Audit trail and the date pickers use the Dates menu. `check:screen-kit` now counts each one-choice filter once and freezes the client pages it newly found. The Running costs chart labels its days evenly from the newest (`evenTicks`), so no day is missed between two shown, and its axis reads in whole dollars. Headings and back links use `PageHeader`, `DetailHeader` and `BackRow`. Chart keys under charts with a hover came off on the two dashboards, AI costs and an agent's activity, and admin's chart bars are square. Governance's dashboard is figures and numbered parts, with no boxes.
- 17 December 2026: a row opens its page or carries buttons, never both (docs/design-system/components/RowActions). Fourteen admin lists now open the record from the row, and Delete is on the record's own page: Content's Topics, Google updates, Knowledge and Who to follow (`ContentRecordDelete`), Scripts, Classification types, Agents, Companies, Workflows (`WorkflowDeleteButton`), the wiki's pages (`WikiPageDelete`), Schedules with Run now (`ScheduleRecordActions`), the platform's, a company's and an agent's AI rules (`RuleDeleteAction`, the row saying On or Off), Skills (Delete in its pop-up) and a website's Classifications. Pinning a Knowledge article to lead News is on the article's page only. The words the rows' buttons used were taken out of English and Italian. Left for Anthony's word: the Websites list, where he asked to see Delete on the row; a company's Websites; the Super admins and a company's Users lists, whose edit pop-ups differ; and a website's AI searches, which edit in the row.
