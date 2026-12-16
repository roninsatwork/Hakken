# Gemini Decision 2 replaces Jev — 16 December 2026

A dated record. It supersedes the model choice in
[decisions-typesafe-plan.md](decisions-typesafe-plan.md); the engine, the modes,
the sureness bands and the records it describes are unchanged.

## What Anthony decided

- "We will be using vertex only for this." Gemini Decision is asked through
  Vertex, with Hakken's Google Cloud service account. Never an AI Studio key.
- "i think its safer to use google over multiple provider." Google alone
  answers. Jev isn't kept beside it as a second judge.
- "yes please can we do tests on v1 and v2", then "Test pick one". Both tested
  below.
- Then: move every decision Jev was handling over to Decision 2.

## What the tests found (dev, Ronins, about 5 cents in all)

**Decision 1 isn't offered on Vertex.** Asked at `global` and `us`, Vertex
answered "not found or your project does not have access". Only Decision 2 is
used.

**Yes or no: 1,000 of the map's search checks** (`insights.map-search`), a
seeded random draw from the 6,826 Jev answered on 12 December.

| | Jev | Decision 2 |
|---|---|---|
| Cost | $0.0259 | $0.0369 |
| Median answer time | about 0.07s | 0.16s (0.25s at p90) |
| Not sure enough to act | 336 | 134 |
| Errors | 0 | 0 |

They agreed on 869. Where both were sure enough to act (630), they agreed on
620. A blind reader marked the 131 they disagreed on: Decision 2 was right on
97 and Jev on 34. Decision 2's weak spot was WordPress plugin searches. Jev's
misses were jobs, other companies, currency and starting an agency.

**Pick one: 200 of the key-topic sort's answers** (`insights.key-topic`), from
10 December. They agreed on 180. Not sure enough to act: Jev 32, Decision 2 6.
On the 20 they disagreed on, the reader found Decision 2's answer acceptable on
18 and Jev's on 16, and preferred Decision 2's on 11 against Jev's 6. Both
matched the reader on all 20 controls. Decision 2 cost $0.0125, Jev $0.0080.

Decision 2 reads fewer tokens for the same question (483 against Jev's 718)
but costs more a token ($0.10 a million, against $0.042), so it costs about
40% more. Nothing is charged for answers.

## What was built

- **A decision-only provider, `google-decisions`** ("Gemini Decision").
  `convex/vertexDecisionsService.ts` asks Vertex's Decisions endpoint
  (`v1beta1/…/locations/global/decisions`) with headers the Vertex adapter
  signs (`vertexSignedHeaders` in `vertexProviderService.ts`), as Google's kit
  (2.x here) has no `decisions` method until 3.2. Google takes a question's
  instructions only as text and the state as text, and refuses a question name
  with a dot ("Request contains an invalid argument"; every Hakken Decision is
  named with one), so each is converted on the way out and the answers mapped
  back.
- **The catalogue sync** (Admin → AI → Providers → Gemini Decision → Sync)
  saves `google-decisions:gemini-decision-2` at Google's price only when
  Vertex says it's offered, found with a free request that asks nothing.
- **The engine** (`decisionActions.runDecisions`) asks a Gemini Decision model
  on Vertex, records its answers as `GOOGLE_DECISIONS`, after its provider key
  ("Gemini Decision" on Admin → Decisions), and trusts them on the measured
  lines (sure at 0.7, fairly sure at 0.4), as Jev's were.
- **The judge picker** (`seesFindings.seesJudgeModelInternal`), which every
  caller that asked Jev by name goes through, picks only an enabled Gemini
  Decision model. A TypeSafe model is never picked, even switched on. That
  covers the eye's checks (`sees.*`), Topical Authority's sort and checks, the
  map's checks and the report's checks.
- Run logs that said "Jev" say "Gemini Decision", read from one name,
  `DECISION_JUDGE_NAME` in `aiModelService.ts`, so the next change of judge is
  one line. The provider's name sits beside it (`GOOGLE_DECISIONS_DISPLAY_NAME`),
  and only the adapter names Gemini itself, as the provider guard
  (`src/provider-classification-drift.test.ts`) asks.

## On dev

Synced, Gemini Decision 2 switched on and `typesafe:jev-latest` switched off.
Three real map-search checks went through the app's own path ("seo agency
leeds" yes, "seo jobs leeds" no, "what is technical seo" yes), each recorded as
Gemini Decision, about $0.00003 each. The first press, before the dot fix, was
answered by the rule and is recorded so. Two rows saved under the source's
first name were renamed on dev.

## Left as they are

- **TypeSafe's code stays.** A TypeSafe model can still be chosen as the
  platform's Decisions model; nothing picks one today.
- **The sureness lines are Jev's.** Google advises tuning them on your own
  data. Decision 2 was "not sure" far less often than Jev in both tests, so
  they've not been changed without a reason.
- **`JEV_NO`** (`convex/utils/topicalMapsFull.ts`) is a reason saved with each
  search left off a map and matched by its exact words, so its words now name
  Gemini Decision. Maps saved before today keep the old words, and their
  left-off searches no longer count as the judge's noes until the map is made
  again.
- **Preview.** Gemini Decision is in Preview under Google's Pre-GA terms, with
  no fixed quota: Vertex answers 429 when it's busy, and the engine's own retry
  and the rule answering cover that.
