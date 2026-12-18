# Google Analytics on morehandles.co.uk: results, 18 December 2026

- **Run by:** Claude (Opus 5.5) against Google's own reports, and three helpers that didn't build these screens for the
  checks inside Hakken (checks 2 to 4).
- **Code:** commit 57935c23 plus the day's uncommitted fixes for ronins.co.uk, which the dev backend was running.
- **Website:** morehandles.co.uk, a shop. The company is Period House Group.
- **Newest day held:** 10 December 2026, collected on 11 December at 07:18. Google Analytics was switched off for Period
  House Group on 11 December at 08:34 (the audit log, from Anthony's own account), so nothing has been collected since.
  Every date below is judged against 10 December: This month is 1 to 10 December.
- **Dates and country:** every device on all eight choices in the Dates menu, and computer, phone and tablet on at least
  Last month and Last 3 months. United Kingdom.
- **The source:** Google Analytics' own reports for morehandles.co.uk, read in Anthony's Chrome with Country United
  Kingdom and Hostname www.morehandles.co.uk.
- **Not run, and why:**
  - GA3 (Live), custom dates and an uncounted event's own page: they ask Google.
  - The eye: Anthony said "dont do the eye yet".
- **Asked of Google:** nothing while testing. Only Google's own web reports were read. On Anthony's "Yes fix them" the
  figures faults 1, 2 and 3 needed were asked for that evening, about 840 small questions for this website and 290 for
  ronins.co.uk. Google allows each website 14,000 units an hour: this one used about 5,300 and ronins.co.uk about 530. It's free.
- **Changed:** Google Analytics was switched on for Period House Group on 18 December, on Anthony's "Switch it on". Nothing
  else on that page changed. Saving it starts no collection: the next nightly run picks the website up.
  Looking at a channel, Campaigns, Products and Visits also saves their rule box as the day's advice, which is free.
- **The screens** were opened in Anthony's Chrome after that: 12 pages and 9 detail pages, at 1,330 and 3,200 wide.
  The figures had been read before it, through the same queries the pages use.

## In short

The figures Hakken keeps match Google. Visits, engaged visits, conversions, revenue, events, channels, landing pages,
pages and products all agree, from a single day to 12 months. 32 faults were found. All 32
are fixed and were looked at again on this website, and Ronins was looked at again after fault 3. Every page opens and every
link leads somewhere.

## Against Google's own reports

| What | Hakken | Google |
|---|---|---|
| Visits, Last month | 29,960 | 29,960 |
| Engaged visits, Last month | 17,336 | 17,336 |
| Views, Last month | 119,615 | 119,615 |
| Conversions, Last month | 20,210 | 20,205 |
| Revenue, Last month | £81,987.05 | £81,987.05 |
| All 28 events, Last month, times each | the same | the same |
| Landing pages, Last month | 4,794 | 4,794 |
| Home page as a landing page, visits and conversions | 3,372 and 3,277 | 3,372 and 3,277 |
| Views of the four busiest pages | 8,074, 8,020, 6,045, 5,051 | the same |
| Items bought, added to the basket | 4,818 and 19,255 | 4,818 and 19,255 |
| The 14 best sellers, added and bought | the same | the same |
| The 11 busiest named campaigns, visits | the same, one is 1 visit out (1,139) | 1,140 |
| Engaged visits by device | 8,947, 7,972, 571 | the same |
| Visits, Last 3 months | 105,233 | 105,209 |
| Revenue, Last 3 months | £286,870.61 | £286,950.91 |
| Visits, Last 12 months | 395,241 | 395,528 |
| Revenue, Last 12 months | £1,029,252.84 | £1,029,252.84 |
| Channels on 10, 27 and 30 November | within 1 visit each | |
| 10 December, every channel | 1,015 | 1,045 |

Two things behind the small differences:

- **9 and 10 December were read only once or twice** before the switch-off, where a day is normally read three times while
  Google finishes it. The next run reads both again, so they correct themselves.
- **Google estimates visits on a website this busy.** Its own channel rows for November add up to 30,391 beside its total
  of 29,960. Hakken's channels add up to 30,471 and its devices to 30,524. Days add up to a little more than a month for
  the same reason. This isn't a fault, and it's now trap 17 in the sheet.

## Faults

Worst first. On Anthony's "Fix those first" the ones that need nothing new from Google and no drawing were fixed the same
day, tested and looked at again on this website: 4 to 9, 11 to 17 and 19 to 22. A helper that didn't make the fixes then
went over the changed screens and found nine more, 23 to 31, fixed the same day. 1, 2 and 3 needed figures from Google
(marked *asks Google*) and were fixed that evening, which turned up 32. 10 and 18
were fixed last, the same evening. **None is open.** "Seen on Ronins too" isn't
claimed anywhere, as these were not looked for there.

1. **The conversion charts take every "add to basket" for a visit before 29 October 2026.** GA10.5, GA12.10, GA12.11.
   - **Seen:** Last 3 months, every device, says 49.7% of visits added to the basket before 29 October and 11.4% after.
     It didn't collapse. The chart draws 33,286 visits where the box on the same screen says 13,726. Over 12 months it's
     151,272 against 46,014. Began checkout, Newsletter sign-ups and Contact form are wrong the same way. Purchase is
     fine.
   - **Why:** days before 29 October kept how many times a thing was done, not how many visits did it, and the chart uses
     one for the other (`convex/googleAnalyticsRows.ts`, `eventUnits`). It did so before today's fixes for Ronins. One of
     those fixes carries the same guess into weeks that hold days from both sides of 29 October. On Ronins the two are
     nearly the same number. Here one visit adds three or four things.
   - **To fix:** ask Google once for the visits behind those days (*asks Google*), or leave the line blank before
     29 October.
   - **Fixed and retested:** asked again, only where they were missing (`convex/googleAnalyticsUnits.ts`). Last 12 months
     draws 45,918 visits that added to the basket, where its box says 46,014, and the share runs from 9% to 14% all year.
     Last 3 months draws 13,217 beside 13,726. Google's own single days add up to less than its three months do, for every
     visit and not only these: 12 November and 15 September are each within 1 visit of its report. All 92 days match the
     event list Hakken already kept. So do the weeks and months, though the two lists file the first two days of
     November 2025 under different months.
   - **Completed checkouts' times changed too,** from 12,825 to 26,427 over 12 months. That's Google's own count (26,410 in
     the event list): see the last section on the shop.
   - **Run for ronins.co.uk too, and on his yes for kordatackle.com and nec.ac.uk,** 214 and 206 questions. Every day on both
     matches the event list. hurtwoodhouse.com's sign-in to Google has lapsed, so it wasn't asked.
