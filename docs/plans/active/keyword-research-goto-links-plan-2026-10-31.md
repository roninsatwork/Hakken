# Google's goto links in Keyword research — planned 2026-10-31

**Status: a plan. Nothing is built.** It waits on Anthony's "start".

**2026-12-03: built another way, with Anthony's yes.** See "Built 2026-12-03"
at the end. The converter steps below were not built.

## Why

On 2026-10-31 Anthony forwarded an email from DataForSEO and asked "how does
this affect us for data for seo". The answer was that only Keyword research
is at risk. He then said "Yes, plan it".

## What changed at Google

Since the end of August 2026, Google's results no longer link straight to
each page. Each result links to a Google address, `google.com/goto?url=…`,
which then sends the visitor on to the real page. That address does not
contain the real page, so someone has to follow it to find out where it goes.

DataForSEO follows these links for us. On 2026-10-31 Google started slowing
this down. After the first five or six links from one results page, each
further link waits longer, up to two minutes. Changing IP address, changing
the search or waiting an hour makes no difference. DataForSEO now says:

- **Standard queue** (slower, cheaper): every link is still followed. The
  answer just takes longer to arrive.
- **Live** (instant): about half the links are left as Google links.
- **A free converter** at `POST /v3/appendix/goto_url_converter` follows
  links we send it: up to 100 per request, and 40–60 seconds for a whole
  results page.

Sources: DataForSEO's email of 2026-10-31 ("Google's new limits on resolving
goto URLs"). Also their update of 2026-08-27/28,
https://dataforseo.com/update/googles-goto-rollout-we-already-resolve-99-99-of-urls.
On 2026-10-31 the converter had no public docs page; every likely address on
docs.dataforseo.com answered 404.

## What it does to Hakken today

Checked in the code and the dev data on 2026-10-31.

**The nightly collection is not affected.** It buys Google's results through
the standard queue (`serp_google_organic` in `convex/dataForSeoRegistry.ts`,
`task_post` with no priority sent, which means standard). Each answer is
waited for up to 12 hours (`SEO_RESULT_TIMEOUT_MS` in
`convex/seoCollectionPolicy.ts`), and Google's slowest page is well under
one. Nothing to change.

**Keyword research is affected.** Look up buys Google's top 100 live
(`RESEARCH_CALLS.serp`, `/v3/serp/google/organic/live/advanced` in
`convex/keywordResearchCalls.ts`), because the person is waiting. So about
half its links can now arrive as Google links. Then:

1. `readGoogleResults` keeps a Google link as the page's link. It takes the
   website's name from DataForSEO's `domain`, or from the link when
   `domain` is missing. A goto row with no `domain` would be read as
   **google.com**.
2. `buyResults` (`convex/keywordResearchRun.ts`) buys the top ten's visits
   by link. `buyDetails` buys their strength, linking websites and what each
   ranks for, also by link. **A Google link is paid for and comes back
   empty.**
3. The company's own place is found by website name. If a goto row is read
   as google.com, the screen would wrongly say **"not in the top 100"**.
4. The Results screen judges each page's kind from its link (`kindOf`), and
   matches figures to pages by link (`pageKey`). Both go wrong on a Google
   link.

**Saved data is clean.** All 3 saved look-ups (`researchSerps`) and all 327
saved results pages from the collection (`siteSerpPages`, 23 September to 20
October) have no goto links. Nothing needs redoing.

**Not known yet:** whether DataForSEO still fills `domain` on a row whose
link it could not follow. Step 1 finds out.

## The fix

