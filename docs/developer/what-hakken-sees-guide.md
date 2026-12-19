---
product: Hakken
documentation_type: developer guide
feature_area: screen eye implementation and historical design lessons
audience: developers
source_repository: roninsatwork/Hakken
source_path: docs/developer/what-hakken-sees-guide.md
last_reviewed: '2026-11-05T08:41:05+00:00'
reviewed_against: current implementation
status: Current
---
# What Hakken sees: getting the bubble right on every screen

> **Product:** Hakken · **Document type:** developer guide · **Feature area:** screen eye implementation and historical design lessons
> **Reviewed:** 5 November 2026, 08:41:05 GMT (Europe/London)
> **Source path:** `docs/developer/what-hakken-sees-guide.md` · **Status:** Current


Read this before you give any screen's eye a bubble written by the Insights
team. It records what it took to make the Conversions page's bubble worth
reading (Anthony, 30 October 2026), so the next screen starts where this one
ended, not where it began.

## How it works now — reviewed 5 November 2026

The eye in the top bar opens a panel on website data pages of Google Analytics, Search
Console, Bing Webmaster, Clarity, Visibility and Insights
(`docs/plans/active/sees-every-page-plan-2026-10-31.md`). On each page:

1. **The page hands the eye its own figures**: the answer of the query that
   draws it, passed as `data` to its section's eye piece (`AnalyticsSees`,
   `SearchConsoleSees`, `BingSees`, `SiteSees`) or as `page` to `HakkenSees`.
   The eye cuts it to what the page shows first and keys every number
   (`convex/utils/sees/pageData.ts`). Every figure the panel, the writer and the
   chat name is the reader's own.
2. **Code finds what the figures show**, at once, before any model
   (`convex/utils/sees/pageFindings.ts`): a total that moved, a list's biggest
   rise and fall, one row holding most of it, a percentage far from the list's
   average. Only figures named in `convex/utils/sees/measures.ts` are spoken of,
   in the reader's words; a row named by a code is never a finding's name. The
   Conversions screens keep their own rules (`findings.ts`).
3. **Pressing writes the words** (configured price; eight credits by default on 5 November; no new writing below that balance):
   the page's specialist, named in the screen list (`convex/utils/sees/screens.ts`)
   — no model chooses — writes from the page's figures and the findings, covering
   the first four. The Editor's code checks every word and number; what fails
   goes back once, with why. Words stand until midnight, UK time, while the figures do (since 25 November 2026;
   a day from the press from 7 November, three hours before that). On Insights they stand past midnight, until the
   figures change, as its figures come only with a new month's check, map or report (12 December 2026, Anthony: "Keep
   figures until change please"; `seesStillKept`).
   Insights' weekly boxes and Summary write nothing new. Live now writes from the supplied snapshot and shows its written time (4 November implementation).
4. **Ask about this page** starts an Ask Hakken conversation told the page,
   its dates, its findings, its words and its figures.

A table or chart that runs its own query hands its figures over with `useSeesPart("name", answer)`; the eye reads
them beside the page's. A page with nothing to show yet still has the eye: the section's layout draws a stand-in
(`SeesStandIn`) with the chat alone, which the page's own eye replaces.

Bringing a new page to the eye is one entry in the screen list (writer, what it
is, its parts, what it never talks about) and its figures passed to its eye
piece. Anything not in the list falls back to its section's specialist.

The rest of this guide is how the Conversions bubble got good: the rounds still
hold, and the rules they left are in the code. Plans:
`docs/plans/active/sees-conversion-specialist-plan-2026-10-30.md` and
`docs/plans/active/stronger-agents-plan-2026-10-30.md` (A1, Progress).

## What a good bubble is

Anthony's test: does it tell me something I hadn't spotted? "It could find
other things that I have not spotted, that's the whole point of this."

- **It finds what a person looking at the page would miss.** Gaps, differences
  between groups (channels, kinds of page, devices, countries), and what got
  better or worse against the span before.
- **It says more than the boxes.** The reader can already see the boxes.
- **It gives advice a person can act on.** Each step names the thing to fix: a
  step of the shop, a channel, a kind of page, a product.
- **Every number is true and is one Hakken holds.** "We need to be super
  careful in what we say as the platform will lose credibility."
- **It speaks the screen's language.** On the Conversions screens that is
  conversions and purchases, never money: "i just dont want it focusing on
  money".