2. **12 November 2026 is lost, and drawn as a day with no visitors.** Every day chart: GA2.5, GA4.5, GA5.5, GA5.6, GA6.5,
   GA7.5, GA8.7, GA10.5, GA12.10, GA12.11, GA15.5.
   - **Seen:** Google has 993 visits and £1,868.87 that day. Hakken's charts have 0. Over Last month the chart of views
     adds up to 115,291 beside a box of 119,615, and sales to 914 beside 947. Boxes and tables are right.
   - **A page's own charts still have the day.** The home page's shows 100 visits on 12 November. Only the website's own
     lists lost it.
   - **Why:** Google sent no rows for it on 13, 14 and 15 November. Hakken saved that as an empty day
     (`convex/googleAnalyticsCollect.ts`, `collectDays`) and only asks again for the newest three days
     (`REFETCH_DAYS`). Nothing looks for an empty day among busy ones.
   - **It also silences a check.** Tracking health says "Counted every day" (GA16.2), and an empty day stops "tracking
     stopped" from being raised for the next 14 days (`convex/googleAnalyticsHealth.ts`).
   - **Another website on dev has two empty days, 11 and 12 November.** Whether Google has those isn't known. Ronins'
     empty day, 21 November, is right: Google has none either.
   - **To fix:** ask again for a blank day that sits among busy ones, and fetch this one (*asks Google*).
   - **Fixed and retested:** Hakken has 992 visits that day and Google 993, with 624 engaged and 773 conversions in both.
     November's chart of views adds up to 119,615, as its box does. Each night's run now asks Google once for every day
     held with no visits, and collects those it has since (`convex/googleAnalyticsLateDays.ts`). That's proved by a test and
     hasn't had a real night yet. The other website's two days are asked for the same way.
   - **Tracking health** now finds a stop of any length, and one quiet day no longer hides it. Proved by a test.
