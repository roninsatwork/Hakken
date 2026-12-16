# Visibility → Keyword research: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit f36115e3 plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

## Where the figures come from

**The source.** Every figure here is bought live from the SEO data supplier when someone presses Look up or opens a
page that needs it. Nothing comes from a nightly run and nothing is filled on connecting. The Keyword research agent
does the buying (Admin → Agents, system key `KEYWORD_RESEARCH`, `keywordResearchData.ts:researchAgent`). A press
writes jobs to `researchJobs` and starts one run of `keywordResearchRun.ts`. The screens never name the supplier.

**What a look-up buys**, for each keyword and country (`keywordResearchRun.ts:buyOverviews`, `:buyResults`):

- The keyword's overview (`research_keyword_overview`, `keywordResearchCalls.ts:overviewTask`): volume, CPC,
  competition, KD, intent, 12 months, the kinds of result on Google's page, results count and the top ten's linking
  websites and domain strength.
- Its search history (`research_search_history`, `:historyTask`): 24 months, kept in place of the overview's months
  when it holds more.
- Google's top 100 (`research_google_results`, `:serpTask`, depth 100, real addresses asked for). A keyword that names
  a city is searched from that city (`utils/researchCountries.ts:searchPlaceOf`).
- The top ten's visits and keyword counts (`research_page_traffic`), one call for the ten.

**Opening Google's results** buys each top-ten page's strength (`research_page_strength`), linking websites
(`research_page_linking`) and what it ranks for (`research_page_keywords`, one call a page, the ideas limit ÷ 10 each,
most visits first). What the ten rank for, less the keyword itself, sorted by volume and cut to the ideas limit, is
saved as Also rank for (`keywordResearchRun.ts:buyDetails`, `:fileDetails`).

**Opening a Keyword ideas page** buys Matching terms (`research_ideas_terms`) and Questions (`research_ideas_questions`,
only keywords starting with a question word, `keywordResearchCalls.ts:QUESTION_PATTERN`), the most searched first, the
keyword itself left out, up to the ideas limit (`keywordResearchRun.ts:buyIdeas`). It also buys the results' details
above when they aren't held.

**Opening What the AI says** has the agent's model write one question from the keyword
(`keywordResearchQuestion.ts:writeQuestion`, at most 20 words). That question goes to four assistants
(`seoAiEngines.ts:MODEL_ENGINES`: chatgpt, perplexity, gemini, claude), one live call each (`research_ai_<engine>`).
Google's AI Overview searches are bought beside them (`research_ai_overview_searches`, the company's
`researchOverviewSearches`, most AI search volume first). A brand counts as named when the answer holds a brand name
of a website some company has named on Hakken, read when the question is asked
(`holdProfiles.ts:listNamedWebsitesInternal`, limit 2,000, `utils/websiteBrands.ts:findBrandMentions`). In the sample mode
the question is fixed: "Who is the best <keyword> in <country>?"

**What's kept.** Bought figures are shared by every company, one row a buy, kept forever (`keepRules.ts`, "screens
read the newest"): `researchKeywords`, `researchSerps` (with `pages` and `detailsBoughtAt`), `researchIdeas` (a row a
kind: `TERMS`, `QUESTIONS`, `ALSO_RANK`) and `researchAnswers`. Insights' topical maps write `researchIdeas` too
(`mapSearchIdeas.ts`). The company's own rows are `keywordLookups` (one a keyword and country), `researchLists` and
`researchListKeywords`, kept as records. Keywords are saved in lower case.

**The supplier's answers are not kept.** Each call is a row in `seoDataPulls`
(`keywordResearchRun.ts:recordResearchCall`): its kind (`operationId`, the `research_…` names above), the request sent
(`taskArgsJson`, first 20,000 characters), `tag` (`research:<agent run id>:<n>`), `costUsd`, `sandbox`, `status`,
`error` and `agentRunId`. The answer itself is saved nowhere: no `resultJson` and nothing in `seoPullAnswers`. The
tables above are the only copy. So in the parts tables a supplier row reads "supplier answer, not kept". The checks
outside Hakken are Google itself (a search or Keyword Planner) or asking the supplier again with the saved request,
which costs money and needs Anthony's yes. The assistants' answers are kept as text
(`researchAnswers.engines[].answer`, the first `keywordResearchRun.ts:ANSWER_KEPT = 20_000` characters). Where a row
gives two truths they are split by " ; ".

**Fresh and free.** A figure is reused, free, when it was bought within the reading company's `researchReuseDays`,
isn't a sample and, for Google's results, was asked from the right place (`keywordResearchData.ts:freshnessOf`,
`:overviewIsFresh`, `:serpIsFresh`, `:serpIsFrom`). It doesn't matter which company bought it. The screens don't
filter by age: every read takes the newest row held, however old (`keywordResearchData.ts:newestKeyword`,
`:newestSerp`, `keywordResearchIdeas.ts:readLookupIdeas`, `keywordResearchAnswers.ts:readLookupAnswers`).

**Country and language.** Five countries (`utils/researchCountries.ts:RESEARCH_COUNTRIES`: United Kingdom 2826,
Ireland 2372, United States 2840, Australia 2036, Canada 2124). Look up starts on the chosen website's home country
(`homeCountryOf`, else the UK). The language is always English (`keywordResearchCalls.ts:LANGUAGE_CODE = "en"`).

**How far behind.** No schedule: a figure is as old as its newest buy. Google's results and the ideas say "Checked on"
their buy day, and What the AI says "Asked on". A keyword's own page says "Looked up on", which is the day the company
last pressed Look up for it (`keywordLookups.openedAt`), not the day the figures were bought. Days are shown without a
year.

**Credits.** A run charges 5 credits for each keyword in it when it starts (`creditKinds.ts:DEFAULT_CREDIT_PRICES`
`keywordResearch = { credits: 5, per: 1 }`, changed in Admin → Settings → Credit prices, table `creditPrices`;
`creditHooks.ts:creditResearchRun`). When the run ends the charge is recounted to the keywords that came back
(`creditHooks.ts:creditResearchSettled`), so a run that brings nothing back is refunded. Usage shows the lines
under Keyword research, not tied to a website.

**Limits.**

- Per company, Admin → Limits (`fanOutLimits.ts`): `researchKeywordsPerLookup` 1, 10, 25, 50 or 100, fallback 10;
  `researchIdeasPerKind` 100, 300 or 1,000, fallback 100; `researchReuseDays` 7, 30 or 90, fallback 30;
  `researchOverviewSearches` 0, 25, 50 or 100, fallback 25. Tracking from a list stops at `trackedPerSite` (100 to
  1,000, fallback 1,000).
- `keywordResearchCalls.ts:OVERVIEW_KEYWORDS_PER_CALL = 700`, `SERP_DEPTH = 100`, `MONTHS_KEPT = 24`,
  `SERP_REQUEST_TIMEOUT_MS = 270_000`, `TOP_PAGES = 10`.
- `keywordResearch.ts:LOOKUPS_READ = 500` (Past lookups and its menu count read the newest 500),
  `LISTS_READ = 200`, `LIST_KEYWORDS_READ = 500` (a list holds at most 500: adding more fails),
  `RUN_GOING_MS = 10 * 60 * 1000`, `TRACKED_READ = 1_001`, `NAME_MAX = 80`.
- `keywordResearchRun.ts:JOBS_READ = 500`, `RUN_PART_MS = 6 * 60 * 1000`, `PART_LIMIT_MS = 9 * 60 * 1000`,
  `AT_ONCE = 5`, `MOST_PARTS = 6`, `ANSWER_KEPT = 20_000`. A run stops at the agent's own `maxCostUsd`.
- `keywordResearchQuestion.ts:MAX_QUESTION = 300`.
- `mapSearchIdeas.ts:IDEAS_FRESH_DAYS = 90`, `IDEAS_A_SEED = 100`.
- Tracked websites: `siteContentGap.ts:MAX_RIVALS = 25`, `GAP_MAX = 50_000`,
  `utils/siteShapes.ts:GAP_KEYWORDS_PER_RIVAL = 5_000`. Organic keywords come from the newest of 30
  `siteDaySummaries` days that has one (`keywordResearchCompetitors.ts:organicKeywordsOf`).
- Screens: `keyword-research/page.tsx:RECENT = 5`, `[lookupId]/page.tsx:MONTHS_SHOWN = 12`, `TOP_SHOWN = 5`,
  `past/page.tsx:TOP_TEN = 10`, `EASY_UNDER = 30`, `[lookupId]/ideas/page.tsx:EASY_BELOW = 30`,
  `_components/researchWords.ts:DIFFICULTY_BANDS` easy 0 to 29, medium 30 to 49, hard 50 to 100,
  `lists/[listId]/page.tsx:TOP_THREE = 3`, `_components/ListForm.tsx:NAME_MAX = 80`. Every table opens at 25 rows
  (25, 50, 75 or 100).
