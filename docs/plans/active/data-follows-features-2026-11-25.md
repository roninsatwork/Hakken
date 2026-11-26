---
product: Hakken
documentation_type: Plan
feature_area: which newer kinds of data a company buys
status: Built on dev, 25 November 2026
last_reviewed: '2026-11-26T08:00:00+00:00'
---
# The newer kinds of data follow the Features switches

**25 November 2026.** Anthony, on Period House Group's Schedules page: "i want to remove the settings from that page and
make the feature page the toggle - we need to rejig the software so turning on generative search does all this at the
company and global level". The mapping below was shown to him and he said "Yes, build it".

## Before

A box on each company's Schedules page, "New kinds of data", held a switch per kind (discovery-local-reputation-ai-plan.md,
D16; 2026-10-09, "hold until I say"). Every one started off, and on 25 November every one was off for every company.

## Now

Each kind follows the section that shows it, on a company's Features tab and in System Settings → Features for everyone
(`convex/collectionParts.ts`, `PART_FEATURE`). A section on buys its kinds on the company's runs; a section off buys none.
The Schedules page box, its words and its save are gone. The saved rows (`collectionParts`) stay in the database, unread.

| Kind | Follows | Read by |
|---|---|---|
| Local: Google profiles and Maps | Visibility | Local pages |
| Reviews | Visibility | Reviews pages |
| Brand radar | Visibility | Brand radar pages, the eye, Insights' AI search |
| Web mentions | Visibility | Mentions pages |
| AI apps as people see them | Generative Search | Businesses' cards and map, Your pages' reads, Google AI Mode's answers |
| Buyer questions | Insights | Insights' buyer panel, Full answers |
| ChatGPT mentions (United States websites) | Insights | Insights' AI search |
| AI demand | Nothing: retired 24 November 2026 (3fe17627) | — |

## What it means for money

Sections are on unless switched off, so every company with them on buys these kinds on its next run. AI apps cost less
than the models they replace (0.4 cents an answer on dev, against 1.6 to 3.7). The rest add to a run; Brand radar is the
largest, about $6 a month across dev's companies on its last block.

## Generative Search buys its own answers (25 November 2026, later)

Anthony: "It's not visibility it's just the generative search section as we have divorced that from the visibility
section". A company's run now follows both sections:

- **Generative Search on:** the answers to its questions from every assistant asked, Google's AI Overview searches when
  a limit asks for them, and the first Google check of each search the assistants ran (Fan-out queries).
- **Visibility on:** everything else: tracked Google searches and their monthly searches, the website's and its rivals'
  keywords, links and figures, and the kinds of data above that follow Visibility.
- **Either on:** the company is in the run (`seoAgentRuns.listCollectingCompanies`, `seoTools.openSeoCycle`). Neither on:
  nothing is collected for it. A request already queued is still bought for a company whose section wants it
  (`seoCollectionQueue.stillWanted`).

## Generative Search's checks are charged by the question (26 November 2026)

Anthony: "We need to assign the collection for generative search to credits too". Shown the sums below, he said "Yes,
build it" to 6 credits a tracked question each check, in Generative Search.

What one tracked question cost on dev, in the 30 days to 25 November, asked of the five assistants a company gets with
Generative Search on:

| What's bought | Real cost |
|---|---|
| The two AI apps and Google AI Mode | 0.40 cents each |
| Claude | 1.93 cents |
| Perplexity | 0.59 cents |
| The five answers | 3.72 cents |
| First Google checks of new searches they ran (about 2 a check on average, 0.73 cents each) | 1.45 cents |
| In all | 5.17 cents |

The pricing rule (80% margin, a credit covers 5 cents) puts that at 6 credits.

- **The price:** a line of its own in Credit prices, Tracked questions (`questionChecks`), 6 credits a question checked,
  whatever number of assistants it goes to and whether its answers are bought or reused (`convex/creditKinds.ts`).
- **The charge:** one line a website a run, in Generative Search, counting the questions checked
  (`creditQuestionChecked`). Each answer's cost, and each first check's, joins that line and counts nothing of its own
  (`seoCycleLines.creditKind`, `creditKindOfLine`). A question none of whose answers came back, or was sent, is given
  back (`seoCycleLines.question`).
- **Before:** 1 credit an answer under AI answers, filed in Visibility, and each first check about a third of a credit
  under Rankings, though it costs nearly a credit.
- **The screens:** Tracked questions' "Credits a check" is the questions tracked times 6; a question you asked says a check
  costs 6 credits.
- **Not changed:** Ask AI assistants (10 credits a question). Brand radar, ChatGPT mentions and the super admin's Generate
  now and Collect Local now still charge AI answers by the answer. Brand radar costs about 25 cents a request against 1
  credit (5 cents): left for its own fix.
