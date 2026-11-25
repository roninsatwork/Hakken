# Generative Search: four pages and their detail pages

**Asked for:** 25 November 2026, by Anthony ("i feel like we have lots of pages that could easily be combined", then "draw
these on a canvas please"). **Approved to build:** the same day ("build this please i am getting lost").
**Drawing:** the canvas "Generative Search, four pages", https://claude.ai/artifact/GooNhufkKn66eQJ5i2GsQ7. Five boards:
Businesses, Your pages, A question's page, A business and One of your pages. The boards are the spec. Their source is the
scratchpad's `gsboard/main.tsx`; it's saved beside this plan once the build starts (`docs/plans/assets/generative-search-four-pages/`).

## The idea

One page for each kind of thing, a row for each of those things:

| Page | A row for each | Takes in |
|---|---|---|
| Mentions | question | Mentions, as built |
| A question's page | (one question) | Full answers, plus each answer's links, pages read and cards |
| Businesses | business | Share of voice and Visibility's Businesses recommended |
| Your pages | page of yours | Visibility's Sources cited and Read but not cited |
| Fan-out queries | Google search | Fan-out queries, as built |

A row on Businesses opens that business. A row on Your pages opens that page.

## Phases

### F1. Businesses (Share of voice becomes Businesses)
- `/app/generative-search/[siteId]/businesses`. `share-of-voice` forwards to it, keeping its dates.
- As drawn: four boxes (your share, your place, cards showing you, in the map box but not in AI answers), the share chart
  with Rivals and Assistants menus, and one table: Business, Share, Up or down, Cards, Rating, Map, with search and a Show
  menu (You and rivals, Not watched yet).
- Data: shares from `generativeShare`, as Share of voice reads them. Cards, rating and the map from what the AI apps
  showed (`readBusinessesRecommended`), read under Generative Search, now from Google AI Mode's answers as well as
  ChatGPT's (both save cards, `aiAnswerExtras`).

### F2. A business
- `/app/generative-search/[siteId]/businesses/business?website=…`.
- Four boxes (its share, named, cards, rating), its share against yours over time, and every answer that named it or
  showed its card: Question, Checked, Assistant, How, You too. A question opens its page.

### F3. Your pages (Sources cited and Read but not cited become one)
- `/app/generative-search/[siteId]/your-pages`.
- Four boxes (pages linked, link rate, read most and linked least, beats you most often), "Who gets the links" over time
  with an Assistants menu, and one table with tick boxes: Page, Linked, Assistants, Read, Link rate. A tick draws that
  page on the chart, up to 10.
- Data: links from `citedPagesOf`, reads from `readNotCitedPages` (ChatGPT only). The chart needs links counted at
  each check, which no saved row holds today: the day rows (`siteListAiDays`) gain how many links each answer gave and
  to whom, filled at each check and once from the answers already saved. Nothing is bought.

### F4. One of your pages
- `/app/generative-search/[siteId]/your-pages/page?page=…`.
- Four boxes (linked, read by ChatGPT, link rate, linked instead), links to it at each check by assistant, and one table
  with two views: the answers that linked to it or read it, and the pages linked instead. From `aiPageDetail` and the
  page's cited rows.

### F5. A question's page
- Each answer, opened in its row, also says what it said about you (Recommended you, Named you, Warned against you,
  Didn't name you), your pages it linked to, your pages ChatGPT read but didn't link to, and the cards it showed.

### F6. Visibility's four AI answers pages go
- Full answers, Sources cited, Businesses recommended and Read but not cited come off Visibility's menu, each old address
  forwarding to its new page. One answer's own page stays (`ai/answers/answer`).
- The eye's steps, Your assets, Ask Hakken, the chat apps and Usage name the new pages.
- Full answers' buyer-question panel needs a home: `full-answers-removal-plan-2026-11-25.md`, C3, is still his call.

### F7. Each page's eye, words and checks
- Each new page's eye finds its own things on every period the date menu offers (AGENTS.md, "What Hakken Sees").
- Every line in English and Italian, read fresh. Look tests against the boards. Backend tests, tenancy included. The full
  gate in AGENTS.md. Every page checked in Chrome at about 1,330 and 3,200 wide.

## Decisions taken to keep building (25 November 2026)

- "Take this chart to your pages" (his comment on the question page's chart) had no answer. Your pages keeps the chart as
  drawn: your pages, rivals' pages and other websites.
- The question page's boxes stay under its chart, as built.
- Cards, ratings, the map and ChatGPT's pages read come from the AI apps' answers. Period House Group doesn't buy those
  ("AI apps" is off), so for More Handles those columns show "–" until it's switched on. Switching it on is his call.
  **Corrected 25 November 2026:** it would cost less, not more. On dev an app's answer costs 0.4 cents, against 1.6
  to 3.7 cents for the two models the apps replace; Google AI Mode joins at 0.4 cents.
- "In the map box, not in AI answers" keeps today's figure: your searches in Google's map box while no newest answer
  showed you as a card.
- Link rate counts ChatGPT only, the one assistant that shows the pages it read.

## Limits, said

- Up to 10 pages ticked on Your pages' chart.
- Cited pages read from up to 100 questions a list (`QUESTIONS_FOR_CITED_PAGES`), as Sources cited reads them today.
- The AI apps' answers read: each question's newest 4 (`ANSWERS_READ`), as today.

## Progress

| Phase | State |
|---|---|
| F1 Businesses | Built 25 November 2026: `businesses/page.tsx`, `generativeSearch.generativeBusinesses` (cards from ChatGPT and Google AI Mode, `CARD_ENGINES`). Share of voice's address forwards here. |
| F2 A business | Built: `businesses/business/page.tsx`, `generativeSearch.generativeBusiness`. |
| F3 Your pages | Built: `your-pages/page.tsx`, `generativePages.ts` (`generativePages`, `generativeLinks`, `generativePageLinks`). The day rows (`siteListAiDays`) count links at each check (`linked`, `links`); More Handles' checks from 1 September recounted on dev. |
| F4 One of your pages | Built: `your-pages/page/page.tsx`, `generativePages.generativePage`. |
| F5 A question's page | Built: each open answer says how it treated you, your pages it linked to and, from an app, your pages it read and its cards (`generativeAnswer`). |
| F6 Visibility's pages go | Sources cited, Businesses recommended and Read but not cited are off Visibility's menu and forward to Your pages and Businesses. Full answers stays until its buyer-question panel has a home (C3). The page record `ai/read/page` stays for Brand radar. |
| F7 Eyes, words, checks | Look tests for the four new pages and backend tests (`generativePages.test.ts`, tenancy included) pass. Every watched website's checks since 1 September were recounted on dev on 25 November (55 websites, no failures). **Each page's own eye, 25 November** (his "Yes, do it"): every page in the section is filed under Generative Search in the eye's list (`screenEntries/generativeSearch.ts`: Businesses, a business, Your pages, one of your pages, Fan-out queries, a question asked, Tracked questions, Ask AI assistants), hands its eye its own figures (`eyeData/generativeSearch.ts`) and has rules of its own (`own/generativeSearch.ts`), tested on all seven periods on More Handles' figures (`generativeSearchPeriods.test.ts`, 56 tests); every dated read loads on every period on dev. Still to do: one real press on each page (8 credits a press), his to approve. |
