# Insights → Pages → a page: part 07, tracked websites above you, and a keyword's page (18 December 2026)

Anthony, 18 December 2026, on Insights → Pages → /ai-agency/: "we need a new section 7 and search console goes to
section 8 - this new section is the data for SEO which brings in the tracked websites for the page to see where they
rank". He chose "1) whats ahead of us 2) Insights against insights 3) latest check only", then "Draw it", then
"build part 07 and the keyword page".

- Canvas: https://claude.ai/artifact/Fu73ucGGZ5cx9PjNuoYrEU (boards Today, Page, Keyword). Its files are kept in
  `docs/plans/assets/insights-page-tracked-ranks/`.
- The chart part, `RankRows`, is shared in the kit ("can we build this new component as a standard shared component
  please that we can reuse"): `src/ui/components/screens/RankRows.tsx`, `docs/design-system/components/RankRows`.

## What's built (on dev, not committed)

- **Part 07, Visibility**, on a page's own page, between AI answers and Search Console, which is now 08. A numbered
  bar "Tracked websites above you", four boxes (Outranked on, Ahead of you, Best position, Places behind), each with
  its (i), then a `RankRows` row for each keyword where a tracked website is above the page, the page in orange and
  the websites above it. Each row and the Best position box open the keyword's page. No Compare with: Visibility
  checks once a month, so the part shows each website's newest check whatever the dates. A page with none says so.
  The part isn't drawn for a company without Visibility.
- **A keyword's page**, `/app/insights/<siteId>/pages/keyword?keyword=…&key=…`. The back row names the page it came
  from by its address. Boxes Your position, Top position, Ahead of you, Volume. 01 "Where each website ranks", one
  `RankRows` row with every tracked website on Google for it. 02 "The page Google showed for each", a lean table:
  Page, Position, Ahead by, Checked. Your page opens its Insights page, keeping the way back to the list the keyword
  was reached from. A tracked website's page is a blue link to its live page, opened in a new tab (Anthony, 18
  December 2026, question 2: "Open their page").
- **The hover says the day each website was checked.** Websites are checked on their own days (chilliapple.co.uk's
  row for "app building company" is from 5 October), so `RankRows` takes a `day` for each dot.
- **Each tracked website keeps one colour on the screen.** There are five rival colours and Ronins tracks seven, so
  only the websites a screen draws take a colour, in Visibility's order. With more than five drawn, colours repeat.
- **Best first.** Both reads sort the tracked websites by position (`bestFirst` in `insightsPageRanks.ts`).
  Visibility's keyword screen lists them in its own order (owned first, then by name), so the top website is worked
  out, never taken as the first in that list. Visibility's own screen is unchanged.
- **States.** Part 07 keeps its numbered bar while it loads and when its read fails, so Search Console stays 08. A
  failed read says so in part 07 alone, and the rest of the page stays (`useQueryOrFailed`, a new shared hook: Convex's
  `useQuery` throws, which took the whole page to its error screen). A website Visibility hasn't checked yet says
  "Not checked yet". The keyword page says when its address has no keyword, and when its read failed.
- **The chart reaches the lowest dot**, from 30 to 100 (`deepestOf` in `RankRows`), so a page at 32 sits at 32, never
  on the 30 tick.
- **The eye.** The page's eye is handed part 07's box figures (`aheadFigures`, shared with the boxes in
  `pageRanksFigures.ts`) and each website's check day, and finds the share of the page's keywords a tracked website
  is above it on: "Keywords where a tracked website is above this page: 17 of the keywords this page ranks for,
  85%." The keyword page's eye, `insights.pageKeyword`, is handed Visibility's keyword screen's own shape and runs
  its rules (`visibility.keywordRecord`), so the two screens say the same about a keyword: on "app designer uk", your
  16 against chilliapple.co.uk's 1, against a typical tracked website's 11, 3 of 7 above you and 3 with no place known.
  No press has been made: one waits on Anthony's yes.

## Where each figure comes from

Insights reads what Visibility's own screens read. Nothing new is kept.

- A page's keywords: the website's keyword copy, ranking now, whose page is this page (`readKeywordCopy`,
  `keywordStanding`), as Visibility → a page's keywords lists them (`listKeywords` with `path`).
- Each tracked website's standing on a keyword: its own `siteKeywordRanks` row, or, off its list, where Google's page
  kept for a tracked keyword put it. `trackedStandings` and `rivalRanksOf` were taken out of `readKeywordRecord` for
  this, so Visibility's keyword screen and Insights read one code.
- The keyword page reads `readKeywordRecord` itself, the same read as Visibility → a keyword.

Checked on dev, 18 December 2026, ronins.co.uk: /mobile-app-developers/ ranks for 20 keywords, a tracked website is
above it on 17, and "app designer uk" gave the same positions, pages and volume (590) as Visibility's `keywordRecord`.
/ai-agency/ ranks for 21 and no tracked website is above it on any.

## Every limit