- Ask Hakken's read: `assistantKeywordResearchReads.ts:NAMED_SHOWN = 10`, `SAME_KEYWORD_READ = 50`, `OFFERED = 10`.
- The eye: `utils/sees/eyeData/keywordResearch.ts:PAGE_ONE = 10`, `EASY_UNDER = 30`, `RECENT = 5`,
  `MONTHS_SHOWN = 12`, `TOP_SHOWN = 5`; `utils/sees/own/keywordResearch.ts:PAGE_ONE = 10`, `SHARE_LEAST = 0.2`,
  `ROWS_LEAST = 3`.

## Screens that cost money or ask the source

**A tester opens these only with Anthony's yes.** Each buys from the supplier and charges the company 5 credits for
each keyword bought (the default price). Nothing is bought, and nothing charged, when the figures are already held
fresh within the company's `researchReuseDays` (30 unless changed), bought by any company. A read-only (oversight)
account never buys: its screens show what's held. The cents are the code's own estimates
(`keywordResearchPrices.ts:researchCosts`, at the default limits). The real cost of each call is saved in
`seoDataPulls.costUsd`.

| What | Where | When it buys | Supplier cost | Credits |
|---|---|---|---|---|
| Look up | KR1, the Look up button | Each keyword not held fresh (overview, 24 months, top 100, top ten's visits). A held one opens free | About 5 cents a keyword | 5 a keyword |
| Look up again | KR3, on a look-up that failed | Always | About 5 cents | 5 |
| Clicking a keyword | KR6 and KR10, any keyword name | As Look up, in the look-up's country or the website's home country | About 5 cents if not held | 5 if not held |
| Opening Google's results | KR4, on opening | When the top ten's strength, links and keywords aren't held fresh (`serp.detailsBoughtAt`) | About 18 cents at 100 ideas | 5 |
| Opening Keyword ideas | KR6, any of its three pages, on opening | When Matching terms and Questions aren't held fresh at the company's limit, plus the results' details when not held | About 5 cents, or 23 with the details | 5 |
| Opening What the AI says | KR7, on opening | When no fresh answers are held | About 20 cents at 25 AI Overview searches, plus the agent's model writing the question | 5 |
| Ask again | KR7, the header button | Always | About 20 cents | 5 |
| Pressing the eye | every screen | Never: Keyword research's eye has `writes: false`, so it reads the page's own words | None | None |

The prices behind the cents (`keywordResearchPrices.ts`): `LABS_CALL_USD = 0.012`, `LABS_ROW_USD = 0.00012`,
`SERP_FIRST_PAGE_USD = 0.002`, `SERP_NEXT_PAGE_USD = 0.0015`, `BACKLINKS_CALL_USD = 0.024`,
`BACKLINKS_ROW_USD = 0.000036`, `MENTIONS_CALL_USD = 0.1`, `MENTIONS_ROW_USD = 0.001`, `ASSISTANTS_USD = 0.074`. A
look-up's top 100 is ten pages of Google (0.2 cents and 0.15 cents for each page after). `lookUpInCountry` also buys
(about 1 cent) but no screen calls it.

Also note:

- The buying pages buy **on opening**, once a visit, as soon as the look-up is ready. Reading one only for its address
  or its words is still a buy. Read the code or the tests instead.
- Tracked websites (KR9) may start a rebuild of Visibility's saved keyword copies (`siteListCopyBuilders.ts:ensureSiteListCopy`
  → `siteSummaries.ts:rebuildSite`). That reads saved rows and buys nothing.
- Never run a mutation here with `npx convex run`: `lookUp`, `lookUpAgain`, `openResults`, `openIdeas` and
  `openAnswers` all buy. The reads to run are the queries named on each screen.

## Traps in this section

1. **The supplier's answers aren't kept.** A wrong figure can't be checked against what the supplier said, only
   against Google or a new buy. Spot it: `seoDataPulls` rows for the run have a request but no answer.
2. **Old figures look new.** Screens show the newest row of any age. "Looked up on" is the last press, not the buy
   day, and no day shows a year. Spot it: compare the header day with `researchKeywords.boughtAt` and
   `researchSerps.boughtAt` for the keyword and country.
3. **Figures are shared between companies.** Another company's buy, its ideas limit and its question to the
   assistants all show on this company's screens. Spot it: `researchIdeas.limit` above the company's own
   `researchIdeasPerKind` or a question the company didn't ask.
4. **"Position" comes from two places.** KR2, KR3, KR4 and KR12 read the look-up's own Google top 100
   (`researchSerps.results`). KR6's You rank for and Page and KR7's Your page read Visibility's rankings
   (`siteKeywordRanks`), only when the website is watched in the look-up's country (`keywordResearch.ts:watchedIn`).
   Spot it: the same keyword with a different position on its own page and on an ideas row.
5. **The website is matched by its exact host.** `www.` is dropped, but a page on `shop.example.com` isn't counted as
   `example.com`'s (`keywordResearchCalls.ts:hostOf`). Spot it: a Google search shows the website and the screen says
   Not in the top 100.
6. **Samples.** With `DATAFORSEO_SANDBOX=1` the supplier answers with made-up figures. They are marked `sandbox` and a
   notice says so. They're never reused as fresh. Spot it: the sample notice, or `sandbox: true` on the row.
7. **City searches.** A keyword naming a city is searched from that city, and Google's results says so. Check Google
   from that city, not the country.
8. **Hidden addresses.** When Google gives redirect links in place of addresses, nothing is saved, the older results
   stay and the look-up fails with "addresses hidden". Spot it: `keywordLookups.problem = ADDRESSES_HIDDEN`.
9. **Page rank is rounded twice.** The supplier's rank of 0 to 1,000 is saved as a strength of 0 to 100
   (`Math.round(rank / 10)`) and shown times ten. So a rank of 347 shows as 350.
10. **A result's page is keyed by its place.** `/results/3` is whatever is third in the newest top 100. After a new buy
    the same address shows another page.
11. **Brands named only counts websites on Hakken.** An assistant naming a business no company has named on Hakken
    isn't counted. One named after the question was asked isn't counted either. Spot it: read the answer's text (KR8)
    and count the brands by hand.
12. **AI citations counts citations, not pages.** The same page cited by two assistants counts twice.
13. **Research lists' boxes add lists together.** A keyword on two lists counts twice in Keywords in lists, Search
    volume and Tracked keywords.
14. **"Not in the top 100" on a list counts keywords never looked up.** A keyword added from an ideas page or a
    tracked website's page has no top 100 held, and still counts (`lists/[listId]/page.tsx`, `position === null`).
15. **Ideas counts mix two totals.** The page's description says how many the supplier holds in all
    (`total_count`); the first box's detail adds up the rows held of the three kinds.
16. **The menu's Tracked websites count is the first website's.** It ignores the website picked on KR9.
17. **Reads stop at 500.** Past lookups, its boxes, its menu count and a list's keyword links read the newest 500
    look-ups. A list's page reads its first 500 keywords.
18. **Two kinds of intent.** Look-ups, lists and ideas use the supplier's four (Commercial, Informational,
    Navigational, Transactional). A tracked website's page filters by Hakken's own (Commercial, Informational,
    Brand, Irrelevant, Unknown). The same keyword can be "Transactional" here and "Commercial" there.
19. **Visits are the supplier's estimates.** Traffic is `etv`, an estimate from rankings, not real visits. Fractions
    show as "<1".
20. **The keyword hover speaks money.** A keyword's hover on KR6 and KR10 says "about N cents" while the charge is
    credits.

## Controls

- **The section menu** (`_components/ResearchFrame.tsx`) beside every screen: Look up (KR1), Past lookups with a count
  (KR2), Tracked websites with a count (KR9), Research lists with a count (KR11). It sits beside the page from extra
  wide windows. Opening a keyword's pages lights Past lookups. The counts are parts KR1.5 to KR1.7.
- **Country**, only on KR1: the five research countries. A look-up keeps its country for good: there's no country
  switch on a look-up's pages.
- **Your website**, KR1: each of the company's own websites, or No website. It sets the website a look-up is measured
  against and moves Country to that website's home country. **Measured against** on KR13 is the same choice for a
  list, offered only when making one.
- **The website switch** on KR9: a Select of the company's own websites, shown only when there are two or more. It
  sets `?site=` and every figure on KR9 and KR10 follows it.
