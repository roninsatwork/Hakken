# Taking Full answers out of Visibility

**Asked for:** 25 November 2026, by Anthony. Asked "Once the new question page is done, should Full answers stay?", he
picked "Plan to remove it".
**Status:** built on dev on 30 November 2026, not committed. Anthony, asked "Remove Full answers, leaving the
buyer-question panel off until Buyer questions is switched on?", said "Yes, remove it". See "Built" at the end.

**Earlier status:** a plan only. Not approved to build. It waits for two things: the question page in Generative Search
(`generative-search-question-plan-2026-11-25.md`, being built by another session today, not committed) and his answers to
the four choices below.

## Why

Full answers and Mentions read the same saved answers. Mentions counts who the assistants named. Full answers shows the
words. The new question page, opened from a question in Mentions, shows both for one question: a chart, then every
assistant's answer at every check, word for word, with the rivals each one named. Once it's built, Full answers is mostly
a copy of it in another section.

## What Full answers does today

- One question at a time (a Question menu), every answer in the dates chosen, newest first, with an Assistant menu.
- Each answer's start, with the website's names marked in the text. The words are kept 90 days.
- How the answer treated you: Recommended, Named, Warned against or Did not name it.
- How many sources each answer linked to.
- A search box over the answers' words, and a CSV of every answer (`TableDownload` kind `answers`).
- Above all of that, Insights' buyer-question panel: 40 questions built from what buyers search, each "Waiting for the
  switch" for More Handles (`useBuyerPanel`, insights-analyst-plan.md I28). This page is the panel's only home.

## What the question page doesn't have yet

Read from its code on 25 November 2026:

- **Recommended and Warned against.** It says only whether an answer named you. The eye's "an assistant warned against
  you" finding links to Full answers today (`convex/utils/sees/aiAnswers.ts`, `readWarning`), so it would have nowhere
  to show the warning.
- **A search over the words.** It has a CSV, no search box.
- **The buyer-question panel.**
- **Sources.** It shows no links at all, so nothing about which of your pages an answer cited.

## Choices for Anthony

- **C1. Recommended and Warned against.** Carry them onto the question page, or drop them. Recommended: carry them over.
  Without them a warning against you looks the same as a passing mention.
- **C2. Searching the words.** Add a search box to the question page, or drop it. Recommended: drop it. One question's
  answers are short enough to read.
- **C3. The buyer-question panel.** Move it to Insights, move it to Generative Search or leave it off until Buyer
  questions is switched on. To be agreed with him; it's Insights' part.
- **C4. Sources cited.** He asked on 25 November whether Sources cited could go on the question page instead. That is
  agreed separately (see "Sources cited, his question" below) but would join this same change.

## What changes (once agreed)

- **R1. The menu.** `aiAnswers` comes off Visibility's menu (`sitePages.ts`), and `ai/answers` leaves `DATED_SEGMENTS`.
- **R2. The old address forwards.** `/app/sites/[siteId]/ai/answers?question=…` opens that question's page
  (`generativeQuestionPath`), keeping the dates. With no question, or one not on the list, it opens Mentions
  (`generativeMentionsPath`). An `engine` in the address carries over if the question page takes one.
- **R3. One answer's own page stays.** `ai/answers/answer` is also opened from Local market's business page and from
  Read but not cited's page, and shows things the question page doesn't (sources, businesses shown, pages read, searches
  run). It stays where it is. Its back link (`siteRecordLinks.ts`, `parent: "aiAnswers"`) points at Mentions instead.
- **R4. Links into it.** Each moves to the question page, or Mentions where no question is named:
  - the eye's steps in `convex/utils/sees/aiAnswers.ts` (`seeAnswers`, `readWarning`, `readDropped`)
  - Your assets' AI app row (`convex/utils/sees/site.ts`, `AI_APP`)
  - Analytics' "check the answers" step (`convex/utils/sees/analytics.ts`, `checkAnswers`)
