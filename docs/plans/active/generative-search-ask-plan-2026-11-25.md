---
product: Hakken
documentation_type: Plan
feature_area: Generative Search, asking your own question and tracking it
status: Built, waiting on the first real ask
last_reviewed: '2026-11-25T17:30:00+00:00'
---
# Ask AI assistants, track the question, Tracked questions

**25 November 2026.** Anthony: "i think we need the ability for the user to enter their own query and get the ai
results back on the fly. Yes this will take credits but its a worth while feature for the clients to have", then "i
then want the ability to track the queries", then "then we need a tracked queries page". Drawn on the canvas
"Generative Search, four pages" (https://claude.ai/artifact/GooNhufkKn66eQJ5i2GsQ7), boards `Ask`, `Asked` and
`Tracked`, kept in `docs/plans/assets/generative-search-ask/`. His answer to the drawing: "Yes, build them".

## What it does

- **Ask AI assistants** (`/app/generative-search/<site>/ask`). Type a question, tick the assistants (all five open
  ticked), see the cost and the credits left, press Ask. Below it, every question asked for the website, newest
  first, each with how many assistants have answered, how many named you, and whether it's tracked.
- **A question you asked** (`/ask/question?ask=<id>`). Opens straight after Ask. Each assistant's answer fills its row
  as it comes in; the rest say "Still answering". A row opens in place, as on a question's page. "Track this question"
  puts it on the website's list.
- **Tracked questions** (`/tracked`). Every question asked at each check: how many are tracked out of the limit, the
  credits each check costs, how many named you. Each row opens the question's page; the bin stops tracking it, after
  a yes in a pop-up.

The screens say "questions", not "queries": Fan-out queries already means the Google searches the assistants ran.

## How it works

- **Asking reuses "ask now".** The same purchase a check makes, keyed the same way (`aiAskFor`,
  `buildSeoIdempotencyKey` with the "prompt" sentinel), as `promptFanOut.generatePromptFanOut` does. An answer
  already bought today is reused. The Collector sends the asks at once (`startCollector`). Each answer is filed into
  the shared store as any check's is, so a question tracked afterwards keeps the answers it was asked with.
- **Credits.** A question is charged at its own price, Ask AI assistants (`aiQuestions`, 10 credits, A7), whatever
  number of assistants are ticked: one line on the statement, by hand, to the person who asked, given back whole only
  if no answer comes. Its answers aren't charged as AI answers too. Once it's tracked, each check charges its answers
  as AI answers, as every tracked question's are. Asking is refused when the company has fewer credits than the
  question costs, as the eye is (`seesCreditsLeft`).
- **The pricing rule** (80% kept, a credit covering 5 cents: one credit for each cent an answer really costs, rounded
  up) put one question to Period House Group's four assistants at 9 credits on 25 November: their answers cost about
  7.8 cents together on dev, from 0.6 to 3.7 cents each. Anthony chose one price for the question, 10 credits (A7).
  Every check's answers keep their own price, AI answers.
- **Switched off means nothing bought.** Refused while the company's collection is switched off, as Generate now is.
- **What was asked** is one row a question (`generativeAsks`): the website's list it belongs to, the words, the
  assistants, each assistant's request, who asked and when. Kept for ever: a few rows a company.
- **Tracking** goes through `addWebsiteQuestionCore`: the same length rules, limit (`promptsPerSite`, Limits) and
  audit entry as every other way in. **Stopping** goes through the same removal the admin screen uses.
- **Who may.** Anyone in the company but a platform reader (oversight roles read only). Every read and write goes
  through the company's own website (`requireMySite`), so an address can't open another company's ask.

## Limits

- Questions asked shown: the newest 200 for a website (`MOST_ASKS`).
- A question: 8 to 300 characters (`promptLimits.ts`), as everywhere.
- Tracked: the website's limit in Limits (`promptsPerSite`, 10 unless set).

## Steps

| Step | What | State |
|---|---|---|
| A1 | `generativeAsks` table, ask, read, track and stop on the backend (`convex/generativeAsk.ts`) | Built 25 Nov |
| A2 | Ask AI assistants page and a question you asked; an opened answer shared with a question's page (`_components/AnswerDetail.tsx`) | Built 25 Nov |
| A3 | Tracked questions page; both in the menu under Your questions; they open with no questions set up | Built 25 Nov |
| A4 | Words in English and Italian, read by fresh readers until clean | Built 25 Nov |
| A5 | Tests (`convex/generativeAsk.test.ts`, `generativeAskLook.test.tsx`), the look locked (`look/Ask.txt`, `look/Asked.txt`, `look/Tracked.txt`), the full check | Built 25 Nov |
| A6 | One statement line a question (Anthony, 25 November 2026: "update the system to consume the credits and add it to the statement"): charged at once, an AI answer for each assistant asked, bought or reused, named by the website and the question, in Generative Search on Usage; a failed answer gives its credit back (`creditHooks.creditAskStarted`, `seoDataPulls.askId`) | Built 25 Nov |
| A7 | A question has its own price, whatever number of assistants are ticked (Anthony, 25 November 2026: "i think 9 or 10 per question posed ... we just charge for the service of asking the question"): a new price line, Ask AI assistants (`aiQuestions`), 10 credits a question, in Admin → Settings → Credit prices and on Usage. One answer failing changes nothing; a question none of whose answers came is given back whole | Built 25 Nov |

Nothing is bought while building or testing. The first real ask is Anthony's to press.

## Built, and what to know (25 November 2026)

- **Each page borrows an eye**, as the four pages' do (plan F7): Tracked questions has Mentions', a question you asked
  has a question's page's. Ask AI assistants is a form, so the section's eye stands in (`src/hakken-sees-drift.test.ts`).
- **Credits a check** counts only the assistants a check can ask: Google AI Mode is listed on More Handles' questions
  but isn't bought without the assistants' apps, so it isn't counted.
- **More Handles tracks 10 questions, its limit** on 25 November. Track this question is refused there until one is
  stopped or the limit is raised in Limits.
- **The credit readers** (`creditLedger.ts`: `creditBalance`, `planCreditsFor`) now take a query as well as a
  mutation, and `creditsLeftNow` says what's left before anything is spent, as Usage counts it.
- **Stop tracking** uses the admin screen's removal, now shared (`websiteCanonical.removeWebsiteQuestionCore`).