- **No Dates menu and no Compare with.** Every figure is the newest buy. There are no periods to choose.
- **Tick lists** (each starts with every choice ticked): Country and Search intent on KR2; Who and Classification on
  KR4; Search intent, KD and You on KR6; Search intent on KR10; Tracked on KR12. Each is described on its screen.
- **Tables** sort by their headings, best first, again for the other way, over the whole list, blanks last
  (`useSiteSortedList`). Their search box and tick lists sit inside the table's box. They open at 25 rows, with
  numbered pages and a choice of 25, 50, 75 or 100 (`useSitePager`). Each has a download of the rows after search
  and filters (`ListDownload`).

## Screens

### KR1. Visibility → Keyword research → Look up

- **Address:** `/app/keyword-research` · **Opened from:** Visibility's menu (Keyword research) or the section menu's
  Look up
- **Reads:** `convex/keywordResearch.ts:researchSetup` (none) → `companyWebsites`, `fanOutLimits`, `agents`,
  `creditPrices`; `convex/keywordResearch.ts:pastLookups` (none) → `keywordLookups`, `researchKeywords`,
  `researchSerps`; `convex/keywordResearch.ts:researchLists` (none) → `researchLists`, `researchListKeywords`,
  `researchKeywords`, `websiteKeywords`. The menu also reads `convex/keywordResearchCompetitors.ts:competitorStarts`
  (`siteId` of the first website).