3. **Funnel says everyone leaves from the home page on about half the dates.** GA7.6, GA7.7.
   - **Seen:** Last 3 months, 10,564 visits started on the home page and 0 went on, so 100% left. Last month says 2,526 of
     3,372 went on. It's wrong on 15 of the 32 pairs of dates and device, This week on every device among them.
   - **Why:** a visit with no first page is given the home page's address while the list is built, and whichever is
     written last takes both (`convex/googleAnalyticsPageLists.ts`, `asPage` and `ownNumber`). The home page's visits
     that went on are filed under "(not set)". The result is certain. That Google sends a blank page is read from the
     code.
   - **To fix:** keep the blank apart, then build the Funnel's lists again (*asks Google*).
   - **Fixed and retested:** Last 3 months says 7,285 of 10,564 went on, Last month 2,291 of 3,372 and This week 235 of
     450. Last month had said 2,526, as it held the blank page's visits too. The share is lower in December because
     Google's engagement rate for the home page fell from 76% to 60%. All 28 pairs of dates and device were built again, and
     run from 48% to 78%.
     ronins.co.uk had it on This week and This month, and is right on all 28 too.
4. **Products' download fails on long dates.** GA13.6. Last 6 months on every device (9,923 products), Last 12 months on
   every device (13,021) and on computers (9,725). The answer is too long to send (8,192 at most). Pressed on Last 12
   months, the button says "Downloading…", then a code and "Server Error" flash up and go, and no file comes.
   `convex/googleAnalyticsProductReads.ts`, `analyticsProductListAll`. All pages sends its download in parts, and this one
   should too.
   - **Fixed and retested:** the list is read in parts. Last 12 months on every device gives 13,021 products in 2.4
     seconds.
5. **Channels' chart loses every conversion from 27 July to 13 September.** GA4.5 with an event ticked, Last 6 and Last 12
   months. Seven weeks draw 0 bought where Overview draws 142 to 292 a week. It's the fault fixed for Conversions on Ronins
   earlier today, in a place that fix didn't reach (`convex/googleAnalyticsChannelPageReads.ts`, `timesOf`). The same line
   is in `googleAnalyticsConversionsMap.ts` and `googleAnalyticsPageConversions.ts`.
   - **Fixed and retested:** every one of these reads now counts as the days were kept (`eventUnits`). Over 12 months the
     channels' purchases add up to 11,631 beside 11,658 orders, and no week or day is at nought but 12 November (fault 2).
6. **A monthly chart's months aren't months, and the ends of long charts compare different lengths.** GA15.5, and likely
   every Google Analytics chart past 92 days.
   - **Seen:** Last 12 months by month, "June" is 1 June to 5 July and "July" is 28 days. The line falls 34% and climbs
     45% where the daily average moved 17% and 16%. Last 3 months starts with 3 days drawn over 7.
   - **Why:** days past 92 are kept as weeks, and a week goes whole into one month (`convex/googleAnalyticsHistory.ts`).
   - **Fixed and retested:** a week that runs into the next month is shared between the two by its days
     (`convex/utils/stepScale.ts`, `splitAtMonths`), on every Google Analytics chart with a Monthly step. New visits in
     June are 24,928, where they were 23,487, and July 21,071, where it was 23,974. The 12 months still add up to
     284,463.
   - **Left as they are:** a day's share of a week is an even split, as the days themselves are gone. Last 3 months still
     starts with a part week, and months more than a year back were added up from whole weeks when they were kept.
7. **Two words that aren't true for a shop.** GA5.2 says Paid Search's conversions are "148.9% of visits". GA12.9 says Added
   to basket has a Conversion rate of 43.9% "Of 29,960 visits", where 12.4% of visits did it. Both divide how many times
   by visits. Two tables do it too: Returning visitors convert 112.8% on Visits (GA15.9), and one page 192.5% on Organic
   Search's landing pages (GA5.10).
   - **Fixed and retested:** a conversion's rate is the share of visits that did it, so Added to basket says 12.4%.
     Where one visit can make several, Hakken says how many for every 100 visits, with no percent: Paid Search's (i)
     says 149, beside 66 for the whole website. The two tables show the count alone, with that rate on hover.
