# Taking Google results out of Visibility (30 November 2026)

Anthony, 30 November 2026, culling Visibility's pages: "Do we really need this section, what its purpose, what value
does it bring, and whats not a duplicate of what we have already". Told what each of its six pages does and what else
shows the same, and what Your searches does, he said "Delete the whole section. We don't need it".

**Status:** built on dev on 30 November 2026, not committed.

## Why

What each page showed on ronins.co.uk, and what already shows it:

- **Your searches.** The 4 searches chosen for the website, each with its position, change, best and last check, and
  a chart of the best five. A search's own page (open one from Keywords or Fan-out queries) shows its position over
  time, the tracked websites on it and Google's whole results page.
- **Tracked fan-out queries.** The fan-out queries ticked to check on Google. Each ticked one was also on Your
  searches, and Generative Search's Fan-out queries shows where you rank for each and is where they are ticked.
  ronins.co.uk had none ticked.
- **Wins and losses.** The same rows as Organic search › New and lost (42 up, 38 down), which adds the monthly
  searches, a 12-month chart and each check. It read every keyword, not the chosen searches.
- **Who ranks above you.** The top of each chosen search's results page, which the search's own page shows whole. 3 of
  the 4 searches were outside the top 100 and no competitor was above on any. Competitors › Organic competitors says
  who competes across all 784 keywords.
- **Search features.** Each chosen search's features, which its own page lists. AI Overviews have their pages in
  Generative Search and the map pack has Local › Map rankings.
- **Questions people ask.** Google's "People also ask" questions and related searches on the chosen searches, which
  each search's own page lists. Most of the 28 rows were rivals' names or off topic.

## What was built

- **The menu.** The Google results group and its six pages are off Visibility's menu: Organic search is followed by
  Local. Their menu counts (searches, ticked fan-out queries, ▲▼ moves) are gone from the menu (`SiteMenu.tsx`,
  `sitePages.ts`).
- **Old addresses forward,** the address kept whole: Your searches and Questions people ask to Keywords, Tracked
  fan-out queries to Generative Search's Fan-out queries, Wins and losses to New and lost, Who ranks above you to
  Organic competitors, Search features to the website's Overview. One shared part does it (`SiteForward.tsx`).
  Checked in Chrome on ronins.co.uk, the dates kept.
- **A feature's searches stays.** The Overview's "In Google's AI Overviews" figure opens it (`google/features/feature`);
  it now says "Back to Overview" and lights Overview in the menu. Checked in Chrome.
- **The eye.** The six screens' entries, own rules, briefs and box words are gone (`screenEntries/visibility.ts`,
  `own/visibilityMarket.ts`, `sees/google.ts`, `eyeData/visibility.ts`, `codeFirstBriefCeilings.json`). New and lost
  keeps the box words it borrows from Wins and losses (`sites.seen.googleMoves`, `movesSees`), and a feature's
  searches keeps its own (`featureRecordSees`).
- **Ask Hakken and the chat apps.** The four screens Ask Hakken could read (`googleAbove`, `googleFeatures`,
  `googleMoves`, `googleSearches`) and the six chat-app screens are gone (`visibilityAskScreens.ts`,
  `assistantVisibilityReads.ts`, `toolConnectorDefinitions.ts`, `chatAppEyes/visibility.ts`).
- **The reads.** `listAbove`, `listFeatures` and `listQuestions` are gone (`siteGoogleSerp.ts` keeps only `bare` and
  `isHost`), and so is `listTrackedFanOut` (`siteAngles.ts`), with their tests.
- **The setup note.** "No searches tracked yet" (`needs` in `sitePages.ts`, the block in the website's layout and
  `sites.setup.trackedSearches`) is gone: these were the last pages that needed it. Generative Search keeps its own.
- **Parts.** `searchStanding.ts` and `FigureWithMove.tsx`, used only by these pages, are gone.
- **Words.** Each page's words and menu names, in English and Italian, and their entries on the frozen word, reading
  age and screen kit lists. Tracked fan-out queries' saved look is gone, its board listed as dropped, and its table is
  off the frozen table list (51 now).

## What stays

- **The chosen searches and their monthly Google checks.** A search's own page shows each one's results page,
  Local › Map rankings checks the map for them (`localPlanning.ts`), and ticking a fan-out query still adds one.
  Whether to stop checking them is a separate decision.
- **`listSearches` and `searchPositions`.** A search's own page reads `searchPositions`. Nothing on screen reads
  `listSearches` now, but the tests of each company's private lists and of each search's standing read through it,
  and Side by side shares its standings (`searchStandings`).
- **The website header's counts** (`trackedSearches`, `trackedFanOut`, `searchesPaused`, `rankedUp`, `rankedDown` in
  `sites.ts`) are still sent; nothing on screen reads them. They can go in a clean-up.

## Checked

- Type check, lint on the changed files, every guard (`check:guards`), `git diff --check`.
- Every test that imports a changed file (519 files, 5,223 tests), the drift tests and the edited backend tests (137
  files), and the backend tests that read the repo (42 files). All pass.

## Not done

- The full check, coverage, the smoke tests and the build.
