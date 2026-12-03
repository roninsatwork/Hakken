# Keyword research in Ask Hakken (plan, 3 December 2026)

Status: **built on 3 December 2026** (Anthony's go: "lets do this"). On dev, local commits, not pushed. All three
parts built and tested; the functions are on the dev deployment.

## Why

Keyword research's seven pages were rebuilt today (keyword-research-four-pages-plan-2026-12-03.md). Ask Hakken can't
read any of them yet. Anthony's rule of 27 November is that every page built is wired into Ask Hakken in the same
build, so a question is answered from the figures the page shows.

## What Ask Hakken knows today

- **The eye's chat.** On a Keyword research page, "Ask about this page" knows the page's address and the eye's
  sentences. It gets none of the page's figures, because the pages hand none to the eye.
- **Ask Hakken's own tools.** None reads Keyword research. Asked "which competitor has the biggest content gap?", it
  has nothing to read.

## What we'd build

**1. Each page hands its figures to the eye.** The same figures the page draws, never a second read. "Ask about this
page" then starts its chat with them. Each page gets a line in the eye's list of pages: what it is, its parts top to
bottom and what it never talks about (money).

| Page | What the chat gets |
|---|---|
| Look up | Your recent lookups and your lists |
| Past lookups | Every keyword looked up, with its search volume, KD, search intent and your position |
| A keyword's page | Its figures, Google's top results, where you and each competitor sit for it, the ideas and what the AI says |
| Competitors | Each competitor's organic keywords, content gap and gap traffic |
| A competitor's page | Its content gap, the keyword list |
| Research lists | Every list, its keywords and how many are tracked |
| A list's page | Its keywords, each one's page and worth it |

**2. Ask Hakken gets its own read of Keyword research.** A new tool, "Read keyword research", reads any of the seven
pages through the very code the page reads through. It's for questions asked in Ask Hakken itself, away from the page.
It reads only what is saved. It never asks Google and never buys a lookup. It never gives money: what a click costs
and what a lookup cost stay out. It is offered only where Visibility is switched on, as the pages are.

**3. Tests.** Each page's read gives the figures the page shows. Another company's lookup or list is refused. No
money reaches the chat.

**Competitors' places for a keyword.** Anthony, 3 December: "Assume we can use in the keyword research data the
competitors and where they sit for that keyword to help give it more context." Every lookup already buys Google's top
100, so where you and each tracked competitor sit is held from the first lookup, at no extra cost
(`lookupResults.beyond`). Today only Google's results draws it ("Where you are"). The keyword's page hands it to the
chat too, so an answer about a keyword can say who is above and below you for it.

## What it touches

- New files for the read and its tests, the tool's entry and its switch.
- The seven pages, one line each, to hand their figures to the eye.
- `convex/keywordResearch.ts` and `convex/keywordResearchCompetitors.ts`. Each page's read moves into a function the
  page and the chat both call. What the pages show doesn't change.
- No new words on screen.

## Left out, for later

- **The eye's written answer.** Pressing the eye on these pages keeps today's words. Having the Insights team write
  them costs credits on each press and needs its own tests, so it's a step of its own.
- **ChatGPT and Claude.** Ask Hakken in those apps reads five sections. Keyword research can join them later.

## Size

About 2½ developer days. As agent work, about half a day.

## Progress

- 2026-12-03: plan written from a read of the code. Nothing built.
- 2026-12-03: built, the same day. Overall: 100%. Every slice: 100%.
  - **Each page hands its figures to the eye.** One file builds them, from the read each page already draws with:
    `convex/utils/sees/eyeData/keywordResearch.ts`. The pages pass them through `ResearchSees` (`eye`, `data`,
    `siteId`). Their lines in the eye's list are `convex/utils/sees/screenEntries/keywordResearch.ts`, seven keys in
    Visibility's section (`visibility.researchLookUp` … `visibility.researchList`), all `writes: false`, so pressing
    the eye still costs nothing. Their own rules are `convex/utils/sees/own/keywordResearch.ts`: the keyword with most
    of the searches, the most searched keyword easier than the list's average that isn't on Google's first page, the
    best position against the average, the website against the competitor just above it, the busiest month, the
    competitor ranking for most and fewest keywords, and the gap keyword bringing a competitor most visitors. Only
    finding words the panel already has, so no new words on screen.
  - **The reads were already shared.** Each page's read was a function the page and the chat could both call
    (`readPastLookups`, `readLookupOverview`, `readLookupResults`, `readLookupIdeas`, `readLookupAnswers`,
    `readResearchLists`, `readResearchList`, `readCompetitorStarts`, `readCompetitorGap`), so nothing moved and what
    the pages show didn't change.
  - **Ask Hakken's "Read keyword research"** (`read_keyword_research`, connector `assistant-keyword-research`,
    handler `assistant.keywordResearch`), in `convex/assistantKeywordResearchReads.ts`. It reads any of the seven
    pages through the pages' own reads and the same builders. A keyword is found by its words or its lookup's id; a
    list by its name or id; competitors by the company's own website, its first if none is named. A keyword's read
    adds what its other pages already hold, at no cost: Google's top ten, where the website and each tracked
    competitor sit in the top 100 (`lookupResults.beyond`), the three kinds of idea and who the AI assistants name
    and cite. It never adds a result's title or an assistant's words. Members may use it, and it is offered only
    where Visibility is on.
  - **Never money.** `cpc`, `costUsd`, `costs`, `spentUsd`, `creditsPerKeyword`, `trafficValue` and
    `competitionLevel` are left out by every builder, and the read strips them again at any depth.
  - **Tests.** `convex/utils/sees/keywordResearchFindings.test.ts` runs the eye on ronins.co.uk's saved figures
    (`src/test/fixtures/roninsKeywordResearch.json`, read from dev on 3 December, with the website named
    acme-agency.test as the builders' own domain is kept out of the code; dev held no lists, so the fixture's two
    lists are made from the same lookups). `convex/assistantKeywordResearchReads.test.ts` checks each page's read
    against the page's own query, refuses another company's lookup and list, finds no money, title or answer text,
    starts no run, and offers the tool only with Visibility on.
  - **Checked on dev** with `npx convex run`, reading Ronins' saved figures only: all seven pages answer, with no
    money, no titles and no answer text. Nothing asked Google and nothing was bought. The Results, Ideas and AI pages
    were never opened in a browser, as they buy on opening.
  - **Still left out, as planned:** the eye's written answer on these pages, and ChatGPT and Claude.
