---
product: Hakken
documentation_type: Plan
feature_area: Generative Search, Buyer questions
status: Building
last_reviewed: '2026-12-04T13:40:00+00:00'
---
# Generative Search: Buyer questions

**4 December 2026.** The Insights section was taken out the same day (`insights-removal-2026-12-04.md`). Its buyer
panel, 40 questions a website written by the old Insights run, had nowhere to be read. Anthony: "this should be read in
the generative search section", then "Yes, draw them". Drawn on the canvas "Generative Search, Buyer questions",
https://claude.ai/artifact/WpZPocGnHRmD1TiWH8Bm3j, kept in `docs/plans/assets/generative-search-buyer-questions/`.

His picks on the canvas, the same day:

- **The list: Way 2, Asked at every check** (`Way2.dc.html`, his comment "tis one"). All 40 are asked at every check,
  as tracked questions are, at a tracked question's price (6 credits a question, 240 a check). They don't count towards
  the questions a website can track.
- **A question's own page: Way 1, About this question** (`Question.dc.html`, his comment "this one").
- **Named you shows each assistant's logo** (his comment: "make these logos to save space"), on both pages.

Then: "Yes, build it". The boards are the spec, as published at version `1796386120-2c4e`, and since his "Yes, match
them" the same day, `List2.dc.html` and `Question4.dc.html` at `1796390426-babd` (below). Their source is
`main.tsx.txt` beside them; the pictures are in `look/`.

## What it does

