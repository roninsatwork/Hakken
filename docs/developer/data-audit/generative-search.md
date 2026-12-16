# Generative Search: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on 16 December 2026, at commit f36115e3 plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

## Where the figures come from

Generative Search reads three kinds of saved data. Nothing on any screen asks a supplier or an assistant when it opens.

**1. Answers to the company's own questions** (GS1 to GS7, GS11 to GS17 and the searches on GS8).

- **What is asked.** Each question on the company's list for a website (`websiteQuestions`, read only through
  `convex/holdLists.ts`), and each buyer question (`insightQuestionPanels`, 40 a website, written by the old Insights
  run; nothing writes a new one now). Each question is asked of the assistants ticked on it, all five by default:
  ChatGPT, Perplexity, Gemini, Claude and Google AI Mode (`convex/seoAiEngines.ts:AI_ENGINES`).
- **How each assistant is asked** (`convex/dataForSeoRegistry.ts:aiAskFor`). "AI apps" follows Generative Search's own
  switch (`convex/collectionParts.ts:PART_FEATURE.aiApps`), so while the section is on: ChatGPT and Gemini are read
  through their apps (`ai_app_chatgpt`, `ai_app_gemini`), Perplexity (`sonar`) and Claude (`claude-haiku-4-5`) through
  their models (`ai_citation_perplexity`, `ai_citation_claude`) and Google AI Mode as Google's answer page
  (`ai_citation_ai_mode`). The supplier is DataForSEO (never named on a client screen).
- **Where from.** ChatGPT, Claude and Google AI Mode are asked from the website's place. Perplexity and Gemini take no
  place, so their answers are filed under the default place, the United Kingdom
  (`convex/utils/seoLocations.ts:DEFAULT_LOCATION_CODE = 2826`; `seoAiEngines.ts:answerPlace`).
- **How often.** Since 30 November 2026 every website is collected once a month, on its own day (1 to 28) at 00:00 UK
  time, and nothing collects by hand (`docs/plans/active/monthly-collection-plan-2026-11-30.md`). Questions are planned
  only while Generative Search is on for the company (`convex/seoCollection.ts:questionSteps`). So a question gets one
  answer a month from each assistant. Before 30 November checks could be weekly, so older months can hold more checks.
  The only other way to get an answer is Ask AI assistants (GS11), which buys at once. One answer is bought once for
  everyone asking the same words from the same place on the same day.
- **So a chart has a point only on a check day.** On Daily, This week or Last week usually show nothing; Last month shows
  one point; Last 12 months on Monthly shows one point a month.
- **How "named" is decided.** When an answer is filed (`convex/seoCollectionParse.ts`), its words are searched for every
  business name any company holds for a website (`holdProfiles.listNamedWebsitesInternal`, up to
  `seoCollectionParse.ts:MAX_BRANDED_WEBSITES = 2_000` websites), whole words, any case
  (`convex/utils/websiteBrands.ts:findBrandMentions`). A judge then marks each name found as recommended, mentioned or
  warned against (`seoJudgments.ts:judgeStances`). The result is `aiAnswers.named`, `recommended` and `warnedAgainst`.
  Each company then counts a website as named only where one of its own names for it was found
  (`convex/holdProfiles.ts:answersSeenBy`). A link to the website with no name in the words is not "named". A website
  with no business name on its profile is never named.
- **How "linked" (cited) is decided.** The answer's own source list: a model's `annotations` (`direct_url`, else `url`),
  an app's or Google AI Mode's `sources` or `references`. Each link's address is matched to a website
  (`aiCitations`, kind SOURCE). Up to `sharedLimits.ts:sourcesPerAnswer` (choices 20, 40, 80; default 40) are kept.
- **Cards and pages read.** Only ChatGPT's app shows business cards with ratings (`chat_gpt_local_businesses`) and the
  pages it read (`search_results`). Google AI Mode's "cards" are its links to Google Maps, names only. Kept in
  `aiAnswerExtras` only when an answer had cards, pages read or searches (`aiShownParse.ts:parseShownAnswer`).
- **Counted when filed.** Each answer rebuilds the company list's rows: `siteListQuestions` (a row a question, each
  assistant's newest stance from its last `websiteTrackingStats.ts:ANSWER_WINDOW = 200` answers) and `siteListAiDays`
  (a row a day and website, each assistant's `asked`, `named`, `recommended`, `linked` and `links`), by
  `convex/siteListAi.ts` and `convex/siteListAiDays.ts`. Paused questions stay in both.
- **What's kept.** Who an answer named (`aiAnswers`) and its links (`aiCitations`): for ever. Its words
  (`aiAnswerTexts`, up to 60,000 letters), its cards and pages read (`aiAnswerExtras`) and the index to them
  (`aiAnswerIndex`): 90 days (`convex/seoCollectionPolicy.ts:AI_ANSWER_WORDING_RETENTION_DAYS = 90`). The supplier's whole
  answer (`seoPullAnswers`): 7 days (`seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`). The purchase row
  (`seoDataPulls`): for ever.
- **How far behind.** The newest answer is from the website's last monthly run. A question added since has none until
  the next run, unless asked on GS11.

**2. The searches the assistants ran (fan-out)** (GS8 to GS10). Filed from every answer that lists them, up to
`sharedLimits.ts:fanOutPerAnswer` (choices 25, 50, 100; default 50) an answer, into `promptFanOutQueries` and
`promptFanOutDays`. They come from each assistant whose answer lists them. Only the rank is
Google's. Google AI Mode lists none. Google's AI Overviews' own searches are bought only when the website's
`fanOutLimits.ts:FAN_OUT_LIMITS.googleSearchesRead` is above 0 (default 0). Searches are grouped into topics after each
collection by a plain rule (`convex/fanOutAngles.ts:rebuildHoldAngles`, `utils/fanOutAngle.ts:angleOf`). A ticked
search is checked on Google at every collection, but only while Visibility is on.

**3. Brand radar** (GS18 to GS24). GS18, GS19, GS21, GS22 and GS23 read one monthly reading a website (yours and each
tracked website), bought from the supplier's LLM Mentions search (`radar_mentions`, platform "google", the website's
country) while Generative Search is on: up to `radarQuestions` of the supplier's own questions about the website, from
Google's AI answers (whether it counts answers that name it, cite it or either is unconfirmed). Kept: `brandRadarQuestionParts` (the newest reading only) and `brandRadarMonths` (36 months). Named means a
name found in the words (`brandRadar.ts:parseRadar`). GS20 and GS24 read the Google results pages bought for the
website's tracked searches (`siteSerpPages`, `serpOverviews`, kept 90 days).

**Main reads:** `convex/generativeSearch.ts` (the list, Mentions, a question, an answer, Businesses, a business and share
of voice), `convex/generativePages.ts` (Your pages), `convex/siteAngles.ts` and `convex/siteFanOutChanges.ts` (Fan-out),
`convex/generativeAsk.ts` (Ask, Tracked), `convex/generativeBuyer.ts` (Buyer questions), `convex/siteBrandRadar.ts`,
`convex/siteRadarDetails.ts`, `convex/siteBrandRadarRecords.ts` and `convex/siteAiOverviewGaps.ts` (Brand radar).

**Every limit that caps what's bought, read, kept or shown:**