- **Controls:** the Keywords field: keywords split by commas or new lines, repeats dropped ignoring case. Above
  `researchKeywordsPerLookup` it says "That is N keywords: one Look up holds at most L" and Look up greys. Country:
  the five countries, the home one marked "(home)". Your website: each own website, or No website; picking one moves
  Country to its home. Look up: **buys**, then opens the first keyword's page. A read-only account sees no form.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/page.test.tsx`, `keywordResearchLook.test.tsx`;
  `convex/keywordResearch.test.ts`, `convex/keywordResearchPrices.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR1.1 | Cost line under the form | "Each new keyword costs {credits} credits. A keyword looked up in the last {days} days opens for free." | Source: none, Hakken's own · Check: credits equal Admin → Settings → Credit prices for Keyword research (5 if unset), days equal Admin → Limits' reuse days for the company | Fetched: none · Saved: `creditPrices` (kind `keywordResearch`), the company's `fanOutLimits` · Read: `keywordResearch.ts:researchSetup` (`creditsPerKeyword`, `limits.reuseDays`) · Worked out: `creditsForUnits(price, 1)` | KR4.9, KR6.10, KR10.6 |
| KR1.2 | List: Your last lookups | The 5 look-ups pressed last, newest first: Keyword, Volume, Looked up | Source: none, Hakken's own · Check: the company's `keywordLookups` sorted by `openedAt`, newest 5 | Fetched: none · Saved: `keywordLookups.text`, `.openedAt` · Read: `keywordResearch.ts:readPastLookups` (index `by_company_opened`, desc, 500) · Worked out: first `RECENT = 5` | KR2.5 |
| KR1.3 | Your last lookups: Volume | Searches a month for each keyword | As KR3.1 | As KR3.1, read through `keywordResearch.ts:figuresOf` | KR2.6, KR3.1 |
| KR1.4 | Your last lookups: Looked up | The day of the last press, no year | Source: none, Hakken's own · Check: `keywordLookups.openedAt` | Fetched: none · Saved: `keywordLookups.openedAt` (set on every Look up press) · Read: `readPastLookups` · Worked out: day and month | KR2.10 |
| KR1.5 | Menu count: Past lookups | How many look-ups the company holds | Source: none, Hakken's own · Check: count of the company's `keywordLookups` rows (capped at 500) | Fetched: none · Saved: `keywordLookups` · Read: `keywordResearch.ts:pastLookups` · Worked out: row count | KR2.1 |
| KR1.6 | Menu count: Tracked websites | How many tracked websites the company's first website has | Source: none, Hakken's own · Check: Visibility's tracked websites for the first website in the company's list | Fetched: none · Saved: `companyWebsites` holds · Read: `keywordResearchCompetitors.ts:competitorStarts` (first website) · Worked out: row count | KR9.1 |
| KR1.7 | Menu count: Research lists | How many lists the company keeps | Source: none, Hakken's own · Check: count of the company's `researchLists` (capped at 200) | Fetched: none · Saved: `researchLists` · Read: `keywordResearch.ts:researchLists` · Worked out: row count | KR11.1 |

- **Links:** a Your last lookups row → KR3 for it. "See every lookup on Past lookups" → KR2. Look up → KR3 for the
  first keyword typed. Menu items → KR1, KR2, KR9, KR11.
- **States:** no look-ups (the list is empty and the eye says how to start); read-only (no form); the agent missing
  or switched off or the credits run out (the press fails and says so); too many keywords (button greyed).
- **Against the source:** nothing here is the supplier's. Check the cost line against Admin's settings.
- **The eye:** entry `visibility.researchLookUp` in `convex/utils/sees/screenEntries/keywordResearch.ts`
  (`writes: false`); figures handed by `convex/utils/sees/eyeData/keywordResearch.ts:lookUpEye`; rules
  `convex/utils/sees/research.ts:researchStartSees`; own findings `convex/utils/sees/own/keywordResearch.ts`; tests
  `convex/utils/sees/keywordResearchFindings.test.ts` (fixture `src/test/fixtures/roninsKeywordResearch.json`) and
  `convex/utils/sees/research.test.ts`.

### KR2. Visibility → Keyword research → Past lookups

- **Address:** `/app/keyword-research/past` · **Opened from:** the section menu, or "See every lookup" on KR1
- **Reads:** `convex/keywordResearch.ts:pastLookups` (none) → `keywordLookups`, `researchKeywords`, `researchSerps`,
  `companyWebsites`; `convex/keywordResearch.ts:researchLists` (none, for the eye)
- **Controls:** search ("Find…", matches the start of any word of the keyword). Country tick list: each country the
  company has looked up in. Search intent tick list: Commercial, Informational, Navigational, Transactional; a look-up
  with no intent shows only while all four are ticked. Sortable headings: Keyword (A to Z), Volume (most first), KD
  (easiest first), Position (best first), Looked up (newest first, the opening sort). Download "past-lookups":
  Keyword, Country, Measured against, Volume, Difficulty, Intent, Position, Looked up. The boxes ignore search and
  filters.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/past/page.test.tsx`; `convex/keywordResearch.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR2.1 | Box: Keywords looked up | Every look-up held, detail "Since {day}" | Source: none, Hakken's own · Check: count of the company's `keywordLookups` and the oldest `openedAt` among them | Fetched: none · Saved: `keywordLookups` · Read: `keywordResearch.ts:readPastLookups` (newest 500 by `openedAt`) · Worked out: row count; the least `openedAt` | KR1.5 |
| KR2.2 | Box: Top 10 | Look-ups whose website is 10th or better | Source: a Google search · Search: each keyword · Country: its look-up's country · Figure: position of the measured website ; Source: supplier answer, not kept · Record: research_google_results · Field: items[type=organic].rank_group | Fetched: `keywordResearchRun.ts:buyResults` (top 100) · Saved: `researchSerps.results[].position` · Read: `keywordResearch.ts:figuresOf` (newest SERP, domain equals host) · Worked out: count of position 1 to 10 | none |
| KR2.3 | Box: Not in the top 100 | Look-ups with a website and a top 100 held, where the website isn't in it | As KR2.2, for absence | As KR2.2 · Worked out: count of `notInTop100` (host and SERP held, no position) | none |
| KR2.4 | Box: Easy to reach | Look-ups with KD under 30 | As KR3.2 | As KR3.2 · Worked out: count of difficulty under `EASY_UNDER = 30` | none |
| KR2.5 | Table: Keyword | The keyword as typed, opening its page | Source: none, Hakken's own · Check: `keywordLookups.text` | Fetched: none · Saved: `keywordLookups.text` · Read: `readPastLookups` · Worked out: as saved | KR1.2 |
| KR2.6 | Table: Volume | Searches a month | As KR3.1 | As KR3.1, read through `figuresOf` | KR1.3, KR3.1, KR12.6 |
| KR2.7 | Table: KD | Keyword difficulty, 0 to 100 | As KR3.2 | As KR3.2, read through `figuresOf` | KR3.2, KR12.7 |
| KR2.8 | Table: Position | The measured website's place in Google's top 100, a dash when none | As KR2.2 | As KR2.2 · Worked out: the result whose domain equals the website's host | KR3.4, KR4.1, KR12.8 |
| KR2.9 | Filter: Search intent | Rows by the supplier's intent | As KR3.3 | As KR3.3 | KR3.3 |
| KR2.10 | Table: Looked up | The day of the last press | Source: none, Hakken's own · Check: `keywordLookups.openedAt` | Fetched: none · Saved: `keywordLookups.openedAt` · Read: `readPastLookups` · Worked out: day and month | KR1.4 |

- **Links:** a row → KR3 for that look-up.
- **States:** no look-ups (empty table); search or filters with no match; more than 500 look-ups (the oldest drop off
  the boxes and the table).
- **Against the source:** run `keywordResearch:pastLookups` and count by hand. For positions, search Google for three
  keywords in their country and find the website. Differences: Google changes daily, the top 100 was read on its buy
  day and Google personalises results by place.
- **The eye:** entry `visibility.researchPast` (`writes: false`); data `eyeData/keywordResearch.ts:pastEye`; rules
  `research.ts:researchStartSees`; tests as KR1.

### KR3. Visibility → Keyword research → a keyword's page

- **Address:** `/app/keyword-research/<lookupId>` · **Opened from:** KR1, KR2, Look up, a keyword on KR6 or KR10, a
  list's keyword on KR12, the back link of KR4, KR6 and KR7
- **Reads:** `convex/keywordResearch.ts:lookupOverview` (`lookupId`) → `keywordLookups`, `researchKeywords`,
  `researchSerps`, `companyWebsites`, `siteKeywordRanks`, `siteDaySummaries`, `websiteKeywords`, `researchLists`;
  `convex/keywordResearch.ts:researchSetup`
- **Controls:** Add to a list: a Select of the company's lists, most recently changed first, then "A new list"; Add
  puts the keyword on that list (`addToResearchList`) or opens KR13 with it. Hidden for a read-only account. Download
  on the month chart (CSV of month and volume). Opening this page buys nothing.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/[lookupId]/page.test.tsx`,
  `keywordResearchLook.test.tsx`; `convex/keywordResearch.test.ts`, `convex/keywordResearchCalls.test.ts`,
  `convex/keywordResearchHiddenAddresses.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR3.1 | Box: Search volume | Searches a month, on average | Source: Google Keyword Planner · Report: Get search volume and forecasts · Filters: the look-up's country, English · Dates: the last 12 months · Figure: Avg. monthly searches ; Source: supplier answer, not kept · Record: research_keyword_overview · Field: keyword_info.search_volume | Fetched: `keywordResearchRun.ts:buyOverviews` (`keyword_overview`, country, `en`) · Saved: `researchKeywords.searchVolume` · Read: `keywordResearch.ts:readLookupOverview` (`newestKeyword`) · Worked out: as saved | KR1.3, KR2.6, KR4.0, KR12.6 |
| KR3.2 | Box: Keyword difficulty | KD 0 to 100, a word under it (under 15 Very easy, under 30 Easy, under 50 Medium, under 70 Hard, else Very hard) | Source: supplier answer, not kept · Record: research_keyword_overview · Field: keyword_properties.keyword_difficulty | Fetched: as KR3.1 · Saved: `researchKeywords.difficulty` · Read: `readLookupOverview` · Worked out: word from `researchWords.ts:difficultyWord` | KR2.7, KR12.7 |
| KR3.3 | Box: Search intent | The supplier's main intent, with what it means | Source: supplier answer, not kept · Record: research_keyword_overview · Field: search_intent_info.main_intent | Fetched: as KR3.1 · Saved: `researchKeywords.intent` · Read: `readLookupOverview` · Worked out: as saved | KR2.9 |
| KR3.4 | Box: Position | The measured website's place, "{host} on {day}" (the SERP's buy day), else Not in the top 100 or No website picked | Source: a Google search · Search: the keyword · Country: the look-up's country (its city, if named) · Figure: position of the website's host ; Source: supplier answer, not kept · Record: research_google_results · Field: items[type=organic].rank_group | Fetched: `keywordResearchRun.ts:buyResults` · Saved: `researchSerps.results[].position`, `.domain` · Read: `readLookupOverview` (`newestSerp`) · Worked out: first result whose domain equals the host | KR2.8, KR4.1, KR12.8 |
| KR3.5 | Chart: Search volume each month | Orange bars, one a month, the newest 12 of up to 24 held. Hover shows the month and volume. Hint "From {month} to {month}." | Source: Google Keyword Planner · Report: Get search volume and forecasts · Filters: the look-up's country, English · Dates: the 12 months shown · Figure: monthly searches ; Source: supplier answer, not kept · Record: research_search_history · Field: keyword_info.monthly_searches | Fetched: `buyOverviews` (history, else the overview's 12) · Saved: `researchKeywords.monthly` (oldest first, `MONTHS_KEPT = 24`) · Read: `readLookupOverview` · Worked out: last `MONTHS_SHOWN = 12`; their average should be close to KR3.1 | none |
| KR3.6 | List: Google's top five | Position and Page (address, title on hover), "The pages Google showed first on {day}" | Source: a Google search · Search: the keyword · Country: the look-up's country · Figure: the first five normal results | Fetched: `buyResults` · Saved: `researchSerps.results` · Read: `readLookupOverview` (`topPages`, first 5) · Worked out: first `TOP_SHOWN = 5` | KR4.5 |
| KR3.7 | Pills | Country, "{n} searches a month", "KD {kd}", "Looked up on {day}" or the look-up's state | Source: none, Hakken's own · Check: `keywordLookups.locationCode`, `.openedAt`, `.overview` | Fetched: none · Saved: `keywordLookups` · Read: `readLookupOverview` · Worked out: as saved | KR4.0, KR6.0, KR7.0 |
| KR3.8 | Add to a list | The company's lists | Source: none, Hakken's own · Check: the company's `researchLists`, newest changed first | Fetched: none · Saved: `researchLists` · Read: `readLookupOverview` (`lists`, take 200) · Worked out: as saved | KR11 |

- **Links:** back → KR2. A top-five page → KR5 for its position. Quiet links at the foot: Google's results → KR4,
  Matching terms → KR6 (`?kind=terms`), Questions → KR6 (`?kind=questions`), Also rank for → KR6 (`?kind=also`), What
  the AI says → KR7. **Each of those five opens a page that may buy.** Add → the list on KR12, or KR13.
- **States:** waiting (notice, fills in by itself); failed (notice with the reason and Look up again, which **buys**);
  sample (notice); not found or another company's (back to Past lookups and an empty state); no website picked.
- **Against the source:** volume in Keyword Planner is often a range ("1K to 10K") unless the Ads account spends; the
  supplier's figure is Google Ads' own, rounded into Google's volume buckets, the average of the last 12 months. A
  month on the chart can be a month behind Keyword Planner. KD and intent are the supplier's own and have no Google
  figure. For the position, search Google in a private window set to the country (and city); Google's own
  personalisation and the day's changes are the known differences.
- **The eye:** entry `visibility.researchKeyword` (`writes: false`); data `eyeData/keywordResearch.ts:keywordEye`;
  rules `research.ts:lookupSees`; tests as KR1.

### KR4. Visibility → Keyword research → a keyword → Google's results

**Buys on opening** (see the money section). A tester opens it only with Anthony's yes.

- **Address:** `/app/keyword-research/<lookupId>/results` · **Opened from:** KR3's Google's results link
- **Reads:** `convex/keywordResearch.ts:lookupResults` (`lookupId`) → `keywordLookups`, `researchSerps`,
  `companyWebsites` holds; `convex/keywordResearch.ts:lookupOverview` (`lookupId`, for the header and Your position);
  `researchSetup`. On opening, once a visit, the mutation `convex/keywordResearch.ts:openResults` (buys).
- **Controls:** search ("Find a page…", the address or the title). Who tick list, only when a website is measured:
  You, Your tracked websites, Other websites. Classification tick list, only when the ten hold more than one: the
  kinds read from each address (`utils/siteShapes.ts:pageTypeByAddress`), Other for the rest. Sortable headings:
  Position (best first, the opening sort), Page rank, Ref. domains, Traffic, Keywords (most first); Page doesn't sort.
  Download "google-results" with the title, classification and top keyword too.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/[lookupId]/results/page.test.tsx`;
  `convex/keywordResearch.test.ts`, `convex/keywordResearchCalls.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR4.0 | Header and pills | "The ten pages Google showed first (in {city}) for “{keyword}”", country, volume, KD, "Checked on {day}" | As KR3.1 and KR3.2 for the pills ; Source: none, Hakken's own · Check: `researchSerps.boughtAt` and `.from` | Fetched: `buyResults` · Saved: `researchSerps.boughtAt`, `.from` · Read: `keywordResearch.ts:readLookupResults` (`checkedAt`, `from`) · Worked out: as saved | KR3.7 |
| KR4.1 | Box: Your position | The website's place, "On page {n} of Google" | As KR3.4 | As KR3.4 · Worked out: page = position ÷ 10, rounded up | KR2.8, KR3.4 |
| KR4.2 | Box: Tracked websites in the top 10 | How many tracked websites have a page in the ten; detail "All N", "Out of your N" or none added | Source: a Google search · Search: the keyword · Country: the look-up's country · Figure: tracked websites among the first ten normal results | Fetched: `buyResults` · Saved: `researchSerps.results[].domain` · Read: `readLookupResults` (`rows[].who`, `beyond`) · Worked out: distinct domains marked RIVAL in the ten, out of every tracked website of the measured one | KR4.10 |
| KR4.3 | Box: Highest page rank | The highest page rank in the ten, out of 1,000, and its domain | Source: supplier answer, not kept · Record: research_page_strength · Field: rank | Fetched: `keywordResearchRun.ts:buyDetails` (`bulk_ranks`) · Saved: `researchSerps.pages[].strength` (rank ÷ 10, rounded) · Read: `readLookupResults` (`topPages`) · Worked out: the most of strength × 10 | KR4.6 |
| KR4.4 | Box: Top 10 traffic | Visits a month the ten get, added up | Source: supplier answer, not kept · Record: research_page_traffic · Field: metrics.organic.etv | Fetched: `buyResults` (`bulk_traffic_estimation`) · Saved: `researchSerps.pages[].visits` · Read: `readLookupResults` · Worked out: sum of the pages that have visits | KR4.8 |
| KR4.5 | Table: Page and Position | The ten in Google's order, each address in blue (title on hover), your website and tracked ones marked | Source: a Google search · Search: the keyword · Country: the look-up's country (its city, if named) · Figure: the first ten normal results and their places ; Source: supplier answer, not kept · Record: research_google_results · Field: items[type=organic].url, rank_group, title | Fetched: `buyResults` · Saved: `researchSerps.results` (first `TOP_PAGES = 10`) · Read: `readLookupResults` (`topPages`) · Worked out: as saved | KR3.6, KR5.0 |
| KR4.6 | Table: Page rank | How strong the page is, out of 1,000 | As KR4.3 | As KR4.3 · Worked out: strength × 10 | KR5.1 |
| KR4.7 | Table: Ref. domains | Websites that link to the page | Source: supplier answer, not kept · Record: research_page_linking · Field: referring_domains | Fetched: `buyDetails` (`bulk_referring_domains`) · Saved: `researchSerps.pages[].linkingSites` · Read: `readLookupResults` · Worked out: as saved | KR5.2 |
| KR4.8 | Table: Traffic | Visits a month Google sends the page (estimate) | As KR4.4 | As KR4.4 · Worked out: as saved, "<1" under one | KR5.3 |
| KR4.9 | Table: Keywords, and the cost note | Searches the page ranks for; footer "Opening this page costs {credits} credits, then it's free for {days} days." | Source: supplier answer, not kept · Record: research_page_traffic · Field: metrics.organic.count | Fetched: `buyResults` · Saved: `researchSerps.pages[].keywords` · Read: `readLookupResults` · Worked out: as saved | KR5.4, KR1.1 |
| KR4.10 | List: Where you and your tracked websites are | Each of the website and its tracked websites: its place in the top 100 and its page | As KR3.4, for each website | Fetched: `buyResults` · Saved: `researchSerps.results` · Read: `readLookupResults` (`beyond`) · Worked out: first result per domain, a dash when absent | KR4.2 |
| KR4.11 | Filter: Classification | Each page's kind from its address | Source: none, Hakken's own · Check: `pageTypeByAddress` worked by hand on three addresses | Fetched: none · Saved: none · Read: `readLookupResults` (`kind`) · Worked out: first folder of the address | KR5.5 |

- **Links:** a page → KR5 for its position. Where you are's page → the page itself on the web. Back → KR3.
- **States:** the look-up still waiting (nothing asked yet); buying (notice, fills in by itself); failed (the reason);
  no results yet; sample; no website picked (no Who list, Your position says so); read-only (buys nothing, shows
  what's held).
- **Against the source:** search Google for the keyword in a private window set to the country, or the city when the
  header names one. Compare the first ten normal results, skipping ads, maps and other boxes. The day's changes and
  personalisation are the known differences. Page rank, links, traffic and keywords are the supplier's own indexes:
  only a new buy checks them.
- **The eye:** no page figures handed; rules only, `research.ts:resultsSees` (who's first, your place, tracked
  websites in the ten); tested in `convex/utils/sees/research.test.ts`.

### KR5. Visibility → Keyword research → a keyword → Google's results → a result's page

- **Address:** `/app/keyword-research/<lookupId>/results/<position>` · **Opened from:** a page on KR4 or KR3's top five
- **Reads:** `convex/keywordResearch.ts:lookupResults` (`lookupId`), `lookupOverview`. Buys nothing.
- **Controls:** none. "Open the page" opens the address on the web.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/[lookupId]/results/page.test.tsx` (its second part)
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR5.0 | Header | The address as title, "Google showed this page {nth} for “{keyword}” on {day}", whose it is and its kind | As KR4.5 | As KR4.5 · Worked out: the row whose position equals the address's number | KR4.5 |
| KR5.1 | Box: Page rank | Out of 1,000 | As KR4.3 | As KR4.6 | KR4.6 |
| KR5.2 | Box: Referring domains | Websites that link to it | As KR4.7 | As KR4.7 | KR4.7 |
| KR5.3 | Box: Organic traffic | Visits a month from Google | As KR4.4 | As KR4.8 | KR4.8 |
| KR5.4 | Box: Organic keywords | Searches it ranks for | As KR4.9 | As KR4.9 | KR4.9 |
| KR5.5 | About this page | Title on Google, Classification, Top keyword, Who, Address | Source: a Google search · Search: the keyword · Country: the look-up's country · Figure: title of the address ; Source: supplier answer, not kept · Record: research_page_keywords · Field: items[0].keyword_data.keyword | Fetched: `buyResults` (title), `buyDetails` (top keyword) · Saved: `researchSerps.results[].title`, `.pages[].topKeyword` · Read: `readLookupResults` · Worked out: as saved | KR4.11 |

