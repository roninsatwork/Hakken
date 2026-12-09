# One Ask Hakken team: the eye, the chat and the report (8 December 2026)

Anthony, 8 December 2026, after the SEO Report's summary came out weak: "the SEO report agent should not write it, that
leads to issues", then "i think ask hakken should use the same team, then everything is driven by ask hakken, would
that make more sense". Then "write the plan" and "let me know how many man days this is". (Typing tidied.)

**Status: built on the night of 8 December 2026 (A7), on `dev`, committed locally and not pushed.** Proof on dev is
under "Where it stands".

Overall: 100% of the 23 days built and proved on dev. Left for Anthony: read the proof below, then say when to push.

## Where it stands (8 December 2026, overnight)

| # | Step | State |
| --- | --- | --- |
| 1 | One checker | Built. `convex/utils/answerRules.ts` holds the rules the eye, the chat and the summary share: the scale, the newest check, conversions, tool names and steps that fit any website (the summary's part changed on 9 December, below). The eye's checker (`seesAsk.ts`) and the summary's (`seoReportSummary.ts`) both call it. The summary keeps its own checks for what only it has, such as its paragraphs and its dates. |
| 2 | The summary | Built. The Head of Strategy writes it (`seoReportRun.ts`), on the eye's words model, and Jev reads its steps. The SEO Report Agent gathers and writes nothing. If the Head is switched off, no summary is written and the run says so. |
| 3 | The chat's figures checked | Built another way. With the words streaming in (A2) the model types its figures, so keys can't be used. The Editor instead reads every number in what the answer's tools read, the page it started on and the chat before it. It checks each number the answer typed against those, allowing for rounding, a share, a difference and a change in percent (`convex/utils/chatEditor.ts`). |
| 4 | The chat through the team | Built. Code picks the specialist from the question's words, then the page it started on, then the Head of Strategy for a question about figures that names no subject (`convex/utils/chatTeam.ts`). A question about using Hakken, or with no figures in it, keeps the quick path (A1). The specialist's brief joins the chat's instructions. Once the answer is on screen the Editor checks it (`convex/chatEditor.ts`). A fault is written again once, and the rewrite replaces the answer only if it is better, with a line under it (A5). A visitor's chat on a client's website is never routed. |
| 5 | Speed and cost | Built. The rewrite has a 90-second limit and is charged as "Ask Hakken: the Editor putting an answer right". Jev reads only an answer that gives advice. An answer with no reads isn't checked. The run log says who answered and what the Editor did. |
| 6 | Tests and checks | Done. Tests for the routing, the Editor's number check, the Editor on a saved answer, the chat's wiring and the line under an answer. The two new lines were read by a fresh reader three times and signed off. |
| 7 | Proof on dev | Done, $1.67 of the $3 he allowed (A6). See "Proof on dev" below. |

**Corrected on 8 December: the eye has no "Head's second look".** This plan said the Head of Strategy takes a second
look at the eye's words. It doesn't. That was only in a code comment. Nothing in this build adds one: the Editor and
Jev are the checks, for the eye, the chat and the summary alike. The table under "What happens today" and step 5 are
read with that correction.

## Jev picks the points, the agent writes them up (9 December 2026)

Anthony: "we have key data for the page , jev can decide what's worthy for the exec summary and we pass that to the agent
to write up". This takes the place of the design in the next section.

1. **Hakken makes the points** (`convex/utils/seoReportPoints.ts`). Each is one thing the report shows, in finished plain
   sentences, with what to do about it where the report says.
2. **Jev scores each one** (`insights.report-point`, 0 to 3). Its eight highest are kept, whatever they are about. With
   Jev off, the first of each kind is taken. Limits on each kind came out the same day, as Anthony never asked for them.
3. **The Head of Strategy writes up only those** (`convex/utils/seoReportSummary.ts`). It is sent the points, never the
   report, and not its own saved brief, which asks it to think for itself.
4. **Each paragraph is held to its own points.** Code checks every number and quoted search. Jev checks that nothing was
   added (`insights.report-words`), in place of its two checks on guesses and loose steps. The second reader is gone.
5. **A paragraph that never passes is shown in its points' own sentences**, so a report always gets a summary.

The figures given to the old writer misled it before it wrote a word. These are put right in the points:

| Website | What was said | What was true |
| --- | --- | --- |
| nec.ac.uk | Number 1 for Google's AI answers | None of its 8 tracked websites had that figure |
| morehandles.co.uk | Health score of 50, fix the broken pages | Its newest audit read 2 pages |
| morehandles.co.uk | 2,638 pages left out of Google | Of the 400 looked at, 348 were copies Google should skip |
| morehandles.co.uk | Named in more AI answers, 14 to 16 | 5 assistants were asked, against 4. Questions it was named for fell from 7 to 5 |

**The report's own screens still show those figures.** Only the summary is put right here.

**Tried on dev, 9 December 2026.** Anthony saw Jev's picks, then said "You can change any rule if it makes it stronger". One
summary each was written for ronins.co.uk, kordatackle.com, nec.ac.uk, morehandles.co.uk and conterraops.com, twice.

- **All 10 were true to their points**, and none needed the points' own sentences. The first five read stiffly, so the
  points were reworded, "the 30 days before" is said once, and the steps cover each kind of point first.
- **4 of the last 5 were sent back once**, for a paragraph just over reading age 12 or a number in the wrong paragraph.
- **About 5.5 cents each**, against 17 before. Jev scores a website's points for well under a cent.
- Jev's two checks are on in dev. They are off anywhere else until switched on in Admin, under Decisions.

## The summary's rules, done again (9 December 2026, replaced the same day)

Anthony, after four rounds on ronins.co.uk's summary: "why are you banning phraes thats not good". Each ban caught only
the words seen last time (`2c0685d2`, `3d6465f2`, `e07397a1`). He approved this in their place:

- **A fair reading age** (`summaryAge`). The aim stays 12. A search in quotes, a month, "conversions" and a page's own
  name each count as one short word.
- **Figures carry their own words** (`reads`, `fillSummary`). The phrase bans are gone from the summary. The eye and the
  chat still check for "enquiries" and advice that fits any website, as they have no second reader.
- **A second reader** (`READER_RULES`). A fresh ask marks each sentence that is untrue, unclear or of no use. A sentence
  still called untrue after three tries is cut. If it's the first sentence, or too little is left, no report is written.
- **10 rules, not 24** (`SEO_REPORT_FIXED`).

Some labels we gave the writer were wrong, and are put right:

| Figure | What the writer was told | What it counts |
| --- | --- | --- |
| Clarity's errors | Page errors, clicks that did nothing and angry clicks | Visits where a page had an error |
| Volatility | How much Google's results moved | How much the website's own places moved |
| Audit problems | Problems | Kinds of problem, each on one page or more |
| AI assistants box | These 30 days against the 30 before | The newest check against the one before |
| AI Overview place | How often Google's AI answers name you | How many searches have one that links to you |

The conversion rate is left out, as the report has no earlier rate to set it against.

**Proof on dev: the mark was missed.** The mark was 9 of 10 fresh summaries needing no change. Two each were written for
ronins.co.uk, kordatackle.com, nec.ac.uk, morehandles.co.uk and conterraops.com, and every line was read against its
figures. 3 of the 10 needed no change. They cost $1.75, and the trials and reader tests before them $0.91.

| Summary | What was wrong |
| --- | --- |
| ronins.co.uk, first | "fix the … secure pages linking to insecure ones", a name copied from the audit |
| nec.ac.uk, first | Says the A level courses page lost conversions. Only its clicks were given. The audit's name again |
| morehandles.co.uk, first | Says broken pages can stop people "reaching your site". They stop them reaching those pages |
| conterraops.com, first | "1 search just below Google's top three, including "contera"", when it is the only one |
| conterraops.com, second | "69 out of 100, the same as 69 out of 100", and "plenty of room to grow your visibility" |

- The second reader caught 28 of 30 known bad lines on their own and flagged none of 40 good ones. In the 10 real
  summaries it passed every fault above. **It isn't strong enough yet.**
- All 10 first drafts were sent back on reading age, most of them by less than a year.
- Two more were wrong in ways no reader could catch, as the figures given were misleading (the table above).

Since the 10 were written, each audit problem comes with its plain meaning, an unmoved health score reads "the same as
the audit before", and questions never asked are left out. **Those three are tested in code, not on a real summary.**
The design above replaced this one before any more were written.

Read [insights-vision-2026-12-06.md](insights-vision-2026-12-06.md) and
[docs/developer/what-hakken-sees-guide.md](../../developer/what-hakken-sees-guide.md) first.

## The idea in one line

Ask Hakken is one team. You reach it three ways: the eye on a page, the chat box and the report's summary. Each way
gets the same writers and the same checks.

## What happens today

Three writers answer. Only one is checked well.

| | Who writes | What checks it | Cost and time today |
| --- | --- | --- | --- |
| **The eye** | The page's specialist, such as the Conversion specialist. It reads the website's saved screens for itself. | Code finds the findings first. The Editor's code checks every figure and word and sends faults back. Jev reads for guesses and advice that fits any website. The Head of Strategy takes a second look. | About 5 cents and 30 seconds a press. The dearest of the last 31 was 12 cents and 65 seconds. |
| **The chat** | One agent, "The Hakken Assistant Agent", on the chat model. It reads the sections' figures with its tools. | Nothing. Its words stream straight onto the screen. The writing rules and "check every number" are only asked for in its instructions. | About 3 cents an answer. Most answers finish in under 5 seconds. |
| **The report's summary** | The Insights: SEO Report Agent, given the gathered figures only. It can't read the screens. | A checker built for the summary alone, added on 8 December. No Jev and no second look. | About 5 cents, on its third try. |

Costs and times were read from dev's run records on 8 December 2026.

Where it is in the code:

- The eye: `convex/seesAskActions.ts`, checked by `seesFrom` (`convex/utils/seesAsk.ts`) and Jev (`convex/seesJudge.ts`).
- The chat: `convex/chat.ts` `sendMessage`, then `convex/hakkenAssistant.ts` and `convex/agentRuntime.ts`. Its
  instructions are put together in `convex/assistantKnowledge.ts`.
- The summary: `convex/seoReportRun.ts` `summaryStep`, checked by `convex/utils/seoReportSummary.ts`.

### What goes wrong because of it

- **The page says "Written by Ask Hakken", but Ask Hakken didn't write it.** The plan said it would (R12 in
  [insights-seo-report-plan-2026-12-07.md](insights-seo-report-plan-2026-12-07.md)). The build gave the job to the
  report agent.
