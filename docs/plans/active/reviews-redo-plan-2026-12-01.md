# Reviews redone: three pages, a review's own page and a competitor's reviews (1 December 2026)

Anthony, 1 December 2026: "look at the recent agents work around the local menu in the visibility section. We now need
to do that same to the review section. Remember our rules - the wording the table rules the select and drop down rule
etc". On the canvas: "i dont like this chart can we make it vertical bar chart to save space", "can we make this a
vertical bar chart too", "please re do these as drop downs - one drop down to select from" (of today's competitor page),
then "once the bar charts are done can we make these into a repo plan please".

**Status:** approved to build on 1 December 2026 ("Yes, build it"); built on dev the same day, not committed.

**The drawing:** https://claude.ai/artifact/PqXbTLbQizXgZXHqCQ4sz3, saved in `docs/plans/assets/reviews-redo/`.
`ReviewsNew`, `ReviewNew`, `SentimentNew`, `CompetitorsNew` and `CompetitorNew` are the build. `Main`, `SayToday`,
`RivalsToday` and `BusinessToday` are today's pages, copied from the app. Every board shows the Guildford office with
ronins.co.uk's saved figures.

## What gets built

### The menu

- The Reviews group keeps three pages, with the names agreed on 30 November
  (`visibility-seo-terms-2026-11-30.md`): **Reviews**, **Review sentiment** and **Competitor reviews**. The addresses
  stay (`reviews`, `reviews/say`, `reviews/rivals`).
- **No dates menu** on any of them, as on Competitor comparison. `reviews` and `reviews/rivals` leave
  `DATED_SEGMENTS` and `PERIOD_ONLY_SEGMENTS` (`sitePages.ts`). The charts show the last 12 months. The New reviews
  boxes count the same 12 months, and every other box counts all the reviews.
- The office menu stays the app's `OfficeSwitch`, as today.

### Reviews (`reviews`)

