# Keyword research in Ask Hakken (plan, 3 December 2026)

Status: **waiting for Anthony's go.** Nothing built.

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