| Limit | Value | Where | What it does |
|---|---|---|---|
| `RANK_LOOKUPS_MOST` | 2,000 | `convex/insightsPageRanks.ts` | The most lookups part 07 makes in one read. A keyword costs one for each tracked website and four more (`LOOKUPS_A_KEYWORD`). With Ronins' 7 tracked websites that's 181 keywords, the most searched first; its busiest page ranks for 75. The part says when keywords were left out |
| `LOOKUPS_A_KEYWORD` | 4 | `convex/insightsPageRanks.ts` | The lookups a keyword costs beside one for each tracked website: whether it's tracked, its first check, its figures and Google's page |
| `MOST_OUTRANKED_KEYWORDS` | 15 | `src/app/(dashboard)/app/insights/_components/pages/pageEye.ts` | Part 07's keywords handed to the eye, the most searched first. Its boxes' figures count every one |
| `RANK_TRACK_LEAST` | 30 | `src/ui/components/screens/RankRows.tsx` | The least a rank chart reaches, page three of Google. Past it, the chart reaches to its lowest dot |
| `RANK_TRACK_MOST` | 100 | `src/ui/components/screens/RankRows.tsx` | The most a rank chart reaches, as deep as Visibility checks. A dot past it sits at the end, and its hover says its real position |
| `competitorsPerSite` | 10 to 100 | `convex/fanOutLimits.ts` (already the app's) | The tracked websites a website may have, which sets how many dots a row can draw |

## Still to do

- One real press of each eye, on Anthony's yes, with its cost said first. Done 18 December 2026 ("Yes, press both"):
  /web-design-london/'s eye ($0.057, 29 seconds) says tracked websites rank above the page on 69.3% of its keywords
  (52 of 75) and links to part 07. "web design agency london"'s eye ($0.038, 22 seconds) says ronins.co.uk is 55th and
  plugandplaydesign.co.uk 2nd, one tracked website above and six not on Google. Every step links inside Insights.
- **Anthony's question 2: a tracked website's page.** Answered 18 December 2026: "Open their page". It opens the live
  page in a new tab (`theirUrl`, `ExternalUrlCell`), the one link on an Insights page that leaves Hakken, by his choice.

## Latest checks only, and the websites below (18 December 2026)

- **Latest checks only** (Anthony: "this should be latest checks only"). A tracked website's row from before its own
  latest keyword check isn't counted: it wasn't seen at that check, so it has no place now, said as of that check
  (`trackedStandings`, `keywordCheckDay`, `rivalCheckDays`). This is the shared read, so Visibility → a keyword shows
  the same. chilliapple.co.uk at 1 for "app building company" from 5 October is gone: its check of 27 November
  didn't find it. Each website's check day is read once a screen, from its keyword list's header.
- **The tracked websites below the page are drawn too** (Anthony: "can we add the below us too"), as dots to the
  right of yours on each row, each with its hover, and handed to the eye. The boxes still count only those above.
- **Every keyword gets a row** where any tracked website shows on Google (Anthony: "all keywords"), so the part is now
  "Tracked websites on Google". /ai-agency/ had none and now has 3: tracked websites show for 3 of its 21 keywords.
- **A tracked website Visibility hasn't checked yet is named, never counted as off Google** (Anthony: "Fix it"). Both
  reads say for each tracked website whether Visibility has checked it (`websitesOf`, from `rivalCheckDays`). Under part
  07's chart and the keyword page's, `NotCheckedYet` says "Visibility hasn't checked kyan.com on Google yet, so it has no positions to show",
  and the eye gets the list as `notCheckedYet`. All seven of Ronins' tracked websites are checked, so no note
  shows there today.
- **The canvas** (https://claude.ai/artifact/Fu73ucGGZ5cx9PjNuoYrEU) redraws boards 2 and 3 as built: the new name and
  words, a row for every keyword with dots above and below, each dot's day, and the keyword page's Checked column. The
  tracked websites' pages are drawn as blue links, as the app now shows them.

## Audited

18 December 2026, a fresh audit against `docs/developer/page-checklist.md`. Fixed the same day: part 07's eye
words, the keyword page's eye (Visibility's rules), a failed read, the bar while loading, "Not checked yet", a
keyword missing from the address, your page's way back, the chart's depth, the busiest page's count in a comment,
the eye's copy of the box figures, and the order of the tracked websites. Still open: the two questions above.

## New boxes, 18 December 2026

Anthony asked why Best position said 46 on /ai-consultancy/ ("i think it should be 3") and what Places behind showed
("i dont understand the metric"). Both counted only keywords with a tracked website above the page: there was one, ai
consultant, at 46 with chilliapple at 45. He chose new boxes ("Change the boxes"):

- **Keywords**: part 07's rows, every keyword of the page where a tracked website is on Google too.
- **Outranked on**: those where a tracked website is above the page.
- **You lead on**: those where no tracked website is above the page (one level with it counts as below).
- **Best position**: the page's best position on any of them, opening that keyword's page.

Places behind and Ahead of you are gone. The first three boxes open part 07 with its new Show menu set to their
keywords (`?ranks=all|outranked|lead`), and a box at 0 opens nothing. On /ai-consultancy/ they read 4, 1, 3 and 6.
The eye is handed the same four figures (`trackedOf`).

The same day, two lines from before part 07 were reworded after fresh reads: the AI answers table's lead ("Each row is
the newest answer from one assistant that cited this page in November…") and Clarity's scroll chart ("This page against
your whole website, November.").

## Volume beside each keyword, 18 December 2026

Anthony: "do we have search volume available for these keywords", then "Add volume". Visibility already keeps each
keyword's searches a month, and part 07 already read it to put the most searched keywords first. On /web-design-london/
all 64 keywords have one. Part 07's table now shows it in a Volume column between the keyword and the dots
(`RankRows`' new `figure` column), with the whole name on hover, and "–" where Visibility has none. The table is the
keyword, Volume and the dots, inside the lean-table rule. Nothing new is read or kept. The canvas's Page board draws it.
