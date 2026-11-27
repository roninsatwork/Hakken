# Site structure review, the build plan

26 November 2026. Drawn and agreed on the canvas first:
https://claude.ai/artifact/3nGmcCt1P1hPMdAe5HKm5u (version 8).

## What it is

A new page in Insights, under Growth, after Page decisions. It looks at how a
website's pages are laid out and which pages share keywords. Then it says what
to change, page by page. It's one long review on screen, with a PDF to download.
It runs on any website that has Search Console and Google Analytics connected.
More Handles is the first website it was drawn from, not the only one it serves.

Anthony asked for it on 26 November 2026, after the October review of More
Handles' black range: "how can we make hakken give this advice and write up a
document like this", then "are you building a replica of the document i gave
you or a generic tool that we can run on any website".

## What the canvas settled

- The whole review is on the page, as thorough as the review it replaces. Every
  page we review gets its link, its figures, what we found and what to do.
- It opens with every section closed to one line. Pressing a section opens it.
- The long tables open a row at a time.
- Every section has charts from the kit, with hovers.
- Download PDF gives the whole review with everything open. Its charts are
  in the printed colours.
- Approve and send to the client. Until then only Hakken's team sees it.

## Where the figures come from

Insights only reads what the sections have saved. The review asks Google for
nothing and buys nothing.

| What | Saved where |
|---|---|
| Clicks, impressions and position per page | Search Console's saved periods, `page` list |
| Clicks, impressions and position per keyword, with its top page and searches a month | Search Console's saved periods, `query` list |
| Keywords two or more pages share | Search Console's saved periods, `competing` list |
| Visits, sales and what they were worth per landing page | Google Analytics' saved periods, `landing` slots |
| Each page's Classification | Page classification (`readPageKinds`) |
| Each page's type (category, product, blog and so on) | Classification types, then Hakken's own page types |

The periods are the ones the sections save. The review covers the last 12
months. Moves are the last 3 months against the 3 months before. The drawing
used summer against autumn. No section saves those dates, so the built review
says "the last 3 months" instead.

## What gets worked out by rule

Every figure is worked out by code, the same way for every website. The AI
never works out a number.

- **Where the website stands.** Clicks out of every 100 by page type, then by
  Classification. The biggest keywords for category pages.
- **Keyword cannibalisation.** Keywords where two or more pages each get at
  least 1 in 10 of the impressions. It's the rule Search Console's own view
  uses (`utils/cannibalisationRule.ts`). The pairs are grouped by what the two
  pages are. Two posts is one group. A category and a product is another.
- **Each Classification gets its own section**, biggest by clicks first. A
  Classification with fewer than 1 in 100 clicks joins a last section of
  smaller ones. That's at most 12 sections, plus the smaller ones.
- **The pages each section reviews.** Its category pages that Google showed.
  Then any page that's first or second for a shared keyword Google showed
  1,000 times or more. At most 15 a section and 150 in all, biggest first.
- **Pages you could add.** Keywords that name a choice, such as a finish or a
  colour, with 1,000 or more searches a month. Each one Google splits between
  two or more pages. This section takes the place of "Door handles by finish",
  which only fits a shop like More Handles.
- **The blog.** Its share of clicks, its best posts, posts that cover the same
  ground and posts with visits but no sales.
- **Filtered and option pages.** Pages whose link ends in a filter or a
  product option. How many Google showed, and the clicks they brought.
- **Which pages sell.** How often a visit ends in a sale, against the
  website's usual. Pages that sell well and are in a step to change are
  flagged to change with care.
- **Each chart's figures**, from the same facts.

A website with no sales in Google Analytics gets its Conversions, using each
conversion's own name. A website with no Classifications is sorted by page
type alone, and the review says so.

## What the AI writes

A new member of the Insights team, the Site structure reviewer, writes the
words. It reads only the facts the rules worked out.

- The words of each section, in our writing rules.
- For each page reviewed: what we found and what to do, with a label of Keep
  as it is, Change it or Merge it.
- The plan: up to 15 steps in order (First, Next, Later), each with the issue,
  the pages it changes and the tasks step by step.
- The line each section closes to.
- The rules for keeping the website tidy.

It writes in batches of 40 pages, like Page decisions. Every number it writes
must be one of the facts, or the batch is thrown back. Every line must also
pass the word check the screens pass:

- a reading age of 12 at most
- no em dashes
- no comma before the "and" that ends a list
- every month named
- Hakken never talking about itself

The model comes from the team's saved settings. The run stops at the member's
own spending limit.

## The screen