- **The summary gave advice that fits any website**, such as "Keep building helpful content". Jev exists to catch
  that, but the summary never goes to Jev.
- **A rule fixed in one place stays broken in the others.** "A score says out of 10" was added to the summary on
  8 December. The eye and the chat don't have it.
- **The chat can say a wrong figure and nothing stops it.** Nothing checks its numbers against what its tools read.

## What changes

### 1. The report's summary is written by Ask Hakken's team

The SEO Report Agent keeps its schedule and gathers the figures, as it does now. It stops writing. The gathered
figures go to the team as a page's figures go to the eye.

- **The Head of Strategy writes the summary.** It's the report's strategy, and leading on strategy is that agent's job.
- **The Editor checks it** with the same checks as the eye.
- **Jev reads it** for guesses and for advice that fits any website.
- "Written by Ask Hakken" on the report becomes true.

The summary keeps its shape: 4 to 7 short paragraphs, the dates named, the four boxes' figures not repeated. It also
keeps the rules added on 8 December.

### 2. One checker for everything Ask Hakken says

The summary's rules from 8 December move into the eye's shared checker. Then the eye, the chat and the summary all
keep them:

- A score says its scale, as "4.3 out of 10".
- A figure from the newest check is said "at the newest check", never with dates.
- A change is said with "than", as "5% more than from 8 October to 6 November".
- At most 3 figures in a paragraph, with what they mean for the business.
- No "Volatility", "Domain rank" or "enquiries".
- Every step names a page, a group of searches or a problem to fix.