- **It is plain.** Short sentences, everyday words: the plain-words rule binds
  every agent (`PLAIN_WORDS` in `convex/utils/insightTeam.ts`).

## Historical Conversions rounds — 30 October 2026

Each round below was a real bubble on morehandles.co.uk that Anthony rejected,
and the rule that came from it. Every rule is now in the code.

1. **"There is so much data on this page and this is the best it can do."** The
   eye handed the team only the four boxes' figures, so the bubble repeated the
   boxes. *Rule:* the agent reads the saved data for itself (A1), through the
   screens' own reads, and at least one sentence must name a figure read beyond
   the boxes.
2. **The bubble said 1,246 beside a box showing 1,258.** A saved answer stood
   for three hours after the page's figures changed. *Rule:* a saved bubble
   stands only while every figure on the page is the same (`sameFigures`).
3. **The Head made it worse.** Its second look rewrote a good point back into
   the boxes' figures with "up from". *Rule:* the Editor applies every check to
   the Head's rewrite too; a rewrite that fails leaves the specialist's words.
4. **"The advice is still really shit."** The Head sent the Conversions page to
   the tracking auditor, whose advice was about settings; it told Anthony to undo
   a choice he made on purpose (basket additions count as conversions); and it
   glued numbers onto steps ("to correct 28,623") because every step had to name
   a figure. *Rules:* a page about conversions goes to the Conversion specialist
   unless tracking health found a fault that breaks the conversion figures
   (`routeFor`, `SERIOUS_TRACKING_FAULTS`); the Editor sends back tracking advice
   without such a fault (`TRACKING_TALK`); steps name the thing to fix in words.
5. **"We are not money related anymore."** The shop brief said "money first".
   *Rule:* on the Conversions screens, speak in conversions and purchases.
6. **"I don't want it hard coded, these are examples of what I want it to
   find."** When Anthony named things he could see (a drop from basket to
   checkout, better rates from AI assistants, about 25 visits for one
   conversion), the answer was not to list them in the brief. *Rule:* give the
   agent the figures the screen shows and room to speak (up to six sentences and
   four steps), and tell it to find what a person would miss. Never a checklist
   of findings.
7. **"The advice is still very poor."** Four facts in a row, each "X, up from
   Y", and steps any website could be given. Three causes: every agent ran on the
   fast, cheap model; the brief said "number first, one fact a sentence", which
   writes stat lines; and the agent saw that checkout got worse but never looked
   for where. *Rules:* the Insights agents run on Google's newest flagship model,
   set on each agent in Admin → Agents, never in code; the bubble is a short story
   (what is happening, where, why it matters); the agent digs before it writes,
   breaking the biggest change down by device, channel, kind of page and country;
   every step says where. On the flagship model it read the devices by itself and
   found that phones bring more visits than desktops but add to basket far less
   often: the first bubble Anthony did not send back.
8. **"What do you think of the advice compared to what I gave you?"** Against
   his three notes it half found one and missed two, and it was a wall of
   numbers: six long sentences, about fifteen figures, words like "clicks".
   *Rules:* cover the page's parts first, a short sentence each, then dig
   (`pageParts`); at most two figures a sentence and eight a bubble, the rest
   left off; sentences under 20 words; words the screen never uses go back
   (`ANALYTICS_JARGON`); a gap of three times or more is questioned as possible
   broken tracking before it is called behaviour. His notes became the first
   eval page, graded by a judge point by point (`JUDGE_FORMAT`): the next
   bubble found one of three (visits for one conversion), missing the basket to
   checkout drop and the channels. That score, not a look at one bubble, is how
   a change is judged from here.

## The rules for every screen

**Data**
- The specialist uses the page's supplied figures and, where offered, saved reads through the very function the screen reads,
  so a figure it names is the figure on the screen (`convex/insightsTools.ts`,
  `convex/agentReads.ts`). The eye performs no provider fetch. Live is supported from the page's already obtained snapshot; it is not an additional realtime tool read.
- The screen's own data is read for the agent before it starts (`firstReadsFor`
  in `convex/seesAskActions.ts`): every part the screen draws. On Conversions
  that is the screen, its map by kind of page and by channel, and a shop's
  products. Other screens' reads are offered; the agent decides.
- Any rate or "visits for one" is worked out in code, never by a model
  (`conversionsByInternal`).
