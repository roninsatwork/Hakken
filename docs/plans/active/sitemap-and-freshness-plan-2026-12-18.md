# Sitemap in Settings and Freshness in Insights, 18 December 2026

Status: **built on dev on 19 December 2026** (Anthony: "ok you can start now please go and built it all"), and committed there. Not pushed.
Progress: steps 1 to 8 done. Step 9's real press is below. Step 10's checks are done.
Canvas: https://claude.ai/artifact/MigettUCZrABGf6eLm5UED (7 boards). The board source is in
`docs/plans/assets/sitemap-and-freshness/` (`figures.ts.txt` is how the figures were worked out; the figures themselves
aren't kept in the repo).

## What Anthony said

- "do we have ask for a wesbites sitemap filke anhywhee in hakken", then "i tnink we need to ask fo rit if we canot find it".
- Of Google's January 2027 core update (https://status.search.google.com/incidents/fU879N8NogSGvAqh2dqp): "i want to
  use it for freshness".
- "we canb get teh latest updae date from teh esitemap file".
- "yes draw the sitemap imput on thje websit eseettign pages", "then the freshbness shoud sit in teh insgihts seciton".
- Of the wireframe: "Draw them in full".
- On the canvas, of the line about Google's January update: "we dont ened this alert section", "remove it form all
  pges", "about the google udpate". It's gone from every Freshness board.
- Of how often sitemaps are read, weekly or monthly (19 December): "momnthyl bur we nee drto so this rthrough an angent
  and a scheule in teh admin seciton". Then, of a new agent for it: "can i come down with teh visability tstuff thats
  already on a n agent and a schuedlue". Of whether a company's sitemap is read while its Visibility collection is off:
  "Only when it's on".

## What was built, and where it differs from the drawing

- **Freshness sits straight below Pages in the Insights menu**, not last as drawn (Anthony, 19 December 2026: "can we move
  freshness to under pages in eh imsiges meny").
- **The dates aren't copied onto each page** (step 5). Freshness reads them from the website's saved sitemap, through its one
  page list. So they're never older than the sitemap's last read, and no website's page list had to be built again.
- **"No date" has more pages than the board drew**: 21 on ronins.co.uk, not 3. Freshness lists the website's one page
  list, which includes pages found by the site audit or on Google and not in the sitemap. Insights, Pages adds a few more that
  only Google Analytics or Clarity saw.
- **The four boxes have shorter names.** The board's names didn't fit a box at 1,330 wide, which the tests now refuse. They
  say Old pages, Their clicks, Long-tail and Fresh pages. The (i) beside each says the rest.
- **Check this address works on a sitemap already found.** It was greyed out on the board. Pressing it reads the new dates,
  which is how they come in while a company's collection is off.
- **A sitemap found, then not reached, keeps its pages** and the page says when it couldn't be reached. It's also kept when
  robots.txt answers and the sitemap itself doesn't.
- **A page's impressions include its section links**, as a page's own screen in Insights counts them. Search Console's Pages
  lists a link such as /guide/#prices as its own row, so it shows fewer for about 11 of ronins.co.uk's pages this month.
  Clicks are the same on all three.
- **A fresh audit on 19 December 2026 found 20 things.** The main one: sorting or ticking the table took the boxes and chart
  off the page, which jumped to the top. They have a read of their own now. Left as they are: the bars open nothing, a
  website with no dates has no findings of its own from the eye, and the notices name Settings without a link, as a click in
  Insights stays in Insights.
- **A step that quotes a page is checked by code.** The quote must be on the page, letter for letter. Jev isn't asked about
  it, as Jev is only handed figures.

### The eye's first real press (ronins.co.uk, This month, 19 December 2026)

- Anthony said yes to it, told about 5 cents. **It cost 12 cents** ($0.1206) and took 30 seconds: 20,128 tokens went in, most
  of them the three pages' words. The addresses behind their links are left out since, about a sixth of the pages' text.
- It wrote 5 sentences and 3 steps, and every figure matched the page. No page was paid for: Harmonic Centrality had read all
  three that month.
- **It quoted nothing as out of date.** Read by hand, the three pages hold no old year, price or offer, so that was right. A
  real quote hasn't been seen yet, only tested.

### Real figures after the build (dev, 19 December 2026)

- **morehandles.co.uk:** its sitemap was read whole in about 5 seconds: 13,436 pages, up from 5,000. Pages with no date now
  get 92 of 706 clicks for 1 to 17 December. They got 625 of 667 before. 7,267 pages share one date, 13 December 2026.
- **hurtwoodhouse.com:** found, 341 pages.
- **conterraops.com:** still no sitemap (404 at the usual addresses).
- **ronins.co.uk:** 91 of 142 pages are over a year old, as drawn. Their long-tail clicks went from 5 to 0.
- Freshness answers in under 2 seconds for every period on all three. More Handles and Conterra were read without Insights on.

## What's there today

- The sitemap is read after each of a company's collections, for its own websites only (`convex/sitemaps.ts`). It's
  found from robots.txt, then three usual addresses. Nobody is asked for it or told when there isn't one.
- Each page's date (`lastmod`) is saved in `siteSitemapParts` and shown nowhere.
- On dev, 18 December: conterraops.com has no sitemap found. hurtwoodhouse.com couldn't be reached on 20 October and
  hasn't been tried since, though its sitemap is in the usual place. The rest have one.
- More Handles has 1,184 pages dated 27 February 2026, so a date alone can't be trusted.

## What's drawn

1. **Settings → Your websites → a website → Sitemap**, a new page first under Its pages. Four states: none found, the
   address typed doesn't work, they don't have one, found. The address must be on the website itself.
2. **Insights → Freshness**, a new page last in the menu: four boxes, pages by when they last changed, then the pages. A row opens the page's own Insights page. No advice on it, only through the eye.

## What the real figures showed (dev, 18 December 2026, clicks for 1 to 16 December)

- **ronins.co.uk:** 91 pages are over a year old, out of 142 with a date. They got 4 clicks of 90, but 26,808
  impressions. The old page shown most is /app-developers-london/ (1 November 2025), with 10,852. Their long-tail clicks
  are 0.
- **morehandles.co.uk:** 4,405 pages have no date, and they got 625 of the 667 clicks. The sitemap's two limits are why.
  3,734 of the 5,000 dated pages share just 3 dates.
- **conterraops.com:** no sitemap, and 3 pages with any figures.
- Insights is switched off today for Period House Group and Conterra Ops.

## What the build needs

- The address of the sitemap saved (`siteSitemaps` keeps only the files it lists today), and the address a person gives.
- A page's clicks from long searches, added up from Search Console's saved daily search lines (`searchConsoleLists`,
  list `pair`). Google hides rare searches, so it counts only the ones Google names.
- An eye that reads a page's own words. None does today.

## The build, step by step

The sitemap comes first, as Freshness gets its dates from it. Steps 1 to 4 can go live without the rest.

| # | Step | Man-days | Done when |
|---|---|---|---|
| 1 | **Keep the address.** Save the sitemap's address (found, or given by a person) and "We don't have one" on `siteSitemaps`. The reader tries a given address first, then robots.txt and the usual three. Check an address when asked, on the website itself only, through today's guard (`sitemapFetch.ts`). Try again by itself when a website can't be reached | 2 | hurtwoodhouse.com's sitemap is found by Check this address. A website that fails once in a collection is read on a later try. An address on another website is refused |
| 2 | **The Sitemap page in Settings**, its four states, its place and count in the side menu, English and Italian, and its look test | 2 | Each of boards 1 to 4 matches in his Chrome, reached through his menu |
| 3 | **Keep sitemaps with the Visibility collection**, and say so in the agent's log, set out below | 0.5 | The run's log in Admin names each sitemap read and why one wasn't |
| 4 | **Read big sitemaps whole.** Raise the size of one file and read it as it arrives, so a run stays inside its memory. Set More Handles to 25,000 pages in Admin. Load test the website's page list at that size | 1.5 | morehandles.co.uk has dates for the pages that get most of its clicks, or Settings says why not. Its collection is off, so it's read with Check this address |
| 5 | **A date on each page.** Add the sitemap's date to the website's one page list (`holdPages`), with the ages and the All at once rule in one shared file | 1 | The ages for ronins.co.uk add up to the sitemap's own dates |
| 6 | **Long-tail clicks for each page**, kept by Search Console. Its nightly build already holds each page's searches, so it adds them up as it counts a page's keywords today (`searchConsolePeriods.ts`, `pagesCounted`). No more asks of Google. Search Console's Pages download shows the figure too | 1.5 | Ronins and More Handles match a count from the saved daily searches, for every period kept |
| 7 | **The Freshness page**: the menu item, four boxes, the chart, the table and the three states on boards 5 to 7, for every period the Dates menu offers. Clicks and impressions come from the list Insights, Pages reads (`countryPage`) | 3 | Its clicks match Insights, Pages for the same page and dates. A row opens the page's own Insights page |
| 8 | **The eye's own findings**, ranked, for every period, tested on More Handles' saved figures | 1.5 | Each period finds the page's headline and at least four things |
| 9 | **The eye reads the old pages' words**, only on a press. It uses the reader Topical Maps uses (`topicAdviceRun.readPage`), which keeps a page for the month. New: handing a page's words to the writer, and checking that what it calls out of date is really on the page | 2.5 | One real press on ronins.co.uk, with the cost said first and his yes |
| 10 | **The checks**: the data audit sheet's rows, a fresh helper's audit against the page checklist, every period in his Chrome on the three websites, and the fixes | 1.5 | Nothing left open from the audit |
| | **Total** | **17** | |

### Sitemaps with the Visibility collection (step 3)

No new agent and no new schedule. The read stays where it is today (`readCycleSitemaps`): the DataForSEO agents collect a
company on its day each month, on their own schedules in Admin, and its websites' sitemaps are read when that finishes.

- **Only while the company's Visibility collection is on** (Anthony, 19 December). With it off, the sitemap isn't read and
  the dates stay as they were.
- **New: the agent's run says it.** Its log names each website's sitemap, the pages found and why a file wasn't read.
- **Nothing is bought.** The sitemap is the website's own public file, and no model is called for it.
- **Only a company's own websites.** Tracked websites' sitemaps aren't read, as today.
- **Check this address** in Settings reads that one website straight away, when a person presses it.
- **Board 3's line is only true while the collection is on.** "Your next collection looks for one again" is drawn for
  conterraops.com, whose collection is off. With it off, the page leaves that sentence out.

### Worth knowing before it starts

- **Four companies' page dates stay as they are for now.** Their Visibility collection is switched off: Period House Group,
  Conterra Ops, National Extension College and Hurtwood House. Their sitemaps were last read on 26 November, 16 November,
  2 November and 20 October 2026. Freshness gets older dates for them until it's switched on, or someone presses Check this
  address.
- **More Handles may turn the reader away.** On 18 December its sitemap answered this Mac with a "Just a moment" page.
  Hakken read it on 26 November. If it's refused in step 4, the website has to let it in. Never go round it.
- **The size of More Handles' big file isn't known**, only that it's over 10 MB.
- **Old page long-tail has no move on the longest periods.** A long period's span before has no searches for each page,
  and asking Google for them would cost more asks. The box shows its figure alone there. To confirm in step 6.
- **Reading the pages on a press costs about $0.003**, at $0.001 a page (`pageReadCostUsd`), plus the writer's own cost.
  The first press cost 12 cents in all.
- **Another session was changing Settings' side menu on 19 December** (`settings/websites/[siteId]/layout.tsx`). Step 2
  touches the same file, so check it's landed first.

### To decide before the build

1. The new limits in the table below.
2. Switching Insights on for More Handles and Conterra. Without it neither sees Freshness.

## Every limit (the writer's numbers, told to Anthony on 18 and 19 December 2026)

| Limit | Name in the code | Number | What it means |
|---|---|---|---|
| Old | `OLD_AFTER_MONTHS` | 12 | /app-developers-london/ last changed on 1 November 2025, so it's old |
| Changed lately | `LATELY_MONTHS` | 3 | A page changed since 19 September 2026, counting back from 19 December |
| Long-tail search | `LONG_TAIL_WORDS` | 5 | "how much does an app cost" counts. "app development cost" doesn't |
| All at once, pages | `BULK_PAGES` | 50 | Fewer pages than this on one day are never put under All at once |
| All at once, share | `BULK_SHARE` | 1 in 10 | Of the pages with a date. More Handles' 5,000 need 500 on one day |
| One sitemap file | `SITEMAP_FILE_BYTES` | 10 MB today, 50 MB new | 50 MB is the most the sitemap standard allows |
| Pages read from a sitemap | `sitemapPagesRead` | 5,000 today, up to 25,000 in Admin | 25,000 for More Handles only. Others stay as they are |
| Tries when a website can't be reached | `SITEMAP_RETRIES` | 3 | After 1 hour, 6 hours and a day. Then the next monthly collection |
| Old pages the eye reads on a press | `OLD_PAGES_READ` | 3 | The 3 old pages with the most impressions, at about $0.001 a page. None is paid for twice in a month |
| Wait for those pages | `OLD_PAGES_WAIT_MS` | 1 minute | Past it the press writes from the pages read so far |
| One page's words handed over | `OLD_PAGE_CHARACTERS` | 60,000 | About 10,000 words. The run's log names a page cut short |
| Old pages the eye is handed figures for | `OLD_MOST_HANDED` | 10 | Those with the most impressions |
| Old pages that lost clicks, handed over | `OLD_FELL_HANDED` | 3 | Those that lost the most |
| Sitemap records read for the dates | `DATE_PARTS_READ` | 25 | 1,000 pages each, so 25,000 pages, the most a sitemap is read to |
| A sitemap file that isn't one | `MOST_UNREAD_CHARACTERS` | 2 million | Characters read with no page found before a file is given up |
| Old pages a finding names | `OLD_NAMED` | 3 | /app-developers-london/ and the next two |
| Clicks before a move is worth saying | `OLD_CLICKS_LEAST` | 5 | 4 clicks from 13 is said, 1 from 2 isn't |
| The least a move is | `OLD_MOVE_LEAST` | 5% | 100 clicks to 96 isn't said |
| Impressions before click rates are compared | `RATE_SHOWN_LEAST` | 500 | On each side, old pages and the rest |
| How far apart two click rates are | `RATE_APART` | 20% | 0.02 against 0.04 is said |
| Clicks one page must lose to be named | `LOST_LEAST` | 3 | /hub/bad-websites/, 7 to 1, is named |

## Still open

- The order the Freshness table opens in: oldest first, as drawn and built. Asked on 18 December, not answered.
- A press that finds something out of date to quote. None has yet.
- Insights went on for Period House Group (More Handles) and Conterra Ops on 19 December, on Anthony's yes. Each now gets a
  monthly SEO Report, about 3 to 5 cents. Topics' builds only follow a Visibility collection, which is off for both.
- The December 2026 core update is saved as starting on 16 December. Google's note says it was released on 2 December and finished on
  18 December (`convex/utils/googleUpdatesFeed.ts` reads the note's own date). A small fix, waiting on his go.
- After the January update: compare long-tail clicks before and after it, old pages against changed ones. Not drawn.