- **Buyer questions** (`/app/generative-search/<site>/buyer-questions`), in the menu under Your questions, after
  Tracked questions. Three boxes: the buyer questions and the day they were written, the credits a check costs, and the
  questions where an assistant named you. A notice that they don't count towards the questions you can track. One table:
  Question, Volume, Named you (the logos of the assistants that named you in their newest answers, "No one" where
  none did, "–" before any answer) and Not named (the logos of those that answered without naming you; added later the
  same day, below). Search, an Assistants menu and a Show menu (From your keywords, With your name, From
  your articles: the board's "From your searches" and "From your guides", renamed on the fresh read) inside the table's box. Every heading sorts. A row opens the question's page.
- **A question's page** (`/buyer-questions/question?question=<words>`). Opens on top of the list, as a record does. Its
  header: the question, "A question your customers would ask an AI assistant", Written on, Asked on (the newest answer's
  day, or Not asked yet) and Named you with the logos. Ask this question opens Ask AI assistants with the question typed
  in. A table, Who named you and who didn't: every assistant a check asks, Yes or No for whether it named you, and the
  day it was asked (added later the same day, below). One card, About this question: Written from, Search volume (the
  board's Searches a month), Your position in Google, Your page and Credits to ask this question.
- **AssistantLogos**, new to the screen kit: each assistant's logo in a row, in the words' colour, its name on hover and
  for a screen reader. The shapes are Simple Icons' (CC0), fetched with his yes on 4 December; Google AI Mode wears
  Google's G.

## How it works

- **The questions** are the website's buyer panel (`insightQuestionPanels`, one row a website, 40 questions), read only
  through `holdLists.ts` by the company's hold, as every list of a company's own is. Nothing writes a panel now: three
  websites have one on dev (Hurtwood House, Period House Group, Ronins). A website without one shows an empty list.
- **Asking at every check.** A check plans each buyer question as it plans a tracked one (`seoCollection.ts`): one
  answer an assistant, bought or reused by the same key, while Generative Search is on and only for the company's own
  website. A buyer question that's also tracked is asked once, as tracked. Buyer questions buy no Google fan-outs.
- **Credits.** One unit of the tracked question's price (`questionChecks`) a buyer question checked, whatever number of
  assistants answer it, given back if every answer fails. The cycle's line says which buyer question it was for
  (`seoCycleLines.buyerQuestion`), as a tracked question's line says its question.
- **The answers** are each question's newest answer from each assistant (`aiAnswers`), read from the website's own place.
  Named you is read as a question's page reads it (`answersSeenBy`).
- **Your position in Google** and **Your page** are Visibility's for the search the question was written from
  (`siteKeywordRanks`). A question written from your name or a guide has no search, so they show "–".

## Limits, said

- A panel holds 40 questions (`PANEL_SIZE`). The page reads at most 40.
- Each question's newest answer from each assistant: 40 questions, five assistants, 200 reads at most.
- The assistants asked are those a check can ask: Google AI Mode only while the company reads the assistants' apps.

## Steps

| Step | What | State |
|---|---|---|
| B1 | Reads: `holdBuyerQuestions` (`holdLists.ts`), `generativeBuyer.buyerQuestions` and `generativeBuyer.buyerQuestion` || Built 4 December 2026 |
| B2 | Asking at every check: `buyerQuestionSteps`, charged as `questionChecks`, given back if every answer fails || Built 4 December 2026 |
| B3 | Both pages, the menu entry, the record path, Ask AI assistants opening with a question typed in || Built 4 December 2026 |
| B4 | AssistantLogos in the screen kit || Built 4 December 2026, in `screen-kit.md` |
| B5 | Each page's eye: entries, figures, own rules, every period tested || Built 4 December 2026 |
| B6 | Ask Hakken reads Buyer questions (`read_buyer_questions`) || Built 4 December 2026, beside `read_ai_mentions` in the company figures |
| B7 | Words in English and Italian, read fresh || Read fresh 4 December 2026 |
| B8 | Tests: reads, tenancy, planning and charging, look tests against the boards, the menu || Built 4 December 2026 |
| B9 | The full check, a look in Chrome at about 1,330 and 3,200 wide, a local commit || See below |

Nothing is bought while building or testing. Three websites have buyer questions on dev: Ronins (ronins.co.uk), Hurtwood
House (hurtwoodhouse.com) and Period House Group's More Handles (morehandles.co.uk). Only Ronins' schedule is on, so
only Ronins' next check asks its 40 buyer questions: 240 credits. The other two are asked only once their schedules are
switched on.

## Ask Hakken

`read_buyer_questions` (`assistantReads.buyerQuestionsInternal`) reads what the page reads, through the same reads
(`generativeBuyer.readBuyerQuestions` and `readBuyerQuestion`): each question, what it was written from, its searches a
month and the assistants that answered and named the website. Given a question's words, it reads that question's page.
It never says what anything costs and never asks an assistant. It sits beside `read_ai_mentions` in the company figures,
so the Research Agent has it too, and is offered only where Generative Search is on.

## Who named you and who didn't

**4 December 2026, on the built page.** Anthony asked for each assistant to be named with a yes or a no: "i want to see
those that do and those that dont to create strategies for more coverage". Redrawn on the same canvas as three boards,
`List2.dc.html`, `Question4.dc.html` and `Question5.dc.html`, under the note "Who named you and who didn't", published at version `1796390426-babd` (notes corrected at `1796392381-2008`). He picked them the same day: "Yes, match them".

- **The list** gains a Not named column beside Named you: the logos of the assistants ticked that answered without
  naming you. It sorts as the other headings do.
- **A question's page** gains a table, Who named you and who didn't: all five assistants, Yes or No for whether each
  named you, and the day it was asked. Before any answer each says Not asked yet.
- **Answered by** comes off About this question, as the table now says it.
- **Built on dev the same day, before the boards were drawn.** It should have been drawn first. Once he picked them,
  the look tests moved to these boards: `look/List2.txt` and `look/Question4.txt`, read from the boards themselves,
  replace `Way2.txt` and `Question.txt`.
- **The words were read fresh** before the canvas went up. The table is "Who named you and who didn't", and the list's
  hovers say "The assistants whose newest answer named you" and "…didn't name you". The eye's entries describe the
  Not named column and the table.
- **The boards' Yes and No answers are made up.** One buyer question had answers by then, asked by hand on
  4 December, not by a check (the venture studio question: two of the five assistants named Ronins). `Question5.dc.html` is a question's page before any assistant has answered it.

## Each answer opens, and About this question goes first

**4 December 2026, on the built page.** Anthony: "why cant i click through to see who they named", then "how can we
perform seo if we dont know who they are naming so we can review potential reasons why", then "move the about this
question to above the table too". Built on the page straight away, from parts already on Generative Search's other
question pages; the canvas boards still show the earlier order and no Rivals column.

- **About this question** sits above the table.
- **Each assistant's row opens its newest answer** in place, word for word, with every business it named, how it
  treated you and your pages it linked to (`AnswerDetail`, as a tracked question's answers and a question you asked
  open). Every row starts closed (below). A new read, `generativeBuyer.buyerAnswer`, opens only an answer to one of the
  website's own buyer questions, from an assistant a check asks, asked from the website's own place.
- **A Rivals column** beside Named you: each competitor the answer named, its icon with its name on hover, as on Ask
  AI assistants' question page. Generative Search's pages say "Rivals"; renaming them to Competitors waits for his word.
- **Ask Hakken** reads each assistant's newest answer for one question: whether it named the website and the
  competitors it named.
- The look test holds the new order and columns (`look/Question4.txt`).

## No row starts open

**4 December 2026.** Anthony: "i dont want any accordion to be open as default". No table opens a row by itself now.
The table's own option to open one at first (`DataTable`'s `rowDetail.openAtFirst`) is gone, so a buyer question's
page, a tracked question's page (Mentions) and a question you asked (Ask AI assistants) all open with every answer
closed, and an answer opens when its row is pressed. This replaces his 25 November ask for a question's page to open
its top answer. The menus beside a section's pages (`SectionMenu`'s groups) are a different part and still open as
they did.