8. **Two different conversions with close totals are taken for one, and one is dropped.** GA6.7, GA4.5. Over 12 months
   newsletter sign-ups (5,447 from campaigns) has no column because purchases are 5,535. The columns change with the dates.
   `convex/utils/campaignActions.ts`, `chosenActions`.
   - **Fixed and retested:** two are one thing only when they match campaign by campaign. Newsletter sign-ups has its
     column on Last month, Last 3 and Last 12 months, and the four columns are the same on each.
9. **On a busy page nobody ever "Left the website".** GA9.8. The home page had 8,020 views in November, and the bars under
   "Where people went next" add up to 10,175. Its repeats are counted twice (`convex/utils/analyticsPageStory.ts`,
   `nextOf`). Small pages add up exactly.
   - **Fixed and retested:** the bars add up to the page's views on all seven pages tried, 8,020 on the home page. Google
     doesn't say which repeats came back from another page, so where they don't fit, "this page again" and "left" are one
     bar of 1,712, "Left, or saw this page again".
10. **Interests look as if they fell by three quarters on recent dates.** GA15.7, GA15.8, GA19.1. This month, every interest
    together has 2,543 visits against 11,125 before, where the website's visits rose 21%. Google most likely sends
    interests days late. Suspected, not proved.
    - **Proved, and it isn't what was suspected.** Google stopped sending interests on 4 December 2026 and has sent none since.
      Its own report for 4 to 10 and 11 to 17 December has no rows, with 6,033 people in the first of them. nec.ac.uk, the only
      other website here that had any, stops on the same day. Ages and genders carry on. So This month held three days of
      interests beside ten.
    - **Fixed and retested:** ages, genders and interests are only set against the dates before where Google knew about as large
      a share of the visits in both (`convex/googleAnalyticsVisitorShare.ts`). This month says "Google knew the interests for
      far fewer of the visits in these dates. So there's no comparison", with no grey bars and no change in the table. Ask Hakken is told the same.
11. **"Lands most on" for an age, a gender or an interest is a share of a part.** GA19.4 and the download. Ages 25 to 34 had
    1,839 visits in November and Google gave a first page for 446 of them. The box's "46% of them" is 46% of the 446.
    Nothing says so.
    - **Fixed and retested:** it was worse than this. 204 of the 446 were visits with no page, and the box named those,
      "No page recorded", as where people land. It now says Brand, with 74.8% of the 242 visits whose first page is
      known, and its (i) says so (`readVisitorLands`). From the ninth browser or interest down, a group's page said no
      page was recorded, because only the biggest eight were worked out. Every group is now.
12. **Tracking health passes two things it shouldn't, and may be wrong on a third.**
    - GA16.6, "No event is counted twice": `purchase` and `checkout_complete` are both counted for each sale. The check
      passes because they drifted more than 5% apart from 24 November.
    - GA16.2, "Counted every day": see fault 2.
    - GA16.5 says 274 pages are "counted too many times on each visit". The count is right. They're the search page and
      category pages, which shoppers return to between products, so "Not right" is probably wrong for a shop.
    - **Fixed and retested:** the check for events counted twice looks over the 92 days kept, and names `purchase` and
      `checkout_complete`. No two events on ronins.co.uk are named. GA16.2 waits for fault 2.
    - **GA16.5 was mostly right.** A page now counts only when people coming back from another page don't explain its extra
      views. 55 of the 274 pages were only that. The other 219 are counted again: most from the page itself (the search page
      had 15,662 of its 22,128 views that way, and the home page 9,651 of 25,291), and some by more views coming in than
      visits that started there. It may be the shop's filters and page numbers loading the same address, or a tag that fires
      twice. The shop's developer could tell. ronins.co.uk's two pages are still named, as they should be.
13. **A sale is counted two ways on the same screen.** GA10.1 against GA10.7, GA2.2 against GA2.5, GA4.8 against GA5.12.
    Conversions adds visits that bought (945) and the table counts orders (947), so 20,210 sits above rows adding up to
    20,212. On Last 3 months it's 72,919 and 72,904.
    - **Fixed and retested:** the table has both, Conversions (945) and Times (947), and its Conversions add up to 20,210.
      GA5.12, a channel's key events, still counts every time, under the heading Times.