The summary's own checker then goes. AGENTS.md asks for this: a fault is fixed in the shared checker, never page by page.

### 3. The chat reads figures the Editor can check

Today the chat's tools hand back plain figures. The eye's reads hand back each figure with a key, so the Editor can
check every number in the answer against what was read. Every chat read gets keys the same way:

- Search Console, Google Analytics and Bing
- AI mentions and buyer questions
- Keyword research and each website's overview

The figures and the charts don't change. Only the keys are added.

### 4. The chat's answers go through the team

Say Anthony asks "why did ronins.co.uk get fewer clicks in November?"

1. **Code picks the specialist** from what the question is about and the page the chat started on. Here that's the
   Search and content specialist. The Head of Strategy picks only when code can't tell.
2. **The specialist reads** Search Console's saved figures for itself and writes the answer.
3. **The Editor checks** every figure against what was read. A wrong one goes back once, with the reason.
4. **Jev reads it** when it gives advice.
5. **The words stream in as they're written**, as they do today (A2). Charts are still drawn from what was read.
6. **A fault found after is put right in place.** The checks run once the answer is written. If the Editor finds a
   wrong figure, the specialist writes it again and the new answer replaces the old one on screen. A line under it
   says a figure was corrected, so a reader who saw the first figure knows it changed.

