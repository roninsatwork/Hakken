# What to do on Topical Authority: the plan

10 December 2026. It builds the seven points agreed in [the brief](what-to-do-brief-2026-12-10.md). Stage 1 was agreed the same day, in [the standard](what-to-do-standard-2026-12-10.md). Stage 2's rules are built and tested; no agent uses them yet. Anthony
asked for "no more coding rounds", so coding starts only when he says, and no AI run happens without his yes and its price.

## What goes on the pages

- **The main Topics page:** the three weakest things you sell, weakest first, with one line on why each is there. Then what you're already
  strong on. Then anything that fits two or more topics, said once with its pages listed.
- **Each topic's page:** where you stand, like for like, then up to three steps, biggest first. Where a page is already good, it says so.
  Where nothing is worth doing, it says that.

## Why the old advice went wrong

1. **It started from the words in Key topics.** Mobile apps says "iPhone and Android apps", so only those two pages were compared. The
   London app page, one of the biggest gaps, was never looked at.
2. **It was asked what the other page has that yours hasn't.** So it listed prices, reviews and hosting.
3. **Each topic was written alone.** So ten steps asked for prices or costs.
4. **It could compare with a home page.** So Ronins was told it was losing to Plug and Play.

## How it will work

| Step | Who does it | Point |
|---|---|---|
| Find the biggest gaps from saved figures, leaving out home pages that don't sell the same thing | Code, free | 1, 2, 7 |
| Count near-identical searches once | Code, free | 7 |
| Check that two pages sell the same thing | Jev | 1 |
| Check that the business sells it, from Key topics and then its website | Jev | 5 |
| Check for a page that was merged, where its old address forwards | Code, free | 5 |
| See how much of the topic each website covers, and what kind of page ranks | Code, free | 3, 4 |
| Check whether two of the business's own pages compete for the same searches (found in stage 1, on Mobile apps) | Code, free | 1 |
| Choose the steps from that short list, using the wiki | Topical Authority agent | 3 |
| Compare all nine topics, say repeats once and cut to three | Code, then Jev | 6, 7 |
| Write the words | Ask Hakken | All |

Code no longer asks an agent to find the gaps. The agent judges a short list that's already right, and Ask Hakken writes it up.

**How "weakest first" is worked out:** take the three biggest gaps by searches a month, then put the one you rank least for first. Tried on
Ronins' saved figures on 10 December, it gives the agreed order:

| | Searches they're in the top 10 for | You're in the top 10 for | Searches a month you're missing |
|---|---|---|---|
| Online shops, against Chilli Apple | 24 | 0 | 4,900 |
| Web development, against Lightflows | 18 | 1 | 7,090 |
| Apps, against Pixelfield's London page | 63 | 14 | 11,550 |

Searches that are nearly the same are counted once here. That's why these are lower than the counts in the brief.

## The four stages

**1. Agree the finished words. No code and no AI run.**
Claude writes the main page, Online shops, Web development, Mobile apps and AI by hand from saved figures. Anthony reads them and changes
what's wrong. They become the standard. They don't go on the pages, because a product can't be written by hand.

**2. Build the free part.**
Code finds the gaps, the order, the kind of page and the repeats. It's tested on Ronins' saved figures until it picks what stage 1 picked.
Anthony sees that list in plain words before any agent is asked anything. The automatic rewrite after a change in Settings is paused first,
so nothing is spent by accident.

**3. Change what the agents are asked.**
They get the short list and the seven points. Tested on answers already paid for. What was built today and goes against the brief comes
out: the home page comparison, and the hunt for what another page has.

**4. One paid run, only if Anthony says yes.**
One topic first, with its price said before. It's marked against stage 1. If it fails, it stops there and nothing else is run.

### Where stage 2 stopped, 10 December 2026

Paused as Anthony was travelling. Nothing was spent, nothing is committed and the pages show the same advice as before.

**Done**
- A change to the key topics in Settings no longer has What to do written again by itself (`keepAdvice`, `convex/topicAdvice.ts`). Topics
  that didn't change keep theirs. A changed one says "Not written yet" until the next monthly check. `adviseAgainInternal` still runs it by hand.
- The rules are in `convex/utils/topicFindings.ts`. The tests beside it hold them to the agreed words, on Ronins' saved figures
  (`src/test/fixtures/roninsTopicPlaces.json`).
- They pick the agreed three in the agreed order, "Start here" on apps, both pairs of competing pages, the five missing pages with their
  kind, and the pages to leave alone.

**Answered by hand in those tests, and Jev's to answer in stage 3:** whether two pages sell the same thing, whether Ronins sells it, and whether an
article's readers could become buyers. So Magento, architects and types of apps are left out by those answers, not by code.

**Different from the table above:** web development's missing searches are 6,570 a month and the London app page's 10,280, as a few more
near-identical searches are counted once. The order is the same.

**Checked and agreed:** every check passed on his return (`npm run check`, `lint:all`, the type check, `git diff --check`), and the backend has the
pause. He read the list for all nine topics in plain words and said "List right" (10 December 2026). Stage 2 is done.