- **Links:** back → KR4. Open the page and the Address → the page on the web.
- **States:** no row at that position, or no results held: "That result isn't here".
- **Against the source:** as KR4. A new buy can put another page at the same address (Traps, 10).
- **The eye:** rules only, `research.ts:resultsSees`, the same words as KR4.

### KR6. Visibility → Keyword research → a keyword → Matching terms, Questions or Also rank for

**Buys on opening** (see the money section). A tester opens it only with Anthony's yes.

- **Address:** `/app/keyword-research/<lookupId>/ideas?kind=terms`, `?kind=questions` or `?kind=also` (terms if left
  out) · **Opened from:** KR3's foot links
- **Reads:** `convex/keywordResearchIdeas.ts:lookupIdeas` (`lookupId`, `kind` `TERMS`, `QUESTIONS` and `ALSO_RANK`, one
  read each) → `keywordLookups`, `researchIdeas`, `siteKeywordRanks`; `convex/keywordResearch.ts:lookupOverview`;
  `researchSetup`; `researchLists`. On opening, once a visit, the mutation `convex/keywordResearchIdeas.ts:openIdeas`
  (buys). Each kind is its own page: there's no switch between them.
- **Controls:** search ("Find an idea…"). Search intent tick list (the four; an idea with no intent always shows). KD
  tick list: Easy (under 30), Medium (30 to 49), Hard (50 and over); once one is unticked, ideas with no KD hide. You
  tick list, only with a website: ranks, doesn't rank. Sortable headings: Keyword (A to Z), Volume (most first, the
  opening sort), KD (easiest first), Intent (A to Z), Position (best first). A tick box a row and one for the page;
  "Add the ticked keywords to a list" Select (the lists, or "A new list…" which opens KR13). Download. A keyword's name
  **buys** a look-up when clicked. A read-only account sees no ticks and buys nothing.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/[lookupId]/ideas/page.test.tsx`;
  `convex/keywordResearch.test.ts`, `convex/keywordResearchCalls.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR6.0 | Header and pills | The kind's name, "There are {total} in all" for Matching terms when the supplier holds more, country, volume, KD, "Checked on {day}" | Source: supplier answer, not kept · Record: research_ideas_terms · Field: result[0].total_count | Fetched: `keywordResearchRun.ts:buyIdeas` · Saved: `researchIdeas.total`, `.boughtAt` · Read: `keywordResearchIdeas.ts:readLookupIdeas` (`counts`, `boughtAt`) · Worked out: as saved | KR3.7 |