14. **"By classification" covers half of Last 3 months.** GA12.11. Its lines begin on 27 October, and Last 6 and 12 months
    are empty.
    - **Fixed and retested:** Last 6 and 12 months draw what there is, and the line over the chart says the figures
      start on 27 October 2026. The days before it were never kept by classification.
15. **Two bars are both called "Unknown".** GA15.7, by New or returning, on six of the eight dates. The table adds them
    into one row.
    - **Fixed and retested:** one Unknown bar on all seven dates tried.
16. **While collection is behind, the Dates menu names other days than the figures.** GA2 and GA4 to GA7. The menu counts
    from today and the figures from the newest day held. Read from the code, and only seen with collection stopped.
    - **Fixed and retested:** the menu counts from the newest day held. This month says 1 to 10 December, as the figures
      do.
17. **Small.** GA9.3 and GA9.4 say people where they count visits. The Products download's "Items bought" for the dates
    before leaves out products sold only then (3,429 of 6,913 for October). Campaigns shows Meta's own codes "an" and "th"
    under Came from over 12 months.
    - **Fixed and retested:** they say visits. The file by category says "Items bought before, same products". Came from
      says Meta Audience Network ad and Threads ad.

### Found on the screens

18. **Four tables don't fit a window 1,330 wide.** At 1,728 and wider all four are right. None is among the seven tables
    made lean on 17 December.
    - **GA5.10, a channel's landing pages: no page names.** The Page column is 67 wide, so a row says "/." and its
      classification, or the classification alone. You can't tell which page a row is. Right from 1,456.
    - **GA9.11, a page's sources: two columns printed over each other.** Source gets 24 wide, so "Google" and "Paid
      Search" sit on top of one another. It scrolls sideways by 147. It still does both at 1,456.
    - **GA4.8, Channels:** it scrolls sideways by 93, which hides Bought. Right from 1,456.
    - **GA6.8, Campaigns:** it scrolls by 23 and every name wraps, to between two and five lines. Names still wrap at
      1,600.
    - **Fixed and retested,** on Anthony's "Just build the leaner tables". At 1,330, on Last month and on Last 12 months where
      the table follows it, none scrolls, every row is one line and every name has 160 or more. GA5.10's page has 269, where it
      had 67. What came off is in each download: pages a visit, time, the dates before's own visits, Read any page and Came back.
    - **Still to decide:** a campaign and a page's source open no page of their own.
19. **A conversion's lines share colours.** GA12.11. A shop has 13 channels and the chart has seven colours. Organic Search
    and Organic Social are both orange, and Direct and Paid Other both purple
    (`ConversionExplorer.tsx`, `LINE_COLOURS`). The hover names each one.
    - **Fixed and retested:** 13 colours, each measured apart from the rest for someone who can't tell red from green.
20. **Products with the same start to their names look the same.** GA13.5, GA13.6. Three of the ten bars, and three of the
    top five rows on Last 12 months, read "Alexander and Wilks - Waltz Round Cupboard…". The finish and size that tell them
    apart are cut off. The hover has the whole name.
    - **Fixed and retested:** names that start the same show the part that differs: "…Antique Brass - 32mm", "…38mm" and
      "…25mm".
21. **One group has two names.** Pages nobody has sorted are "Not sorted yet" on Overview, Channels, Funnel and Visits, and
    "Unclassified" on Conversions, a channel's landing pages and Visits' download. Here that group is 33% of all views.
    - **Fixed and retested:** it's Unclassified on every screen, in Ask Hakken and in the eye.
22. **Small.** Conversions' first chart downloads figures such as 31.03448275862069. A page's "Read to end" says 7.6% while
    its table of sources says 69% to 100% "Scrolled to bottom": the two count different things, as on Ronins.
    - **Fixed and retested:** the download rounds its figures. The table's heading is now "Read any page", and its (i)
      says any page counts, not only this one.

### Found when the fixes were checked

A helper that didn't make the fixes read the changed screens against what Hakken saved. These nine were there before the
fixes or came with them.

23. **Last 12 months had two ends that weren't the same days.** Paid Search's first and last months hold part of a month, and
    the chart set 10 days against 7 ("397 against 740"). A week that ran past the dates was drawn as well.
    - **Fixed and retested:** a week on the edge of two spans is drawn in one of them. A part month is named by its days
      ("1 Dec – 10 Dec"), and the dates before are left out where they hold other days.