- Four boxes, each with a comparison: Average rating (your competitors' range), New reviews in the last 12 months
  (your competitors' total), Review responses ("1 of 15", the competitor that replies most), 5-star reviews (your
  competitors' share).
- A `YearChart` titled New reviews each month. Show: New reviews, Reviews. Compare: Your profile only, Competitors,
  Last year.
- One lean table: Review (the words cut to one line, whole on hover), Stars, Reviewer, Date, Reply. Tick lists for Stars,
  Reply and Topic. Today's Listing filter goes, as it only repeated the office menu. Every row opens the review's own
  page.
- The Insights drafts strip at the top stays as it is.

### A review's own page (new, `reviews/review`)

- `DetailHeader`: back to Reviews, the reviewer's name, "A review of your Guildford office on Google.", No reply yet or
  Replied, Local Guide when they are one, and Open on Google.
- Three boxes: Stars (your average under it), Waiting for a reply (in years, months or days, with the date under it),
  Topic (how many of your reviews praise it).
- The review in full, then "A reply you can post": the drafted reply (`reviewReplyDrafts`) in a `Notice` with Copy reply.
  The 20 drafted replies leave Review sentiment for these pages.
- A new record kind, `review` (keys `listing` and `review`), read only through the company's own hold.

### Review sentiment (`reviews/say`, What customers say until now)

- Four boxes: Praised most (ties named together, "Skills and Team"), Complaints, Competitors' top topic, Reviews read.
- An upright bar chart, Topics in reviews: the 8 topics mentioned most, your reviews in orange beside your competitors'
  in blue. Its hint: "The 8 topics mentioned most. The table has all 13."
- One lean table: Topic, Praise, Complaints, Competitor (Google's count of competitors' reviews that mention it), Newest.
  A topic your reviews mention opens Reviews with that topic ticked. A topic only competitors' reviews mention is plain
  text.
- Today's Against rivals column goes ("Yours to own" for 7 of 8 topics told you very little). How the stars split moves
  to Competitor reviews.

### Competitor reviews (`reviews/rivals`, Reviews against rivals until now)

- Four boxes: Reviews (your place, and the leader's count), Average rating, New reviews in the last 12 months, Review
  responses.
- A `YearChart` titled Google reviews over time, opening on Competitors and Reviews. Show: Reviews, New reviews.
- One lean table with a Show menu (a `Select`, never a switch):
  - Reviews: Business, Rating, Reviews, New, Replied, Newest.
  - Stars: Business, 5 stars, 4 stars, 3 stars, 2 stars, 1 star.
- Days to answer goes, as Google dates older replies only to the year and the column was all dashes. Newest takes its
  place. A competitor's row opens its own page. Your own row opens nothing.

### A competitor's own page (`local/market/business`)

- Its view switch becomes a Show menu, one drop-down to pick from (Anthony's comment on today's page). Its views:
  Reviews (new), Posts and changes, Local rankings, AI visibility, Brand mentions. Today's five views all fit into these,
  and their counts come off.
- The Reviews view: Date, Stars, Reply, for the newest reviews saved (51 of Air Social's 65), without their words.
- Four boxes with yours under each: Average rating, Reviews, New reviews, Review responses. An upright bar chart, Against
  you and your competitors, its Show menu picking Reviews, Average rating or New reviews.
- The Local redo (canvas 5X7cQ2kFSK75GBgC4pyqiV) also redraws this page. Whichever is built first carries the other's
  parts.

### Shared parts

- **`YearChart`** takes the words for a business: Your profile only and Businesses, where today it says Your website only
  and Websites. The Local redo needs the same.
- **`SiteBarChart`** shows every name under upright bars, on two lines when long, for named things. Today it thins
  names out as it does dates. The drawing shows the change.

### Faults fixed on the way

- **The Website Space shows 40 reviews on the chart and 39 in the table.** 40 are saved, one more than Google shows now.
  `reviewsAtEnds` counts from the larger of the two. Count from Google's total instead, so the chart and table agree.
- **Google and the AI disagree on topics.** Google counts marketing in 3 Guildford reviews. The AI found it in none. For
  team, Google counts 7 and the AI 12. Praise and Complaints count what the AI read, so marketing comes off the table.
- **Today's chart for a month with no reviews says nothing has been recorded yet.** The 12-month chart shows 0.

### Ask Hakken on each page

- Reviews, Review sentiment and Competitor reviews each keep their eye, reading the 12-month chart's months, the boxes
  and the table, with the agreed terms ("competitor", never "rival"). Each page's own rules find its headline and at
  least four things (`pageOwnFindings`). The chat apps' readers (`chatAppEyes/visibility.ts`,
  `assistantVisibilityReads.ts`) read the same.
- The competitor's page eye gains its reviews against yours.

### Words, Italian and the frozen lists

- Every new line in `messages/en.json` and `messages/it.json`, read fresh before Anthony sees the build.
- The Reviews tables come off `scripts/table-columns-allowlist.json` (`business|listing|rating|reviews|new|answered|days`
  and `business|star5|star4|star3|star2|star1|rating`). The one-choice filters come off
  `scripts/screen-kit-allowlist.json`. The old lines come off the reading-age and word-style lists.
- Look tests for the five screens, from the drawing.

## Decided

Anthony answered all five on 1 December 2026 ("1) ok 2) as per the canvas 3) ok 4) ok 5) ok"). Each went the way
recommended.

1. **Every office.** With Every office picked, Reviewer gives way to Office, so the table stays at five columns. The
   reviewer is on the review's own page.
2. **The reviews chart on Google Business Profile.** As the canvas says, the reviews chart and Review sentiment stay in
   the Reviews menu only. The Local redo's Google Business Profile page doesn't take them.
3. **The cost line on a drafted reply.** It comes off. Usage shows what AI costs.
4. **An eye on a review's own page.** None. It holds one review and no chart.
5. **Topics.** Praise and Complaints count only what the AI read. Google's topics can't tell praise from complaint.

## Size

About 8 developer days, or a day and a half of agent work.

- The five screens: 3 days.
- The reads behind them and the review's record: 2 days.
- The two shared parts: half a day.
- The eyes and the chat apps' readers: 1 day.
- Words, Italian, tests and the frozen lists: 1½ days.

## Done when

- The five built screens match `ReviewsNew`, `ReviewNew`, `SentimentNew`, `CompetitorsNew` and `CompetitorNew` on
  ronins.co.uk in Chrome, at 1,330 and 3,200 wide.
- Each page's eye finds its headline and four things, and a real press reads well.
- Type check, lint, the guards and the affected tests pass, and the full check before any commit.

## Built (1 December 2026, on dev, not committed)

Anthony: "Yes, build it". Everything above, on ronins.co.uk in Chrome, with these differences and additions:

- **The competitors' months are a read of their own** (`siteReviews.competitorReviewMonths`). Reading them inside
  `yourReviews` took Reviews past its read budget (5,593 KiB against 4,016 at five times a large client), and the
  budgets may only shrink. Reviews now reads 4,008 KiB, and the new read has budgets of its own in
  `code-ratchets.json` (1,712 and 256 KiB). A competitor's replies on Reviews come from the counts each listing keeps
  (`reviewsAnswered`, `reviewsHeld`).
- **A review's own page** is `reviews/review?review=<listingId>:<reviewId>` (`siteReviews.reviewRecord`, record kind
  `review`). It reads only the company's own listings.
- **Review sentiment gained its own findings** (`own/visibilityMarket.ts`): the topics praised most, the complaints, the
  topic competitors' reviews mention most beside yours, and the reviews with words. It had none, so its eye showed only
  the written piece.
- **The eye never says rival on these pages**: Reviews, Review sentiment, Competitor reviews and a competitor's page
  carry the agreed rule. A press on Review sentiment said "rivals" before it did.
- **The writer's brief limits rose** for Reviews (1,000 to 1,500 characters) and Competitor reviews (2,000 to 2,500), as
  each now hands the competitors' figures beside yours (`src/test/codeFirstBriefCeilings.json`).
- **A competitor's own page** keeps today's description line (category, town and distance, website), not the drawing's
  "A marketing agency 0.7 km from your Guildford office.". Its AI visibility view lists Google's AI and ChatGPT together
  by prompt. Its chart's competitors are every competitor tracked, as the page doesn't know which office opened it.
- **Shared parts**: `YearChart` takes `businesses`, and `SiteBarChart` takes `named` for upright bars of named things.
- **Faults fixed**: `reviewsAtEnds` counts from Google's own total, so The Website Space's chart and table agree (39).
  Marketing is off Review sentiment's table.
- **The frozen lists shrank**: two wide tables off `scripts/table-columns-allowlist.json` (`FROZEN_MOST` 44), Reviews off
  the one-choice filters, and the old Reviews lines off the reading-age and word-style lists.
- **Words**: every new line read fresh, three rounds, until a reader signed off with no faults. The 44 faults found were
  fixed, among them "answer" where the screens say "reply", colons joining ideas, plurals for a single review, "Google
  profile" for Google Business Profile, a wait of 1,104 days now said as "3 years" (`waitPhrase`), two topics praised as
  often named together, and the comparison steps shown only when a competitor is tracked.
- **Local market's button** says "Track as a competitor", where it said "Watch as a rival": the Reviews pages send you
  there to track one, and competitor is the agreed term.

Real presses on ronins.co.uk, Guildford office: Reviews ($0.054, four findings), Review sentiment ($0.052, written again
after its own rules came in), Competitor reviews ($0.045, four findings). Each says competitor, never rival.
Air Social's own page: its eye now reads its new reviews and replies beside yours too (`businessSees`, `businessFindings`),
and finds six things where it found three.

Checked: type check, lint on every changed file, `check:guards`, and 98 test files around Sites, the eye and Reviews
(1,384 tests). The full gate (`npm run check`, coverage, smoke and build) has not been run.