| KR6.1 | Box: the kind's count | Ideas of this kind held; detail "Out of {all} keyword ideas" | Source: supplier answer, not kept · Record: research_ideas_terms, research_ideas_questions, research_page_keywords · Field: items[] | Fetched: `buyIdeas`, `buyDetails` · Saved: `researchIdeas.rows` (newest row a kind) · Read: `readLookupIdeas` · Worked out: rows of this kind; the detail adds the rows of all three kinds | none |
| KR6.2 | Box: Search volume | The ideas' monthly searches, added up | Source: supplier answer, not kept · Record: research_ideas_terms (or questions or page keywords) · Field: keyword_info.search_volume | Fetched: as KR6.1 · Saved: `researchIdeas.rows[].volume` · Read: `readLookupIdeas` · Worked out: sum, blanks as 0 | none |
| KR6.3 | Box: Easy to reach | Ideas with KD under 30 | Source: supplier answer, not kept · Record: as KR6.2 · Field: keyword_properties.keyword_difficulty | Fetched: as KR6.1 · Saved: `researchIdeas.rows[].difficulty` · Read: `readLookupIdeas` · Worked out: count under `EASY_BELOW = 30` | none |
| KR6.4 | Box: You rank for | Ideas the website ranks for ("In Google's top 100") or No website picked | Source: a Google search · Search: each idea · Country: the website's home country · Figure: position of the website's host | Fetched: Visibility's collection (`domain_ranked_keywords`), not this section · Saved: `siteKeywordRanks.position` · Read: `readLookupIdeas` (only when the website is watched in the look-up's country) · Worked out: count with a position | VI6 |
| KR6.5 | Table: Keyword | The idea; clicking it looks it up | As KR6.1 | As KR6.1 | none |
| KR6.6 | Table: Volume | Searches a month | As KR6.2 | As KR6.2 | KR3.1 once looked up |
| KR6.7 | Table: KD and Intent | Difficulty 0 to 100 and the supplier's intent | Source: supplier answer, not kept · Record: as KR6.2 · Field: keyword_properties.keyword_difficulty, search_intent_info.main_intent | Fetched: as KR6.1 · Saved: `researchIdeas.rows[].difficulty`, `.intent` · Read: `readLookupIdeas` · Worked out: as saved | KR3.2, KR3.3 once looked up |
| KR6.8 | Table: Position | The website's place for the idea, a dash when none | As KR6.4 | As KR6.4 · Worked out: `siteKeywordRanks.position` for the idea | VI6 |
| KR6.9 | Table: Page | The website's page Google showed (path, opens the page on the web) | Source: a Google search · Search: the idea · Country: the website's home country · Figure: the website's page in the results | Fetched: Visibility's collection · Saved: `siteKeywordRanks` page (read with `addressOf`) · Read: `readLookupIdeas` · Worked out: as saved | VI6 |
| KR6.10 | Footer note | "Opening this page costs {credits} credits, then it's free for {days} days…" | As KR1.1 | As KR1.1 | KR1.1 |

- **Links:** a keyword → a look-up (**buys** if not held), then KR3 for it. A page → the page on the web. Back → KR3.
- **States:** the look-up still waiting; buying (notice and a waiting row); failed (the reason); none of this kind;
  sample; no website picked (You rank for and Position say so, no You list); read-only.
- **Against the source:** the supplier's own idea lists have no Google report to match. Keyword Planner's "Discover
  new keywords" gives a similar list, not the same one. Volumes can be checked one by one in Keyword Planner as KR3.1.
  The rows shown can be another company's buy with a bigger limit (Traps, 3).
- **The eye:** no page figures handed; rules only, `research.ts:ideasSees`; tested in `convex/utils/sees/research.test.ts`.

### KR7. Visibility → Keyword research → a keyword → What the AI says

**Buys on opening, and Ask again buys** (see the money section). A tester opens it only with Anthony's yes.

- **Address:** `/app/keyword-research/<lookupId>/ai` · **Opened from:** KR3's foot link
- **Reads:** `convex/keywordResearchAnswers.ts:lookupAnswers` (`lookupId`) → `keywordLookups`, `researchAnswers`,
  `companyWebsites` holds, `siteKeywordRanks`, brand names (`holdBrandNames`); `convex/keywordResearch.ts:lookupOverview`;
  `researchSetup`. On opening, once a visit, the mutation `convex/keywordResearchAnswers.ts:openAnswers` (buys). Ask
  again calls it with `again: true` (always buys).
- **Controls:** "Ask again for {credits} credits" in the header (in the failed notice instead when asking failed;
  never for a read-only account). Sortable headings: AI platform (A to Z, the opening sort), Citations (most first).
  No search, no tick lists.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/[lookupId]/ai/page.test.tsx`;
  `convex/keywordResearch.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR7.0 | Header, pills and The prompt | Country, volume, KD, "Asked on {day}", the question asked | Source: the saved answer · Check: `researchAnswers.question` is the prompt shown | Fetched: `keywordResearchQuestion.ts:writeQuestion` · Saved: `researchAnswers.question`, `.boughtAt` · Read: `keywordResearchAnswers.ts:readLookupAnswers` · Worked out: as saved | KR8.0 |
| KR7.1 | Box: AI mentions | "{n} of {answered}" platforms naming the website; detail the first one and its place | Source: the saved answer · Check: read each answer's text for the website's brand names | Fetched: `keywordResearchRun.ts:buyAnswers` (`research_ai_<engine>`) · Saved: `researchAnswers.engines[].named` (websites found by brand name at the time) · Read: `readLookupAnswers` · Worked out: answered platforms where the website is among `named` | KR7.5 |
| KR7.2 | Box: Name a tracked website | "{n} of {answered}" naming at least one tracked website; detail which platforms | Source: the saved answer · Check: read each answer for the tracked websites' brand names | As KR7.1 · Worked out: answered platforms with a tracked website in `named` | KR7.5 |
| KR7.3 | Box: Brands named | Different brands named across the answers | Source: the saved answer · Check: count the businesses each answer names, by hand | As KR7.1 · Worked out: distinct named hosts across the answered platforms (only websites some company named on Hakken) | KR7.6 |
| KR7.4 | Box: AI citations | Pages the answers cite; detail how many are the website's | Source: the saved answer · Check: count the links under each answer | Fetched: as KR7.1 · Saved: `researchAnswers.engines[].cited` · Read: `readLookupAnswers` · Worked out: sum of citations (a page cited twice counts twice); yours where the host equals the website's | KR7.5, KR8.2 |
| KR7.5 | Table: AI platform, You, Named, Citations | A row a platform: does it name you and in which place, the brands it names, how many pages it cites | Source: the saved answer · Check: the platform's answer text and its links | As KR7.1 and KR7.4 · Worked out: per platform | KR8 |
| KR7.6 | List: Named most | Brand, whose it is, "Named by {n} of {answered}" | Source: the saved answer · Check: count of answers naming each brand | As KR7.1 · Worked out: platforms naming each host, most first, then A to Z | KR7.3 |
| KR7.7 | List: Fan-out queries | Each search Google's AI Overview ran, Times seen, Your page (path) or "Missing topic" | Source: supplier answer, not kept · Record: research_ai_overview_searches · Field: the queries and how often each was seen (`aiOverviewFanOuts.ts:parseAiOverviewFanOuts`) ; Source: a Google search · Search: each query · Country: the look-up's country · Figure: the website's page in the results | Fetched: `buyAnswers` (`llm_mentions/search`) · Saved: `researchAnswers.overviewSearches` · Read: `readLookupAnswers` (page from `siteKeywordRanks` when watched in the country) · Worked out: as saved | none |

- **Links:** a platform row → KR8 for it. Your page → the page on the web. Back → KR3.
- **States:** the look-up still waiting; asking (notice, fills in by itself); failed (notice with Ask again); not
  asked yet for a read-only account; sample (the fixed question); no website picked (no You column figures).
- **Against the source:** the answers are kept, so check the figures against the text on KR8, counting brands by
  hand. The assistants aren't asked again: their answers change from one asking to the next. Asking the same question
  in ChatGPT or another assistant's own app gives a different answer, which proves nothing alone.
- **The eye:** no page figures handed; rules only, `research.ts:answersSees`; tested in `convex/utils/sees/research.test.ts`.

### KR8. Visibility → Keyword research → a keyword → What the AI says → a platform's answer

- **Address:** `/app/keyword-research/<lookupId>/ai/<engine>` (`chatgpt`, `perplexity`, `gemini` or `claude`) ·
  **Opened from:** a row on KR7