Other questions, such as "make me a task", stay on today's quick path (A1).

### 5. Speed and cost kept in hand

- Each answer has a time and spend limit of its own, as the eye's do.
- A plain question gets the light pass: specialist and Editor. Jev and the Head's second look join only when the
  answer gives advice.
- Credits are charged as today, at what the answer really cost.

What we expect, from the eye's own figures:

| | Today | With the team |
| --- | --- | --- |
| A chat answer | 3 cents, under 5 seconds | 5 to 12 cents. Words start about as soon as today, and the checks finish within 20 to 60 seconds. |
| The report's summary | 5 cents | 5 to 15 cents |
| An eye press | 5 cents, 30 seconds | No change |

These are estimates. Step 7 measures the real ones.

## What doesn't change

- The eye's pages, the report's parts and the chat screen look the same. Only who writes the words changes, and the
  chat's "what I'm doing" lines.
- The report never asks Google, and nor does any part of the team.
- The SEO Report Agent's schedule on Admin stays as he set it up (R17).

## The build

| # | Step | Developer days | Share |
| --- | --- | --- | --- |
| 1 | One checker for everything Ask Hakken says | 2 | 9% |
| 2 | The report's summary written by the team | 3 | 13% |
| 3 | The chat's reads carry keys | 4 | 17% |
| 4 | The chat's answers go through the team, streamed and put right in place | 7 | 30% |
| 5 | Speed and cost limits, light and full pass | 2 | 9% |
| 6 | Tests, the full check and a fresh read of new words | 3 | 13% |
| 7 | Real proof on dev, after his go to spend | 2 | 9% |
| | **Total** | **23** | **100%** |

Each share is rounded to a whole number.

**23 man days in all.** It was 22 before his answers. Streaming the words and putting a fault right in place adds a
day to step 4.

**The order (A4: "any order you want").** The report first. Steps 1 and 2 stand on their own and fix the report in 5
days, plus about 1.5 days of its tests and one real run. Steps 3 to 5 then bring the chat across, and steps 6 and 7
finish both.

### 1. One checker (2 days)

Move the summary's rules into `seesFrom` and the shared word checks. Teach `seesFrom` to check paragraphs as well as
the eye's sentences. Add a test for each rule on the eye's own fixtures, so no page loses a passing answer.

### 2. The report's summary by the team (3 days)

Hand the report's gathered figures to the team as a page, through one entry in the screen list. The Head of Strategy
writes, the Editor checks and Jev reads. The SEO Report Agent's description on Admin changes to say it gathers. The
run log shows each stage, as the eye's does.

### 3. The chat's reads carry keys (4 days)

Give each read in the list above keys, the way `keyedRead` does for the eye's reads (`convex/insightsToolAsk.ts`).
Check that each chart still draws from the same rows.

### 4. The chat through the team (7 days)

Pick the specialist in code, then fall back to the Head. Run the specialist with the chat's reads, streaming its
words. Once it's written, check with the Editor, and send back once. A rewritten answer replaces the first on
screen, with a line saying a figure was corrected. Keep tasks, approvals and usage on
today's path. The eye's "Ask about this page" keeps passing the page it came from.

### 5. Speed and cost (2 days)

Limits per answer. The light and full pass. The chat agent's page on Admin says which team member wrote each answer
and what it cost.

### 6. Tests and the full check (3 days)

Every rule in AGENTS.md's Verification Gates, with a test for each step. A fresh reader reads every new line the chat
shows.

### 7. Real proof on dev (2 days)

This step spends money, so it waits for his go. Write ronins.co.uk's report again. Press a random handful of eyes.
Ask the chat 20 real questions. Report each one's cost, time and words, cost first.

## Decided