**Still open from it**
1. The "room to grow" search is sometimes an odd pick ("ins development" for Software, "consulting ai" for AI). Fix it before stage 3 uses it.
2. Ask about two guides the code found that aren't in the agreed words: whether a business needs a website (Web design) and ready-made against
   custom software (Software).
3. Read the same figures from the live build, not the saved copy, which is stage 3's first job. Stage 3 waits for his yes.

### Stage 3, built 10 December 2026

Anthony said "Start stage 3" the same evening. Nothing was spent and nothing is committed. What each agent is asked now:

- **Code** finds the short list for every key topic from saved figures, as stage 2 did (`convex/utils/topicFindings.ts`), and writes each
  item in sentences that are true as they stand (`convex/utils/topicBrief.ts`).
- **Jev** answers the questions code can't count: whether two pages sell the same thing, whether people searching could go on to hire
  the business, and whether it sells a service. Each answer is kept for the build, so it's never paid for twice.
- **The Topical Authority specialist** is given the short list, the seven points, the business's selling pages and the wiki. It chooses
  up to three steps and says what to do. It reads no page.
- **The Head of Strategy** writes "where you stand" and the steps from the facts alone. Words that break a rule go back once.
- **The main Topics page** is written last: the three weakest, each with its key topic's first step, then what's strong.
- **Taken out:** matching the key topic's list to pages, reading pages whole, the hunt for what another page has, the home page
  evidence and the reads only those used.

**Not yet shown on a page:** "where you stand" is written and logged, but the pages still show only steps. Showing it is a screen change,
for after Anthony reads stage 4's words.

**Tested:** on the answers code gives for Ronins and with the AI stubbed. Answers already paid for were written to the old questions, so
they can't test the new ones. The first real words come from stage 4.

**Stage 4's likely price:** about 10 to 17 cents for one topic, from the last runs' sizes. The page reading that cost 6 to 22 cents a topic is gone.

## How we'll know it's right

Ronins passes only if all of these are true:

1. Plug and Play's home page is never compared with Ronins.
2. The main page says online shops, web development, then apps, with "Start here" on apps, and says AI is strong.
3. No step asks for prices, reviews, team details or hosting without figures behind it. Nothing about Magento.
4. Law firms, recruitment and architects are lists, if they're there at all.
5. "If you offer" and "if you work with" appear nowhere. No new page for digital transformation.
6. Nothing is said on two pages.
7. No topic has more than three steps. Mobile apps starts with giving its two app pages different jobs.
8. It finds by itself that the two app pages compete, and that the home page and the AI consultancy page share a heading.

Then the same checks run on a second website. No other client sees it before that.

## What we don't know

- **Why Lightflows beats Ronins on web development.** Ronins has more articles that rank in Web design than any tracked website (9), so "write more
  articles" isn't the answer. The honest advice may be "we don't know why yet". Stage 1 settles what that page should say.
- **Why the online shops page doesn't rank.** Its address has changed: two old ones forward to it, one through the other. That may matter, but
  nothing proves it yet.
- **What else is on Google's first page.** Only Ronins' and the tracked websites' places are saved for these searches.
- **Links to a tracked website's single pages.** They aren't collected, so "too few links" can't be proved.

## Cost

Stages 1 to 3 need no paid AI run. In those tests, Jev's checks are answered by hand. Stage 4's price is worked out from the real length of the questions once stage 3 is done, and given
to Anthony before anything runs. On the last Web design run, 22 of the 38 cents went on reading pages to find what they lacked, which is
the part being cut down.

## Until then

Ronins' nine pages still show the old 31 steps. Nothing is running and the monthly topic update is off.

## Stage 4, run 10 December 2026

Anthony said go. One paid run on Online shops (Ronins' Ecommerce key topic), run `kn798jeq48kvv6r9c10tve5e458kvb7m`: $0.147, under the 35 cent cap.

- Where you stand, three lines: top 10 for 3 searches against chilliapple.co.uk's 66; ahead on "woocommerce agency london" (3 against 8); two selling pages out of the top 10 and no known reason yet.
- Two steps: a guide on how Shopify works (880 searches a month) and one on Shopify dropshipping in the UK (170).
- One step was dropped by the checker: the WooCommerce proof step read at age 13.0.

Anthony read it and said "Put it on" (10 December 2026). Built the same day:

- `insightGroupAdvice.stand` (and the draft's) keeps where you stand with the steps. `teamStep` saves it, and next month carries it on with the steps while the key topic is the same.
- `topicScreens.groupAdvice` returns it, and What to do on a key topic's page shows it above the steps, its pages and websites opening (`GroupAdvice.tsx`, `data-part="stand"`).
- Run `kn798jeq…`'s words were saved on Ronins' Ecommerce page, in place of the six steps written before (kept in `docs/plans/assets/ecommerce-steps-before-stage4.json`). No new run was paid for.
- The other eight key topics show their old steps, with no stand, until the next build writes them (2 January 2027, once the monthly update is on).

## Moved into the eye, 12 December 2026

What to do no longer shows on Topics Compared, and no run writes it in advance. The eye writes it when it's pressed on a
key topic or the whole website, and keeps it until the next month's figures (`advice-in-ask-hakken-2026-12-12.md`).