- **R5. The eye and the chat apps.** The `visibility.aiAnswers` screen goes: its entry and words (`seenWords.json`), the
  chat apps' screen (`convex/chatAppEyes/visibility.ts`) and its two reads (`vis.answerQuestions`, `vis.answers`).
  `visibility.aiAnswer` (one answer) stays with R3.
- **R6. Code left with no caller.** The page, `siteAnswers.answerQuestions` and `listAnswers` if nothing else reads them,
  the `answers` CSV kind, and `sites.aiAnswers` words not used by the answer's page or the keyword page's
  `SearchAnswers.tsx`. English and Italian together.
- **R7. Tests.** `aiAppsLook.test.tsx`, `siteAuditFixes.test.tsx`, `pagination-drift.test.ts`,
  `calendar-periods-drift.test.ts`, the eye's tests (`aiAnswers.test.ts`, `site.test.ts`, `analytics.test.ts`) and the
  fixture `eyeRealAnswers.json` follow the moves. A new test holds the old address forwarding.

## Not touched

- **Buying.** Nothing stops. The same answers feed Mentions, Share of voice, the question page and Sources cited, so no
  data is retired with the page.
- **Keep rules.** Answers' words are still kept 90 days, and who they named for ever (`keepRules.ts`).
- Credits and Usage: "AI answers" there is the buying, not this page.

## Sources cited, his question (25 November 2026)

He asked: "why do we need this, can you not add this to the mentions detail page".

- **Today** Sources cited is one list across every question: which of your own pages the answers linked to, how many
  assistants and how many times. More Handles has 12 pages. Its rows open the page's Google keywords
  (`keywords/pages/page`), nothing about AI. It counts only the first 100 questions on a list
  (`QUESTIONS_FOR_CITED_PAGES`).
- **On the question page** it fits for that one question: your pages these answers linked to, by assistant.
- **What would be lost** if the list goes: the whole-website view. With 10 questions you can click through. With hundreds
  you can't see which page earns the most links.
- Waiting on his choice.

## Checks (when built)

- The full gate in AGENTS.md.
- Every old address checked in Chrome on `http://hakken.localhost:3000`: with a question, with an assistant, with none.
- The answer's own page opened from Local market and from Read but not cited, its back link landing on Mentions.

## Built (30 November 2026)

The choices as built: C1 was already done, as the question page's answers show Recommended and Warned against. C2 drops
the search over the words. C3 leaves the buyer-question panel off until Buyer questions is switched on.

- **R1.** `aiAnswers` and the AI answers group are off Visibility's menu and its words. `ai/answers` left
  `DATED_SEGMENTS`.
- **R2.** The old address forwards to the question's page with the address kept whole (question, assistant, dates), or
  to Mentions with no question. Tests in `siteAuditFixes.test.tsx`. Checked in Chrome.
- **R3.** One answer's page stays. Without a way back, Back leads to Mentions in Generative Search and says "Back"
  (`elsewhere` in `siteRecordLinks.ts`). A page the assistants read (`ai/read/page`) goes back to Your pages the same
  way. Four approved looks changed only in that Back line.
- **R4.** Analytics' "check the answers" step opens Mentions, its link "Mentions in Generative Search". The Mentions
  eye's steps and Your assets' AI app row still name `ai/answers`, which forwards: they don't know the site to build the
  Generative Search address themselves.
- **R5.** The chat apps' `visibility.aiAnswers` screen and its two reads are gone. `visibility.aiAnswer` stays.
- **R6.** The page and the Full answers words nothing else reads are gone. The screen hook for the buyer panel
  (`useBuyerPanel.tsx`) is gone too, as nothing shows it: it is in commit 732b07c5 for when Buyer questions has a home,
  with its words (`sites.buyerPanel`) kept. Its read, `insightsPanel.sitePanel`, is now Insights' own
  (`MENU_FEATURES.insights`).
- **Left, on purpose.** `siteAnswers.answerQuestions` and `listAnswers` stay, with `fullAnswersSees` and the
  `sites.seen.aiAnswers` words, because the tests of the 90-day keep rule and of private lists read through them. The
  `answers` CSV kind stays in `siteExports.ts`, as saved export jobs may name it.