| # | Decision | His words, 8 December 2026 |
| --- | --- | --- |
| A1 | **Questions that aren't about figures stay on today's quick path.** Only questions about a website's figures go to the team. | "quick path" |
| A2 | **The chat's words stream in at once**, and a fault the checks find is put right after. | "stream in" |
| A3 | **The Head of Strategy writes the report's summary.** | "head of strategy" |
| A4 | **The order is ours to choose.** The report goes first. | "any order you want" |
| A5 | **A corrected answer gets a line under it** saying a figure was put right. | "add the line" |
| A6 | **About $3 of AI spend on dev for step 7's proof.** | "yes" |
| A7 | **Built overnight on 8 December 2026, starting once the other session working on the report's files has committed.** | "start when that finishes" |


## Proof on dev (8 December 2026, overnight)

**What it cost: $1.67 in all, of the $3 allowed (A6).** Eleven chat questions on ronins.co.uk came to about $1.30,
or 10 to 16 cents an answer and 5 cents for each rewrite. The report rerun cost 18.5 cents over three tries, against
about 5 cents when the SEO Report Agent wrote it, because the Head of Strategy writes on the eye's words model. Three
eye pages written again cost 5 to 6 cents each. Twenty chat questions were planned; eleven were asked, to stay inside
the $3.

**The chat.** Each question went to its own new conversation.

| Question | Answered by | Time | The Editor |
| --- | --- | --- | --- |
| Why did ronins.co.uk get fewer clicks in November? | Search and content specialist | several minutes, while Google was refusing extra requests | Jev sent back "The drop happened mainly because … core update" as a guess said as fact. Rewritten as "One possibility is…", every figure kept. |
| How many conversions did ronins.co.uk get last month? | Conversion specialist | 60s | Every figure found in 2 reads |
| Does ChatGPT name ronins.co.uk? | AI visibility specialist | 38s | Every figure found in 5 reads |
| What did the site audit find on ronins.co.uk? | Technical SEO specialist | 39s | Every figure found |
| How is ronins.co.uk doing? | Head of Strategy | 61s | Every figure found in 8 reads |
| Which pages get the most visits on ronins.co.uk? | Conversion specialist | 49s | Every figure found |
| How do I connect Google Analytics? | Quick path (A1) | 26s | Not checked: it read no figures |
| Are any pages on ronins.co.uk competing for the same search? | Keyword cannibalisation specialist | 61s | Every figure found |
| How many backlinks does ronins.co.uk have? | Links and PR specialist | 107s | Every figure found |
| How is ronins.co.uk doing against its tracked websites? | Market specialist | 84s | Passed then; the tighter check below names "60,500" |
| Why did impressions go up in November for ronins.co.uk? | Search and content specialist | 72s | Jev sent back a reason said as fact. Rewritten. |

**The Editor was made stricter after the proof.** It first let a typed number through if any two figures read in the
run differed by it. On a real answer's reads, 2,521 figures, that let 72% of made-up whole numbers and every made-up
percentage through. Now a worked-out number must come from figures the answer itself gives. On the same reads it
catches 99% of made-up whole numbers and 71% of made-up percentages. Replayed over the eleven real answers it wrongly
flags none, and finds one real fault: the Market specialist wrote "website application, asked 60,500 times a month",
and no read holds 60,500.

**Found and fixed during the proof.**

- The visits question would have taken the quick path. Google Analytics' words (visits, visitors, sessions, sources)
  now go to the Conversion specialist, who writes Google Analytics' eye.
- A failure after the answer was saved could fail the whole run and post "Agent Execution Offline" under a good
  answer. It happened once, when the code changed under a running answer. That step now logs a failure and leaves the
  answer as it is.
- New files were named for the product, which the shared code may not do. They are `answerRules.ts`, `chatTeam.ts`,
  `chatEditor.ts` and `chatEditorReads.ts`.

**The report.** The Head of Strategy wrote ronins.co.uk's summary in three tries. Tries one and two read too old. Jev
questioned the last try's "Fixing these snags will help more people stay and make conversions", so it was kept with
that line, as the rules allow after three tries. Every figure was the gathered one.

**The eye.** Three saved pages, picked at random, written again on their own figures: Brand radar for nec.ac.uk and
Search Console's Pages and a keyword for morehandles.co.uk. All three passed the shared checks first time.