As soon as a look-up's Google results arrive, and before anything else is
bought, send their Google links to the free converter. Save the real links
in their place. Everything after that (visits, strength, linking websites,
what it ranks for, the company's place, the screens) reads real links again
and needs no change.

### Steps

1. **Learn the converter's answer.** Send it the two example links from
   DataForSEO's email. That is free. Then do one live Google results check
   to see whether `domain` is filled on a row left as a Google link. That
   costs about 2 cents and **needs Anthony's go**. Write both answers into
   this plan before building on them.
2. **Spot a Google link.** Add one small reader to
   `convex/keywordResearchCalls.ts`, next to `hostOf`. It answers yes for a
   link whose host is a Google address (`google.com`, `google.co.uk`, …)
   and whose path starts `/goto`.
3. **Convert, in `buyResults`, straight after `readGoogleResults`.** Which
   links are sent depends on step 1:
   - **If `domain` is filled:** the company's place can be found without
     the link. Send the top ten's Google links, plus those on the company's
     own row and its rivals' rows. That is at most about fifteen links, in
     one request.
   - **If `domain` is missing:** the place cannot be found without the
     link. Send every Google link in the 100, in one request, since 100 is
     the most one request takes.

   Replace each link with the real one. Take the website's name from the
   real link wherever DataForSEO's was missing or was Google's own.
4. **When a link can't be converted.** Keep the row and its place. Keep the
   Google link as what a click opens, because it still takes the visitor to
   the right page. Don't buy visits, strength, linking websites or keywords
   for it; its figures show blank, like any figure Google doesn't give.
   Write a run line saying how many of the top ten couldn't be read, e.g.
   "2 of the top ten links could not be read from Google".
5. **Written down like every call, at $0.** The converter call goes in the
   run's timeline and the company's DataForSEO record under its own id,
   `research_goto_links` (`recordResearchCall`). It is free, so the run's
   spend limit never stops it. The price guide
   (`convex/keywordResearchPrices.ts`) doesn't change. On DataForSEO's
   sandbox the converter isn't asked, since the sandbox's answers aren't
   real.
6. **Tests**, in `convex/keywordResearchCalls.test.ts` and
   `convex/keywordResearch.test.ts`:
   - a goto link is spotted, and an ordinary google.com page is not;
   - converted links replace the Google ones, and the website name follows;
   - the company's place is found when DataForSEO left `domain` out;
   - nothing is bought for a link that couldn't be converted;
   - the converter is not asked on the sandbox.
7. **Check one real look-up in Anthony's Chrome** at
   `http://hakken.localhost:3000`. That costs one look-up's price on the
   screen and **needs Anthony's go**. Then run the full local check in
   `AGENTS.md`.

## Limits

- **100 links per converter request.** DataForSEO's limit.
- **40–60 seconds for a whole results page.** DataForSEO's figure. Google
  slows each page on its own, so a look-up may take up to about a minute
  longer when this happens.
- **130 seconds** is the longest Hakken waits for any one DataForSEO request
  (`LIVE_REQUEST_TIMEOUT_MS` in `convex/dataForSeoRest.ts`). The converter
  uses the same limit. Links not followed by then are treated as in step 4.
- **6 minutes** per part of a look-up run (`RUN_PART_MS`), as today.

No new limit is added.

## What the person sees

Nothing new on any screen. A look-up may take up to a minute longer. A
top-ten page whose link couldn't be read shows blank figures, as a page does
today when DataForSEO has none.

## Not in this plan

- **Maps and Google AI Mode** are also bought live
  (`convex/dataForSeoLocalOperations.ts`, `dataForSeoRegistry.ts`).
  DataForSEO's notes don't say whether they are affected. Checking them
  is a separate piece of work.
- **The nightly collection** needs nothing. The standard queue still follows
  every link.

## Once built

Add a line to `keyword-research-plan.md` under "What each lookup buys, and
what it costs", naming the free converter call. Record what was built and checked in this
plan, with the date.

## Built 2026-12-03

**What happened.** On 2026-11-16 DataForSEO added a request option,
`resolve_goto_urls`, that swaps each Google link for the real address
("Skip Google's Redirects", dataforseo.com/update/get-final-destination-urls-with-serp-api).
It is **off by default on a live call**, on by default in the normal-priority
standard queue, and off at high priority. Look up never asked for it, so from
then on every link came back as a Google link. The first look-ups after that,
on 2026-12-03, saved 63 of 63, 99 of 99 and 59 of 59 Google links
("ai agency", "mobile app developer london", "ai agency london").

That answers step 1's open question: on a row left as a Google link,
`domain` is `google.com`. Nothing else in the row holds the real address.

**The nightly collection was not hit.** It uses the normal-priority queue,
where the option is on. The 15 pages filed on 2026-12-02 hold no Google links.

**Anthony's decision (2026-12-03).** Ask for the real addresses. Results that
still hold any Google link are never saved, in Look up or the nightly check,
so the older results and rankings stay. This replaces step 4 above: a row is
not kept with blank figures, because a hidden address could be the company's
own, and the screen would then say "not in the top 100".

**What was built.**

- `serpTask` sends `resolve_goto_urls: true`. Google's results are waited for
  up to 270 seconds (`SERP_REQUEST_TIMEOUT_MS`): asking adds at least 40, and
  DataForSEO says a call never runs past 260. A look-up may take about 40
  seconds longer. A part of a run starts Google's results only with room to
  finish them and the top ten's visits inside 9 minutes (`PART_LIMIT_MS`).
- `isGoogleRedirect` and `hiddenSerpAddresses` (`convex/dataForSeoParsers.ts`)
  spot the links.
- Look up (`buyResults`): results with any Google link are not saved, and the
  top ten's visits are not bought. The run's timeline gets a failed line,
  "Google hid 59 of 59 page addresses. Nothing was saved, so the older results
  stay." The lookup's overview fails with the new reason `ADDRESSES_HIDDEN`,
  worded "Google hid some page addresses, so Google's newest results weren't
  saved. Look it up again later." (Fresh readers' fixes, 2026-12-03: the search figures are
  still saved, often only some addresses are hidden, and "its" read as the lookup's own results.) The same keyword is not bought again later in the same run.
- Nightly check (`refusedHiddenSerp` in `convex/seoFiling.ts`, called by
  `seoCollectionParse`): a page with any Google link is not filed. No "checked, not found" rows, no results page. The request is marked
  "Answered, but could not be filed", with the reason, on the run's Needs
  attention list. Filing it again (`siteBackfillRaw`) skips it too.
- Tests: `keywordResearchCalls.test.ts`, `dataForSeoParsers.test.ts`,
  `seoKeywordChecks.test.ts`, `keywordResearchHiddenAddresses.test.ts`.

**Cleared on dev.** The three broken `researchSerps` rows of 2026-12-03 were
deleted with Anthony's yes. "mobile app developer london" shows its
2026-10-04 results again; the other two need looking up again.

**Not checked yet.** One real look-up with the option on (about 3 cents)
waits on Anthony's go. DataForSEO gives no price for the option.