- Questions and answers
  - `convex/fanOutLimits.ts:FAN_OUT_LIMITS.promptsPerSite`: choices 10, 25, 50, 100, 250, 500, 1,000; default 10
    (questions a check asks; questions read for cards and ChatGPT's reads)
  - `convex/utils/promptLimits.ts:MAX_PROMPTS_PER_WEBSITE = 1_000`, `MAX_PROMPT_LENGTH = 300`, `MIN_PROMPT_LENGTH = 8`
  - `convex/websiteSiteRows.ts:MAX_LIST = 1_000` (questions read for a list)
  - `convex/websiteTrackingStats.ts:ANSWER_WINDOW = 200` (answers a question and assistant counted for its newest stance)
  - `convex/sharedLimits.ts`: `businessesPerAnswer` choices 100, 200, 400, default 200 (names kept an answer);
    `sourcesPerAnswer` choices 20, 40, 80, default 40; `fanOutPerAnswer` choices 25, 50, 100, default 50
  - `convex/siteAnswers.ts:MAX_ANSWER_CHARS = 60_000`, `MAX_TEXT_SOURCES = 40`
  - `convex/aiShownParse.ts:BUSINESSES_KEPT = 20` (cards an answer), `READ_KEPT = 50` (pages read an answer)
  - `convex/siteListAiDays.ts:ANSWERS_PER_WINDOW = 400` (answers a question and assistant counted into the day rows of
    one window)
- Mentions and a question
  - `convex/utils/generativeSearchLimits.ts:MOST_TICKED_QUESTIONS = 10` (questions counted alone on Mentions' chart)
  - `convex/utils/generativeSearchLimits.ts:MOST_QUESTION_ANSWERS = 400` (answers an assistant on a question's page)
  - `convex/generativeSearch.ts:DAY_ROWS_A_WEBSITE = 400` (day rows a website for a chart)
  - `convex/generativeSearch.ts:WORDINGS_A_DAY = 20` (index rows read to find one answer's words)
  - `src/app/(dashboard)/app/generative-search/[siteId]/mentions/page.tsx:OPENING_RIVALS = 3` (tracked websites drawn
    at first; the same on `mentions/question/page.tsx` and `businesses/page.tsx`)
- Businesses
  - `convex/siteAiApps.ts:ANSWERS_READ = 4` (newest answers read a question for cards and ChatGPT's reads)
  - `convex/siteAiApps.ts:CARD_ENGINES = ["chatgpt", "ai_mode"]`
- Your pages
  - `convex/siteFigures.ts:QUESTIONS_FOR_CITED_PAGES = 100` (questions read for linked pages)
  - `convex/siteFigures.ts:CITED_PAGES_PER_QUESTION = 200`
  - `convex/siteRankings.ts:CITATIONS_READ = 2_000` (links counted a page and question)
  - `convex/generativePages.ts:MOST_TICKED_PAGES = 10` (written again on the screen as `MOST_TICKED = 10`),
    `DAY_ROWS_A_WEBSITE = 400`, `PAIRS_A_PAGE = 200`, `ANSWERS_A_PAIR = 60`
- Fan-out, Ask, Tracked and Buyer questions: the list under GS8 to GS17's screens below and
  `convex/fanOutLimits.ts:FAN_OUT_LIMITS` (`fanOutTrackedPerSite` default 200, `trackedPerSite` default 1,000,
  `anglesShown` default 1,000, `searchesPerEngine` default 100, `wordingsPerAngle` default 25, `googleSearchesRead`
  default 0), `convex/siteFanOutTracking.ts:MAX_WORDINGS = 50`, `convex/promptFanOut.ts:MAX_CHOICES = 1000`,
  `convex/generativeAsk.ts:MOST_ASKS = 200`, `convex/utils/insightPanel.ts:PANEL_SIZE = 40`
- Brand radar: `FAN_OUT_LIMITS.radarQuestions` choices 50, 100, 200, 500, default 200;
  `convex/dataForSeoRadarOperations.ts:RADAR_DAYS = 30`; `convex/brandRadar.ts:SOURCES_KEPT = 10`, `MONTHS_KEPT = 36`;
  `convex/siteBrandRadarRecords.ts:MOST_RESULTS = 100`; `convex/siteSerp.ts:RESULTS_KEPT = 100`; and the bare numbers
  listed under GS18 to GS24
- Tables: `src/app/(dashboard)/app/sites/_components/siteTableRows.ts:SITE_ROW_CHOICES = [25, 50, 75, 100]`
- Credits: `convex/creditKinds.ts`: `aiQuestions` 10 a question asked on GS11, `questionChecks` 6 a question a check,
  `brandRadar` 30 a reading, `sees` 8 a press of the eye that writes a new bubble. Admin → Credit prices can change them.

## Screens that cost money or ask the source

Opening any Generative Search screen buys nothing and asks no assistant. These presses do:

- **The eye on every page** (GS2 to GS24): a press that writes a new bubble spends `sees` credits (8 by default). The
  bubble is kept until midnight UK time while the page's figures stay the same.
- **GS11 Ask AI assistants → Ask:** buys one answer from each ticked assistant now, outside any collection, reusing one
  bought that day for the same words and place. Charges `aiQuestions` once (10 by default), even when every answer is
  reused, and gives it back only when every answer fails.
- **Track this question** (GS12, GS14 and Brand radar's Track on GS18, GS21 and GS23): adds the question to the
  website's list. Nothing is bought at once. From the next monthly check it costs `questionChecks` a check (6 by
  default) and buys an answer from each assistant, then the first Google check of each search they ran.
- **GS13 Tracked AI searches → Pause, Play and Stop tracking:** change the company's list. Stop tracking deletes the
  question, and searches the company added under it go for good.
- **GS15 Change the question:** the new words are asked from the next check; the old words leave the list.
- **GS8 Fan-out queries → the Track tick, Delete and Undo:** change the company's tracked searches. A ticked search is
  checked on Google at every collection while Visibility is on.
- **GS9 Add a search and GS10 Change the search:** write the company's own search; ticked at once if there's room, else
  a first Google check at the next collection.
- **GS16 and GS17:** opening costs nothing, but every buyer question is asked at every check at the `questionChecks`
  price. GS17's "Ask this question" only opens GS11.
- **Brand radar's readings** are bought by the monthly collection, 30 credits a reading, one for your website and one
  for each tracked website.
- **Outside links** ("Open the website", "Open the page", "Search it on Google") open other websites and buy nothing.

A tester presses none of these without Anthony's yes, and adds, changes or stops a question only on a test website.

## Traps in this section

Answers, every page

1. **Answers come once a month.** Each question has one answer a month from each assistant. A chart on Daily or This
   week is mostly empty, and Last month has one point. Spot it: the points' dates match the website's collection day.
2. **Most figures are each assistant's newest answer, not the dates chosen.** On GS1, GS2's table, GS3, GS4's Cards,
   Rating and Map, GS5's table, GS6's boxes and table, GS7's boxes and table and GS8 to GS17 the Dates menu changes
   nothing. Spot it: change the period and watch them stay.
3. **The newest answer can be old.** A paused question keeps its last answers on GS1 and GS2. An assistant taken off a
   question still counts its last answer. Spot it: GS3's "Last checked" is months back.
4. **Named means a business name found in the words.** A link alone isn't named, and a website with no business name on
   its profile is never named. A name written another way is missed. Spot it: open the answer on GS3, find your link or
   your name written differently and see "Didn't name you".
5. **Changing a business name changes old counts.** `answersSeenBy` reads the company's names now, so the same answers
   count differently after an edit. The day rows are rebuilt only when answers are filed (unconfirmed whether a name
   change rebuilds them). Spot it: GS2's chart and GS3's counts for the same day disagree.
6. **Words go after 90 days, the supplier's answer after 7.** Who an answer named is kept for ever. Spot it: "This answer
   is more than 90 days old, so its words are gone." Check against the source within these windows.
7. **Perplexity and Gemini answer for the United Kingdom.** They take no place, so a website watched from elsewhere gets
   their default-place answers.
8. **Older ChatGPT and Gemini answers may be model answers.** Before "AI apps" followed the section, they were asked
   through their models: no cards and no pages read. Spot it: an older ChatGPT answer opens with no "Cards it showed" line.

Mentions and a question

9. **The menu count beside Mentions counts assistants, not questions.** "3/5" is the assistants that named you on the
   newest check day out of those that answered that day. GS2's You column counts assistants a question.
10. **GS2's "on {day}" is the newest day of any answer.** The newest answers of other questions can be older.
11. **Two reads behind one chart.** With nothing ticked GS2's chart reads the day rows; with questions ticked it reads the
    answers. Self-check: on a website with ten questions or fewer, tick them all; the lines must not move.
12. **GS2's Tracked websites menu names websites by address, GS3's and GS4's by business name.** Pick by both when
    matching lines.

Businesses and Your pages

13. **Share counts only the websites you watch.** "Of all the times an assistant named a business" is you and your
    tracked websites, not every business named. Add a tracked website and every share drops.
14. **Boxes and Share ignore the Assistants menu.** Only the chart follows it.
15. **Cards read paused questions out, shares count them.** Cards read active questions only, up to `promptsPerSite`;
    shares come from the day rows, which hold every question.
16. **"Newest" cards can be an older answer.** GS4 takes the newest of each question's 4 newest answers that has an
    extras row, and an app answer with no cards, reads or searches has none. GS5 takes only the newest one. So GS4.8 and
    GS5.3 can differ for the same business. Spot it: a business with cards on GS4 and none on GS5.
17. **Map is Local's, not the assistants'.** GS4.4 and GS4.10 come from Visibility's map checks for your first office.
    No office: not known.
18. **Your pages' Linked is all time.** The table and boxes count every answer kept; GS7's Linked counts the newest 60 a
    question and assistant; the chart follows the dates. They can't match exactly on a busy website.
19. **Read and Link rate are ChatGPT's app only,** from each active question's 4 newest app answers, inside 90 days.
20. **GS6's "first 100 questions" line also shows when one question links to more than 200 pages.**

Fan-out, Ask, Tracked and Buyer questions

21. **A Fan-out row leaves the section.** It opens Visibility's keyword page; with Visibility off it lands on the
    Dashboard, and its Back goes to Visibility → Keywords.
22. **The Fan-out chart counts topics, not searches,** and ignores the table's search and tick lists. A topic run by three
    assistants counts in three bars.
23. **Times run is all time and shared** with every company asking the same words from the same place.
24. **Ticked rows and the tracking count can disagree.** A row is ticked when any wording is an active tracked search,
    including one typed on Visibility; the count is only searches added from AI answers.
25. **Tracking does nothing on Google while Visibility is off,** though the tick's hover promises a monthly check.
26. **Google's AI Overviews' searches appear only where bought** (`googleSearchesRead` above 0).
27. **Buyer questions exist only for websites with an old panel.** Nothing writes one now, and their Volume was saved
    when the panel was written.
28. **GS16's third box follows the Assistants menu; GS17's header doesn't.**
29. **GS11's Answers total leaves out a failed assistant.** GS12 shows a "No answer came back" row for it.
30. **Credits a check can read high.** GS16 counts buyer questions also tracked, charged once as tracked; GS13 counts
    every active question though a check asks only the first `promptsPerSite`.
31. **Undo lasts one page visit.** Leave GS8 after a delete and the search is gone.
32. **Adding a question already tracked says nothing** and goes back as if saved.
33. **"Tracked AI searches" holds questions.** The menu says searches; the page says questions; GS8's searches are
    something else.

Brand radar

34. **The Dates menu does nothing on GS18 to GS20.** Every figure is the newest monthly reading.
35. **Overview's table opens filtered** to "Only tracked websites". Tick all four Show choices before counting.
36. **GS18.1 is the supplier's total, not the table.** It counts every answer the supplier holds; the table holds the
    questions bought (200 by default).
37. **The header month is the group's newest, not yours,** and shares mix each website's own newest month.
38. **One question, several readings.** GS21 merges the readings that hold the question; each may be a different answer.
39. **Searched is two different numbers.** On GS18, GS21, GS22 and GS23 it's the supplier's `ai_search_volume`, though
    the hover says Google; on GS20 and GS24 it's Google's search volume.
40. **Readings are by country.** A website watched from a city shows "in {city}", but Brand radar read the country.
41. **Citations count per page per reading.** Don't recompute Cited from distinct questions.
42. **A tracked website's row on GS19 leaves Brand radar** for GS5, whose figures are answers to your own questions.
43. **GS20's "Of the # searches you track" counts only searches with a check kept,** and "not in the top 100" also means
    "no place filed".
44. **GS24's two days.** The position check's day and the results page's day can differ; another company or a fan-out
    first check may have bought the page.
45. **Back links are fixed.** GS21 always goes back to GS18 and GS23 to GS19.
46. **The Tracked tick on Brand radar counts paused questions.**
47. **A month can be read twice or skipped.** Two runs in one calendar month keep the last; a month with no run has none.

## Controls

- **Website switch** (the title on every page with the section menu, GS2, GS4, GS6, GS8, GS11, GS13, GS16 and GS18 to
  GS20): shown only when the company owns two or more websites. Opens the same page for the other website with the
  dates kept. Record pages (GS3, GS5, GS7, GS9, GS10, GS12, GS14, GS15, GS17 and GS21 to GS24) have no switch.
- **Header:** "From {place}" for an owned website, and "Last checked {when}", "Last checked {day}" or "Not checked yet",
  from `sites.ts:readMySite`. Shown on menu pages only.
- **Dates menu** (`SiteDateRange custom`, in the website header of every menu page): This week, Last week, Last 2 weeks,
  This month, Last month, Last 3 months, Last 6 months, Last 12 months and custom dates up to today
  (`convex/utils/calendarPeriods.ts:CALENDAR_PERIODS`). Weeks start on Monday and days turn at UK midnight. It opens on
  Last month, or This month for a website with nothing held before last month ended (`openingPeriod`). A period's span
  runs from today, not from the newest answer. It changes: GS2's chart; GS4's Your share, Your place, chart, Share and
  Up or down; GS5's Its share, Named and chart; GS6's and GS7's charts. It changes nothing else, and nothing on GS8 to
  GS24 (GS13's eye reads it). Record pages have no Dates menu but carry the dates in their address and back.
- **Daily, Weekly or Monthly** (beside the Dates menu): groups chart points by day, by week from Monday or by the 1st
  (`convex/siteFigures.ts:bucketOf`). Each period opens on its own step (`calendarPeriods.ts:stepOf`): Daily up to Last
  month, Weekly for 3 and 6 months, Monthly for 12 months; custom dates by length (`stepForDays`: 45 days or fewer by
  day, 215 or fewer by week, longer by month). A point is dated by its step's first day and carries its newest day.
- **Compare with:** not offered anywhere in Generative Search. No chart has a comparison line, so the "same period last
  year" rule doesn't apply yet.
- **Country and device:** none. The place is the website's own (see Where the figures come from).
- **Tracked websites tick list** (GS2, GS3, GS4): which tracked websites draw a line. Opens with the three named most.
  You are always drawn, in orange; tracked websites are solid lines in their own colours.
- **Assistants tick list** (GS2 to GS7, and on GS11, GS13 and GS16 as below): the assistants that
  answered. All ticked to start. On GS2, GS4, GS5, GS6 and GS7 it changes the chart only; on GS3 the chart, the boxes and
  the table. None ticked: "Tick an assistant in the Assistants menu to draw the chart."
- **Show tick lists** in tables (GS2, GS3, GS4, GS16, GS18): every choice ticked to start, except GS18 (see Traps).
- **Search boxes:** inside each table's box, matching the start of any word, address key `q`.
- **Tables:** numbered pages of 25, 50, 75 or 100 rows, opening at 25; headings sort the whole list, best first, blanks
  last (`useSiteSortedList`).
- **Read-only people:** the kit hides add, change, track and ask buttons for them; the backend refuses them anyway.

## Screens


### Shared part: an opened answer (`generative-search/_components/AnswerDetail.tsx`)

Used on GS3 (a question on Mentions), GS12 (a question you asked) and GS17 (a buyer question). It opens in
its own table row, never as a pop-up. Every row starts closed.

- **Reads:** GS12 reads `convex/generativeAsk.ts:askedAnswer` (siteId, askId, pullId); GS17 reads
  `convex/generativeBuyer.ts:buyerAnswer` (siteId, prompt, pullId). Both refuse an answer that isn't theirs, then call
  `convex/generativeSearch.ts:answerDetail` → tables `aiAnswers` (who it named), `aiAnswerIndex` then `aiAnswerTexts`
  (the words), `aiAnswerExtras` (the app's cards and pages read), `aiCitations` through `siteAnswers.ts:citedSourcesOf`
  (pages linked) and the company's brand names through `siteListAi.ts:listGroupNames`.
- **What it shows, top to bottom:**
  - "What {assistant} said about you": `answerStance` of the answer for this website. Recommended you (green), Named
    you (blue), Warned against you (red) or Didn't name you (grey).
  - "Your pages it linked to": the links in the answer whose host is this website or a subdomain of it, as paths
    (`pathOnHost`), each a `PageLinkCell` opening GS7 (Your pages → one page). "None of yours" when there are none.
  - "Your pages it read but didn't link to": ChatGPT only, and only when the app was read (`aiAnswerExtras` exists).
    Pages in `extras.read` on this website, minus those it linked.
  - "Cards it showed": business cards from the app's answer (`extras.businesses` names), only when the app was read.
  - "Who else {assistant} named": `utils/answerBusinesses.ts:otherBusinesses`, the businesses in the words and the cards,
    minus this website, its tracked websites and all their brand names. "No one else" when empty.
  - The words, with this website's name and the tracked websites' names picked out (`HakkenMarkdown` highlight).
    "This answer is more than 90 days old, so its words are gone." when the text is no longer kept.
- **Limits:** `convex/generativeSearch.ts:WORDINGS_A_DAY = 20` answers read from `aiAnswerIndex` for one question,
  assistant, place and day to find this answer's words. `convex/seoCollectionPolicy.ts:AI_ANSWER_WORDING_RETENTION_DAYS
  = 90`: words and extras are cleared after 90 days (`keepRules.ts`: `aiAnswerTexts` and `aiAnswerExtras` "90 days").
  Who an answer named (`aiAnswers`) is kept for ever.
- **Truth from the source:** `Source: the saved answer · Check: read the words; one of the company's brand names in them
  means the stance can't be "Didn't name you"; each path under "Your pages it linked to" is a link in the answer on this
  website; each name under "Who else" is in the words or the cards and is neither yours nor a tracked website's`.
- **Trace inside Hakken:** `Fetched: seoCollection.ts:questionSteps, buyerQuestionSteps or generativeAsk.ts:askQuestion
  (ai_citation_<engine> or ai_app_<engine>) · Saved: aiAnswers.named, .recommended and .warnedAgainst (by
  seoCollectionParse.ts:writeAiCitations); aiAnswerTexts.text; aiAnswerExtras (by aiAnswerExtras.ts:writeAnswerExtras);
  aiCitations · Read: generativeSearch.ts:answerDetail · Worked out: the stance by answerStance from where this website
  sits in named, recommended and warnedAgainst, narrowed by holdProfiles.ts:answersSeenBy; linked pages are cited links
  whose host is this website or a subdomain (pathOnHost); "Who else" by utils/answerBusinesses.ts:otherBusinesses`.
- **Also shown on:** GS3, GS12, GS17 (the same answer opens on each).
- **Against the source:** this part is the source as Hakken saved it. The assistants can't be asked again for free, so
  read the words here and check by eye: is one of the company's brand names in the text, is a tracked website's name in
  it, are the linked pages really links in the answer. Brand names are set per company (Admin → the company → its
  website's profile). Named is decided when the answer is filed: `aiAnswers.named` holds every known website whose name
  the matcher found, and `holdProfiles.ts:answersSeenBy` keeps a website only where one of this company's own names for
  it was among the words found. Change a brand name and old answers count differently.


### GS1. Generative Search (the list of your websites)

- **Address:** `/app/generative-search` · **Opened from:** the main menu, "Generative Search"; the back link on every website page of the section
- **Reads:** `convex/generativeSearch.ts:listGenerativeSites` (no arguments) → tables `companyWebsites` (the company's own websites; tracked websites left out by `isTrackedHold`), `websiteQuestions` (every question, paused ones too, up to `MAX_LIST`), `siteListQuestions` (each question's newest answers, counted when filed), `websites` and the website icons
- **Controls:** no Dates menu here. Search box "Find a website" (address key `q`): matches the start of any word of the address. Every heading sorts: Website (opens A to Z), Questions, Named you and Tracked (most first on the first press). Pager: 25, 50, 75 or 100 rows, opening at 25.
- **Automated tests:** `src/app/(dashboard)/app/generative-search/generativeSearchLook.test.tsx` ("the list of websites"); `convex/generativeSearch.test.ts` ("lists the company's own websites with their newest answers added up", "is closed to a company that switched Generative Search off")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS1.1 | Column: Website | Each website the company owns, by address, with its icon. A tracked website is never a row | Source: none, Hakken's own · Check: the company's own websites in Admin → Manage Companies, owned only | Fetched: none · Saved: `companyWebsites` (relationship OWNED) · Read: `siteAccess.ts:companyHolds`, filtered by `utils/websitePairing.ts:isTrackedHold` · Worked out: one row a held website that isn't tracked | none |
| GS1.2 | Column: Questions | How many questions are on the company's list for the website. Paused questions count too, though no assistant is asked them. Hover: "The questions each assistant is asked" | Source: none, Hakken's own · Check: count the website's questions on GS13 with paused ones included | Fetched: none · Saved: `websiteQuestions` rows `by_hold` · Read: `generativeSearch.ts:questionRows` via `holdLists.ts:holdQuestions(holdId, MAX_LIST)` · Worked out: number of rows, at most 1,000 | GS13 |
| GS1.3 | Column: Named you | For every question, how many assistants named you in their newest answer, added up over the questions. Hover: "Answers that named you, from each assistant's newest answer" | Source: the saved answer · Check: for each question open GS3, take each assistant's newest answer and read its words for one of your business names; count the answers that hold one | Fetched: `seoCollection.ts` question steps (`ai_citation_<engine>` or `ai_app_<engine>`, one a question and assistant at each check), filed by `seoCollectionParse.ts` (`findBrandMentions`) · Saved: `aiAnswers.named`, then `siteListQuestions.engines[].sites[].newest` (`siteListAi.ts:questionEngine`) · Read: `generativeSearch.ts:questionRows` · Worked out: Σ over questions of the assistants on the question whose `newest` stance for your website isn't `NOT_NAMED` | GS2.7 |
| GS1.4 | Column: Tracked | Questions where no newest answer named you but at least one named a tracked website. Hover: "Questions where only tracked websites were named" | Source: the saved answer · Check: as GS1.3, then count the questions where no newest answer names you and one names a tracked website's business name | Fetched: as GS1.3 · Saved: as GS1.3 · Read: `generativeSearch.ts:listGenerativeSites` · Worked out: count of questions with no entry for you in `namedBy` and at least one other website in it | GS2.9 |

- **Links:** the whole row and the website's address open GS2 Mentions for that website, with only the dates carried over (`sharedSiteQuery`).
- **States:** loading shows the table's loading rows. No websites: "No websites yet. Ask us to add the ones you own." A search with no match: the table's "no website matches" line. A website with no questions shows 0, 0 and 0.
- **Against the source:** the counts are built from each assistant's newest answer only. Open GS3 for two or three questions and count by hand from the opened answers' words. An answer older than 90 days has no words kept, so its "named" can't be read again.
- **The eye:** not wired on this list.

### GS2. Generative Search → AI answers → Mentions

- **Address:** `/app/generative-search/[siteId]/mentions` · **Opened from:** a row on GS1; the section menu ("Mentions", first in the group "AI answers"); `/app/generative-search/[siteId]` forwards here; GS3's back link
- **Reads:**
  - `convex/generativeSearch.ts:generativeMentions` (`{ siteId }`) → `websiteQuestions`, `siteListQuestions`, `companyWebsites` (your tracked websites, `siteAccess.ts:myRivals`), `holdProfiles` (business names), website icons
  - `convex/generativeSearch.ts:generativeMentionsSeries` (`{ siteId, from, to, step, websites, engines, prompts }`) → with no question ticked `siteListAiDays` (rows `by_hold_site_day` for each website drawn, and yours); with questions ticked `websiteQuestions` and `aiAnswers` (`by_question`, the dates chosen)
  - The eye: `convex/siteAi.ts:listMentions` (`{ siteId }`) and `convex/siteCharts.ts:siteSeries` (`{ siteId, from, to, step }`)
  - The header and menu: `convex/sites.ts:readMySite` (via `useSite`) → `siteListAiDays` newest row for the menu count
- **Controls:**
  - Website switch in the title (only with two or more owned websites): opens Mentions for the other website, dates kept.
  - Dates menu (`SiteDateRange custom`): This week, Last week, Last 2 weeks, This month, Last month, Last 3 months, Last 6 months, Last 12 months and custom dates. It opens on Last month, or This month for a website with nothing held before last month ended. It changes the chart only. The table always shows the newest answers.
  - Daily, Weekly or Monthly: groups the chart's checks by day, by week from Monday or by month. Each period has its own step (days up to This month and Last month, weeks for 3 and 6 months, months for 12 months); a step chosen by hand goes in the address.
  - Compare with: not offered on this section.
  - Tracked websites (tick list over the chart): every tracked website, by address. Opens with the three named most in the table's newest answers ticked. Each tick adds or takes away that website's line. You are always drawn.
  - Assistants (tick list over the chart): every assistant on the list that has answered something. Opens with all ticked. Each tick changes every line. None ticked: "Tick an assistant in the Assistants menu to draw the chart."
  - Show (tick list in the table): Only tracked websites, Not you or a tracked website, You and tracked websites and Only you. All ticked to start (address key `show`). Each one hides or shows its questions.
  - Search questions (address key `q`): the start of any word of the question.
  - The "On the chart" tick column: up to 10 questions (`MOST_TICKED_QUESTIONS`). Ticking any makes the chart count only those questions' answers. "Clear all" and "Select top 10" sit in the table bar.
  - Sorting: Question (A to Z), You and Tracked (most first). It opens in a hidden order: Only tracked websites, then Not you or a tracked website, then You and tracked websites, then Only you.
  - Pager: 25, 50, 75 or 100 rows.
- **Automated tests:** `generativeSearchLook.test.tsx` ("Mentions", and the "Mentions, as agreed on the canvas" group); `convex/generativeSearch.test.ts` ("gives each question once…", "draws a line for you and each rival asked for…", "counts only the ticked questions' answers…", "adds a check's days up into weeks and months", "never reads another company's website…", "counts at most ten ticked questions at once")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS2.1 | Menu count beside "Mentions" | "n/m": the assistants that named you at least once on the newest day any answer came in, out of the assistants that answered that day. It counts assistants, not questions | Source: the saved answer · Check: on the newest check day, open GS3 for each question and note which assistants named you in any answer that day | Fetched: as GS1.3 · Saved: `aiAnswers`, then `siteListAiDays.ai[]` (`siteListAiDays.ts:countLines`) · Read: `sites.ts:readMySite` → `siteFigures.ts:latestListAi` → `sites.ts:enginesNamed` · Worked out: assistants with `named > 0` / assistants with `asked > 0` on your newest day row | none |
| GS2.2 | Chart: a line a website | For you and each tracked website ticked, how many answers named it in each step, from the assistants ticked. With questions ticked, only those questions' answers count | Source: the saved answer · Check: take every answer in the step from the assistants ticked (GS3 lists them by day) and count those whose words hold the website's business name | Fetched: as GS1.3 · Saved: `aiAnswers.named` (after `holdProfiles.ts:answersSeenBy`), then `siteListAiDays.ai[].named` · Read: `generativeSearch.ts:readGenerativeMentionsSeries` · Worked out: none ticked, Σ `ai[].named` over the ticked assistants of the website's day rows in each step (`siteFigures.ts:bucketOf`); questions ticked, the count of those questions' answers in the step whose `named` holds the website | GS3.4, GS4.5 |
| GS2.3 | Chart: which steps have a point | A point only for a step that holds an answer to one of your questions (your own day row with an answer, or a ticked question's answer). A website named nowhere in such a step draws 0. A step with no answer has no point, and the line runs straight across it | Source: none, Hakken's own · Check: the run days on Admin → the website's Schedules, against the points' dates | Fetched: none · Saved: `siteListAiDays.ai[].asked` on your rows · Read: `readGenerativeMentionsSeries` (`markChecked`) · Worked out: the set of steps holding a day with `asked > 0` | GS4.5 |
| GS2.4 | Chart hover | The step's date, then each line's name ("You", else the tracked website's business name, else its address) and its count | Source: none, Hakken's own · Check: point at a step and compare with GS2.2's count for it | Fetched: none · Saved: none · Read: `SiteLineChart` → `ChartTooltip` · Worked out: the hovered row's values | none |
| GS2.5 | Chart hint | "Each line is a website. Higher up means more answers named it {when}." `{when}` is "in {month}" for This month and Last month, else "from {first day} to {last day}" of the dates chosen. Then "Tick questions in the table to count only those." or how many are ticked | Source: none, Hakken's own · Check: the dates in the Dates menu | Fetched: none · Saved: none · Read: the page · Worked out: the dates chosen, not the days that hold answers | none |
| GS2.6 | Table bar | "From each assistant's newest answer, on {day}." `{day}` is the newest day of any answer to any question. Then the assistants not asked yet: on the list, with no answer to any question | Source: the saved answer · Check: GS3's "Last checked" for the question answered most recently | Fetched: as GS1.3 · Saved: `siteListQuestions.engines[].lastDay` · Read: `generativeSearch.ts:readGenerativeMentions` · Worked out: the largest `lastDay`; waiting = assistants on a question with no `answeredBy` entry anywhere | none |
| GS2.7 | Column: You | How many assistants named you in their newest answer to the question. Hover: "How many assistants named you" | Source: the saved answer · Check: on GS3, the newest answer from each assistant: count those whose words hold your business name | Fetched: as GS1.3 · Saved: `siteListQuestions.engines[].sites[].newest` · Read: `readGenerativeMentions` · Worked out: the assistants on the question whose `newest` for you isn't `NOT_NAMED` | GS1.3, GS3.9 |
| GS2.8 | Column: Tracked | An icon for each tracked website named in the newest answers, the one named by most assistants first, with that count. Hover: its business name, else its address | Source: the saved answer · Check: as GS2.7, for each tracked website's business name | Fetched: as GS1.3 · Saved: as GS2.7 · Read: `readGenerativeMentions` · Worked out: for each tracked website, the assistants whose `newest` names it; sorted by that count | GS3.9 |
| GS2.9 | Show groups | Each question's group from GS2.7 and GS2.8: You above 0 and a tracked website → You and tracked websites; you alone → Only you; tracked websites alone → Only tracked websites; neither → Not you or a tracked website | Source: none, Hakken's own · Check: the rule on three rows | Fetched: none · Saved: none · Read: the page (`kindOf`) · Worked out: the rule above | GS1.4 |
| GS2.10 | Chart's download | A CSV: day, then one column a line drawn, by address | Source: none, Hakken's own · Check: the file's rows against the chart's points | Fetched: none · Saved: none · Read: the page (`toCsv`) · Worked out: the chart's rows | none |

- **Links:** a row, or its question, opens GS3 with the question and the dates. The website's back link opens GS1. The menu opens the section's other pages with the dates.
- **States:** loading draws the table's loading rows. With no questions set up for the website, the section shows "set up questions" in place of the page. With every question paused, a warning says no new answers are coming, over the page. No answer in the dates: the chart card says there isn't enough to draw. A search or Show with no match: "No question matches that." No questions: "No questions yet. Ask us to add the questions your customers put to AI."
- **Against the source:** the assistants can't be asked again for free. Open a question on GS3 and press an answer: its words are what the assistant said, kept 90 days. Read them for your business names (whole words, any case) and each tracked website's. What counts as your name is the business names on the website's profile (Admin → the website → Profile), not its address. In the 7 days after a check the supplier's raw answer is kept too (`seoPullAnswers`). Known reasons to differ: a business written another way than any name on the profile; a page linked without the name in the words (cited, not named); only the first `businessesPerAnswer` names found in an answer are kept (200 by default).
- **The eye:** entry `generativeSearch.mentions` (`convex/utils/sees/screenEntries/generativeSearch.ts`); its findings `aiMentionsFindings` (`convex/utils/sees/own/visibilityMarket.ts`, through `own/generativeSearch.ts`); its data `aiMentionsSeen`, built on the page from `siteAi.ts:listMentions` and `siteCharts.ts:siteSeries` (screen "aiMentions"); tested in `convex/utils/sees/visibilityPeriods.test.ts`.

### GS3. Generative Search → AI answers → Mentions → a question

- **Address:** `/app/generative-search/[siteId]/mentions/question?question=<the words>` · **Opened from:** a row on GS2; a question on GS5 and GS7; Visibility's old `/app/sites/[siteId]/ai/answers?question=` forwards here
- **Reads:**
  - `convex/generativeSearch.ts:generativeQuestion` (`{ siteId, prompt }`) → `websiteQuestions` (`by_hold_prompt`: null when the question isn't on the list), `aiAnswers` (`by_question`, newest first, up to 400 an assistant), `holdProfiles`, `companyWebsites`, website icons
  - Each opened row: `convex/generativeSearch.ts:generativeAnswer` (`{ siteId, prompt, pullId }`) → `aiAnswers` (`by_pull`), `aiAnswerIndex`, `aiAnswerTexts`, `aiAnswerExtras`, `aiCitations` (`siteAnswers.ts:citedSourcesOf`), `holdProfiles`
- **Controls:**
  - Dates menu: none here. The page shows every answer kept, whatever dates are in the address. The dates only travel back to GS2.
  - Tracked websites (tick list over the chart): only the tracked websites named at least once on this question. Opens with the three named most ticked.
  - Assistants (tick list over the chart): the assistants that have answered the question. Opens with all ticked. It changes the chart, the three boxes and the table rows, not the header.
  - Show (tick list in the table, address key `show`): Only tracked websites, You and tracked websites, Only you and Not you or a tracked website. All ticked to start. It changes the table only.
  - No search and no sorting headings: the table is in a fixed order, answers naming only tracked websites first, then You and tracked websites, Only you and neither, each newest first.
  - Pager: 25, 50, 75 or 100 rows. Each row opens in place, closed to start.
- **Automated tests:** `generativeSearchLook.test.tsx` ("A question's own page, as drawn on 25 November 2026"); `convex/generativeSearch.test.ts` ("gives a question's every answer…", "opens one answer with its words…", "never opens another company's question or answer"); `convex/generativePages.test.ts` ("each answer says how it treated you…")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS3.1 | Header: Checked and Last checked | "Checked # times since {first day}": the different days with any answer, from every assistant. "Last checked {day}": the newest of them | Source: saved supplier answer · Record: `ai_citation_<engine>` or `ai_app_<engine>` purchases for the question · Field: the purchase's run day (`seoDataPulls.runDay`) | Fetched: `seoCollection.ts` question steps · Saved: `aiAnswers.day` · Read: `generativeSearch.ts:readGenerativeQuestion` · Worked out: the set of `day` over every answer returned, counted; first and last | GS2.6 |
| GS3.2 | Header: description | "…how # AI assistants answer it": the assistants that have answered it at least once | Source: none, Hakken's own · Check: the assistants ticked on the question (GS15) against those with an answer | Fetched: none · Saved: `websiteQuestions.engines`, `aiAnswers.engine` · Read: `readGenerativeQuestion` · Worked out: engines minus `waiting` | none |
| GS3.3 | Notice: only the newest | "Only each assistant's newest 400 answers are shown." when an assistant has more | Source: none, Hakken's own · Check: count the question's `aiAnswers` rows for one assistant | Fetched: none · Saved: `aiAnswers` · Read: `readGenerativeQuestion` (`cut`) · Worked out: more than `MOST_QUESTION_ANSWERS` rows for one assistant | none |
| GS3.4 | Chart: a line a website | At each day with an answer, how many of the ticked assistants' answers named you and each tracked website ticked | Source: the saved answer · Check: open each answer of that day and read its words for each business name | Fetched: as GS1.3 · Saved: `aiAnswers.named`, read through `holdProfiles.ts:answersSeenBy` · Read: `readGenerativeQuestion` · Worked out: per day, count of answers from ticked assistants with `you` true, or with the website in `rivals` | GS2.2 |
| GS3.5 | Chart: points, hint and hover | One point a day that holds an answer from any assistant, never grouped by week or month. A day answered only by an unticked assistant draws 0. Hint: "Each line is a website, at each check from {first day} to {newest day}." The hover gives the day and each line's count | Source: none, Hakken's own · Check: the table's Checked days with every Show choice ticked | Fetched: none · Saved: none · Read: the page · Worked out: the distinct `day` values of every answer returned, whatever is ticked | none |
| GS3.6 | Box: Named only your tracked websites | Answers from the ticked assistants that named a tracked website and not you. "Out of {count} answers" | Source: the saved answer · Check: read each answer's words and sort it into the four groups by hand | Fetched: as GS1.3 · Saved: `aiAnswers.named` · Read: `readGenerativeQuestion` · Worked out: count of answers of kind Only tracked websites; `{count}` = every answer from the ticked assistants | GS3.9 |
| GS3.7 | Box: Named you | Answers that named you, alone or with a tracked website. Detail: how many named only you | Source: the saved answer · Check: as GS3.6 | Fetched: as GS1.3 · Saved: as GS3.6 · Read: as GS3.6 · Worked out: count of kinds You and tracked websites plus Only you; detail = Only you | none |
| GS3.8 | Box: Named neither you nor a tracked website | Answers that named neither | Source: the saved answer · Check: as GS3.6 | Fetched: as GS1.3 · Saved: as GS3.6 · Read: as GS3.6 · Worked out: count of kind Not you or a tracked website. GS3.6 + GS3.7 + GS3.8 = `{count}` | none |
| GS3.9 | Table: Checked, Assistant, Named, Tracked | Each answer: its day (dd/mm/yy, the whole date on hover), the assistant, a status for its group and the tracked websites it named | Source: the saved answer · Check: the opened row's words | Fetched: as GS1.3 · Saved: `aiAnswers.day`, `engine`, `named` · Read: `readGenerativeQuestion` · Worked out: one row an answer; Named from the rule in GS2.9 | GS2.7, GS2.8 |
| GS3.10 | An opened answer | What it said about you, your pages it linked to, your pages it read (ChatGPT's app only), cards it showed, who else it named and its words. See "Shared part: an opened answer" above | Source: the saved answer · Check: as the shared part above | Fetched: as the shared part above · Saved: as the shared part above · Read: `generativeSearch.ts:generativeAnswer` → `generativeSearch.ts:answerDetail` · Worked out: as the shared part above | GS12.5, GS17.4 |

- **Links:** the back link opens GS2 with the dates. Each row opens its answer in place. In an opened answer, each of your pages linked to opens GS7.
- **States:** no `question` in the address, or a question not on this website's list (another company's too): "That question isn't on this website's list" with the back link. No answer yet: "No assistant has answered this question yet." An answer older than 90 days: "This answer is more than 90 days old, so its words are gone." Assistants not asked yet are named under the chart.
- **Against the source:** this is the page to check named and not named against. Open a row: the words are the answer as saved (`aiAnswerTexts.text`, up to 60,000 letters). Search them for your business names and each tracked website's. The status must agree: named, recommended or warned against comes from a judge that reads each name found (`seoJudgments.ts:judgeStances`), so "Recommended you" against "Named you" is Hakken's own judgment, not the assistant's word. In the 7 days after a check, the raw answer (`seoPullAnswers`) holds the same words and links.
- **The eye:** `SiteSees screen="aiShare" eye="question"`; entry `generativeSearch.question`; its findings from Visibility's share of voice (`VISIBILITY_OWN`, reused in `own/generativeSearch.ts`); its data `shareSeen`, built on the page from this question's answers only; tested in `convex/utils/sees/visibilityPeriods.test.ts` ("yours against the rival named most").

### GS4. Generative Search → AI answers → Businesses

- **Address:** `/app/generative-search/[siteId]/businesses` · **Opened from:** the section menu ("Businesses"); GS5's back link; `/app/generative-search/[siteId]/share-of-voice` and Visibility's old `/app/sites/[siteId]/ai/share-of-voice` and `/ai/businesses` forward here
- **Reads:**
  - `convex/generativeSearch.ts:generativeShare` (`{ siteId, from, to, step }`) → `siteListAiDays` (your rows and each tracked website's, the dates chosen, up to 400 each), `companyWebsites`, `holdProfiles`, website icons
  - `convex/generativeSearch.ts:generativeBusinesses` (`{ siteId }`) → `siteAiApps.ts:readBusinessesRecommended` with `CARD_ENGINES` (ChatGPT and Google AI Mode) → `websiteQuestions` (active only, up to the website's `promptsPerSite`), `aiAnswerIndex` (the newest 4 a question and assistant), `aiAnswerExtras.businesses`, `holdProfiles` (your names), and Local's office checks (`localReads.ts:localSetup`, `officeChecks`, `officeSearches`, `listingsById`)
- **Controls:**
  - Dates menu and Daily, Weekly or Monthly: change GS4.1, GS4.2, the chart and the Share and Up or down columns. They don't change the Cards, Rating or Map columns or GS4.3 and GS4.4, which read the newest answers.
  - Compare with: not offered.
  - Tracked websites (tick list over the chart): every tracked website by business name, else address. Opens with the three named most in the dates. Chart only.
  - Assistants (tick list over the chart): the assistants that answered in the dates. All ticked to start. Chart only: the boxes and the Share column always count every assistant.
  - Show (tick list in the table): two choices, "You and tracked websites" and "Businesses you don't watch". Both ticked to start. Not kept in the address.
  - Search businesses (address key `q`): the start of any word of the name or the address.
  - Sorting: Business (A to Z), Share (opens here, most first), Up or down, Cards, Rating and Map (most first). Blanks go last.
  - Pager: 25, 50, 75 or 100 rows.
- **Automated tests:** `generativeSearchLook.test.tsx` ("Businesses, as drawn on 25 November 2026", with "Share of voice's old address forwards to Businesses, its dates kept"); `convex/generativeSearch.test.ts` ("gives Share of voice each website's count…", "adds Share of voice's checks up into months…"); `convex/generativePages.test.ts` ("reads the cards ChatGPT and Google AI Mode showed…")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS4.1 | Box: Your share | Your share, out of 100, of the times any website you watch (you and your tracked websites) was named in the dates, every assistant. Detail: your share at the newest step against the first ("{now} on {newest}, up from {was} on {first}"), or "Of all the times an assistant named a business {when}" with fewer than two steps | Source: the saved answer · Check: for every answer in the dates (GS3 by day), count the answers naming you and those naming each tracked website; yours ÷ the sum of all of them × 100 | Fetched: as GS1.3 · Saved: `aiAnswers.named` → `siteListAiDays.ai[].named` for each website · Read: `generativeSearch.ts:readGenerativeShare` · Worked out: page's `sharesOf`: your Σ `named` over every step and assistant ÷ Σ over every website watched × 100, rounded | GS5.1 |
| GS4.2 | Box: Your place | Your rank by share among you and your tracked websites. "Out of {count} businesses you watch" counts you too | Source: the saved answer · Check: rank the counts worked out for GS4.1 | Fetched: as GS4.1 · Saved: as GS4.1 · Read: as GS4.1 · Worked out: position of you in the watched rows sorted by share, most first | none |
| GS4.3 | Box: Cards showing you | The newest card-showing answers that showed you as a card. Detail: "Out of the # newest answers that showed cards". "–" when no answer has shown cards | Source: the saved answer · Check: open each active question's newest ChatGPT and Google AI Mode answer on GS3 and read "Cards it showed" for your business | Fetched: `seoCollection.ts` question steps while "AI apps" is on (`ai_app_chatgpt`, `ai_citation_ai_mode`), parsed by `aiShownParse.ts:parseShownAnswer` · Saved: `aiAnswerExtras.businesses` · Read: `siteAiApps.ts:readBusinessesRecommended` via `generativeSearch.ts:generativeBusinesses` · Worked out: for each active question and card assistant, the newest of its 4 newest answers that has an extras row; count those whose cards include you (address matches, or a name of yours longer than 2 letters inside the card's name) | GS5.3 |
| GS4.4 | Box: In the map box, not in AI answers | The tracked searches where your first office is in Google's map box (places 1 to 3), shown only while no newest answer shows you as a card; else 0. Detail: the searches where you're in the map box | Source: a Google search · Search: each tracked search · Country: the website's place · Figure: position of your listing in the map box | Fetched: Visibility's Local map checks (`localReads.ts`) · Saved: Local's office checks (`officeChecks`, `latest.listingIds`) · Read: `readBusinessesRecommended` · Worked out: `inBoxYou` = searches with your place 1 to 3; value = `inBoxYou` when GS4.3 is 0, else 0 | none |
| GS4.5 | Chart: a line a business | Your share and each ticked tracked website's at each step, from the assistants ticked, as whole percents | Source: the saved answer · Check: as GS4.1, one step at a time and only the ticked assistants | Fetched: as GS4.1 · Saved: as GS4.1 · Read: `readGenerativeShare` · Worked out: per step, website's Σ `named` over ticked assistants ÷ Σ over every website watched × 100, rounded. A point only on a step where your own rows hold an answer; the line runs across steps without one. Hover: the step's date and each line as a percent | GS5.5 |
| GS4.6 | Column: Share | GS4.1's figure for each watched business; "–" for a business you don't watch, with the hover "Only you and your tracked websites have a share" | Source: the saved answer · Check: as GS4.1 for each website | Fetched: as GS4.1 · Saved: as GS4.1 · Read: as GS4.1 · Worked out: as GS4.1 | GS5.1 |
| GS4.7 | Column: Up or down | Each watched business's share at the newest step minus at the first, in whole points. Blank with fewer than two steps. Hover: "How much each share went up or down from {first} to {newest}" | Source: the saved answer · Check: GS4.1 for the first step alone and the newest step alone | Fetched: as GS4.1 · Saved: as GS4.1 · Read: as GS4.1 · Worked out: round(newest step's share − first step's share), every assistant | none |
| GS4.8 | Column: Cards | The newest card-showing answers that showed the business as a card, one count a question and assistant. "–" when no answer has shown cards | Source: the saved answer · Check: as GS4.3, for this business | Fetched: as GS4.3 · Saved: `aiAnswerExtras.businesses` · Read: `readBusinessesRecommended` · Worked out: `shownIn`, matched to a watched business by address, or by name with letters and digits only | GS5.3 |
| GS4.9 | Column: Rating | The Google rating ChatGPT's card showed (Google AI Mode's cards carry none), to one decimal | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `chat_gpt_local_businesses` items' `rating.value` | Fetched: as GS4.3 · Saved: `aiAnswerExtras.businesses[].rating` · Read: `readBusinessesRecommended` · Worked out: the first rating found over the 4 newest answers read | GS5.4 |
| GS4.10 | Column: Map | Where the business sits on Google's map for your tracked searches from your first office: "In the map box for #", below it, "Not on the map", or not known when the website has no office set up | Source: a Google search · Search: each tracked search · Country: the website's place · Figure: position of the business's listing on the map | Fetched: Visibility's Local map checks · Saved: Local's office checks and listings · Read: `readBusinessesRecommended` · Worked out: matched to a listing by its address or name; BOX when in places 1 to 3 for any search, with the count of such searches | none |
| GS4.11 | Rows: businesses you don't watch | Every business a card showed that isn't you or a tracked website, after yours by default (no share) | Source: the saved answer · Check: as GS4.3 | Fetched: as GS4.3 · Saved: as GS4.3 · Read: as GS4.3 · Worked out: card rows not matched to a watched business and not yours | none |

- **Links:** a row or its name opens GS5 for that business, by its address or its name where it has none, with the dates.
- **States:** the boxes wait for both reads. No answer in the dates: the chart card says there isn't enough to draw. No card answers: "–" with "No AI answer has shown cards yet." and "There isn't enough to compare yet." No rows: "No business to show yet. Ask us to add the websites you want to track." No match, or a Show choice unticked: "No business matches that."
- **Against the source:** shares and Up or down are Hakken's own sums over the saved answers; check them by counting named answers on GS3 for the same days. Cards and ratings are the supplier's own items: within 7 days of a check, read the raw ChatGPT app answer's `chat_gpt_local_businesses` items; after that, the opened answer's "Cards it showed" on GS3 (90 days). Known reasons to differ: share counts only websites you watch, not every business named; cards count active questions only, shares paused ones too; Google AI Mode's cards are names only.
- **The eye:** `SiteSees screen="aiShare" eye="businesses"`; entry `generativeSearch.businesses`; findings `businessesFindings` (`convex/utils/sees/own/generativeSearch.ts`); data `businessesSeen` (`eyeData/generativeSearch.ts`), from the share lines and the cards; tested in `convex/utils/sees/generativeSearchPeriods.test.ts`.

### GS5. Generative Search → AI answers → Businesses → a business

- **Address:** `/app/generative-search/[siteId]/businesses/business?business=<address or name>` · **Opened from:** a row on GS4; on Brand radar → Websites AI cites, a tracked website's row
- **Reads:**
  - `convex/generativeSearch.ts:generativeBusiness` (`{ siteId, business }`) → `companyWebsites` and `holdProfiles` (is it you or a tracked website), `siteListQuestions` (each question's newest answer from each assistant), `websiteQuestions` (active, for cards), `aiAnswerIndex` (the newest 1 a question, ChatGPT and Google AI Mode), `aiAnswerExtras`
  - `convex/generativeSearch.ts:generativeShare` (`{ siteId, from, to, step }`), as GS4
- **Controls:** Dates menu and Daily, Weekly or Monthly change GS5.1, GS5.2 and the chart only. Assistants tick list over the chart (all answering in the dates ticked). Search questions (`q`). Sorting: Question (A to Z), Checked (opens here, newest first), Assistant, How and You too. Pager. "Open the website" opens the business's own website in a new tab.
- **Automated tests:** `generativeSearchLook.test.tsx` ("A business, as drawn on 25 November 2026": its look, how each answer showed it, a business no answer names or shows); `convex/generativePages.test.ts` ("a rival's page: each newest answer that named it or showed its card…", "a business nobody watches opens from its card alone…")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS5.1 | Box: Its share | As GS4.1 for this business; "–" with "Only you and your tracked websites have a share" for one you don't watch | Source: the saved answer · Check: as GS4.1 | Fetched: as GS4.1 · Saved: as GS4.1 · Read: `readGenerativeShare` · Worked out: as GS4.1 | GS4.6 |
| GS5.2 | Box: Named | Times an answer named it in the dates, every assistant ("Times an AI answer named it {when}"). "–" for a business you don't watch | Source: the saved answer · Check: count the answers in the dates whose words hold its business name | Fetched: as GS1.3 · Saved: `siteListAiDays.ai[].named` on its rows · Read: `readGenerativeShare` · Worked out: Σ `named` over every step and assistant | GS2.2 |
| GS5.3 | Box: Cards | The newest card answers that showed its card; detail out of those that showed any card | Source: the saved answer · Check: as GS4.3 for this business | Fetched: as GS4.3 · Saved: `aiAnswerExtras.businesses` · Read: `generativeSearch.ts:readGenerativeBusiness` (`appAnswers(…, 1, engine)`) · Worked out: for each active question and card assistant, the single newest answer, only if it has an extras row; count those showing it | GS4.8 |
| GS5.4 | Box: Rating | The first card's rating, to one decimal, and its reviews | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `chat_gpt_local_businesses` items' `rating.value` and `reviews_count` | Fetched: as GS4.3 · Saved: `aiAnswerExtras.businesses[].rating`, `reviews` · Read: `readGenerativeBusiness` · Worked out: the first matching card found, ChatGPT before Google AI Mode | GS4.9 |
| GS5.5 | Chart: its share against yours | Your share and its share at each step from the ticked assistants. Hidden for you and for a business you don't watch | Source: the saved answer · Check: as GS4.5 | Fetched: as GS4.1 · Saved: as GS4.1 · Read: `readGenerativeShare` · Worked out: as GS4.5 for two lines | GS4.5 |
| GS5.6 | Table: Question, Checked, Assistant, How, You too | Each question's newest answer from each assistant that named it (from the counted rows) or showed its card. How: "Named", "Card only" or "Named, with a card". You too: whether the same answer named you (left off on your own page) | Source: the saved answer · Check: open the question on GS3, the assistant's newest answer, and read its words and cards | Fetched: as GS1.3 and GS4.3 · Saved: `siteListQuestions.engines[]` (`newest`, `lastDay`), `aiAnswerExtras.businesses` · Read: `readGenerativeBusiness` · Worked out: a row a question and assistant where named or card; Checked is the counted rows' `lastDay`, even for a card row | GS2.7, GS2.8 |

- **Links:** a question opens GS3 with the dates. The back link opens GS4. "Open the website" opens `https://<its address>`.
- **States:** no `business` in the address, or nothing on the list names or shows it: "No AI answer names or shows that business". No answers: "None of the newest answers named it or showed its card."
- **Against the source:** as GS4. A business you don't watch is matched by address or by its name in letters and digits; two businesses with the same name are one row.
- **The eye:** `SiteSees screen="aiShare" eye="business"`; entry `generativeSearch.business`; findings `businessFindings` (`own/generativeSearch.ts`); data `businessSeen`; tested in `generativeSearchPeriods.test.ts`.

### GS6. Generative Search → AI answers → Your pages

- **Address:** `/app/generative-search/[siteId]/your-pages` · **Opened from:** the section menu ("Your pages"); GS7's back link; Visibility's old `/app/sites/[siteId]/ai/sources` and `/ai/read` forward here
- **Reads:**
  - `convex/generativePages.ts:generativePages` (`{ siteId }`) → `siteFigures.ts:citedPagesOf` (`siteCitedPages`, the first 100 questions on the list, each assistant, up to 200 pages a question) and `siteAiApps.ts:readNotCitedPages` (ChatGPT's 4 newest app answers a question: `aiAnswerIndex`, `aiAnswerExtras.read`, `aiCitations`)
  - `convex/generativePages.ts:generativeLinks` (`{ siteId, from, to, step }`) → `siteListAiDays` (yours and each tracked website's, up to 400 each)
  - `convex/generativePages.ts:generativePageLinks` (`{ siteId, from, to, step, pages }`), only with pages ticked → `siteCitedPages`, `aiAnswers` (up to 60 an assistant and question), `aiCitations`
- **Controls:** Dates menu and Daily, Weekly or Monthly change the chart only. The boxes and the table are not in dates. Assistants tick list over the chart (all answering in the dates ticked). The "On the chart" tick column: up to 10 pages (`MOST_TICKED_PAGES`); ticking any draws a line a page in place of the three shares. "Clear all" and "Select top 10". Search pages (`q`). Sorting: Page (A to Z), Linked (opens here), Assistants, Read and Link rate (most first). Pager.
- **Automated tests:** `generativeSearchLook.test.tsx` ("Your pages, as drawn on 25 November 2026"); `convex/generativePages.test.ts` ("lists each page linked to…", "counts who got the links at each check…", "draws a ticked page's links at each check, and refuses more than ten pages", "tracking the same website, its questions never show or count…")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS6.1 | Box: Pages linked | Your pages any answer has linked to, ever. Detail: the links in all | Source: the saved answer · Check: open answers on GS3 and list "Your pages it linked to"; count the different pages and the answers | Fetched: as GS1.3; sources from the supplier's `annotations` (`direct_url`, else `url`) for a model, or `sources` for an app or AI Mode · Saved: `aiCitations` (kind SOURCE, resolved to your website), then `siteCitedPages.times` (`siteRankings.ts:recountCitedPage`, up to 2,000 citations read) · Read: `generativePages.ts:readGenerativePages` · Worked out: pages with `linked > 0`; Σ `linked` | GS6.4 |
| GS6.2 | Box: Link rate | Of the times ChatGPT's app read one of your pages, how often that answer then linked to it. Detail "Linked {count} of the {of} times ChatGPT read your pages" | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `search_results` (pages read) beside `sources` (pages linked) | Fetched: `ai_app_chatgpt` while "AI apps" is on · Saved: `aiAnswerExtras.read` (up to 50 a answer), `aiCitations` · Read: `siteAiApps.ts:readNotCitedPages` · Worked out: Σ `readLinked` ÷ Σ `read` over your pages × 100 | GS7.3 |
| GS6.3 | Box: Read most, linked least; Beats you most often | The page with the most reads that ended without a link. The website ChatGPT linked most in answers that read one of your pages | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `search_results` and `sources` | Fetched: as GS6.2 · Saved: as GS6.2 · Read: as GS6.2 (`beatsYou`) · Worked out: max of `read − readLinked`; the host counted most in those answers' sources, yours left out | GS7.4 |
| GS6.4 | Table: Page, Linked, Assistants, Read, Link rate | Each page of yours an answer linked to or ChatGPT read, by its address in blue. Linked: answers that linked to it, all time. Assistants: how many different assistants linked to it (their names on hover). Read and Link rate: ChatGPT's app only | Source: the saved answer · Check: as GS6.1 and GS6.2 for one page | Fetched: as GS6.1 and GS6.2 · Saved: `siteCitedPages`, `aiAnswerExtras.read` · Read: `readGenerativePages` · Worked out: rows merged by path; Linked = Σ `times`; Link rate = `readLinked ÷ read` | GS7.1, GS7.2, GS7.3 |
| GS6.5 | Chart: Who gets the links | At each step, the share of every link the answers gave that went to your pages, to tracked websites' pages and to other websites, from the ticked assistants | Source: the saved answer · Check: for every answer in the step, list its links and sort them into yours, a tracked website's and other | Fetched: as GS6.1 · Saved: `siteListAiDays.ai[].linked` (on each website's rows) and `.links` (every link, on your rows), by `siteListAiDays.ts:countLines` · Read: `generativePages.ts:readGenerativeLinks` · Worked out: yours = round(Σ your `linked` ÷ Σ `links` × 100); tracked = the same for their `linked`; other = 100 − the two. Points only on steps holding an answer | none |
| GS6.6 | Chart: pages ticked | With pages ticked, a line a page: the answers in each step that linked to it, from the ticked assistants | Source: the saved answer · Check: as GS6.1, for each step | Fetched: as GS6.1 · Saved: `aiAnswers`, `aiCitations` · Read: `generativePages.ts:generativePageLinks` · Worked out: for each of your questions and assistants that ever linked to the page, its answers in the dates (up to 60), counted when a link points at the page | GS7.5 |

- **Links:** a row or its page opens GS7 with the dates.
- **States:** "Links are counted from your first 100 questions." is added to the table's description when the list holds more than 100 questions or one question links to more than 200 pages (`siteFigures.ts:citedPagesOf`; the screen writes 100 itself, not from the constant). No reads: "ChatGPT hasn't read your pages yet" under Link rate. No rows: "No AI answer has linked to or read your pages yet." No match: "Nothing matches that search."
- **Against the source:** links come from the supplier's own source lists. Open an answer on GS3: "Your pages it linked to" lists them. Reads are only known for ChatGPT's app and only while "AI apps" is on. Known reasons to differ: Linked is every answer ever kept, while the chart is the dates chosen; links to your site on a subdomain count as yours; a page with a trailing slash and without one is one page.
- **The eye:** `SiteSees screen="aiSources" eye="yourPages"`; entry `generativeSearch.yourPages`; findings `yourPagesFindings`; data `yourPagesSeen`; the bubble's `seen` comes from the read (`data.seen`); tested in `generativeSearchPeriods.test.ts`.

### GS7. Generative Search → AI answers → Your pages → one of your pages

- **Address:** `/app/generative-search/[siteId]/your-pages/page?page=<path>` · **Opened from:** a row on GS6; a page in an opened answer (GS3, GS12); a page of yours in GS7's own "Linked instead" view
- **Reads:**
  - `convex/generativePages.ts:generativePage` (`{ siteId, page }`) → `siteCitedPages` (your questions that ever linked to it), `aiAnswers` (newest 60 a question and assistant), `aiCitations` and `siteAiPageDetail.ts:readAiPageDetail` (ChatGPT's 4 newest app answers a question: `aiAnswerIndex`, `aiAnswerExtras.read`)
  - `convex/generativePages.ts:generativePageLinks` (`{ siteId, from, to, step, pages: [page] }`)
- **Controls:** Dates menu and Daily, Weekly or Monthly change the chart only. Assistants tick list (only those that linked to it in the dates). A two-way switch over the table: "Answers · {count}" and "Linked instead · {count}". Search (`q`) on either view. Sorting: Answers by Question, Checked (opens here, newest first), Assistant and This page; Linked instead by Page, Whose and Times (opens here). Pager on each. "Open the page" opens the live page.
- **Automated tests:** `generativeSearchLook.test.tsx` ("One of your pages, as drawn on 25 November 2026": its look, its two lists, each page linked instead named by its address); `convex/generativePages.test.ts` ("one page: every answer that linked to it or read it…", "can't open any of these pages for a website it doesn't hold")
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS7.1 | Box: Linked | Answers in the table that linked to it. Detail: by how many assistants | Source: the saved answer · Check: open each of those answers on GS3 and find this page under "Your pages it linked to" | Fetched: as GS6.1 · Saved: `aiCitations`, `siteCitedPages` · Read: `generativePages.ts:generativePage` · Worked out: count of rows with `linked`; the different assistants among them | GS6.4 |
| GS7.2 | Box: Read by ChatGPT | ChatGPT app answers that read this page | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `search_results[].url` | Fetched: as GS6.2 · Saved: `aiAnswerExtras.read` · Read: `siteAiPageDetail.ts:readAiPageDetail` · Worked out: count of those answers holding the page | GS6.4 |
| GS7.3 | Box: Link rate | Of those reads, how many then linked to it | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `search_results` beside `sources` | Fetched: as GS6.2 · Saved: as GS7.2 · Read: as GS7.2 · Worked out: `cited ÷ read × 100` | GS6.4 |
| GS7.4 | Box: Linked instead | The address linked most when ChatGPT read this page and didn't link to it | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `sources` of the answers that read it | Fetched: as GS6.2 · Saved: `aiCitations` · Read: `readAiPageDetail` (`instead`) · Worked out: other pages in those answers' sources, counted, most first | none |
| GS7.5 | Chart: Links to this page | A line an assistant: the answers in each step that linked to it | Source: the saved answer · Check: as GS7.1, by step | Fetched: as GS6.1 · Saved: `aiAnswers`, `aiCitations` · Read: `generativePageLinks` · Worked out: as GS6.6. Steps come from your own day rows, so a step with an answer but no link draws 0 | GS6.6 |
| GS7.6 | Table: Answers | Each answer that linked to it, from your questions (newest 60 a question and assistant), and each ChatGPT app answer that read it. This page: Linked, or Read, not linked | Source: the saved answer · Check: open the question on GS3 and the answer of that day | Fetched: as GS6.1 and GS6.2 · Saved: `aiAnswers`, `aiCitations`, `aiAnswerExtras.read` · Read: `generativePage` · Worked out: links first; a ChatGPT read is added unless the same question and day is already there linked | none |
| GS7.7 | Table: Linked instead | Pages linked in its place, by address: yours open GS7, another website's is an outside link to the live page (`ExternalUrlCell`, short address). Whose: Yours, or the website's address. Times | Source: saved supplier answer · Record: `ai_app_chatgpt` · Field: `sources` | Fetched: as GS6.2 · Saved: `aiCitations` · Read: `readAiPageDetail` · Worked out: as GS7.4 | none |

- **Links:** the back link opens GS6. A question opens GS3. A page of yours in Linked instead opens GS7 for it; another website's page opens on that website. "Open the page" opens the live address.
- **States:** no `page` in the address, or no answer linked to or read it: "No AI answer has linked to or read that page". Empty views: "No answer has linked to this page or read it." and "Nothing was linked in its place."
- **Against the source:** as GS6. A link counts when its host is yours (subdomains too) and its path matches, with or without a closing slash.
- **The eye:** `SiteSees screen="aiPage" eye="yourPage"`; entry `generativeSearch.yourPage`; findings `yourPageFindings`; data `yourPageSeen`; the bubble's `seen` comes from the read (`data.seen`); tested in `generativeSearchPeriods.test.ts`.

### GS8. Generative Search → AI answers → Fan-out queries

- **Address:** `/app/generative-search/[siteId]/fan-out` (`?question=<words>` opens with only that question ticked in the
  Question tick list) · **Opened from:** the section menu; the old addresses in "Forwards"
- **Reads:** `convex/siteAngles.ts:listAngles` (siteId) → `readListAngles` → tables `websiteQuestions` (the hold's
  questions, `holdLists.ts:holdQuestions`), `websiteKeywords` (the hold's searches, for Tracked), `fanOutAngleLists`,
  `fanOutAngles` (index `by_hold_seen`, most times seen first), `fanOutQueryChoices` (searches the company added or
  deleted, `promptFanOut.ts:choicesOf`), `fanOutPageJudgments`, `seoKeywordIntents` (intent of each row's lead wording),
  `siteCrawls`. The limits come from `fanOutLimits.ts:readFanOutLimits`.
  The angles behind it are built after each collection by `convex/fanOutAngles.ts:rebuildHoldAngles` from
  `promptFanOutQueries` (and Google's AI Overviews' searches through `aiOverviewFanOuts.ts:topicFanOuts` when bought).
- **Writes from this screen:** `convex/siteFanOutTracking.ts:trackSiteFanOutQuery`,
  `convex/siteFanOutChanges.ts:removeSiteFanOutQuery`, `restoreSiteFanOutQuery`. See "Cost or source screens".
- **Controls:**
  - The Dates menu in the website header: **changes nothing on this page.** The chart is marked undated
    (`SiteChartCard dated={false}`) and the read takes no dates.
  - Chart: **Intent** tick list. Choices are only the intents present among the searches the assistants ran, in this
    order: Commercial (BUYING), Informational (RESEARCHING), Brand (BRANDED), Irrelevant (IRRELEVANT), Unknown (OTHER),
    Not judged yet (no intent saved). "Every intent" to start. Unticking one removes its part of every bar.
  - Table: **Show** tick list: "Run by the assistants" and "Added by you". Both ticked to start. Unticking one hides
    those rows.
  - Table: **Assistant** tick list: every assistant in `assistants` (below). "Every assistant" to start. A row shows
    when any ticked assistant ran it. Rows added by you always show while "Added by you" is ticked.
  - Table: **Question** tick list: every tracked question that has a row, A to Z. "Every question" to start, or only
    the question in `?question=`.
  - Table: search box "Find a search…": matches word starts in the search, its question and its other wordings.
  - Track tick, pencil and bin: only for someone who can change the company's data, and only on the company's own
    website (`own`). People who can only read see a read-only Tracked
    column instead.
  - Download (table bar): every row as sorted and filtered, columns Search, Other wordings, Question, Intent,
    Assistants, Times run, Last run, Tracked.
- **Automated tests:** `src/app/(dashboard)/app/generative-search/[siteId]/fan-out/page.test.tsx`,
  `generative-search/generativeSearchLook.test.tsx` (unconfirmed which parts), `convex/siteFanOut.test.ts`,
  `convex/siteFanOutChanges.test.ts`, `convex/fanOutAngles.test.ts`, `convex/fanOutLimits.test.ts`,
  `convex/fanOutMoves.test.ts`, `convex/promptFanOut.test.ts`, `convex/seoFanOut.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

**Which assistants.** `listAngles` returns `assistants` = ChatGPT, Perplexity, Gemini and Claude
(`seoAiEngines.ts:MODEL_ENGINES`), always, plus "Google's AI Overviews" only when some row holds one of its searches.
Google AI Mode shows no searches, so it never appears here. A question's searches are read only from the assistants it
is asked of (`fanOutAngles.ts:questionWordings`). Searches come from every assistant that ran them while answering one of
the website's tracked questions. Only the Track tick, and the rank on the row's page, are about Google.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS8.1 | Header and Add a search | Title, description and the orange Add a search button on the company's own website | Source: none, Hakken's own · Check: on the company's own website the button shows and opens GS9 with the dates kept; on a tracked website it's missing; for someone who can only read it's missing | Fetched: nothing · Saved: nothing · Read: `siteAngles.ts:listAngles` (`own`) · Worked out: button drawn only when `own`; `PagePrimaryAction` takes itself off for a reader | none |
| GS8.2 | Not grouped yet line | "These searches are grouped into topics after each collection; the first grouping has not run yet." | Source: none, Hakken's own · Check: on three websites, the line shows only where `fanOutAngleLists` has no row for the hold or its `rebuiltAt` is 0, and the table is empty then | Fetched: nothing · Saved: `fanOutAngleLists.rebuiltAt` (by `fanOutAngles.ts:rebuildHoldAngles`) · Read: `siteAngles.ts:readListAngles` · Worked out: shown when there's no list row or `rebuiltAt` is 0 | none |
| GS8.3 | Undo notice | "You deleted “{search}”." with Undo, straight after a delete | Source: none, Hakken's own · Check: delete a search and press Undo; every wording of its topic is back in GS8.5 and ticked again if it was ticked and there's room | Fetched: nothing · Saved: `fanOutQueryChoices.removed` and `.topic` (cleared by `siteFanOutChanges.ts:restoreSiteFanOutQuery`); `websiteKeywords.isActive` · Read: `siteAngles.ts:readListAngles`, after `fanOutAngles.ts:rebuildHoldAngles` runs at once · Worked out: the table's rows less those with a `removed` choice | none |
| GS8.4 | Chart: Searches each assistant ran | One stacked bar per assistant in `assistants`; each part counts the table's rows of one intent that this assistant ran | Source: none, Hakken's own · Check: download the table with every tick list full and no search; for three assistant and intent pairs, count the rows run by the assistants whose Assistants hover names that assistant and whose Intent is that intent; each count is that part of the bar | Fetched: each answer's searches (`seoCollectionParse.ts:writeFanOutQueries`); intents judged by `seoFiling.ts:judgeKeywordsLater` · Saved: `fanOutAngles.engines`; `seoKeywordIntents.intent` of the row's lead wording · Read: `siteAngles.ts:readListAngles` · Worked out: per assistant and intent, a count of rows not added by you whose `engines` hold the assistant and whose intent is that intent (`fan-out/page.tsx`, `chartRows`). It ignores the search box and tick lists. A row run by three assistants counts in three bars, so the parts don't add up to the row count | none |
| GS8.5 | Table: All searches | One row a topic: a search an assistant ran and the ways of wording it, under one question; then the searches the company added that no assistant ran, newest first. Bar line: "Click a search to see the question behind it." and "You're tracking N searches. You can track up to L." | Source: saved supplier answer · Record: `ai_citation_<engine>` or `ai_app_<engine>` · Field: `result[0].fan_out_queries` (for Google's AI Overviews: Record: `ai_overview_fan_out` · Field: `items[].fan_out_queries`) | Fetched: `seoCollection.ts:questionSteps` asks each tracked question; `seoCollectionParse.ts:writeFanOutQueries` files up to `fanOutPerAnswer` searches an answer · Saved: `promptFanOutQueries.query` and `.queryText`, grouped into `fanOutAngles.wordings`; searches deleted or added in `fanOutQueryChoices` · Read: `siteAngles.ts:readListAngles` (index `by_hold_seen`, up to `anglesShown` rows) · Worked out: one row per topic, where wordings with the same words that matter, singular, in any order are one topic (`utils/fanOutAngle.ts:angleOf`); less questions no longer tracked and wordings with a `removed` choice (`topic` takes every wording of the topic); then the rows with `fanOutQueryChoices.own` true. Opens sorted by Times run, most first; 25 rows a page to start | none |
| GS8.6 | Column: Assistants | How many assistants ran this search or one worded like it. Hover on the figure names them | Source: saved supplier answer · Record: `ai_citation_<engine>` or `ai_app_<engine>` · Field: `result[0].fan_out_queries`, one record per assistant | Fetched: `seoCollectionParse.ts:writeFanOutQueries` · Saved: `promptFanOutQueries.engine` per wording; `fanOutAngles.engines` · Read: `siteAngles.ts:readListAngles` · Worked out: the distinct engines over the row's wordings, only from the assistants the question is asked of (`fanOutAngles.ts:questionWordings`); after a delete, the engines of the wordings left; "–" for a search added by you | none |
| GS8.7 | Column: Times run | How many answers ran this search or one worded like it | Source: saved supplier answer · Record: `ai_citation_<engine>` or `ai_app_<engine>` · Field: `result[0].fan_out_queries` (count the answers whose list holds one of the row's wordings) | Fetched: `seoCollectionParse.ts:writeFanOutQueries` · Saved: `promptFanOutQueries.timesSeen`, one a new answer and never twice for a re-read one (checked against `promptFanOutDays` by pull); then `fanOutAngles.timesSeen` · Read: `siteAngles.ts:readListAngles` · Worked out: sum over the row's wordings of `timesSeen` for (question, engine, place), for each engine the question is asked of. All time, not the dates. Shared by every company asking the same words from the same place. To recount: `promptFanOutDays` rows for (question, wording), kept 12 months | none |
| GS8.8 | Column: Last run | The newest day an assistant ran this search or one worded like it, as a number date | Source: saved supplier answer · Record: `ai_citation_<engine>` or `ai_app_<engine>` · Field: `result[0].fan_out_queries` (the newest answer holding a wording; its day is the request's run day) | Fetched: `seoCollectionParse.ts:writeFanOutQueries` (`day` is `seoDataPulls.runDay`) · Saved: `promptFanOutQueries.lastSeenDay`; `fanOutAngles.lastSeenDay` · Read: `siteAngles.ts:readListAngles` · Worked out: the latest of the wordings' `lastSeenDay`. It's the day of the answer, not of the collection. An older answer filed late never moves it back | none |
| GS8.9 | Column: Track (or Tracked, read only) | Ticked when any wording of the row is an active search on the website's tracked searches. Tinted row when tracked | Source: none, Hakken's own · Check: for three rows, the tick is on exactly when some wording is an active `websiteKeywords` row for the hold; then count the hold's rows with `addedFrom` "AI_SEARCH" and `isActive` against the bar line | Fetched: nothing · Saved: `websiteKeywords.isActive` and `.addedFrom` (by `siteFanOutTracking.ts:trackSiteFanOutQuery`); limit `fanOutLimits.fanOutTrackedPerSite` · Read: `siteAngles.ts:readListAngles` (`tracked`, `tracking`) · Worked out: ticked when any wording is active on the hold's list, whoever added it. The bar line counts only active rows with `addedFrom` "AI_SEARCH" (`promptFanOut.ts:tickedCount`). At the limit an unticked box is greyed and its hover says "All {limit} tracked. Untick one to track “{search}”." | none |
| GS8.10 | Pencil and bin | Pencil opens GS10 with the question and search in the address. Bin opens a yes-or-no: "Delete this search?" naming the search and its question | Source: none, Hakken's own · Check: the pencil's address carries the row's question and search; the bin's yes takes the row off and shows GS8.3; Keep it changes nothing | Fetched: nothing · Saved: `fanOutQueryChoices.removed` and `.topic` (by `siteFanOutChanges.ts:removeSiteFanOutQuery`) · Read: `siteAngles.ts:readListAngles` · Worked out: none | GS10 |
| GS8.11 | Download | A CSV of the rows as filtered and sorted | Source: none, Hakken's own · Check: the CSV has the table's rows in the table's order across every page, with the same filters | Fetched: nothing · Saved: nothing · Read: the rows on screen (`ListDownload`) · Worked out: the rows as filtered and sorted | none |

- **Links:** a row, or its search, opens **Visibility's** keyword page `/app/sites/[siteId]/keywords/keyword?keyword=…&back=…`
  (`siteRecordLinks.ts:useSiteRecordHref`, kind "keyword"). That page shows the question behind it, who ran it, other
  wordings, intent, the page judged to answer it, the answer each assistant was writing when it ran it
  (`siteAngles.ts:keywordAngle`) and where the website ranks on Google. It's outside Generative Search, needs
  Visibility switched on, and its Back goes to Visibility → Keywords, not back here (the way back is followed only when
  it's a `/app/sites/` address). Add a search opens GS9. A pencil opens GS10. GS8.5 to GS8.9 show on that page too:
  Visibility's keyword page, VI7.
- **States:** loading (table skeleton); no questions set up → the section layout shows the "set up questions" empty
  state in place of the page; every question paused → warning notice, page still shown; not grouped yet (GS8.2); no
  rows → "No fan-out queries yet. The next check records them."; filters leave none → "No search matches that.";
  chart with no searches run → the card's "not enough data" state; a failed track, delete or undo → a message ("Could
  not change that. Try again.", "The search couldn't be deleted. Try again.", "The search couldn't be brought back. Try
  again.").
- **Against the source:** a search's own source is the list of searches the supplier returned with each answer
  (`seoCollectionParse.ts:writeFanOutQueries`, up to `sharedLimits.ts:fanOutPerAnswer` = 50 an answer by default). The
  client app never shows that raw list. To check a row, open its page (Visibility keyword page): it shows the answer each
  assistant was writing when it last ran the search. A super admin can read the same list per question in Admin →
  Companies → the company → Websites → AI searches. Known reasons for differences: wordings past
  `wordingsPerAngle` (25) or searches past `searchesPerEngine` (100) a question and assistant are left off; a deleted
  search never comes back; another company asking the same words from the same place adds to Times run, because
  `promptFanOutQueries` is shared by question, engine and place.
- **The eye:** `SiteSees section="generativeSearch" eye="fanOut"`, stand-in from `listAngles`'s `seen`
  (`utils/sees/aiAnswers.ts:anglesSees`). Screen entry `utils/sees/screenEntries/generativeSearch.ts`
  "generativeSearch.fanOut". Own findings `utils/sees/own/generativeSearch.ts:fanOutFindings` (searches not in Google's
  top 100 and in the top 10, from each row's `position`, which the page itself no longer shows). Fixture test
  `convex/utils/sees/generativeSearchPeriods.test.ts` (`said("generativeSearch.fanOut", ANGLES)`).

### GS9. Generative Search → AI answers → Fan-out queries → Add a search

- **Address:** `/app/generative-search/[siteId]/fan-out/add` · **Opened from:** GS8's Add a search
- **Reads:** `convex/generativeAsk.ts:trackedQuestions` (siteId) for the Question choices; `convex/siteAngles.ts:listAngles`
  (siteId) for the tracking count.
- **Writes:** `convex/siteFanOutChanges.ts:addSiteFanOutQuery` (siteId, prompt, queryText).
- **Controls:** Search field (required, placeholder "ux design agency london"). Question drop-down: every tracked
  question, the newest added first, the newest chosen to start. Save "Add the search" is greyed until both are filled.
  Back "Fan-out queries" returns to GS8 with the dates.
- **Automated tests:** `generative-search/clientChangesLook.test.tsx` ("Add a search"), `convex/siteFanOutChanges.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS9.1 | Notice | "You're tracking N searches. You can track up to L." | Source: none, Hakken's own · Check: count the hold's `websiteKeywords` rows with `addedFrom` "AI_SEARCH" and `isActive`; L is the website's `fanOutTrackedPerSite` | Fetched: nothing · Saved: `websiteKeywords.addedFrom` and `.isActive`; `fanOutLimits.fanOutTrackedPerSite` · Read: `siteAngles.ts:listAngles` (`tracking`) · Worked out: count by `promptFanOut.ts:tickedCount`; limit by `fanOutLimits.ts:readFanOutLimits` (the website's own, else the company's, else the platform's, fallback 200) | GS8, GS10 |
| GS9.2 | Question drop-down | The tracked questions, newest first | Source: none, Hakken's own · Check: the choices are GS13's rows, paused ones too, newest added first, with the newest chosen | Fetched: nothing · Saved: `websiteQuestions.prompt` and `.createdAt` · Read: `generativeAsk.ts:trackedQuestions` · Worked out: sorted by `createdAt`, newest first | GS13 |
| GS9.3 | Save | Adds the search under the question, tracked at once while there's room | Source: none, Hakken's own · Check: after saving, GS8 shows the search under "Added by you" with "–" for Assistants, Times run and Last run, ticked when there was room | Fetched: nothing · Saved: `fanOutQueryChoices.own` true (by `siteFanOutChanges.ts:addSiteFanOutQuery`); a `websiteKeywords` row with `addedFrom` "AI_SEARCH" when there's room, else a `fanOutFirstChecks` row · Read: `siteAngles.ts:readListAngles` (`added`) · Worked out: ticked when the count is under `fanOutTrackedPerSite` (`promptFanOut.ts:tickIfRoom`) | GS8 |

- **Links:** Back to GS8; after a save, GS8.
- **States:** no tracked questions → "Add a question on Tracked AI searches first…" in place of the form; someone who
  can only read → "Your account can read Generative Search, not change it." in place of the form; refused → the reason
  under the form ("That search is already on this question's list.", "That question isn't tracked for this website.",
  "Only your own websites' searches can be changed.").
- **Against the source:** nothing is asked of a source when saving. The new search's Google position comes at the next
  monthly collection.
- **The eye:** not wired (a page with fields).

### GS10. Generative Search → AI answers → Fan-out queries → Change the search

- **Address:** `/app/generative-search/[siteId]/fan-out/change?question=<question>&search=<search>` ·
  **Opened from:** the pencil on a GS8 row
- **Reads:** `convex/siteAngles.ts:listAngles` (siteId): finds the row whose question and search match the address.
- **Writes:** `convex/siteFanOutChanges.ts:changeSiteFanOutQuery` (siteId, prompt, from, queryText).
- **Controls:** Search field, starting from the row's words, hint "For “{question}”". Save is greyed while loading,
  while empty and while the words are the same as the old search in lower case.
- **Automated tests:** `generative-search/clientChangesLook.test.tsx` (unconfirmed whether this page has its own block),
  `convex/siteFanOutChanges.test.ts` ("a change takes the old search off for good…").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS10.1 | Notice | "You're tracking N searches. You can track up to L." | Source: none, Hakken's own · Check: as GS9.1 | Fetched: none · Saved: as GS9.1 · Read: as GS9.1 · Worked out: as GS9.1 | GS8, GS9  |
| GS10.2 | Search field and Save | The search's words, to change | Source: none, Hakken's own · Check: after saving, the old search and every wording of its topic are gone from GS8; the new words show under "Added by you", ticked if the old one was tracked and there's room | Fetched: nothing · Saved: `fanOutQueryChoices` (old wordings `removed` and `topic`, the new one `own`), by `siteFanOutChanges.ts:changeSiteFanOutQuery`; `websiteKeywords` · Read: `siteAngles.ts:readListAngles` · Worked out: none | GS8 |
| GS10.3 | Gone | "That search isn't on this question's list any more." | Source: none, Hakken's own · Check: put a `search` in the address that isn't on GS8 under that question; the line shows | Fetched: nothing · Saved: nothing · Read: `siteAngles.ts:listAngles` · Worked out: no row whose question and search match the address | GS8 |

- **Links:** Back "Fan-out queries" to GS8; after a save, GS8.
- **States:** loading (field greyed); gone (GS10.3); read only; refused ("That search isn't on this question's list.",
  "That search is already on this question's list.").
- **Against the source:** none. Nothing is asked when saving.
- **The eye:** not wired.

### GS11. Generative Search → Your questions → Ask AI assistants

- **Address:** `/app/generative-search/[siteId]/ask` (`?question=<words>` opens with them typed in) · **Opened from:**
  the section menu; GS17's Ask this question
- **Reads:** `convex/generativeAsk.ts:askSetup` (siteId) → `collectionParts` ("aiApps"), the company's collection
  schedule (`seoScheduleService.ts:companyCollectionSchedule`), credit prices "aiQuestions" and "questionChecks",
  `creditLedger.ts:creditsLeftNow`, `fanOutLimits.ts:readFanOutLimits`, `websiteQuestions`.
  `convex/generativeAsk.ts:askedQuestions` (siteId) → `generativeAsks` (index `by_hold_asked`, newest first),
  `seoDataPulls` and `aiAnswers` for each assistant asked, `websiteQuestions` for Tracked, brand names.
- **Writes:** `convex/generativeAsk.ts:askQuestion` (siteId, prompt, engines). Buys answers now. See "Cost or source
  screens".
- **Controls:**
  - The Dates menu: changes nothing here.
  - Your question: a text box, 300 characters at most (typed as `maxLength={300}` on the screen; the server's
    `utils/promptLimits.ts:MAX_PROMPT_LENGTH = 300` and `MIN_PROMPT_LENGTH = 8`).
  - **Assistants** tick list: the assistants this company can ask (`askableEngines`). Without "AI apps": ChatGPT,
    Perplexity, Gemini and Claude through their models. With "AI apps" on: the same four plus Google AI Mode, and
    ChatGPT and Gemini are read through their apps. "AI apps" follows Generative Search's own switch
    (`convex/collectionParts.ts:PART_FEATURE.aiApps`), so on this page it is always on and all five show. All ticked to
    start. The cost line doesn't change with how many are ticked.
  - Ask button (orange): greyed while the company's regular checks are off, no assistant is ticked, the box is empty or
    a question is being asked.
  - Table: search box "Search questions…" matching word starts in the question.
- **Automated tests:** `generative-search/generativeAskLook.test.tsx`, `convex/generativeAsk.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS11.1 | Cost line | "A question costs N credits, whether you tick one assistant or all of them. You have M credits left." Or "Tick an assistant in the Assistants menu to ask." | Source: none, Hakken's own · Check: N is Admin → Credit prices' "aiQuestions" (10 when none is set); M is the company's credits left in Settings → Billing | Fetched: nothing · Saved: `creditPrices.credits` and `.per` for kind "aiQuestions" (else `creditKinds.ts:DEFAULT_CREDIT_PRICES`); `creditBatches.left` · Read: `generativeAsk.ts:askSetup` (`perQuestion`; credits left by `creditLedger.ts:creditsLeftNow`) · Worked out: `creditsForUnits(price, 1)`; credits left = the open batches' `left` plus this month's pack not yet added | GS17 |
| GS11.2 | Switched off notice | "Your company's regular checks are switched off, so you can't ask a question now. Ask us to switch them on." | Source: none, Hakken's own · Check: Admin → Schedules shows the company's collection off exactly when the notice shows, and the Ask button is greyed | Fetched: nothing · Saved: the company's `schedules` row · Read: `generativeAsk.ts:askSetup` through `seoScheduleService.ts:companyCollectionSchedule` · Worked out: shown when the schedule isn't active | none |
| GS11.3 | Table: Questions you've asked | Every question asked for this website, up to 200, newest first | Source: none, Hakken's own · Check: for three rows, the words, day and assistants match the `generativeAsks` row; no more than 200 rows | Fetched: nothing · Saved: `generativeAsks.prompt`, `.askedAt` and `.asked` (by `generativeAsk.ts:askQuestion`) · Read: `generativeAsk.ts:askedQuestions` (index `by_hold_asked`, newest first, `MOST_ASKS` = 200) · Worked out: none. Opens sorted by Asked, newest first; 25 rows a page to start | none |
| GS11.4 | Column: Asked | The day it was asked, as a number date; hover gives the date and time | Source: none, Hakken's own · Check: for three rows, the UK day of `askedAt` | Fetched: nothing · Saved: `generativeAsks.askedAt` · Read: `generativeAsk.ts:askedQuestions` · Worked out: the UK day of `askedAt` | GS12 |
| GS11.5 | Column: Answers | "{answered} of {asked}", with a turning icon while some are still coming | Source: the saved answer · Check: open the question on GS12; answered is the rows with words, asked is the rows not saying "No answer came back" | Fetched: `generativeAsk.ts:askQuestion`, one request a ticked assistant (`ai_citation_<engine>` or `ai_app_<engine>`) · Saved: `generativeAsks.asked[].pullId`; `seoDataPulls.status`; `aiAnswers` by pull · Read: `generativeAsk.ts:askedQuestions` (`stateOf`) · Worked out: answered = the count ANSWERED; asked = the count not FAILED, so a failed assistant drops out of the total | GS12 |
| GS11.6 | Column: Named you | "{named you} of {answered}" | Source: the saved answer · Check: on GS12, read each answered row's words for one of the company's brand names for this website and count them | Fetched: as GS11.5 · Saved: `aiAnswers.named` (by `seoCollectionParse.ts:writeAiCitations`) · Read: `generativeAsk.ts:askedQuestions` through `holdProfiles.ts:answersSeenBy` · Worked out: the answered answers whose seen `named` holds this website, out of answered | GS12 |
| GS11.7 | Column: Tracked | "Tracked" with a tick icon, or "–" | Source: none, Hakken's own · Check: for three rows, the words, ignoring case, are a row on GS13 | Fetched: nothing · Saved: `websiteQuestions.prompt` · Read: `generativeAsk.ts:askedQuestions` · Worked out: a match ignoring case | GS13 |

- **Links:** a question opens GS12 with the dates kept. After asking, GS12 opens for the new question.
- **States:** loading; switched off (GS11.2); no questions asked → "You haven't asked a question yet."; search finds
  none → "No question matches that."; a refused ask → its reason in a message (too short, too long, switched off, too
  few credits "This question costs N credits and you have M. Ask us for more credits.", nothing ticked, can only read).
  The page opens with no questions set up (it's in the layout's `OPEN_WITHOUT_QUESTIONS`).
- **Against the source:** each question's answers are on GS12, word for word. That is the check.
- **The eye:** `SiteSees eye="ask"`, no stand-in (`seen={null}`), data from `utils/sees/eyeData/generativeSearch.ts:askSeen`.
  Screen entry "generativeSearch.ask". Own findings `own/generativeSearch.ts:askFindings`. Fixture test
  `convex/utils/sees/generativeSearchPeriods.test.ts`.

### GS12. Generative Search → Your questions → Ask AI assistants → a question you asked

- **Address:** `/app/generative-search/[siteId]/ask/question?ask=<askId>` · **Opened from:** GS11's table and straight
  after Ask
- **Reads:** `convex/generativeAsk.ts:askedQuestion` (siteId, askId) → `generativeAsks`, `seoDataPulls`, `aiAnswers`
  (by pull), `websiteQuestions` (tracked), `generativeSearch.ts:websitesOf` (this website and its tracked websites,
  names and icons). `askSetup` (siteId) for the notice. Each open row reads `askedAnswer` (shared part above).
  The page reads live: each answer fills its row as it is filed.
- **Writes:** `convex/generativeAsk.ts:trackAsked` (siteId, askId) from "Track this question".
- **Controls:** none but the rows (each opens in place) and Track this question. No search, no sorting.
- **Automated tests:** `generative-search/generativeAskLook.test.tsx` ("A question you asked"), `convex/generativeAsk.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS12.1 | Header | The question's words; "A question you asked, and how N AI assistants answer it."; "Asked on {day} at {time}"; "{assistants} is/are still answering" while any wait; "Tracked" once tracked | Source: none, Hakken's own · Check: N is the assistants ticked when it was asked; the waiting names are the rows saying Still answering | Fetched: nothing · Saved: `generativeAsks.asked` and `.askedAt`; `seoDataPulls.status`; `websiteQuestions.prompt` · Read: `generativeAsk.ts:askedQuestion` · Worked out: N = the length of `asked`; waiting = bought and not yet filed (`stateOf` WAITING) | GS11 |
| GS12.2 | Notice | Not tracked: "Track it and it's asked again at every check… That costs N credits a check." Tracked: "It's asked again at every check. You'll find it on Tracked AI searches and in Mentions. You track N questions, and you can track up to L." | Source: none, Hakken's own · Check: N credits is Admin → Credit prices' "questionChecks" (6 when none is set); the tracked count is GS13.1's; L is the website's `promptsPerSite` | Fetched: nothing · Saved: `creditPrices` for kind "questionChecks"; `websiteQuestions`; `fanOutLimits.promptsPerSite` · Read: `generativeAsk.ts:askSetup` (`perCheck`, `tracked`, `limit`) · Worked out: `creditsForUnits(price, 1)`; tracked = the hold's questions, paused ones too | GS13, GS14 |
| GS12.3 | Three boxes | "Named only your tracked websites", "Named you" (detail "…{only} named only you.") and "Named neither you nor a tracked website", each out of the answers so far | Source: the saved answer · Check: read each answered row's words and sort it: yours only, tracked websites only, both or neither; count each kind | Fetched: as GS11.5 · Saved: `aiAnswers.named` · Read: `generativeAsk.ts:askedQuestion` through `holdProfiles.ts:answersSeenBy` and `generativeSearch.ts:websitesOf` · Worked out: over answered rows only. Named you = "Only you" plus "You and tracked websites"; the three add up to the answers so far | GS11 |
| GS12.4 | Table: What each assistant said | One row an assistant asked: Assistant, Named (Still answering, No answer came back, Only tracked websites, Not you or a tracked website, You and tracked websites, Only you), Tracked (icons of the tracked websites named, name on hover), Answered (the time it was filed, HH:MM) | Source: the saved answer · Check: open three rows; the Named words agree with the names in the answer, and the Tracked icons are the tracked websites named in it | Fetched: `generativeAsk.ts:askQuestion` (`ai_citation_<engine>` or `ai_app_<engine>`) · Saved: `aiAnswers.named` and `.createdAt`; `seoDataPulls.status` · Read: `generativeAsk.ts:askedQuestion` through `holdProfiles.ts:answersSeenBy` · Worked out: Named from whether this website and any tracked website are in the seen `named`; Answered is `aiAnswers.createdAt`; rows in the order asked (ChatGPT, Perplexity, Gemini, Claude, Google AI Mode) | none |
| GS12.5 | An opened answer | The shared part above | Source: the saved answer · Check: as the shared part above | Fetched: as the shared part above · Saved: as the shared part above · Read: `generativeAsk.ts:askedAnswer` → `generativeSearch.ts:answerDetail` · Worked out: as the shared part above | GS3.10, GS17.4 |
| GS12.6 | Track this question (orange) | Puts the question on the website's list, asked of the same assistants at every check | Source: none, Hakken's own · Check: after pressing, GS13 lists the words and the button becomes the Tracked label | Fetched: nothing · Saved: a `websiteQuestions` row (by `generativeAsk.ts:trackAsked` → `websiteCanonical.ts:addWebsiteQuestionCore`) · Read: `generativeAsk.ts:askedQuestion` (`tracked`) · Worked out: none | GS13 |

- **Links:** Back "Ask AI assistants" to GS11; "Your pages it linked to" in an open row opens GS7.
- **States:** not found (no `ask` in the address, or another website's ask) → "That question wasn't asked for this
  website"; still answering; an assistant that gave nothing → "No answer came back"; no answers yet → "No assistant has
  answered yet."; Track refused → "You track N questions, the most you can. Stop tracking one to track this."
- **Against the source:** open each row: the words are what the assistant said. The Named column must agree with the
  words. A reused answer (the same words asked from the same place earlier that day, by anyone) shows that earlier
  answer and its filing time.
- **The eye:** `SiteSees eye="asked"` on the "aiShare" screen, stand-in from `utils/sees/aiAnswers.ts:shareSees`, data
  from `eyeData/generativeSearch.ts:askedSeen`. Screen entry "generativeSearch.asked". Own findings
  `own/generativeSearch.ts:askedFindings`. Fixture test `generativeSearchPeriods.test.ts`.

### GS13. Generative Search → Your questions → Tracked AI searches

- **Address:** `/app/generative-search/[siteId]/tracked` · **Opened from:** the section menu; GS12's notice names it.
  A copy of this page sits in Settings at `/app/settings/websites/[siteId]/tracked-questions`, with no eye and no
  question link (`_components/trackingPaths.ts`).
- **Reads:** `convex/generativeAsk.ts:trackedQuestions` (siteId) → `generativeSearch.ts:questionRows` → tables
  `websiteQuestions` (all, paused included, up to `websiteSiteRows.ts:MAX_LIST = 1000`), `siteListQuestions` (each
  question's newest answer per assistant, kept by `siteListAi.ts`); credit price "questionChecks"; `readFanOutLimits`;
  the "aiApps" part. For the eye only: `siteAi.listMentions` (siteId) and `siteCharts.siteSeries` (siteId, from, to,
  step).
- **Writes:** `generativeAsk.ts:pauseTrackedQuestion` (siteId, prompt, paused), `generativeAsk.ts:stopTracking`
  (siteId, prompt). Add and pencil open GS14 and GS15.
- **Controls:** the Dates menu changes only the eye's figures. Search box "Search questions…". Row buttons for people
  who can change data: pencil (Change), pause or play, bin (Stop tracking, after a yes). Add a question (orange).
- **Automated tests:** `generative-search/clientChangesLook.test.tsx` ("Tracked AI searches"),
  `generativeAskLook.test.tsx` (the menu), `convex/generativeAsk.test.ts`, `convex/siteFanOutChanges.test.ts`
  ("a client's own changes to Tracked questions").
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS13.1 | Box: Questions tracked | Every question on the list, paused included; "You can track up to L" | Source: none, Hakken's own · Check: count the table's rows with no search; L is the website's `promptsPerSite` | Fetched: nothing · Saved: `websiteQuestions`; `fanOutLimits.promptsPerSite` · Read: `generativeAsk.ts:trackedQuestions` → `generativeSearch.ts:questionRows` · Worked out: a count of the hold's `websiteQuestions`, paused ones too, up to `websiteSiteRows.ts:MAX_LIST` = 1000; L from `fanOutLimits.ts:readFanOutLimits` (choices 10 to 1,000, fallback 10) | GS1, GS2, GS12, GS14 |
| GS13.2 | Box: Credits a check | Active questions × the "questionChecks" price; "N credits for each question asked" | Source: none, Hakken's own · Check: count the rows "Asked at every check" and multiply by Admin → Credit prices' "questionChecks" (6 when none is set) | Fetched: nothing · Saved: `websiteQuestions.isActive`; `creditPrices` for kind "questionChecks" · Read: `generativeAsk.ts:trackedQuestions` (`perCheck`) · Worked out: active questions × `creditsForUnits(price, 1)` (`tracked/page.tsx:86`); paused questions add nothing | GS12, GS14 |
| GS13.3 | Box: Questions where an assistant named you | Questions where at least one assistant's newest answer named you; "Out of the N questions you track" | Source: the saved answer · Check: for three questions, open GS3 and read each assistant's newest answer; the question counts when any of them names you | Fetched: `seoCollection.ts:questionSteps` · Saved: `aiAnswers.named`; per question and assistant `siteListQuestions.engines[].sites[].newest` (by `siteListAi.ts:recordListAnswer`) · Read: `generativeSearch.ts:questionRows` · Worked out: a count of questions where an assistant the question is asked of has a newest stance for this website that isn't NOT_NAMED | GS2 |
| GS13.4 | Table: Every question you track | Question, Status (Asked at every check or Paused), Added (number date, hover date and time) | Source: none, Hakken's own · Check: for three rows, the words, Status and Added day match the `websiteQuestions` row | Fetched: nothing · Saved: `websiteQuestions.prompt`, `.isActive` and `.createdAt` · Read: `generativeAsk.ts:trackedQuestions` · Worked out: Status from `isActive`. Opens sorted by Added, newest first; Status puts asked before paused; 25 rows a page to start | GS9 |
| GS13.5 | Row buttons | Change (opens GS15), Pause, Play ("Ask … again at every check"), Stop tracking | Source: none, Hakken's own · Check: pause a row; its Status reads Paused at once and GS13.2 drops by the price; the buttons are gone for someone who can only read | Fetched: nothing · Saved: `websiteQuestions.isActive` (by `generativeAsk.ts:pauseTrackedQuestion`) · Read: `generativeAsk.ts:trackedQuestions` · Worked out: none | none |
| GS13.6 | Stop tracking yes-or-no | "Stop tracking this question?" naming it, with what happens to its searches | Source: none, Hakken's own · Check: after the yes the row is gone, and its searches leave GS8 a few seconds later unless another question has them | Fetched: nothing · Saved: the `websiteQuestions` row is deleted (by `generativeAsk.ts:stopTracking` → `websiteCanonical.ts:removeWebsiteQuestionCore`); `fanOutAngles` rebuilt after `FORGET_BEFORE_REBUILD_MS` = 5000 · Read: `generativeAsk.ts:trackedQuestions` · Worked out: none | GS8 |

- **Links:** a question opens GS3 (Mentions → a question) at `/app/generative-search/[siteId]/mentions/question?question=…`
  with the dates kept (not in the Settings copy). Add a question opens GS14; a pencil opens GS15.
- **States:** loading ("–" in the boxes); none tracked → "You aren't tracking a question yet. Press Add a question to
  track one."; search finds none; a failed pause → "That didn't work. Try again."; a failed stop → "Tracking couldn't be
  stopped. Try again." Opens with no questions set up.
- **Against the source:** open the question on GS3 and read each assistant's newest answer: the box counts a question
  when any of those named you.
- **The eye:** `SiteSees eye="tracked"` on the "aiMentions" screen, stand-in `utils/sees/aiAnswers.ts:mentionsSees`
  (from `siteAi.listMentions`), data `eyeData/generativeSearch.ts:trackedSeen`. Screen entry "generativeSearch.tracked".
  Own findings `own/generativeSearch.ts:trackedFindings` (Mentions' findings plus the questions no assistant names you
  on). Fixture test `generativeSearchPeriods.test.ts`. Not drawn in the Settings copy.

### GS14. Generative Search → Your questions → Tracked AI searches → Add a question

- **Address:** `/app/generative-search/[siteId]/tracked/add` (Settings copy: `/app/settings/websites/[siteId]/tracked-questions/add`)
  · **Opened from:** GS13's Add a question
- **Reads:** `convex/generativeAsk.ts:trackedQuestions` (siteId) for the notice.
- **Writes:** `convex/generativeAsk.ts:trackQuestion` (siteId, question) → `websiteCanonical.ts:addWebsiteQuestionCore`.
- **Controls:** Your question field (300 characters at most, `MAX_PROMPT_LENGTH`), Save "Track this question", greyed
  while empty. Back "Tracked AI searches".
- **Automated tests:** `clientChangesLook.test.tsx` ("Add a question"), `convex/generativeAsk.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS14.1 | Notice | "A tracked question costs N credits at every check. You're tracking M questions. You can track up to L." | Source: none, Hakken's own · Check: N is Admin → Credit prices' "questionChecks" (6 when none is set); M is GS13.1's count; L is the website's `promptsPerSite` | Fetched: nothing · Saved: `creditPrices` for kind "questionChecks"; `websiteQuestions`; `fanOutLimits.promptsPerSite` · Read: `generativeAsk.ts:trackedQuestions` · Worked out: as GS13.1 and GS13.2 | GS12, GS13 |
| GS14.2 | Save | Tracks the words, asked of each assistant the company can ask at the next monthly check | Source: none, Hakken's own · Check: after saving, GS13 lists the words first; answers already saved for the same words from the same place show on GS2 at once; words already tracked, in any case, change nothing | Fetched: nothing now · Saved: a `websiteQuestions` row (by `generativeAsk.ts:trackQuestion` → `websiteCanonical.ts:addWebsiteQuestionCore`); `siteListQuestions` (by `siteListAi.ts:recountQuestion`) · Read: `generativeAsk.ts:trackedQuestions` · Worked out: none | GS2, GS13 |

- **States:** read only; refused → "Write the question the way a customer would ask it." (under 8 characters), "A
  question can be 300 characters at most.", "You track N questions, the most you can. Stop tracking one to track this."
  The same words already tracked (any case) save without a word and go back: nothing changes.
- **Against the source:** none at saving.
- **The eye:** not wired.

### GS15. Generative Search → Your questions → Tracked AI searches → Change the question

- **Address:** `/app/generative-search/[siteId]/tracked/change?question=<words>` (Settings copy under
  `tracked-questions/change`) · **Opened from:** the pencil on a GS13 row
- **Reads:** `convex/generativeAsk.ts:trackedQuestions` (siteId), to find the question.
- **Writes:** `convex/generativeAsk.ts:changeTrackedQuestion` (siteId, prompt, to) → `websiteCanonical.ts:editWebsiteQuestionCore`.
- **Controls:** Your question field, starting from the old words. Save greyed while loading, empty or unchanged.
- **Automated tests:** `clientChangesLook.test.tsx` ("Change the question"), `convex/siteFanOutChanges.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS15.1 | Field and Save | The question's words, to change | Source: none, Hakken's own · Check: after saving, GS13 shows the new words with the same Added day and Status; GS2 drops the old words' answers and counts any saved for the new words; GS8 drops the old words' searches a few seconds later | Fetched: nothing now · Saved: `websiteQuestions.prompt` changed in place (by `generativeAsk.ts:changeTrackedQuestion` → `websiteCanonical.ts:editWebsiteQuestionCore`); `siteListQuestions` recounted; `fanOutAngles` rebuilt · Read: `generativeAsk.ts:trackedQuestions` · Worked out: none | GS2, GS8, GS13 |
| GS15.2 | Gone | "That question isn't tracked any more." | Source: none, Hakken's own · Check: put words in the address that aren't on GS13; the line shows | Fetched: nothing · Saved: nothing · Read: `generativeAsk.ts:trackedQuestions` · Worked out: no row with the address's words | GS13 |

- **States:** loading; gone; read only; refused (too short, too long, "That question is already asked for this
  website.").
- **Against the source:** none at saving.
- **The eye:** not wired.

### GS16. Generative Search → Your questions → Buyer questions

- **Address:** `/app/generative-search/[siteId]/buyer-questions` · **Opened from:** the section menu
- **Reads:** `convex/generativeBuyer.ts:buyerQuestions` (siteId) → `holdLists.ts:holdBuyerQuestions` →
  `insightQuestionPanels` (one row a website, up to `utils/insightPanel.ts:PANEL_SIZE = 40` questions); for each question
  and each assistant a check asks (`checkedEngines`), the newest `aiAnswers` row by (prompt, engine, place), read through
  `answersSeenBy`; credit price "questionChecks"; `promptsPerSite`.
- **Controls:**
  - The Dates menu changes nothing here.
  - **Assistants** tick list (inside the table's box): the assistants a check asks (five, as "AI apps" is on wherever Generative Search is). All
    ticked to start. It narrows the Named you and Not named columns **and the third box**.
  - **Show** tick list: From your keywords (SEARCH), With your name (NAME), From your articles (GUIDE). All ticked to
    start; kept in the address.
  - Search box "Search questions…".
- **Automated tests:** `generative-search/generativeBuyerLook.test.tsx`, `convex/generativeBuyer.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS16.1 | Box: Buyer questions | How many buyer questions the website has; "Written on {day}" | Source: none, Hakken's own · Check: count the table's rows with every tick list full and no search; the day is the panel's `builtAt` | Fetched: nothing (written by the old Insights run, now gone) · Saved: `insightQuestionPanels.questions` and `.builtAt` · Read: `generativeBuyer.ts:buyerQuestions` → `holdLists.ts:holdBuyerQuestions` · Worked out: a count of `questions`, 40 at most (`PANEL_SIZE`) | GS17 |
| GS16.2 | Box: Credits a check | Questions × "questionChecks" price; "N credits for each question" | Source: none, Hakken's own · Check: buyer questions × Admin → Credit prices' "questionChecks" (6 when none is set) | Fetched: nothing · Saved: `insightQuestionPanels.questions`; `creditPrices` for kind "questionChecks" · Read: `generativeBuyer.ts:buyerQuestions` (`perCheck`) · Worked out: every buyer question × `creditsForUnits(price, 1)` (`buyer-questions/page.tsx:94`). A buyer question also tracked is charged once, as tracked, so this can read high | none |
| GS16.3 | Box: Questions where an assistant named you | Questions where a **ticked** assistant's newest answer named you; "Out of the N buyer questions" | Source: the saved answer · Check: for three questions, read each ticked assistant's newest answer to the words from the website's place; the question counts when any of them names you | Fetched: `seoCollection.ts:buyerQuestionSteps` (`ai_citation_<engine>` or `ai_app_<engine>`) · Saved: `aiAnswers.named` and `.day` · Read: `generativeBuyer.ts:newestAnswers` (the newest `aiAnswers` by index `by_question` for words, assistant and place) through `holdProfiles.ts:answersSeenBy` · Worked out: a count of questions where a ticked assistant's newest answer names this website. It follows the Assistants tick list | GS17 |
| GS16.4 | Notice | "Buyer questions don't count towards the {limit} questions you can track." | Source: none, Hakken's own · Check: limit is the website's `promptsPerSite` | Fetched: nothing · Saved: `fanOutLimits.promptsPerSite` · Read: `generativeBuyer.ts:buyerQuestions` through `fanOutLimits.ts:readFanOutLimits` · Worked out: none | GS13 |
| GS16.5 | Table: Every buyer question | Question, Volume (GS16.6), Named you (logos of ticked assistants whose newest answer named you), Not named (logos of ticked assistants that answered without naming you). "No one" when answered but empty; "–" before any answer | Source: the saved answer · Check: for three questions, read each ticked assistant's newest answer; Named you holds those whose words name you and Not named the others that answered | Fetched: `seoCollection.ts:buyerQuestionSteps` (`ai_citation_<engine>` or `ai_app_<engine>`) · Saved: `aiAnswers.named` · Read: `generativeBuyer.ts:buyerQuestions` (`newestAnswers`, through `holdProfiles.ts:answersSeenBy`) · Worked out: per question, the ticked assistants split by whether the newest answer names this website. Opens sorted by Volume, most first, blanks last; Named you and Not named sort by how many logos, unanswered last; 25 rows a page to start | GS17 |
| GS16.6 | Column: Volume | Searches a month for what the question was written from; "–" for none | Source: saved supplier answer · Record: `domain_ranked_keywords_list` (unconfirmed) · Field: `items[].keyword_data.keyword_info.search_volume` (unconfirmed) | Fetched: the old Insights run (gone) copied `siteKeywordRanks.volume` for the search when it wrote the panel · Saved: `insightQuestionPanels.questions[].volume` · Read: `generativeBuyer.ts:buyerQuestions` · Worked out: none. Never refreshed | GS17.6 |

- **Links:** a question opens GS17 with the dates kept. The same search's volume shows on Visibility's keyword pages
  (VI6 and VI7).
- **States:** loading ("–" in the boxes); no panel for this website → "No buyer questions have been written for this
  website." with the boxes at 0; a question no assistant answered → "–" in both columns. Opens with no questions set up.
- **Against the source:** open the question (GS17) and each assistant's answer: the words show whether it named you.
  Volume was saved when the panel was written and isn't refreshed; compare with the search's volume on Visibility's
  keyword page, and expect it to differ.
- **The eye:** `SiteSees eye="buyerQuestions"` on the "aiBuyer" screen, no stand-in, data
  `eyeData/generativeSearch.ts:buyerQuestionsSeen`. Screen entry "generativeSearch.buyerQuestions". Own findings
  `own/generativeSearch.ts:buyerQuestionsFindings`. Fixture test `generativeSearchPeriods.test.ts`.

### GS17. Generative Search → Your questions → Buyer questions → a buyer question

- **Address:** `/app/generative-search/[siteId]/buyer-questions/question?question=<words>` · **Opened from:** GS16's table
- **Reads:** `convex/generativeBuyer.ts:buyerQuestion` (siteId, prompt) → the panel, the newest `aiAnswers` per
  assistant, `websitesOf`, credit price "aiQuestions" and, for a SEARCH question `siteKeywordRanks` (index
  `by_site_keyword`, this website, its place, the search it was written from). `generativePages.ts:generativePages`
  (siteId) to know whether the ranking page is on Your pages. Each open row reads `buyerAnswer` (shared part above).
- **Controls:** the rows (each opens in place) and Ask this question. No search, no sorting.
- **Automated tests:** `generativeBuyerLook.test.tsx` ("A buyer question's page"), `convex/generativeBuyer.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS17.1 | Header | The words; "Written on {day}"; "Asked on {day}" (or "Not asked yet"); "Named you" with the logos of assistants whose newest answer named you, or "No one" | Source: the saved answer · Check: read each assistant's newest answer; the logos are those whose words name you, and Asked on is the newest day among them | Fetched: `seoCollection.ts:buyerQuestionSteps` · Saved: `aiAnswers.named` and `.day`; `insightQuestionPanels.builtAt` · Read: `generativeBuyer.ts:buyerQuestion` (`newestAnswers`) · Worked out: Asked on = the latest `day` of the newest answers. Named you covers every assistant a check asks and isn't narrowed by GS16's tick list | GS16 |
| GS17.2 | Card: About this question, written from, position and page | Written from (the search, "Your name" or the article's subject); Your position in Google ("7th" or "–"); Your page (its address, opening GS7 when the page is on Your pages, else the live page) | Source: a Google search · Search: the search it was written from · Country: the website's place · Figure: position of the website's address | Fetched: the Google check (`serp_google_organic`, `seoCollection.ts:searchSteps`) or the ranked keyword list (`domain_ranked_keywords_list`, `siteKeywordList.ts`) · Saved: `siteKeywordRanks.position` and `.page` (by `siteRankings.ts:fileKeywordRank`) · Read: `generativeBuyer.ts:buyerQuestion` (index `by_site_keyword`: this website, its place, the search) and `generativePages.ts:generativePages` · Worked out: only for a question written from a search; the page opens GS7 when it's on Your pages | none |
| GS17.3 | Table: Who named you and who didn't | One row a checked assistant: Assistant, Named you (Yes, No or Not asked yet), Tracked (icons of tracked websites named), Asked on | Source: the saved answer · Check: open three rows; Yes means one of your names is in the words, and the Tracked icons are the tracked websites named in them | Fetched: `seoCollection.ts:buyerQuestionSteps` · Saved: `aiAnswers.named` and `.day` · Read: `generativeBuyer.ts:buyerQuestion` (`newestAnswers` through `holdProfiles.ts:answersSeenBy`) · Worked out: one row per assistant a check asks, answered or not; "Not asked yet" with no answer | GS16 |
| GS17.4 | An opened answer | The shared part above, for that assistant's newest answer | Source: the saved answer · Check: as the shared part above; a row with no answer opens nothing | Fetched: as the shared part above · Saved: as the shared part above · Read: `generativeBuyer.ts:buyerAnswer` → `generativeSearch.ts:answerDetail` · Worked out: as the shared part above | GS3.10, GS12.5 |
| GS17.5 | Ask this question (orange) | Opens GS11 with the words typed in | Source: none, Hakken's own · Check: it opens GS11 with the words in the box and spends nothing until Ask is pressed there | Fetched: nothing · Saved: nothing · Read: nothing · Worked out: none | GS11 |
| GS17.6 | Card line: Search volume | Searches a month for the search it was written from | Source: saved supplier answer · Record: `domain_ranked_keywords_list` (unconfirmed) · Field: `items[].keyword_data.keyword_info.search_volume` (unconfirmed) | Fetched: the old Insights run (gone) copied `siteKeywordRanks.volume` for the search when it wrote the panel · Saved: `insightQuestionPanels.questions[].volume` · Read: `generativeBuyer.ts:buyerQuestion` · Worked out: none. Never refreshed | GS16.6 |
| GS17.7 | Card line: Credits to ask this question | What asking it on GS11 costs | Source: none, Hakken's own · Check: Admin → Credit prices' "aiQuestions" (10 when none is set) | Fetched: nothing · Saved: `creditPrices` for kind "aiQuestions" · Read: `generativeBuyer.ts:buyerQuestion` · Worked out: `creditsForUnits(price, 1)` | GS11 |

- **Links:** Back "Buyer questions" to GS16; Your page to GS7 or the live page; Ask this question to GS11; pages in an
  opened answer to GS7.
- **States:** no `question` in the address, or words that aren't one of this website's buyer questions → "This isn't one
  of this website's buyer questions."; no answers → "Not asked yet" in the header and table.
- **Against the source:** open each row and read the words; Yes must mean one of your names is in them. The answer is
  the newest one saved for those words, from that assistant, from the website's place, bought by any company. It may be
  weeks old (see Asked on).
- **The eye:** `SiteSees eye="buyerQuestion"` on the "aiBuyer" screen, no stand-in, data
  `eyeData/generativeSearch.ts:buyerQuestionSeen`. Screen entry "generativeSearch.buyerQuestion". Own findings
  `own/generativeSearch.ts:buyerQuestionFindings`. Fixture test `generativeSearchPeriods.test.ts`.


### GS18. Generative Search → Brand radar → Overview

- **Address:** `/app/generative-search/[siteId]/brand-radar` · **Opened from:** the section menu (group Brand radar, "Overview"); the back link on GS21; Visibility's old `/app/sites/[siteId]/radar` forwards here
- **Reads:** `convex/siteBrandRadar.ts:radarOverview` (`{ siteId }`, no dates) → tables `brandRadarQuestionParts`, `brandRadarMonths` (one row each per website and country), `websiteQuestions` (the tracked marker), `seoDataPulls` (the cost of your own reading, `perCheckUsd`, not shown); `convex/generativeAsk.ts:askSetup` (`{ siteId }`) for the credits a tracked question costs a check
- **Controls:**
  - Website switch (title), shown only with more than one website of your own: opens the same page for the other website, dates kept.
  - Dates menu (`SiteDateRange custom`, in the website header): every period is offered, but **nothing on this page changes**. Neither read takes dates. The chart caption leaves the dates off (`dated={false}`). Only the address changes, and the dates travel on to the record pages.
  - Show (tick list, address key `show`) on the table: Only tracked websites, Not you or a tracked website, You and tracked websites, Only you. **Opens with only "Only tracked websites" ticked.** Each tick adds that group's questions to the table. Nothing ticked shows the "No question matches that." line.
  - Search questions (address key `q`): matches the start of any word in the question.
  - Pager: 25, 50, 75 or 100 rows, numbered pages.
- **Automated tests:** `src/app/(dashboard)/app/generative-search/brandRadarLook.test.tsx` ("Overview, way 1"); `convex/radarLoad.test.ts` (read budget); `convex/brandRadar.test.ts` (parsing and writing the readings); `convex/creditBrandRadar.test.ts` (the price of a reading). No backend test of `radarOverview`'s figures or of `generativeAsk.trackQuestion` was found.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

Every figure here is from the newest monthly reading of each website: yours and every tracked website. A "reading" is one bought list of up to `radarQuestions` questions where Google's AI answers named or cited that one website (see the source notes). Questions are merged across readings by their words, ignoring case.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS18.1 | Box: Named you | Your website's supplier total for the newest month in your own series. Detail: "Times an AI Overview named you in {month}". "–" when your website has no reading. Never the table's question count: the total counts every answer the supplier holds, the table only the questions bought | Source: saved supplier answer · Record: `radar_mentions` (your website, its country) · Field: `total_count` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarMonths.mentions` (and `brandRadarQuestionParts.total`), by `brandRadar.ts:writeRadar` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: the last entry of your unpacked `mentions`. `{month}` is the newest month of **any** website in the group (`months.at(-1)`), which can be newer than your figure's month | none |
| GS18.2 | Box: Your share | GS18.1 as a whole percent of every business's own newest figure. Detail: "You're {place} of the {of} businesses you watch". "–" when the sum is 0 | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `total_count` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarMonths.mentions` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: round(your last `mentions` ÷ sum of every website's last `mentions` × 100). Each is that website's own newest month, which need not be the same month. `{place}` = your rank, highest first, a tie putting you ahead. `{of}` = you and every tracked website, read or not | none |
| GS18.3 | Box: Named only your tracked websites | Questions where a tracked website's reading names it in the answer's words and yours doesn't. Detail: "Questions searched about {n} times a month". Equals the table's rows as the page opens (only "Only tracked websites" ticked, no search) | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].answer`, searched for each website's names (not kept after 7 days) | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` (`findBrandMentions`) · Saved: `brandRadarQuestionParts.questions`, `.firstAt` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: questions merged by lower-case words; count those with your `firstAt` empty and a tracked website's set. Detail: `roundAbout` of their volumes summed | none |
| GS18.4 | Box: Your pages cited (opens GS19) | Different pages of your website among the pages your own reading cites. Detail: "In {n} of the AI Overviews that named you" | Source: saved supplier answer · Record: `radar_mentions` (your website, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` (first `SOURCES_KEPT` = 10 a question) · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: different URLs on your host or a subdomain (`urlIsOnHost`). Detail: questions in your reading citing one of them, **named in words or not** | none |
| GS18.5 | Chart: Who AI Overviews name most | One horizontal bar per business: you (orange, "You") and each tracked website with a reading (blue), longest first. Hover: the bar's label and "Times named". A tracked website with no reading is left off and named in the hint ("…It joins your next monthly check on {day}" or "…Monthly checks start once they're turned on…"). You are drawn at 0 with no reading | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `total_count` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarMonths.mentions` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: each bar = that website's last `mentions`; `nextDay` from `seoCollectionDue.ts:nextCollectionDay` | none |
| GS18.6 | Table: Who AI Overviews named for each question | Each question once, from every reading. Columns: Question (link), Searched, You, Tracked, a track button. Opens sorted by Searched, most first. Question, Searched, You (1st first, blanks last) and Tracked (most first) sort | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].question` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.questions` · Read: `siteBrandRadar.ts:readRadarOverview` (`questionsOf`) · Worked out: every reading's questions merged by lower-case words. With every Show choice ticked, the row count is the distinct questions of all readings. A row's group comes from GS18.8 and GS18.9 | none |
| GS18.7 | Column: Searched | A number a month. Hover: "How many times a month people search it on Google, in {place}", though the value is the supplier's AI search volume (see traps) | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].ai_search_volume` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.volumes` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: the volume in the **first** reading holding the question (yours first). GS21.3 takes the largest instead | GS21.3, GS22.6, GS23.6 |
| GS18.8 | Column: You | Your place among the businesses named in the answer's words, "2nd". "–" when not named | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].answer`, where each website's name first appears | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` (`findBrandMentions`) · Saved: `brandRadarQuestionParts.firstAt` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: the readings holding the question ordered by `firstAt`, lowest first; your position in that order. The offsets come from different answers bought for different websites | GS21.1, GS21.2, GS23.6 |
| GS18.9 | Column: Tracked | Marks of the tracked websites named in words, in the order named, up to 4 then a count. Hover on a mark: its address | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].answer`, where each website's name first appears | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.firstAt` · Read: `siteBrandRadar.ts:readRadarOverview` · Worked out: every tracked website whose reading has a `firstAt` for the question, ordered by it | GS21.1 |
| GS18.10 | Button: Track (row) | A plus with hover "Track "{question}". AI assistants answer it at every check, for {credits} credits a check." or a green tick "Tracked". Hidden for accounts that can only read. A press costs money (see the cost section) | Source: none, Hakken's own · Check: the question is on the website's tracked list (case ignored, paused or not), worked by hand on three ticked rows and three not | Fetched: none · Saved: `websiteQuestions.prompt` · Read: `holdLists.ts:holdQuestions` (first `MAX_PROMPTS_PER_WEBSITE` = 1,000) in `readRadarOverview`; `generativeAsk.ts:askSetup` for `{credits}` · Worked out: a tick when the question's lower-case words match a listed question. A press runs `generativeAsk.ts:trackQuestion` | GS13, GS21.7, GS23.7 |
| GS18.11 | Table description | "Track a question and AI assistants answer it at every check. That costs {credits} credits a check." | Source: none, Hakken's own · Check: the `questionChecks` price set in Admin for one unit (6 credits by default) | Fetched: none · Saved: `creditPrices.credits` (kind `questionChecks`, else `creditKinds.ts` default) · Read: `generativeAsk.ts:askSetup` (`creditLedger.ts:readCreditPrice`) · Worked out: `creditsForUnits(price, 1)` | GS13 |

- **Links:** a question row and its words open GS21 (`/brand-radar/question?question=…`), dates kept. GS18.4 opens GS19. The track button adds the question (see the cost section). The chart and other boxes open nothing.
- **States:** loading: no boxes, the chart's "fills in" note, a loading table. No reading for your website: GS18.1 and GS18.2 "–", table empty "Brand radar hasn't read any questions for your website yet." A tracked website not read yet: left off the chart and named in its hint. Generative Search off for the company: the section sends people to the Dashboard. Every tracked question paused: the layout shows "Every question on this website's list is paused, so no new answers are coming…" here too, though Brand radar doesn't read those questions (see faults). A track press that fails: "That question couldn't be tracked. Try again." A press when the list is full is refused ("You track N questions, the most you can…").
- **Against the source:** no screen shows the words of an AI Overview behind a reading. The saved reading keeps only each question, its volume, where the website is first named and up to 10 cited pages. The supplier's whole answer is kept 7 days after the purchase as a file (`seoPullAnswers`, `convex/seoCollectionPolicy.ts:SEO_RAW_RETENTION_DAYS = 7`) and no screen reads it. A tester can check: GS18.1 against `brandRadarMonths.mentions` and the reading's `total`; the month against the pull's `runDay` in `seoDataPulls` (via `pullId` on the reading); what was sent (`taskArgsJson`: the domain, country, `limit`). Searching the question on Google by hand is free but shows today's AI Overview, from wherever the tester is, so it can differ.
- **The eye:** `SiteSees section="generativeSearch" screen="radarOverview" eye="brandRadar"`; written phrases from `convex/utils/sees/radar.ts:radarOverviewSees` (`data.seen`); figures from `convex/utils/sees/eyeData/visibility.ts:radarSeen`; screen entry `generativeSearch.brandRadar` in `convex/utils/sees/screenEntries/generativeSearch.ts`; own findings `convex/utils/sees/own/brandRadar.ts` (Visibility's `visibility.radarOverview` rules); fixture test `convex/utils/sees/brandRadarPeriods.test.ts` on `src/test/fixtures/brandRadarRecords.json`.

### GS19. Generative Search → Brand radar → Websites AI cites

- **Address:** `/app/generative-search/[siteId]/brand-radar/websites` · **Opened from:** the section menu; GS18.4; the back link on GS22 and GS23; Visibility's old `/app/sites/[siteId]/radar/sources` forwards here
- **Reads:** `convex/siteBrandRadar.ts:radarSources` (`{ siteId }`) → `brandRadarQuestionParts`, `brandRadarMonths`; `radarOverview` (`{ siteId }`) a second time, only to count tracked websites
- **Controls:**
  - Dates menu: shown, changes nothing (no read takes dates).
  - Show (tick list, key `show`): "Tracked websites there, you aren't" (cited beside you 0 times) and "You're there too" (beside you at least once). Both ticked to start. Between them they cover every row.
  - Kind (tick list, key `kind`): Websites, References, News, Videos, Forums, Review sites, Directories, Tracked websites. All ticked to start. Your own website is never a row.
  - What the list shows (a two-button switch, `SegmentedChoice size="compact"`): Websites or Pages. Pages swaps the table for GS19.7 and drops search and filters. See faults.
  - Search websites (key `q`), word starts of the address. Pager as GS18.
- **Automated tests:** `brandRadarLook.test.tsx` ("Websites AI cites, way 3" and "Websites AI cites keeps its header and menu"); `convex/radarLoad.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

Counting rule for every figure here: for each reading (yours and each tracked website's), each question, each **different page** cited, add 1 to that page's website. A question in two readings counts twice. Two pages of one website cited for one question count 2.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS19.1 | Box: Websites cited | Different websites cited, yours left out. Detail "In {month}", **your** reading's month | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages`, `.starts`, `.sourceOf` · Read: `siteBrandRadar.ts:readRadarSources` · Worked out: different hosts (www. removed) across every reading's per-question pages, less your host and its subdomains. Equals GS19.6's rows, all ticked, no search | none |
| GS19.2 | Box: You're there too | Websites cited beside you at least once | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarSources` · Worked out: rows with `besideYou` above 0 (a page of theirs in your reading) | none |
| GS19.3 | Box: Tracked websites there, you aren't | Websites cited beside tracked websites and never beside you | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarSources` · Worked out: rows with `besideYou` 0 and `besideRivals` above 0 | none |
| GS19.4 | Box: Times your website was cited | Times a page of yours was cited, in any reading. Detail "From # of your pages, in {month}" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarSources` · Worked out: +1 for each reading, question and different page on your host, summed (`yourTimes`). Detail: those different pages (`yourPages`). At least GS18.4's value | none |
| GS19.5 | Chart: The 8 websites AI cites most | Mirror bars for the 8 rows cited most (`TOP = 8`): above the line, times beside you; below, times beside tracked websites. Axis: a short name. Hover: the whole address, "Cited beside you", "Cited beside tracked websites" and the kind | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarSources` · Worked out: GS19.6's rows sorted by Cited, the first 8, ties in read order | GS22.2, GS22.5 |
| GS19.6 | Table: Every website AI cites (Websites) | Columns: Website (link), Kind, Cited, You, Tracked ("{n} of {m}"). Opens sorted by Cited, most first. Every heading sorts; Kind in the menu's order | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarSources`; `radarOverview` for `{m}` · Worked out: per host, +1 for each reading, question and different page (a question in two readings counts twice). You = those in your reading. Tracked = different tracked readings citing it. `{m}` = tracked websites watched, read or not. Kind by `siteKinds.ts:siteKindOf`, or Tracked website when the host is one | GS22.1, GS22.2, GS22.5 |
| GS19.7 | Table: Pages AI cites most (Pages view) | The 5 pages cited most, any website, yours too. Columns: Page (blue address), Whose (Yours, the tracked website's address or the kind), Cited, Cited for. No search, no sort | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadar.ts:readRadarSources` · Worked out: per exact address, +1 for each reading and question; the first 5 by count (bare `.slice(0, 5)`). Cited for = the **first** question found citing it | GS23.1 |

- **Links:** a website row opens GS22 (`/brand-radar/website?website=…`), except a row of kind "Tracked website", which opens GS5 (Businesses → a business, `?business=<address>`), a page about AI assistants' answers to your own questions, not AI Overviews. A page row opens GS23. Boxes open nothing.
- **States:** no readings: boxes at 0, the chart's "fills in" note, "No website cited yet." A search or filter with no match: "No website matches that." Pages view with nothing: "No page cited yet."
- **Against the source:** as GS18. Each reading keeps at most 10 different pages a question (`convex/brandRadar.ts:SOURCES_KEPT = 10`), so a website cited further down an answer's sources is never counted.
- **The eye:** `screen="radarSources" eye="brandRadarWebsites"`; `data.seen` from `convex/utils/sees/radar.ts:radarSourcesSees`; figures from `convex/utils/sees/eyeData/visibilityRadar.ts:sourcesSees`, handed only the listed websites (yours left out); entry `generativeSearch.brandRadarWebsites`; own findings `own/brandRadar.ts` (Visibility's `visibility.radarSources` rules); fixture test `brandRadarPeriods.test.ts` on `roninsVisibilityRest.json`.

### GS20. Generative Search → Brand radar → AI Overview gaps

- **Address:** `/app/generative-search/[siteId]/brand-radar/gaps` · **Opened from:** the section menu; the back link on GS24; Visibility's old `/app/sites/[siteId]/radar/gaps` forwards here
- **Reads:** `convex/siteAiOverviewGaps.ts:overviewGaps` (`{ siteId }`) → `websiteKeywords` (the website's tracked searches, active only, first 1,000, `MAX_LIST`), `serpOverviews` (the newest, and the newest at or before 30 days ago, per search and place), `siteKeywordRanks` (search volume and your page), the website's position rows read by `siteGoogle.ts:searchStats`, `searchVolumes`
- **Controls:** Dates menu: shown, changes nothing. AI Overview (tick list, key `overview`): Cites others, Cites you, No AI Overview, all ticked to start. Find a search (key `q`). Pager as GS18.
- **Automated tests:** `brandRadarLook.test.tsx` ("AI Overview gaps, way 2"); `convex/siteAiOverviewGaps.test.ts` (place from the newest check, not the estimate; no place outside the top 100; every cited website kept, yours first); `convex/radarLoad.test.ts`.
- **Checked against the source:** never. A run that checks it puts its date and results file here.

This page is not Brand radar's monthly reading. It reads the Google results pages already bought for the website's tracked searches.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS20.1 | Box: With an AI Overview | Searches whose newest check showed an AI Overview. Detail "Of the # searches you track" | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: an item of type `ai_overview` on the page | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.overview` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: count of searches whose newest row has `overview` true. The detail's number is the rows returned: searches with a check kept (90 days), not every tracked search | none |
| GS20.2 | Box: Cites you | Searches whose newest AI Overview cites your website or a subdomain. Detail "{n} on {day}", "Also {n} on {day}" or "The first check" | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: every `domain` inside the `ai_overview` item (its references) | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` (`dataForSeoParsers.ts`, `domainsIn`) · Saved: `serpOverviews.domains` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: count whose newest row's domains hold your host. `{n}` = the same test on each search's newest row at or before 30 days ago. `{day}` = the newest of those older rows' days, though each search's can differ | GS24.2 |
| GS20.3 | Box: Top 10 on Google but the AI Overview cites others | Cites-others searches where you rank 1 to 10. Detail: the first 3 in the list's order (oldest added first), "“search”, 3rd" | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: the organic `rank_group` of your address and every `domain` inside the `ai_overview` item | Fetched: `seoKeywordChecks.ts` (`serp_google_organic`, the organic item's `rank_group`), filed by `websiteTrackingStats.ts`; Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `websiteSearchStats.lastPosition`, `serpOverviews.domains` · Read: `siteAiOverviewGaps.ts:readOverviews` (`siteGoogle.ts:searchStats`) · Worked out: count of GS20.8 Cites others rows with GS20.7 at most 10 | none |
| GS20.4 | Box: Cites others | Searches with an AI Overview that doesn't cite you | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: every `domain` inside the `ai_overview` item | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.overview`, `.domains` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: count with `overview` true and no domain on your host | none |
| GS20.5 | Chart: Where you rank for your searches | Three stacked bars: In Google's top 10, 11 to 100, Not in the top 100, each split into Cites you (orange), Cites others (blue) and No AI Overview (grey). Hover: the band and the three counts. Hint: the colours and the newest check day | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: the organic `rank_group` of your address and the `ai_overview` item | Fetched: `seoKeywordChecks.ts` (`serp_google_organic`, the organic item's `rank_group`), filed by `websiteTrackingStats.ts`; Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `websiteSearchStats.lastPosition`, `serpOverviews.overview`, `.domains` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: GS20.6's rows banded by GS20.7 (1 to 10, 11 and over, none) and split by GS20.8. "Not in the top 100" also holds searches with no place at all. Bars add up to the table's rows | none |
| GS20.6 | Table: Your searches | One row per active tracked search with a check kept. Columns: Search (link), Your place, AI Overview, Cites, Searched. Opens sorted by AI Overview (Cites others first). Search, Your place, AI Overview and Searched sort | Source: none, Hakken's own · Check: the website's active tracked searches that have a saved check, listed by hand on three searches | Fetched: none · Saved: `websiteKeywords` (active, first `MAX_LIST` = 1,000) and `serpOverviews` · Read: `siteAiOverviewGaps.ts:readOverviews` (`holdLists.ts:holdSearches`) · Worked out: a row for each search whose newest `serpOverviews` row exists | none |
| GS20.7 | Column: Your place | "3rd" or "Not in the top 100". Hover "Where you rank on Google for it, on {day}" | Source: a Google search · Search: the search's words · Country: the website's place · Figure: position of <your address> | Fetched: `seoKeywordChecks.ts` (`serp_google_organic`, the organic item's `rank_group`), filed by `websiteTrackingStats.ts` · Saved: `websiteSearchStats.lastPosition`, `.lastCheckedDay` · Read: `siteAiOverviewGaps.ts:readOverviews` (`searchStats`, `asOfListCheck` for a tracked website) · Worked out: the newest check's position, never the estimate in `siteKeywordRanks` | GS24.1 |
| GS20.8 | Column: AI Overview | A status: Cites others (warning icon), Cites you, No AI Overview | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: an item of type `ai_overview` and every `domain` inside it | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.overview`, `.domains` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: none when `overview` is false; Cites you when a domain is your host or a subdomain; else Cites others | GS24.2 |
| GS20.9 | Column: Cites | Marks of every cited website, yours first, up to 4 then a count | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: every `domain` inside the `ai_overview` item | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.domains` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: different domains with www. removed, yours first | GS24.5 |
| GS20.10 | Column: Searched | Google's monthly searches for the search in the website's place. "–" when unknown | Source: saved supplier answer · Record: `domain_ranked_keywords` or `keyword_search_volume` · Field: `search_volume` | Fetched: Visibility's keyword list or `searchVolumes.ts` (`keyword_search_volume`) · Saved: `siteKeywordRanks.volume` where `volumeKnown`, else `searchVolumes.volume` · Read: `siteAiOverviewGaps.ts:readOverviews` · Worked out: the first of the two that is known | GS24.3 |

- **Links:** a row or its search opens GS24 (`/brand-radar/search?keyword=…`), dates kept. Boxes and marks open nothing.
- **States:** no tracked search checked: "None of your tracked keywords has been checked yet." A filter or search with no match: "No search matches that." Visibility switched off: the tracked searches aren't checked any more (`seoCollection.ts`, `searchSteps` with `tracked: visibilityOn`), so the page keeps showing the last checks until they pass 90 days.
- **Against the source:** GS24 shows the saved results page this row comes from. The results page and its AI Overview's websites are kept 90 days (`keepRules.ts:serpOverviews`, cleared with `siteSerpPages`). The AI Overview's words are not kept. Searching on Google by hand shows today's page from the tester's place.
- **The eye:** `screen="overviewGaps" eye="brandRadarGaps"`; `data.seen` from `convex/utils/sees/radar.ts:overviewGapsSees`; figures from `convex/utils/sees/eyeData/brandRadar.ts:gapsSeen` (totals over every search); entry `generativeSearch.brandRadarGaps`; own findings `own/brandRadar.ts:gapsFindings`; fixture test `brandRadarPeriods.test.ts` on `brandRadarRecords.json`.

### GS21. Generative Search → Brand radar → Overview → a question

- **Address:** `/app/generative-search/[siteId]/brand-radar/question?question=…` · **Opened from:** a row on GS18, GS22 or GS23; Visibility's old `/app/sites/[siteId]/radar/question` forwards here, its address kept. Opens on top of the section: no website header, menu or Dates menu. Back: "Brand radar" (GS18), wherever it was opened from.
- **Reads:** `convex/siteRadarDetails.ts:questionDetail` (`{ siteId, question }`) → `brandRadarQuestionParts`, `brandRadarMonths`, `websiteQuestions`; `generativeAsk.askSetup`; button `generativeAsk.trackQuestion`
- **Controls:** none but the pager. The table has no search and no sort.
- **Automated tests:** `brandRadarLook.test.tsx` ("a question's page, way 2"); `convex/siteRadarDetails.test.ts` (businesses in order and pages by kind; a question naming you; a question no reading holds).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS21.1 | Box: Named first | The business named earliest in the answer's words: "You" or the tracked website's address. Detail "That's you" or "Your tracked website". "No one you watch" when none | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].answer`, where each website's name first appears | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.firstAt` · Read: `siteRadarDetails.ts:readQuestionDetail` · Worked out: the lowest `firstAt` among readings holding the question (lower-case match) | GS18.8, GS18.9 |
| GS21.2 | Box: Named you | "Yes, 2nd" or "No". Detail "It cited your page {page}" (a whole URL) or "It cited none of your pages" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].answer` (your name's first place) and `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.firstAt`, `.pages` · Read: `siteRadarDetails.ts:readQuestionDetail` · Worked out: your rank by `firstAt`. The detail looks for a page on your host only when you are **named**, so a cited but unnamed answer says "none of your pages" | GS18.8, GS23.6 |
| GS21.3 | Box: Searched a month | A volume. Detail "From {place}" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].ai_search_volume` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.volumes` · Read: `siteRadarDetails.ts:readQuestionDetail` · Worked out: the **largest** volume among readings holding the question | GS18.7, GS22.6, GS23.6 |
| GS21.4 | Box: Pages it cited | Different pages cited for the question, across every reading holding it. Detail: the two commonest kinds, "4 websites and 2 forums" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readQuestionDetail` · Worked out: the union of the holding readings' URLs for the question. Equals GS21.6's rows | none |
| GS21.5 | Chart: Where its answer comes from | One horizontal bar per kind of website, longest first. Hover: the kind and "Pages it cites" | Source: none, Hakken's own · Check: each cited page's kind (yours, a tracked website's, else `siteKindOf`), worked by hand on three pages | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readQuestionDetail` (`kindFor`) · Worked out: GS21.6's rows counted by kind; bars add up to GS21.4 | none |
| GS21.6 | Table: The pages it cited | Columns: Page (blue address; yours as a path, any other with its website), Website (mark and address, plain text), Kind. No search, no sort | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readQuestionDetail` · Worked out: one row per different URL across the holding readings; kind by `kindFor` | none |
| GS21.7 | Header: Track this question, or Tracked | An orange button with hover "AI assistants answer it at every check, for {credits} credits a check." or a green "Tracked" label. A press costs money | Source: none, Hakken's own · Check: the question is on the website's tracked list (case ignored, paused or not), worked by hand on three ticked rows and three not | Fetched: none · Saved: `websiteQuestions.prompt` · Read: `siteRadarDetails.ts:readQuestionDetail` (`holdQuestions`, first 1,000); `generativeAsk.ts:askSetup` · Worked out: Tracked when the lower-case words match. A press runs `generativeAsk.ts:trackQuestion` | GS13, GS18.10, GS23.7 |

- **Links:** a page row and its address open GS23. The Website column is not a link. The header button tracks the question (costs money, see below). Description: "Who Google's AI Overview named for this question, and which pages it cited. Read in {month}", where `{month}` is the month of the first reading holding it (yours first).
- **States:** no `question` in the address: "This question isn't in Brand radar" with "Open a question from Brand radar to see its page." A question no reading holds now: the same title and "Brand radar reads new questions each month. This question isn't in {month}." Table empty: "No page cited."
- **Against the source:** the "AI Overview" on this page is several answers merged: each reading that holds the question was bought for a different website and can be a different answer. Named first and the places compare offsets from different answers. Check each figure against each reading's row for the question in `brandRadarQuestionParts`.
- **The eye:** `screen="question" eye="brandRadarQuestion"`; `data.seen` from `questionDetail`'s own `seen`; figures from `eyeData/visibilityRadar.ts:questionSees`; entry `generativeSearch.brandRadarQuestion`; own findings `own/brandRadar.ts` (Visibility's `visibility.question`); fixture test `brandRadarPeriods.test.ts` on `roninsVisibilityRest.json`.

### GS22. Generative Search → Brand radar → Websites AI cites → a website

- **Address:** `/app/generative-search/[siteId]/brand-radar/website?website=…` · **Opened from:** a non-tracked row on GS19; Visibility's old `/app/sites/[siteId]/radar/sources/website` forwards here, its address kept. Back: "Websites AI cites" (GS19). On top of the section, no header or menu.
- **Reads:** `convex/siteRadarDetails.ts:websiteDetail` (`{ siteId, host }`) → `brandRadarQuestionParts`, `brandRadarMonths`; also the shared links of tracked websites (`siteWebMentions.ts:linkGapOf`) and pages naming you (`shownMentionsOf`), used only by the eye
- **Controls:** Search questions (key `q`); pager.
- **Automated tests:** `brandRadarLook.test.tsx` ("a website's page, way 2"); `convex/siteRadarDetails.test.ts` (tracked websites with no reading named; times beside you and tracked websites, questions, pages and links).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

The address is matched exactly, www. removed and lower case: `m.youtube.com` and `youtube.com` are two websites.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS22.1 | Box: Cited | Times its pages were cited. Detail "In {month}" (your reading's month) | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readWebsiteDetail` · Worked out: +1 for each reading, question and different page whose host is exactly this address (www. removed, lower case) | GS19.6 |
| GS22.2 | Box: Beside you | Times in your reading. Detail: times beside tracked websites ("Never…", "…once", "…# times") | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readWebsiteDetail` · Worked out: GS22.1 split by whose reading it came from. Cited = beside you + beside tracked websites | GS19.5, GS19.6 |
| GS22.3 | Box: Questions | Different questions it's cited for. Detail "Searched {n} times a month" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].question` and `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.questions`, `.pages`, `.volumes` · Read: `siteRadarDetails.ts:readWebsiteDetail` · Worked out: questions with a page on this host, merged by lower-case words. Detail: the first reading's volumes summed. Equals GS22.6's rows with no search | none |
| GS22.4 | Box: Its pages cited | Different pages of it cited. Detail "Most beside {name}" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readWebsiteDetail` · Worked out: different URLs on the host. `{name}` = GS22.5's longest bar | none |
| GS22.5 | Chart: Who it's cited beside | A horizontal bar per business you watch: you (orange, "You") and each tracked website with a reading. Hover: the bar's label and "Times beside it". Tracked websites with no reading are left off and named in the hint | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteRadarDetails.ts:readWebsiteDetail` · Worked out: per business, its reading's pages on this host summed (`quotedBeside`); bars add up to GS22.1 | GS19.5, GS19.6 |
| GS22.6 | Table: The questions it's cited for | Columns: Question (link), Searched, Its page (blue, path alone). Opens sorted by Searched, most first. Question and Searched sort | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].question`, `items[].ai_search_volume` and `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.questions`, `.volumes`, `.pages` · Read: `siteRadarDetails.ts:readWebsiteDetail` · Worked out: one row a question; Searched = the first reading's volume; Its page = the first URL on this host found for it | GS18.7, GS21.3 |

- **Links:** a question row opens GS21. Its page opens GS23. "Open the website" (header) opens the real website in a new tab: `https://<address>`.
- **States:** no `website` in the address: "This website isn't in Brand radar", "Open a website from Websites AI cites to see its page." Cited 0: the same title and "No AI Overview cited this website in {month}." A search with no match: "No question matches that."
- **Against the source:** as GS18. Up to 10 pages kept a question (`SOURCES_KEPT`).
- **The eye:** `screen="website" eye="brandRadarWebsite"`; `data.seen` from `websiteDetail`'s own `seen`; figures `eyeData/visibilityRadar.ts:sourceWebsiteSees`; entry `generativeSearch.brandRadarWebsite`; own findings `own/brandRadar.ts` (Visibility's `visibility.website`); fixture `brandRadarPeriods.test.ts` on `roninsVisibilityRest.json`.

### GS23. Generative Search → Brand radar → Websites AI cites → a page

- **Address:** `/app/generative-search/[siteId]/brand-radar/page?url=…` · **Opened from:** GS19.7, GS21.6, GS22.6. Back: "Websites AI cites" (GS19), wherever it was opened from. On top of the section.
- **Reads:** `convex/siteBrandRadarRecords.ts:pageDetail` (`{ siteId, url }`) → `brandRadarQuestionParts`, `brandRadarMonths`; `generativeAsk.trackedQuestions` (for the ticks); `generativeAsk.askSetup`; button `generativeAsk.trackQuestion`
- **Controls:** Search questions (key `q`); pager.
- **Automated tests:** `brandRadarLook.test.tsx` ("a page's page, way 2"); `convex/siteBrandRadarRecords.test.ts` (its questions from every reading, once, where it named you and your page beside it; a page no AI Overview cited is not found; another company's website can't be read).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

A URL matches when it's the same after removing http or https, www. and a closing slash.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS23.1 | Box: Cited | Times an AI Overview cited it. Detail "In {month}" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadarRecords.ts:pageDetail` · Worked out: per question, the readings citing a URL equal to this one once http or https, www. and a closing slash are removed; summed | GS19.7 |
| GS23.2 | Box: Questions | Questions it's cited for. Detail "Searched {n} times a month" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].question` and `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.questions`, `.pages`, `.volumes` · Read: `siteBrandRadarRecords.ts:pageDetail` · Worked out: questions citing it, merged by lower-case words; detail = their first-reading volumes summed. Equals GS23.6's rows with no search | none |
| GS23.3 | Box: Named you | Its questions whose answer names you. Detail "Of its # questions" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].answer`, where your name first appears | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.firstAt` · Read: `siteBrandRadarRecords.ts:pageDetail` · Worked out: questions with your `firstAt` set | none |
| GS23.4 | Box: Your page cited (not shown when the page is yours) | Its questions where some reading cites a page of yours too | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].sources[].url` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.pages` · Read: `siteBrandRadarRecords.ts:pageDetail` · Worked out: questions with a page on your host in **any** reading, not only the one citing this page | none |
| GS23.5 | Chart: Its biggest questions | Up to 8 horizontal bars (`TOP = 8`), the axis the question's words. Hover: the question and "Searched a month" | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].ai_search_volume` | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.volumes` · Read: `siteBrandRadarRecords.ts:pageDetail` · Worked out: GS23.6's rows, the 8 largest volumes | none |
| GS23.6 | Table: The questions it's cited for | Columns: Question (link), Searched, You, Track. Opens sorted by Searched, most first. Question, Searched and You sort | Source: saved supplier answer · Record: `radar_mentions` (each website watched, its country) · Field: `items[].question`, `items[].ai_search_volume` and `items[].answer` (name places) | Fetched: `brandRadar.ts:radarSteps` (`radar_mentions` for each website's host, its country, `limit` = `radarQuestions`), filed by `brandRadar.ts:fileRadarPull` and `parseRadar` · Saved: `brandRadarQuestionParts.questions`, `.volumes`, `.firstAt` · Read: `siteBrandRadarRecords.ts:pageDetail` · Worked out: Searched = the first reading's volume (yours first); You = your rank by `firstAt` | GS18.7, GS18.8, GS21.2, GS21.3 |
| GS23.7 | Button: Track (row) | As GS18.10. A press costs money | Source: none, Hakken's own · Check: the question is on the website's tracked list (case ignored, paused or not), worked by hand on three ticked rows and three not | Fetched: none · Saved: `websiteQuestions.prompt` · Read: `generativeAsk.ts:trackedQuestions` (`generativeSearch.ts:questionRows`, first `MAX_LIST` = 1,000) · Worked out: a tick when the lower-case words match, paused or not | GS13, GS18.10, GS21.7 |

- **Links:** a question row opens GS21. "Open the page" (header) opens the URL itself in a new tab. Header description: "Your page", "A tracked website's page on {host}" or "A page on {host}".
- **States:** no `url`: "This page isn't in Brand radar", "Open a page from Websites AI cites to see its page." Not cited now: "No AI Overview cited this page in {month}."
- **Against the source:** as GS18.
- **The eye:** `screen="aiPage" eye="brandRadarPage"`, `seen={null}` (no written phrases); figures `eyeData/brandRadar.ts:pageSeen` (totals over every question); entry `generativeSearch.brandRadarPage`; own findings `own/brandRadar.ts:pageFindings`; fixture `brandRadarPeriods.test.ts` on `brandRadarRecords.json`.

### GS24. Generative Search → Brand radar → AI Overview gaps → one of your tracked searches

- **Address:** `/app/generative-search/[siteId]/brand-radar/search?keyword=…` · **Opened from:** a row on GS20. Back: "AI Overview gaps" (GS20). On top of the section.
- **Reads:** `convex/siteBrandRadarRecords.ts:searchDetail` (`{ siteId, keyword }`) → `websiteKeywords` (the search must be on the company's list, paused too), the position rows via `siteGoogle.ts:searchStats`, `serpOverviews` (newest two), `siteSerpPages` (newest), `siteKeywordRanks`, `searchVolumes`, the tracked websites (`myRivals`)
- **Controls:** pager. The table sorts by Website and Place and opens on Place, 1st first. No search.
- **Automated tests:** `brandRadarLook.test.tsx` ("a search's page, way 2"); `convex/siteBrandRadarRecords.test.ts` (your place now and before, every cited website yours first, Google's results; a search not on the list is not found).
- **Checked against the source:** never. A run that checks it puts its date and results file here.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| GS24.1 | Box: Your place | "3rd" or "Not in the top 100". Detail: the check before ("Also 3rd on {day}", "5th on {day}") or "The first check" | Source: a Google search · Search: the search's words · Country: the website's place · Figure: position of <your address> | Fetched: `seoKeywordChecks.ts` (`serp_google_organic`, the organic item's `rank_group`), filed by `websiteTrackingStats.ts` · Saved: `websiteSearchStats.lastPosition`, `.lastCheckedDay`, `.previousPosition`, `.previousCheckedDay` · Read: `siteBrandRadarRecords.ts:searchDetail` (`searchStats`, `asOfListCheck`) · Worked out: as stored | GS20.7 |
| GS24.2 | Box: Cites you | Yes or No. Detail: "Cited on {day} too", "New since {day}", "The AI Overview cited you on {day}", "Not on {day} either" | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: every `domain` inside the `ai_overview` item | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.domains` · Read: `siteBrandRadarRecords.ts:searchDetail` · Worked out: Yes when the newest row's domains (www. removed, lower case) hold your host. The before side reads the **second newest** row, but `{day}` is the previous **position** check's day; the two can differ | GS20.8 |
| GS24.3 | Box: Searched a month | Google's monthly searches. Detail "From {place}" | Source: saved supplier answer · Record: `domain_ranked_keywords` or `keyword_search_volume` · Field: `search_volume` | Fetched: Visibility's keyword list or `searchVolumes.ts` (`keyword_search_volume`) · Saved: `siteKeywordRanks.volume` where `volumeKnown`, else `searchVolumes.volume` · Read: `siteBrandRadarRecords.ts:searchDetail` · Worked out: the first of the two that is known | GS20.10 |
| GS24.4 | Box: A tracked website it cites | The first cited address that is a tracked website or its subdomain, or "None" with "It cites none of your tracked websites". Detail as GS24.2 for it | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: every `domain` inside the `ai_overview` item | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.domains` · Read: `siteBrandRadarRecords.ts:searchDetail` (`siteAccess.ts:myRivals`) · Worked out: the first cited domain equal to a tracked website's host or ending in it | none |
| GS24.5 | Card: The AI Overview, at the top of the page (only when there is one) | Every cited website's name, then "It cites these {count} websites. {n} of them are in Google's results below, at 2nd, 7th" or "None of them is in Google's results below." | Source: saved supplier answer · Record: `serp_google_organic` (the search, the website's place) · Field: every `domain` inside the `ai_overview` item and the organic items' `domain` and `rank_group` | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` · Saved: `serpOverviews.domains`, `siteSerpPages.results` · Read: `siteBrandRadarRecords.ts:searchDetail` · Worked out: `{count}` = cited websites. `{n}` and the places = cited websites in the results **with yours left out**, so it is one short when you are cited and rank | GS20.9 |
| GS24.6 | Table: Google's results ("Then Google's results" under the card) | Up to 100 rows: Website (mark, "host · you" on your lit row), Place, Page (blue address, opens the real page), Cited (a "Cited" label). Description "As Google showed them on {day}", `{day}` being the newest **position** check's day | Source: a Google search · Search: the search's words · Country: the website's place · Figure: position of each result's address | Fetched: `seoKeywordChecks.ts` (the tracked search's `serp_google_organic` check), filed by `siteSerp.ts:fileSerpPage` (`dataForSeoParsers.ts`: organic items, one per domain, at its best `rank_group`; first `RESULTS_KEPT` = 100) · Saved: `siteSerpPages.results` (`position`, `domain`, `url`) · Read: `siteBrandRadarRecords.ts:searchDetail` (first `MOST_RESULTS` = 100) · Worked out: the newest page for the search and place, in order; Cited when the domain is in the newest `serpOverviews.domains` | none |
| GS24.7 | Header line | One of "Google showed no AI Overview for it.", "The AI Overview at the top cites you, beside # other websites.", "You're not in Google's top 100, and…", "You're 3rd on Google, but the AI Overview at the top cites # other websites.", then "One of them is your tracked website {x}." and "Checked on {day}." | Source: none, Hakken's own · Check: the sentence chosen from GS24.1, GS24.2 and GS24.4, worked by hand on three searches | Fetched: none · Saved: as GS24.1, GS24.2 and GS24.4 · Read: `siteBrandRadarRecords.ts:searchDetail` · Worked out: the page's own choice of sentence (`search/page.tsx`, `said`) | none |

- **Links:** a Page cell opens that page on its own website in a new tab. Rows and website names open nothing. "Search it on Google" (header) opens Google's results in a new tab, from the tester's own place.
- **States:** no `keyword`, or a search not on the company's list: "This search isn't on your list", "Only the searches you track have a page here." No results page kept (past 90 days): "Google's results for this search aren't kept."
- **Against the source:** this page is the saved results page itself. The whole supplier answer is kept 7 days; the results page and its AI Overview's websites 90 days. Results pages are shared by every company checking the same search from the same place, so the newest page may come from another company's check or from a fan-out query's first check.
- **The eye:** `screen="keywordRecord" eye="brandRadarSearch"`, `seen={null}`; figures `eyeData/brandRadar.ts:searchSeen`; entry `generativeSearch.brandRadarSearch`; own findings `own/brandRadar.ts:searchFindings`; fixture `brandRadarPeriods.test.ts` on `brandRadarRecords.json`.


## Forwards

These old addresses open a Generative Search screen. Each keeps the address's query unless it says otherwise.

- `/app/generative-search/[siteId]` → GS2 Mentions.
- `/app/generative-search/[siteId]/share-of-voice` (Share of voice, out of the menu since Businesses took its figures) →
  GS4 Businesses, dates kept (`generativeSharePath`).
- `/app/sites/[siteId]/ai/mentions` → GS2 Mentions.
- `/app/sites/[siteId]/ai/answers` → GS3 with `?question=`, else GS2.
- `/app/sites/[siteId]/ai/share-of-voice` and `/app/sites/[siteId]/ai/businesses` → GS4 Businesses.
- `/app/sites/[siteId]/ai/sources` and `/app/sites/[siteId]/ai/read` → GS6 Your pages.
- `/app/sites/[siteId]/ai/searched` → GS8 Fan-out queries, address kept whole (a `question` in it ticks that question).
- `/app/sites/[siteId]/google/fan-out` (Tracked fan-out queries, removed 30 November 2026) → GS8 (`SiteForward`).
- `/app/sites/[siteId]/radar` → GS18 Overview.
- `/app/sites/[siteId]/radar/sources` → GS19 Websites AI cites.
- `/app/sites/[siteId]/radar/gaps` → GS20 AI Overview gaps.
- `/app/sites/[siteId]/radar/question` → GS21, `?question=` kept.
- `/app/sites/[siteId]/radar/sources/website` → GS22. Whether the old page's key is the `website` parameter the new page
  reads is unconfirmed.
- Not forwards but copies: Settings → Your websites → a website → Tracked questions
  (`/app/settings/websites/[siteId]/tracked-questions`, `/add`, `/change`) draw GS13, GS14 and GS15 with no eye.
- Not checked: `/app/sites/[siteId]/ai/demand`.