- Every number a read returns carries its own key (`keyedRead` in
  `convex/utils/agentTools.ts`). The agent names figures by key and never types
  a number; the Editor fills them in.
- Reads are fixed to the company, the website and the page's dates, country and
  device. A page on custom dates offers no reads.

**Who writes**
- The screen list names each page's specialist (`writerFor`); the Head of
  Strategy no longer chooses. On a page about conversions, a tracking fault that
  breaks the figures hands it to the Measurement specialist. Clarity's pages have
  a specialist of their own, the Visitor behaviour specialist.
- The Insights agents run on the strongest model, set on each agent in Admin →
  Agents; a specialist added later takes the Conversion specialist's model. The
  fast model's bubbles were the weakest of the night, whatever the brief said.

**The brief**
- General, never a list of findings. Say what to look across (groups, steps,
  the span before) and what to leave out (money on Conversions, tracking
  without a fault, comparisons with nothing or a handful of visits).
- A short story, never a list of figures: what is happening, where it happens,
  why it matters.
- Dig before writing: break the biggest change down until the agent knows where
  it happens. Every step says where — the device, channel, kind of page, step or
  product.

**The writer's model and depth** (21 November 2026)
- The words have a model of their own: The Eye in Admin → AI models → defaults (`SEES_MODEL_USE_CASE`). It is
  set to Neon on dev. Left empty, with no company choice either, each page's specialist writes with its own model, and
  since that day the specialists that dig follow the platform's default, Hydrogen. Neither Sync nor "Set as Default"
  fills it.
- The writer thinks at Low on both paths (`SEES_THINKING_LEVEL`): code has found and ranked what matters, and the writer
  only writes it up. On five pages replayed on the same figures, Neon at Low cost 35 cents, against 70 at Medium, 30 on
  Hydrogen and 40 on Argon. A blind reader found it as good as Medium. Hydrogen was as good on Search Console's pages but
  came last on both Google Analytics pages: it led Overview with a rise built on a handful of events, and repeated
  products' whole names on Products.
- To measure another model or depth, `replaySeesAnswers` takes `modelId` and `thinkingLevel`, and saves nothing over a page.

**The Editor's checks** (`seesFrom` in `convex/utils/seesAsk.ts`)
- No typed number. Every key named is one the page holds or the agent read.
- No sentence over 24 words. No supplier named.
- At least one sentence names a figure read beyond the page's boxes.
- No tracking advice unless tracking health found a fault that breaks the
  conversion figures.
- Each step uses one of the page's links.
- A sentence left off takes with it the next one if that one leans on it ("Its purchases also jumped from 5 to 22"), so nothing points at the wrong thing (Campaigns, 2026-11-05). So does a next one naming no figure of its own that says "they", "it" or "those" anywhere ("Sitting in places 11 to 20 means they are shown more often"; Volatility, 2026-11-20, `POINTS_BACK`).
- A short lead-in before a colon is cut off and what follows stands ("Positive gains dominate: 20 searches climbed…"; `withoutLeadIn`, up to four words naming no figure). The writer is told never to join two ideas with a colon or a dash.
- No sentence saying one figure caused another ("Those gains lifted times shown", "That drop brought visits down"): the
  figures show both happened, never that one made the other (`CAUSE_TALK`; Volatility, 2026-11-20). The writer is told
  the same in `SEES_FORMAT`, and Jev's guess check names it too.
- Four slips the Neon model made on its first answers (21 November 2026), each caught in code as the writer is already
  told not to make them. Past the first sentence each is left off and the rest stand, so none costs a rewrite; in the
  first sentence the words go back (`sentenceSlip`).
  - A finding that tells the reader what to do ("Open Insights' Keyword cannibalisation to see…"). That's a step.
  - A sentence saying something moved with no figure ("New searches also fell against September").
  - A figure said without the one it is set against ("Other products left 66.7% of added items in baskets", an
    average cut away from the hinge's 94.1%). A finding's `mean` goes with its `value`, `before` with `now`, `shareBefore`
    with `share`.
  - A part after "while", "but" or "yet" saying something moved with no figure is cut, and the figured part before it
    stands ("…to 1,704, while brand clicks rose"; `withoutBareContrast`).
  "The month before" and "the span before" are said by the month's name where it has one ("up 14.9% on September";
  `spoken`). "The week before" and "the days before" stay: no one name fits them. A press on a menu period ("Last
  month") is given the month before by name too (`datesBeforeFor`): until 21 November only one on dates picked by hand
  was, so the writer's own "say September" rule never reached most presses.
- A name with a number in it is the name's, never a typed figure, even said in part: "Eurospec Grade 11 Ball Bearing
  Hinge" for the product's whole name keeps its 11, as a number beside the word the name has it beside ("Grade 11",
  "Eclipse 1838") is the name's (`withoutNames`). Products' first answer went back for it (21 November 2026).