`/app/insights/structure`, built only from the kit:

- The header with Download PDF and Approve and send.
- What to change first, the four figures and the contents.
- Each section folds to one line (`SettingsCard`'s fold).
- The long tables open row by row (`DataTable`'s `rowDetail`).
- The charts are the ones on the canvas: `HundredGrid`, `KindBars`,
  `MirrorBars`, `PageMap`, `ChangeBars`, `AgainstBars`, `SiteTreemap` and
  `SiteScatterChart`.
- Words in English and Italian. The screen's own words go through
  `check:words`, `check:reading` and a fresh reader.

## The PDF

Made in the browser by the PDF maker the board reports use
(`insights/_components/ReportPdf.tsx`, `@react-pdf/renderer`), with a new
document for the review. Charts are drawn in the printed colours
(`PRINT_PALETTE`), with no hover words. It's never stored or emailed, the same
as the board reports.

## Making a review and sending it

- Hakken's team presses Make a review. It runs in steps, each handing on to
  the next, so nobody has to watch it.
- A review starts as Waiting for your approval. Only Hakken's team sees it.
- Approve and send makes it the client's. Their users then see it in Insights.
- A new review replaces the last one on the page, and the older ones are kept.

## The build, in phases

| Phase | What | Days |
|---|---|---|
| 1 | The facts: every rule above, with tests on More Handles' saved figures | 3 |
| 2 | The saved review and the run in steps | 1.5 |
| 3 | The Site structure reviewer, its brief and its checks | 2.5 |
| 4 | The screen, its menu entry and its words | 3 |
| 5 | The PDF | 2 |
| 6 | Approve and send, and who sees what | 1 |
| 7 | All the checks, then one real review of More Handles | 1 |

About 14 days of work. Phase 7's real review costs AI spend, which will be said
before it runs and waits for Anthony's go.

## What this doesn't do

- It doesn't change any page on the website. It gives advice, the same as the
  rest of Hakken.
- It doesn't ask Google or buy data. If a section hasn't saved something, the
  review says what's missing.
- It doesn't email the client.

## Risks

- **AI cost.** 150 pages and a plan is a long run. Phase 3 measures it on More
  Handles' figures before the real run.
- **Overlap with Page decisions.** Both give a verdict per page. The review
  reads Page decisions' verdict where one exists, so the two never disagree.
- **Shared checkout.** Other sessions have unsaved work in the same files,
  `messages/en.json` among them. Only this build's own lines are committed.

## Decided for now, open to change

- Hakken's team makes and approves a review. The client's users only see an
  approved one.
- A review isn't charged to the client's credits. The run's spending limit is
  the budget.

## Where it stands, 26 November 2026

All seven phases are built on dev, in three local commits: the facts (7920d9a0), the run and its
reviewer (d585de40), and the page, its PDF and approving (a36b8fe4). Nothing is pushed.

What changed from the plan while it was built:

- **Pages you could add** builds on a keyword of two words or more that Google showed the website
  for 1,000 times or more. A word that joins, such as "and" or "for", is never an option. A page
  made for the option still counts when it sits past position 10.
- **Keyword lists** are in order of how often Google showed each keyword. A saved search volume is
  shared by a whole cluster, so ordering by searches put "why" at 74,000 on More Handles.
- **The pages that sell** leave out the home page, the basket, the checkout, the website's own
  search and account pages.
- **Approve and send** makes the review visible to the client's users. It sends no email, and the
  status after it says "Approved on" a day.
- **A review that can't be made** keeps a reason the screen says in the reader's language.
- **The writer's words** are checked by `convex/utils/writingRules.ts`, a copy of the screens' own
  checks that its test holds to them line for line.

Every screen word passed seven fresh reads. The first real review of More Handles waits for
Anthony's go. It asks the reviewer 15 times and sends about 285,000 tokens. On the default agent
model that's about $1 to $3.

## Changed after the first review, 27 November 2026

- **No PDF.** Anthony, 26 November 2026: "drop the pdf the screen is fine". The download button,
  the review's PDF document and its words are gone. The screen is the review. The board reports
  keep their own PDF, so `@react-pdf/renderer` stays.
- **The reviewer thinks at Low.** Every call went at Medium, which Hakken sends when a caller names
  no level. The first More Handles review cost $5.11 over 44 calls: 1,272,630 tokens read ($1.91)
  and 426,951 written ($3.20), of which about 388,000 were thinking. Anthony: "the thinking level
  is causing the costs, put it on low" (`STRUCTURE_THINKING_LEVEL`, `convex/structureReviewRun.ts`).