24. **"Came back" said 0.0% or 100.0% for sources Google had folded together.** "Other sources" on the home page did.
    - **Fixed and retested:** they show a dash, and the chart draws those visits as grey "not known".
25. **A raw name, "googleAnalytics.filters.devices.smart tv",** stood on the home page's device chart.
    - **Fixed and retested:** it says Smart TV.
26. **Conversions' boxes and table disagreed on Last 12 months.** Baskets were 163,464 in the box and 160,734 in the table.
    Google estimates a year of events, and the two came from two of its lists.
    - **Fixed and retested:** both read one list. The rows add up to the box on four periods, 278,051 on Last 12 months.
27. **A line said low rates were "greyed"** on tables that no longer show a rate.
    - **Fixed and retested:** the line is gone.
28. **A box on Visits' map had no name,** in it or under it, and another was named twice.
    - **Fixed and retested:** the line under the map names exactly the boxes with no room. Ronins' 12 boxes are each named
      once.
29. **"2.9% ▼ Down from 2.9%"** on Purchase this week.
    - **Fixed and retested:** it says "No change".
30. **Visits by age counted 29,951** where the page's own box says 29,960.
    - **Fixed and retested:** both say 29,960.
31. **Odd wording:** "each week last 3 months", "these dates" under a chart, and names that started with a small letter.
    - **Fixed and retested:** "in the last 3 months", the dates by name ("New in October"), and capitals. Products' chart
      lines no longer promise "10 products" where a category has fewer.

**Seen, and not a fault or not certain:**

- 12 November is blank on Overview and not on the home page. That's fault 2, which needs Google asked.
- Checkout complete on Last 3 months has 3,478 conversions and 3,458 times. Google estimates both.
- "Read any page" says 100.0% for a few sources. Google counted more page ends than visits, and the figure stops at 100%.
- "Pages counted too often" counts 219 pages and lists its three worst.
- Products' "Baskets left behind" shows a count with its move in points of the share.
- `/conversions/pages` opened by hand without a square says no page converted. No link leads there.

**For Anthony, on the rules rather than a fault:** the rule of 6 December says everything on a screen opens its detail. Only
Overview's, Tracking health's and a visitor group's boxes open anything. Campaigns' rows open nothing either.

32. **A day saved before was never given its conversions' visits.** Every conversion chart. Found by the test of fault 1.
    - **Why:** a day is only written again when a figure in it has moved, and each conversion's visits and times weren't
      among the figures compared (`convex/googleAnalyticsCollect.ts`, `samePart`). Fault 1's figures would have been asked
      for and thrown away.
    - **Fixed and retested:** they're compared now, and the 53 days took theirs.

## About the shop itself, for Period House Group

Not faults in Hakken. Each is in Google's own report.

- **About one sale in five may have stopped being recorded on 24 November.** From 1 to 23 November Google counted 748
  purchases and 753 completed checkouts. From 24 November to 10 December it counted 521 and 662, and from 11 to 17 December
  213 and 259. Either `purchase` is missed on some orders or `checkout_complete` is sent twice. The shop's order list would
  settle it. Revenue in Hakken and in Google both rest on `purchase`.
- **"Completed checkout" was sent about three times for each order until early September.** In March Google counted it
  2,700 times for 980 people, and from 6 September it's once an order. Nobody needs to do anything now, but older counts of
  times are too high. The count of visits is right.
- **Black Friday's visits have no source.** On 27 November 1,220 of 2,322 visits are "Unassigned" in Google. The email sent
  that day is tagged `email_automation`, which Google doesn't know as email.
- **Add to basket and begin checkout count as conversions,** so 20,210 conversions in November hold 947 orders. It's a
  tick on Connection.

## What passed