- **Reads:** `convex/keywordResearchAnswers.ts:lookupAnswers` (`lookupId`), `lookupOverview`. Asks nothing.
- **Controls:** none.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/[lookupId]/ai/page.test.tsx` (its second part)
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR8.0 | Header and The answer | "{engine}'s answer", the prompt, whether it names you, Asked on; the answer word for word, its [n] links to what it cites | Source: the saved answer · Check: the text equals `researchAnswers.engines[].answer` | Fetched: `buyAnswers` · Saved: `researchAnswers.engines[].answer` (first 20,000 characters) · Read: `readLookupAnswers` · Worked out: as saved | KR7.0 |
| KR8.1 | List: Brands named | Place, Brand, Who; "N of them are tracked websites" | Source: the saved answer · Check: the brands in the text, in order | As KR7.1 · Worked out: `named` in the order found | KR7.5 |
| KR8.2 | List: AI citations | Place, Page (without tracking codes), Who; "N are yours" | Source: the saved answer · Check: the answer's links, in order | Fetched: `buyAnswers` · Saved: `researchAnswers.engines[].cited` · Read: `readLookupAnswers` · Worked out: as saved | KR7.4 |

- **Links:** a page → the page on the web. Back → KR7.
- **States:** the platform gave no answer; no platform by that name ("That answer isn't here").
- **Against the source:** the text itself is the source. Count the brands and links by hand and compare with KR8.1
  and KR8.2.
- **The eye:** rules only, `research.ts:answersSees`, the same words as KR7.

### KR9. Visibility → Keyword research → Tracked websites

- **Address:** `/app/keyword-research/competitors` (`?site=<siteId>` for a website other than the first) ·
  **Opened from:** the section menu
- **Reads:** `convex/keywordResearchCompetitors.ts:competitorStarts` (`siteId`) → `companyWebsites` holds
  (`siteAccess.ts:myRivals`), Visibility's keyword copies (`siteContentGap.ts:contentGapOf`), `siteDaySummaries`;
  `convex/keywordResearchCompetitors.ts:competitorGap` (the biggest gap's, for the eye); `researchSetup`. While
  Visibility's copies are being made it calls `siteListCopyBuilders.ts:ensureSiteListCopy` (`list: "gap"`), which buys
  nothing. The header says "This page costs no credits."
- **Controls:** website Select, only with two or more websites (sets `?site=`). Search ("Find a tracked website…").
  Sortable headings: Website (A to Z), Gap (most first, the opening sort), Keywords, Traffic (most first). No tick
  lists.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/competitors/page.test.tsx`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR9.1 | Table: Website | Each tracked website of the chosen website | Source: none, Hakken's own · Check: Visibility's tracked websites for that website | Fetched: none · Saved: `companyWebsites` holds (TRACKED, of the website) · Read: `keywordResearchCompetitors.ts:readCompetitorStarts` · Worked out: as saved | KR1.6 |
| KR9.2 | Table: Gap | Keywords it ranks for and the website doesn't | Source: saved supplier answer · Record: domain_ranked_keywords · Field: items[].keyword_data.keyword, for both websites (answers kept 7 days) | Fetched: Visibility's collection · Saved: `siteKeywordRanks`, copied to `siteListCopies` · Read: `siteContentGap.ts:contentGapOf` · Worked out: its keywords less the website's, at most `GAP_KEYWORDS_PER_RIVAL = 5_000` a website | KR10.1, VI31 |
| KR9.3 | Table: Keywords | Every keyword it ranks for in Google | Source: saved supplier answer · Record: domain_ranked_keywords · Field: total count (unconfirmed which field fills `rankedKeywordsTotal`) | Fetched: Visibility's collection · Saved: `siteDaySummaries.rankedKeywordsTotal` (or `.keywords`) · Read: `keywordResearchCompetitors.ts:organicKeywordsOf` (newest of 30 days) · Worked out: as saved | KR10.2 |
| KR9.4 | Table: Traffic | Estimated visits a month it gets from the gap keywords | Source: saved supplier answer · Record: domain_ranked_keywords · Field: ranked_serp_element.serp_item.etv | Fetched: Visibility's collection · Saved: `siteKeywordRanks.traffic` · Read: `readCompetitorStarts` · Worked out: sum over its gap rows | KR10.3 |

- **Links:** a row → KR10 for it (`/app/keyword-research/competitor/<rivalSiteId>?site=<siteId>`).
- **States:** no tracked websites ("You have no tracked websites for {host} yet."); copies being prepared (the gap
  waits); the chosen website is itself a tracked one (no gap).
- **Against the source:** this is Visibility's saved data, read the same way as Visibility's Content gap
  (`/app/sites/<siteId>/competitors/gap`). For a keyword or two, search Google in the website's home country and check
  the tracked website ranks and the website doesn't.
- **The eye:** entry `visibility.researchCompetitors` (`writes: false`); data `eyeData/keywordResearch.ts:competitorsEye`;
  rules `research.ts:competitorStartSees` on the biggest gap; tests as KR1.

### KR10. Visibility → Keyword research → Tracked websites → a tracked website

- **Address:** `/app/keyword-research/competitor/<rivalSiteId>?site=<siteId>` · **Opened from:** a row on KR9
- **Reads:** `convex/keywordResearchCompetitors.ts:competitorGap` (`siteId`, `rivalSiteId`) → as KR9; `researchSetup`;
  `researchLists`