- What fails goes back to the agent once, with why, in the same conversation: every fault at once, a crowded sentence
  left off after the first included, so the rewrite knows why a finding went (Volatility, 2026-11-20). After the rewrite a
  sentence one figure over stands, the first one too, if it alone carries a finding not yet said.

**The second look** was removed on 31 October 2026: it said "useful" every
time and cost a sixth of a press. Jev's checks (a guess stated as fact, a step
that would fit any website) stand in, through the Decisions engine.

**Jev reads every figure, and a step with them** (Anthony, 2026-12-15: "Yes,
change it"). Until then Jev saw a step alone, and only the first 60 figures,
in the order of their keys. On Insights → Pages → one page the searches filled
the 60, so Jev never saw how far people scroll. A step on a page's own eye
always names the page, so "place your main call to action higher up" passed,
with no figure that said where it sits or that people miss it. Now Jev gets
code's findings first, then every figure the page handed over
(`figuresForJudge`), and a step goes back when it fits any website or no
figure gives a reason for it. Asked again on that press with all 138 figures,
Jev sent that step back and kept the other two. Its eight checks cost $0.0014.

## Bringing it to a new screen — original workflow

1. Say the screen's intent in one sentence and agree it with Anthony.
2. Pass the page's own figures to its eye piece (`data`, or `page` on an inline
   `HakkenSees`), built once while their parts stay the same.
3. Give it an entry in the screen list: its writer, what it is, its parts, what
   it never talks about, and `writes: false` if its words are already the team's.
4. Check its figures' names are in the measures list, so its findings speak;
   add any that are missing, with their words in English and Italian.
5. Press the eye on morehandles.co.uk and a second real website — a random
   handful, never every page (Anthony, 2026-10-31). Read the run's log. Judge the
   words by Anthony's test: what does it say that a person scanning the page
   would miss?
6. Keep the page as an eval page with Anthony's notes (`keepSeesEvalPage`, or
   `keepSeesEvalPageInternal` from the command line), and grade every change
   against the set (`gradeSeesEvalNow` / `gradeSeesEvalInternal`). The notes are
   never put in the brief.

## Historical cost and time — 31 October 2026

- A press makes one model call for the words, two when the Editor sends them
  back; code finds, and Jev's checks are cheap. About 5p on the flagship model
  (31 October 2026), charged as 2 credits to whoever pressed, once the words are
  written. Kept until midnight, UK time, while the figures stand, so a page pays once a day (since 25 November 2026).
  On Insights it's kept until the page's figures change, however many days that is (since 12 December 2026).
- At zero credits the eye writes nothing and says so, with the way to Billing.
- "Hakken is researching…" shows meanwhile: 40 to 70 seconds on morehandles.co.uk.

## Current storage, charging and conversation boundaries

The active header path is `HakkenSeesEye` → `SeesPanel`, built on `SidePanel`; `SeesBubble` remains a component but is not the current header presentation. `HakkenSees` publishes a page to `hakkenSeesStore`. `useSeesPart` adds independently queried tables and charts. `pageDataFor`, `pageFacts` and `pageFindings` constrain and key the supplied data; the registered screen entries choose writer, parts and forbidden subjects. Section fallback entries are not evidence of complete screen-specific rules. `SeesStandIn` publishes a chat context for an otherwise empty page, except excluded connection/unconnected states.

`seesAsk.askSees` is a `tenantMutation` with `requireMySite`; `refreshSees` uses `superAdminMutation`. The hold/key index on `seesAnswers` scopes saved writing. `stillStands` accepts WRITTEN answers until midnight, UK time, on the day they were written (`seesKeptUntilMidnight`, since 25 November 2026), and on Insights' screens with no end (`seesStillKept`, since 12 December 2026) and RESEARCHING work for ten minutes. Reuse compares keyed facts with `sameFigures`; it does not compare every byte of arbitrary page data. An in-progress answer is reused even if figures changed while it was writing. Failed answers can restart on a later request. Expiry does not delete a row on a timer: `keepRules.ts` describes replacement in place on a subsequent press. Eval pages are retained separately, with hold/company indexes and bounded grading queries.