| Part | Checked |
|---|---|
| Dates of every list, and the dates before | Right on all 8 choices and every device |
| GA1, GA2.1 to GA2.4, GA2.7 | The list of websites, boxes, picks and endings equal their tables on all 8 |
| GA4.1 to GA4.4, GA4.6 to GA4.8 | Channels' boxes, squares and steps agree row for row |
| GA5 | Boxes equal Channels' table on 42 reads. Sources add up to the channel each day |
| GA6, except GA6.7 | Rows add up to the totals. 12,115 visits and 463 sales in November |
| GA7.1 to GA7.5 | The same as Overview |
| GA8 | 119,615 views in the table and the box. About 7,770 pages viewed, where Google lists 7,773. The rest of the 15,959 are pages nobody opened, shown on purpose |
| GA9, except GA9.8 | Box, table and chart agree within 2 views on six pages |
| GA10.2, GA10.4, GA10.6, GA11 | Devices and the map add up. 13,143 added to the basket both ways |
| GA12.7, GA12.8, GA12.12 | Six conversions equal their rows, now and before |
| GA13, except its download | 945 visits bought, 74.5% of baskets left, 764 of 1,964 products never bought, all worked out again |
| GA14 | Says services aren't sold here, which is right |
| GA15.1 to GA15.4, GA15.6 | Within 3% of the days, as Google estimates |
| GA16, the other checks, GA17, GA18 | As saved. 6 of 12 events at nought, the same six |
| Reads on 12 months | About 2,000 reads by the three helpers. The only one that failed was fault 4, since fixed |
| Opening every page | 12 pages and 9 detail pages at both widths (the list of websites at one). None failed. The slowest took about 7 seconds |
| Links | No link leads nowhere. 63 page links and all 60 of Conversions' squares were opened, and each showed its detail |
| Menus | Every choice in every menu on 11 pages, about 300, with long lists sampled. None failed |
| Downloads | 34 of the 35 pressed gave a file with rows. Four lists match their tables to the row: 15,550 pages, 4,754 landing pages, 2,589 products and 37 campaigns. The other was fault 4, since fixed. Tracking health's and a page's own weren't pressed |
| Hovers | Products' and a page's charts were pointed at. The rest use the parts checked on Ronins today |
| At 3,200 wide | Nothing stretched and no table scrolls |

## Tests after the fixes

- The whole suite passed on the final code, 11,810 of 11,810. The type check, lint and `npm run check:guards` are clean.
- Coverage, the smoke tests and the production build weren't run.
- The helper that found 23 to 31 hasn't seen their fixes. They were looked at again here, by the one who made them.

## Built after the test, on Anthony's word (18 December 2026)

- **A page for each campaign** (GA20) and **for each source of a page's visits** (GA21). On this website's November, the
  campaign with most visits reads 2,013 visits, 87 bought and 1,767 conversions on its page and in its row. Its bars add up
  to 1,681, and the 86 left over are the second name each sale is sent under, which has no bar. Both pages load on all
  eight periods.
- **Filters are tick lists** on All pages, Funnel, Overview, Campaigns, a channel, Products, Services, Tracking health, a
  check and Connection. Two categories ticked on Products gave those two alone.
- **The website's addresses have a page of their own** (GA22), so Connection holds one table.
- **An empty list says it's the ticks,** where it blamed the search.
- **A fresh audit found nine faults in this round, and eight were fixed the same evening.** The worst: opening the addresses
  lost events ticked and not saved; Unclassified alone brought in the basket and search pages; nothing ticked showed every
  page on a website with no classifications; and a campaign's page drew one sale as two bars. On November's pages,
  Unclassified is 6,062, the shop's own 409 and both together 6,471. The ninth is last year, below.
- **A group's conversions are all hidden** when Google gives under half the website's, as Ronins' Gender did.

- **Only Live asks Google as a page opens.** Custom dates went from the section. Who converted after an event comes
  overnight: 22 events over a year took 85 seconds one at a time and 5,000 of the 200,000 a day Google allows for funnels.

## Left to do

- **Changing which addresses count** collects the last 92 days and each period's totals again. The weeks and months kept from
  before that may still use the old addresses, so Last 12 months' chart and its box could differ. Read in the code by the
  fresh reader, not checked on a website. Connection worked the same way before.

- **After the next nightly run,** check that 9 and 10 December match Google and that 11 to 17 December came in.
- **Products' Steps and The sale** weren't changed, as both save a choice for the whole shop.
- **Last year isn't coming to the six screens' comparisons.** Holding the same dates a year back would ask Google for about
  30% more lists every night, and Anthony dropped it on 18 December ("if it costs more we can remove it").
- **The eye,** on Anthony's word.