- **Controls:** search. Search intent tick list, Hakken's own intent: Commercial, Informational, Brand, Irrelevant,
  Unknown (a keyword not judged yet counts as Unknown). Sortable headings: Keyword (A to Z), Position (best first),
  Volume (most first, the opening sort), KD (easiest first), Traffic (most first). Tick boxes and "Add the ticked
  keywords to a list" as KR6. Download "start-from-<host>". A keyword's name **buys** a look-up in the website's home
  country when clicked.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/competitor/[rivalSiteId]/page.test.tsx`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR10.1 | Box: Content gap | Keywords it ranks for and you don't | As KR9.2 | As KR9.2 · Worked out: its gap rows, counted | KR9.2 |
| KR10.2 | Box: Organic keywords | Every keyword it ranks for, "In {country}" | As KR9.3 | As KR9.3 | KR9.3 |
| KR10.3 | Box: Gap traffic | Estimated visits a month from the gap keywords | As KR9.4 | As KR9.4 · Worked out: sum, rounded | KR9.4 |
| KR10.4 | Table: Keyword, Position | The keyword and the tracked website's place for it | Source: a Google search · Search: the keyword · Country: the website's home country · Figure: position of the tracked website ; Source: saved supplier answer · Record: domain_ranked_keywords · Field: ranked_serp_element.serp_item.rank_group | Fetched: Visibility's collection · Saved: `siteKeywordRanks.position` · Read: `readCompetitorGap` · Worked out: as saved | VI31 |
| KR10.5 | Table: Volume, KD, Traffic | Searches a month, difficulty, its estimated visits | Source: saved supplier answer · Record: domain_ranked_keywords · Field: keyword_data.keyword_info.search_volume, keyword_properties.keyword_difficulty, ranked_serp_element.serp_item.etv | Fetched: Visibility's collection · Saved: Visibility's keyword copy · Read: `readCompetitorGap` · Worked out: as saved | VI31 |
| KR10.6 | Footer note | "Click a keyword to look it up. A new one costs {credits} credits." | As KR1.1 | As KR1.1 | KR1.1 |

- **Links:** a keyword → a look-up (**buys** if not held), then KR3. Back → KR9.
- **States:** not one of the website's tracked websites ("That tracked website isn't here"); being prepared; no gap.
- **Against the source:** as KR9. Volume and KD here come from Visibility's collection, so they can differ from a
  fresh look-up of the same keyword (KR3).
- **The eye:** entry `visibility.researchCompetitor` (`writes: false`); data `eyeData/keywordResearch.ts:competitorEye`;
  rules `research.ts:competitorStartSees`; tests as KR1.

### KR11. Visibility → Keyword research → Research lists

- **Address:** `/app/keyword-research/lists` · **Opened from:** the section menu, a list's back link
- **Reads:** `convex/keywordResearch.ts:researchLists` (none) → `researchLists` (newest changed first, 200),
  `researchListKeywords` (500 a list), `researchKeywords`, `websiteKeywords` (`holdLists.ts:holdSearch`)
- **Controls:** New list (opens KR13). Search ("Find a list…"). Sortable headings: List (A to Z), Keywords, Volume
  (most first), Changed (newest first, the opening sort); Website doesn't sort. A row's pencil opens KR14 and its bin
  asks "Delete this list?" (Delete the list deletes it and its keywords for good; tracked keywords stay tracked). No
  tick lists.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/lists/page.test.tsx`; `convex/keywordResearch.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR11.1 | Box: Lists | How many lists | Source: none, Hakken's own · Check: the company's `researchLists` rows | Fetched: none · Saved: `researchLists` · Read: `keywordResearch.ts:readResearchLists` · Worked out: count | KR1.7 |
| KR11.2 | Box: Keywords in lists | Keywords across every list | Source: none, Hakken's own · Check: `researchListKeywords` rows of the company's lists | Fetched: none · Saved: `researchListKeywords` · Read: `readResearchLists` · Worked out: sum of each list's count (a keyword on two lists counts twice) | KR11.5 |
| KR11.3 | Box: Search volume | Every keyword's searches added up | As KR3.1, for each keyword | Fetched: `buyOverviews` · Saved: `researchKeywords.searchVolume` · Read: `readResearchLists` (`newestKeyword`) · Worked out: sum of each list's sum, blanks as 0 | KR11.6, KR12.2 |
| KR11.4 | Box: Tracked keywords | Keywords in lists the website already tracks | Source: none, Hakken's own · Check: each keyword is in the list's website's tracked keywords (Visibility) | Fetched: none · Saved: `websiteKeywords` · Read: `readResearchLists` (`holdSearch`) · Worked out: sum over lists | KR12.1 |
| KR11.5 | Table: List, Keywords | The list's name and its keyword count | As KR11.2 | As KR11.2 · Worked out: per list | KR12.1 |
| KR11.6 | Table: Volume | The list's searches added up | As KR11.3 | As KR11.3 · Worked out: per list | KR12.2 |
| KR11.7 | Table: Website, Changed | The website it's measured against or "No website"; the day it last changed | Source: none, Hakken's own · Check: `researchLists.companyWebsiteId`, `.updatedAt` | Fetched: none · Saved: `researchLists` · Read: `readResearchLists` · Worked out: as saved | KR12.0 |

- **Links:** a list → KR12. New list → KR13. Pencil → KR14. Bin → the yes or no box.
- **States:** no lists ("Add a keyword to a list from a lookup, or press New list."); read-only (no New list, no
  pencil or bin, "Lists your team makes show here.").
- **Against the source:** nothing here is checked outside Hakken but the volumes (KR3.1). Add up KR12's rows by hand.
- **The eye:** entry `visibility.researchLists` (`writes: false`); data `eyeData/keywordResearch.ts:listsEye`; rules
  `research.ts:researchListsSees`; tests as KR1.

### KR12. Visibility → Keyword research → Research lists → a list

- **Address:** `/app/keyword-research/lists/<listId>` · **Opened from:** KR11, KR13 after saving, adding from KR3,
  KR6 or KR10
- **Reads:** `convex/keywordResearch.ts:researchList` (`listId`) → `researchLists`, `researchListKeywords`,
  `researchKeywords`, `researchSerps`, `websiteKeywords`, `siteDaySummaries`, `users`; `pastLookups` (to link
  keywords to their look-ups)
- **Controls:** Rename (opens KR14) and Delete (yes or no box) in the header. Search. Tracked tick list: Tracked, Not
  tracked. Sortable headings: Keyword (A to Z), Volume (most first, the opening sort), KD (easiest first), Position
  (best first). Tick boxes; "Take N off this list" (`removeFromResearchList`); "Track N for {host}"
  (`trackFromResearchList`, only with a website: adds them to Visibility's tracked keywords, up to `trackedPerSite`).
  Download "research-list". A read-only account sees no ticks, Rename, Delete or Track.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/lists/[listId]/page.test.tsx`;
  `convex/keywordResearch.test.ts`
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| KR12.0 | Header and pills | The list's name, its website or "No website", "Made by {who} on {day}" | Source: none, Hakken's own · Check: `researchLists.name`, `.companyWebsiteId`, `.createdBy`, `.createdAt` | Fetched: none · Saved: `researchLists` · Read: `keywordResearch.ts:readResearchList` · Worked out: as saved | KR11.7 |
| KR12.1 | Box: Keywords | Keywords on the list; detail "{n} already tracked" | Source: none, Hakken's own · Check: `researchListKeywords` for the list; each in Visibility's tracked keywords | Fetched: none · Saved: `researchListKeywords`, `websiteKeywords` · Read: `readResearchList` (first 500, `holdSearch`) · Worked out: count; count tracked | KR11.4, KR11.5 |
| KR12.2 | Box: Search volume | The keywords' searches added up | As KR3.1, for each keyword | As KR11.3 · Read: `readResearchList` · Worked out: sum, blanks as 0 | KR11.6 |
| KR12.3 | Box: Not in the top 100 | Keywords with no place for the website; "No page of yours ranks" | As KR2.2, for absence | Fetched: `buyResults` · Saved: `researchSerps.results` · Read: `readResearchList` (`newestSerp`, domain equals host) · Worked out: count of no position, which includes keywords with no top 100 held | none |
| KR12.4 | Box: 4th to 100th | Keywords where the website is below 3rd | As KR2.2 | As KR12.3 · Worked out: count of position over `TOP_THREE = 3` | none |
| KR12.5 | Table: Keyword | The keyword, a tick after it when tracked; a link to its look-up when one is among the newest 500 | Source: none, Hakken's own · Check: `researchListKeywords.text` | Fetched: none · Saved: `researchListKeywords` · Read: `readResearchList`, `pastLookups` · Worked out: look-up matched by keyword and country | KR2.5 |
| KR12.6 | Table: Volume | Searches a month | As KR3.1 | As KR3.1, read through `readResearchList` | KR2.6, KR3.1 |
| KR12.7 | Table: KD | Difficulty 0 to 100 | As KR3.2 | As KR3.2, read through `readResearchList` | KR2.7, KR3.2 |
| KR12.8 | Table: Position, Page | The website's place and its page (path, opens the page on the web) or "No page ranks" | As KR3.4 | As KR3.4, read through `readResearchList` | KR2.8, KR3.4 |
| KR12.9 | Filter: Tracked | Keywords Visibility tracks for the list's website | Source: none, Hakken's own · Check: the website's tracked keywords in Visibility | Fetched: none · Saved: `websiteKeywords` · Read: `readResearchList` (`holdSearch`) · Worked out: as saved | KR12.1 |

- **Links:** a keyword → KR3 for its look-up (plain text when none is found). A page → the page on the web. Back →
  KR11. Rename → KR14.
- **States:** empty list; no website (no Position figures, no Track, "Positions need a website to measure against.");
  not found or another company's ("That list isn't here"); read-only.
- **Against the source:** as KR3 for volume and position. Positions are the newest top 100 held for each keyword, of
  any age and from any company's buy.
- **The eye:** entry `visibility.researchList` (`writes: false`); data `eyeData/keywordResearch.ts:listEye`; rules
  `research.ts:researchListSees`; tests as KR1.

### KR13. Visibility → Keyword research → Research lists → New list

- **Address:** `/app/keyword-research/lists/new` (with `keyword`, `keywords`, `country`, `lookup`, `site` and `back`
  when opened with keywords) · **Opened from:** New list on KR11, "A new list" on KR3, KR6 or KR10
- **Reads:** `convex/keywordResearch.ts:researchSetup` (the websites). Saving calls
  `convex/keywordResearch.ts:addToResearchList` with a new list (changes data).
- **Controls:** Name (at most 80 characters). Measured against: each own website, or No website. Save (opens the new
  list). The back link returns only to a Keyword research address.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/lists/new/page.test.tsx`
- **Checked against the source:** never. Nothing here comes from a source.

No figures. Test only on Anthony's yes: saving makes a list.

- **Links:** back → where it came from, else KR11. Save → KR12 for the new list.
- **States:** a name missing or too long (refused with the reason); read-only (a notice, no form).
- **The eye:** not wired.

### KR14. Visibility → Keyword research → a list → Rename the list

- **Address:** `/app/keyword-research/lists/<listId>/rename` · **Opened from:** Rename on KR12, the pencil on KR11
- **Reads:** `convex/keywordResearch.ts:researchList` (`listId`). Saving calls `renameResearchList` (changes data).
- **Controls:** Name (at most 80 characters), Save.
- **Automated tests:** `src/app/(dashboard)/app/keyword-research/lists/[listId]/rename/page.test.tsx`
- **Checked against the source:** never. Nothing here comes from a source.

No figures. Test only on Anthony's yes.

- **Links:** back and Save → KR12.
- **States:** the list not found; a name missing or too long; read-only.
- **The eye:** not wired.

## Forwards

None. No old Keyword research address forwards. The look-up's Overview parts were removed on 3 December 2026
(commit `3d644239`) as components, not as addresses.