The normal start checks the configured `sees` credit price after ensuring the month's plan batch. New successful writing calls `creditSeesPress` with an answer/asked-time run key and requester attribution. The starter price is eight credits, not a hardcoded price in the mutation. Charging uses the shared quiet credit hook, so a caught ledger failure is not proof that every completed piece was recorded. Forced super-admin refresh sets `notCharged`, bypasses the company's balance check, and retains internal run costs. It reuses active research rather than starting concurrent writing. No Stripe operation occurs in this path.

`writeSeesAnswer` schedules the specialist, records progress and saves WRITTEN or FAILED. `noteSeesStage` checks the current run before updating progress. Ordinary-page findings come from supplied page data; Conversions can use `seesFindingsInternal` over saved data. `writeBubble` offers Analytics tools only when the scope is readable, and skips those tools when findings already suffice. `seesFrom` checks keys, wording and finding coverage. One rewrite may be followed by sentence salvage or relaxed coverage, recorded in the run. `judgeLeftOff` may remove a guess or generic step while retaining surviving sentences. A successful status therefore does not prove every ranked finding was explained. Do not restore the earlier Head rewrite described in the historical rounds merely because an old note mentions it.

`SeesChat.tsx` lazily creates a normal thread when a question is sent. `chat.createThread` retains `startedOn`; page charts come from registered CSV data and are bounded by `keptCharts`. The client store forgets the active thread association on a new eye opening; it does not delete the old thread. The panel uses the normal chat message renderer and task confirmation controls. `assistantPageCharts.pageChartsOfRunInternal` checks the thread company before returning captured charts. Reusing writing does not reuse every conversation. Tenant wrappers and website access remain the authority, rather than model-supplied company IDs.

Live now has `writes: true` through its registered screen entry and receives a saved-data estimate of a usual half hour from `googleAnalyticsLiveUsual.ts`. Its panel displays `writtenAt`. This is an interpretation of a browser-supplied realtime snapshot, not authorization for Insights to fetch from Google. Connection pages and non-website data pages are exceptions to the broad every-page slogan. The desired sections-only Insights boundary remains in AGENTS.md; the dated audit/plan is not proof it has been implemented everywhere.

Verification sources include `seesAsk.test.ts`, `HakkenSees.test.tsx`, the `pageFindingsPeriods`, `googleAnalyticsPeriods`, Clarity and Bing findings tests, and the shared checker tests under `convex/utils/sees/`. Read fixtures through the repository helper. Use `findSaid` for revealed panel sentences and the fixed-day helpers for date-bound screen fixtures. The required product gates include all offered date periods, saved-query scale checks and reviewed real presses, but this documentation pass performed none of those live or paid actions. No credentials, new configuration or provider installation was needed to document this code. The current review is static; historical costs and durations above remain dated observations, not a current service-level promise.

## Two faults found on a small website, 19 December 2026

A blind read of ten pages found these, whichever model wrote the words. Anthony: "fix the code".

- **A bar fitted to a big shop hides a small website's news.** All pages ignored any page that moved by fewer than 50 views. On
  ronins.co.uk, with 136 views in all, that hid a guide that fell from 42 views to 3. A website under 2,000 visits in the dates
  has lower bars, and there's one rule for it: `leastOf` and `isSmall` in `own/googleAnalyticsShared.ts`. Never give a page a fixed
  bar of its own. Test each page's rules on a small website's figures as well as More Handles'
  (`src/test/fixtures/roninsAllPages.json`).
- **Part of a month is never said as the month.** On This month the eye said views were "down from 170 in November", and the 170 was 1 to 16
  November. A period still going is named as the part it is, "the same days of November" (`datesBeforeFor`), and a bare "in
  November" is put right in code (`partMonthSaid`). A press on This month carries no last day, so never work out its dates from the
  period's name alone.

### A rate is handed over as a rate (19 December 2026)

`moved` takes its figure's unit from the measure's kind (`MEASURES`). Hand it the rate as worked out, never rounded: the eye said "1 pages a visit, up 27.3%" when it was 1.4, up 36.2%. A sentence that says more or fewer people with no figure, or joins a channel and a device that nothing counts together, is left off in code.
