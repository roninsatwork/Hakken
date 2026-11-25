# Generative Search: a question's own page

**Asked for:** 24 November 2026, by Anthony, of the page a question in Mentions opens ("i love the mentions page but not
the detail page it goes to"). He asked for mentions over time from every assistant the section asks, the answers that
name you, and above all the answers that name your rivals and not you. On 25 November he added: "i think we need to see
the ai responses on the detail page … it cant be that if you hide that info", then "the date needs to the first column -
dd/mm/yy format". **Approved to build:** 25 November 2026 ("this is great i think we buld this"). **Built:** the same
day, on `dev`.
**Drawing:** the board "A question" on the Mentions canvas, https://claude.ai/artifact/D2d7EdDG95hUkoH4hrq3Hi. It's saved
in `docs/plans/assets/generative-search-question/` (`Question.dc.html`, `question-1600.png` with the top answer open,
`question-open-1600.png` as played, and `board.tsx.txt`, the source that drew it from the app's own parts). The board is
the spec.

## What gets built

### Q1. The page and its address

- `/app/generative-search/[siteId]/mentions/question?question=…`, keeping the dates. A question in Mentions opens it
  (`generativeQuestionPath`). Before, it opened Visibility's Full answers, which didn't open on the question.
- It opens on top of Mentions, as a record does: its own header leads back to Mentions, with no website header or menu.
- A question not on this website's list says so, the same for another company's question.

### Q2. As drawn

- The header: the question, "A question your customers ask, and how N AI assistants answer it.", how many times it was
  checked since the first check, and the last check.
- The chart "How often AI assistants named you and your rivals": at each check, how many of the assistants ticked named
  you and each rival ticked. The Rivals menu opens on the three named most; the Assistants menu on every assistant that
  has answered. An assistant the question is asked of that hasn't answered yet is said under the chart.
- Three boxes: the answers that named only your rivals (first, as the one that matters most), those that named you, and
  those that named neither.
- The table "Each assistant's answer at each check", one row an answer: Asked (dd/mm/yy, first), Assistant, Named, Rivals.
  The answers that named only rivals come first, marked. The Show menu picks which kinds. 25 rows a page.
- Each row opens in place (the table's own row detail): "Who else it named", then the answer word for word, your name and
  your rivals' names marked. The top row starts open.

### Q3. The data

- `generativeSearch.generativeQuestion`: every saved answer to the question from each assistant it is asked of, from the
  website's place, with whether it named you and which rivals, read as every other count reads them (`answersSeenBy`).
- `generativeSearch.generativeAnswer`: one answer's words, read as its row opens, and the other businesses it named.
- Who else it named: the collection saves only the businesses some company watches, so a shop nobody watches isn't
  saved for an answer. The names are read from the answer's own words, each business written in bold or as a bold link,
  with the business cards ChatGPT's app and Google AI Mode showed beside it (`convex/utils/answerBusinesses.ts`). Yours
  and your rivals' names and addresses are left out. Nothing new is bought or asked for.

### Q4. The eye

- The page hands its eye Share of voice's shape for its one question: each assistant's answers, and how many named each
  business (`generativeSearch.question`, Share of voice's rules). It finds yours against the rival named most and the
  assistant where a rival beats you. The page has no date menu, so one set of figures serves every period.

## Checks

- The reads' tests, the other businesses' tests, the page's tests (order, the day first, the top row open, the boxes, a
  question not on the list) and a look test against the board's outline.
- The full gate in AGENTS.md, a fresh read of every new line, and the page checked in Chrome on
  `http://hakken.localhost:3000` with More Handles' answers, at about 1,330 wide and at 3,200.

## Limits, said

- Up to 400 answers a question from each assistant (`MOST_QUESTION_ANSWERS`): well past a year of checks. Past it, the
  page says only the newest are shown.
- Up to 40 other businesses an answer (`MOST_BUSINESSES`).
- An answer's words are kept 90 days, as everywhere. An older answer opens with who it named and says its words aren't
  kept.
- Who else it named comes from the answer's bold names. A business an answer names in plain words, not in bold, isn't
  listed. Seen on More Handles' answers on 25 November 2026, every assistant writes each business in bold.
