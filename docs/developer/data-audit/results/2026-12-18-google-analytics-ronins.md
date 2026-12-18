# Google Analytics on ronins.co.uk: results, 18 December 2026

- **Run by:** Claude (Opus 5.5), which didn't build these screens
- **Code:** commit 57935c23, nothing uncommitted
- **Websites:** ronins.co.uk only. morehandles.co.uk is the second website and comes next.
- **Newest day held:** Google Analytics 17 Dec 2026, collected at 03:23 on 18 Dec
- **Dates and country:** Last month (November 2026) against October, every device, United Kingdom, unless a row says
  otherwise. The totals, channels and events were also checked on the other seven choices in the Dates menu.
- **The source:** Google Analytics' own reports for ronins.co.uk, read in Anthony's Chrome with Country United Kingdom
  and Hostname www.ronins.co.uk.
- **Not run, and why:**
  - GA3 (Live) and custom dates: they ask Google.
  - The eye on every screen: it costs money.
  - GA13 (Products): ronins.co.uk sells nothing online. The screen says so. More Handles is the website for it.
  - GA12.1 to GA12.6 (an event that isn't counted): opening one asks Google.
  - Choosing a different property or pressing Change on Connection.
  - Every control on every screen: sorting by each heading, the searches inside tables, the downloads, the loading and
    failed states, and the screens at 3,200 wide.
- **Asked of Google:** nothing that I know of. Only Google's own web reports were read.
- **Written by looking:** opening AI assistants, Campaigns and Visits saves a short note worked out by rules (code-reading
  item 20). It costs nothing.

## In short

The figures Hakken keeps are right. Visits, engaged visits, views, people, channels, sources, landing pages, pages and
events all match Google for November and October, and the totals match on all eight choices of dates. The faults are in
what some screens do with those figures.

On dates that end on 17 Dec, Hakken can be one visit short (6 visits that day, where Google now says 7). Google added
the visit, with its one form sent, after the 03:23 collection.

## Faults

Worst first. All of these were fixed the same day, on Anthony's word: 1 to 3 ("Fix those three"), 9 to 14 ("Fix more on
Ronins") and 4 to 8 ("Build all five"), each the way he picked. Fresh audits of the fixes found 13 to 20.

1. **Some pages open an empty screen, because one page is kept under two addresses.** GA2.9, GA9 and every list of
   landing pages (GA4, GA5.10, GA7.7). Google writes a landing page without its last slash (`/ai-agency`) and All pages
   keeps it (`/ai-agency/`). Once both spellings have a number, a landing page's link opens the wrong one.
   - **Seen:** Overview → Top pages → /ai-agency opens a screen saying "This page wasn't viewed last month". Google has
     41 visits and 40 views. From All pages, the same page opens with its figures. `analyticsPage` is empty for
     /hub/kapferer-brand-identity-prism too.
   - **How many:** five pages in November, 88 of the 238 visits with a known first page. Over 12 months, nine addresses
     and up to 1,236 of 3,481 visits.
   - **Step that broke:** Read. `landingKeyAmong` (`convex/googleAnalyticsPageNumbers.ts`) looks from the slashed
     address to the other one, never back. Its comment says morehandles.co.uk had 59 such pairs.
   - **Fixed and retested:** a page opens at whichever spelling has the most views (`twinKey` and `busiestSpelling`,
     `convex/googleAnalyticsPageReads.ts`). A number is looked up again only when it has no views, or fewer than the
     visits that landed on it (`viewsElsewhere`), so other pages wait for nothing. Links that carry an address find it
     too. In Chrome, /ai-agency from Overview and from Funnel shows 40 views and 35 entrances, as All pages does, and by
     its address on Last 3 months 230 views. Both of ronins.co.uk's busiest pairs resolve on all seven choices of dates
     tried. The lists still write the address as Google does, without the last slash.
   - **Not opened:** Hurtwood House, More Handles and Korda have pages viewed under both spellings (18, 6 and 1 on Last
     month, from the fresh audit's count of saved rows). A test covers that case. No one has looked at it on their screens.
2. **The conversions map's AI Assistant square opens an empty list.** GA10.6, GA11.1. The square says 1 conversion and
   the page it opens says "No page converted here in these dates". The map uses Google's name, "AI Assistant", and the
   page uses Hakken's, "AI assistants". The map also gives the channel 8 visits where Channels gives 9. GA12.11 lists
   "AI Assistant" for the same reason.
   - **Step that broke:** Read. `convex/googleAnalyticsConversionsMap.ts`, near lines 173 and 308.
   - **Fixed and retested:** the map, the list and the chart's lines all name the channel as Channels does. AI assistants
     has 9 visits on the map, as on Channels. Its Contact link click square opens /web-application-development/, 1
     conversion. 31 squares on Last month and Last 12 months were set beside their lists and all 31 agree. A link saved
     with Google's name opens the same list.
3. **Tracking health says 6 in 100 visits have no known source. It's 13 in 100.** GA16.3, GA16.6, GA17.1. It divides this
   month's 13 visits with no first page (17 days) by 30 days of visits (224). Google for 18 Nov to 17 Dec: 30 of 225.
   Confirms code-reading item 12.
   - **Step that broke:** Worked out. `convex/googleAnalyticsHealth.ts`, `TOO_MUCH_UNKNOWN`.
   - **Fixed and retested:** the check now counts both over the same 30 days. The checks were worked out again from what
     Hakken holds on 18 December: 30 visits of 225 have no first page, 13.3 in 100, which is Google's own figure.
   - **Other websites:** nec.ac.uk may go from passing (4.2 in 100) to failing (8.0 in 100) when its checks next run, by
     the fresh audit's sums. A check that starts to fail sends the super admins one bell alert.
4. **Views look like they nearly halved, and nothing on Last month says why.** GA8.1, GA8.2, GA8.6, GA9.1. Until 13 Oct
   Google counted 4.0 views a visit on this website. From 14 Oct it's 1.3. So October's 622 views aren't counted like
   November's 338, and "▼ 45.7% fewer" on All pages isn't people looking at less. Both figures match Google.
   - Hakken has a warning for this (`viewsCountedDifferently`). It needs 500 visits in both months, and this website
     had 245 and 288, so it stays hidden. On Last 3 months it shows, as it should: "Pages a visit went from 5.1 to 2.1".
   - Tracking health's "Pages counted too often" (GA16.5) names / and /ai-agency/ for the same old days. Since 14 Oct
     they have 0.95 and 0.99 views a visit, so it should clear by itself by mid-January.
   - **Fixed and retested:** the warning now needs 200 visits (`LEAST_VISITS`, `convex/utils/viewsCounted.ts`). Last month
     says "Pages a visit went from 2.5 to 1.2".
5. **All pages' "Up or down" column may be the wrong move.** GA8.8. It shows conversions, so the home page, 61 views
   down, reads "–". This sheet says it should show views. The plan of 17 Dec doesn't say which, and the code's own
   comment says conversions was meant. Anthony's lean-table canvas couldn't be opened to check.
   - **Fixed and retested:** Up or down compares views and sits beside them. The home page reads ▼ 61. The conversions' own
     move is in the download.
6. **Conversions on Last 6 months: the box says 71 and the table under it adds up to 77.** GA10.1, GA10.7. The box
   counts Form sent once a visit (39) and the table counts every time (45). Form sent reads ▼ 59.4% in its box and
   ▼ 64.0% in the table. November agrees only because nobody sent it twice. Confirms code-reading item 17.
   - **Fixed and retested:** the table, the conversion's own page and its chart by hour count as the box does: 39, 22, 4, 2, 2
     and 2 make 71. Times (45) has its own column. All seven periods agree with their boxes, before figures too.
   - Contact counts every time it happens, not once a visit, as it isn't a key event in this website's Google Analytics. Its box
     did already. Last 12 months it's 58, from 54 visits.
7. **Funnel says everyone left on pages where some went on.** GA7.6, GA7.7. /about-us/, /ai-consultancy/, /ai-services
   and /cookies/ show everyone leaving. Google's landing page by page report shows at least one visit from each opened
   another page. Hakken only counts a next page when it was opened from a link on the first. Confirms item 19.
   - **Fixed and retested:** Google is now asked which visits saw any second page, link or not. November went from 39 to 42
     visits that went on, and /about-us/ shows 1 of its 5, to /web-design-london/. Desktop's 35, Mobile's 5 and Tablet's 2
     make the 42.
   - /ai-consultancy/ and /ai-services still show 0. Asked directly, Google named no visit that started there and saw another
     page. The report read first most likely counted one page's two addresses, with and without the last slash, as two pages.
     That isn't proved.
   - **A limit:** it's asked for the 100 busiest first pages (`MOST_SAW_ANOTHER`). Past those, only visits that followed a
     link count. ronins.co.uk has 45 first pages in November and more than 100 over 12 months.
   - ronins.co.uk's lists were filled the same evening for every date but the three the nightly run fills. That cost about 250
     of the day's 200,000 tokens. Other websites get the new count as each of their dates is next collected.
   - "Page not known" still reads as everyone left (50 visits in November). Nobody knows that. Not changed.
8. **Age and gender show 0 conversions where Google is holding them back.** GA15.8. Google shows those visits'
   conversions as unknown on a website this small. A 0 says nobody did, which isn't known.
   - **Fixed and retested:** the column says "–", with a line above the table saying Google hides small numbers. The group's own
     page, the download, the eye and Ask Hakken say the same.
   - **Still there:** Gender on Last 12 months says Male 14 beside two dashes, where the website had 203. Google only gave 14.
     Needs Anthony's word: keep the 14, or show a dash there too.
9. **November's line runs on to "1 Dec" and drops to 0.** GA2.5, GA2.6, GA7.5. October has 31 days, so a 31st point is
   drawn for November. The hover says "1 Dec, November 0, October 3".
   - **Fixed and retested:** days past the end of the dates are left out (`readPeriodBeforeChart`,
     `convex/googleAnalyticsChartReads.ts`). Overview's chart ends on 30 Nov, and both lines hold 30 days. The boxes still
     count all 31 days of October.
   - The fresh audit found two more places. Ask Hakken's chart and the emailed chart added October up from those 30 days:
     they now count all 31. Campaigns' chart had the same 31st day and now leaves it out. ronins.co.uk had no campaigns in
     November, so that one is proved by a test, not on screen.
   - **Still there, small:** with Chart step on Month, October's one grey point adds up those 30 days, 243 visits, where
     the Visits box says 245. It read 243 before the fix too.
10. **An event's chart by channel leaves out 21 November.** GA12.11. Nobody visited that day, so 20 Nov sits next to 22
    Nov. Every other day chart shows the day as 0.
    - **Fixed and retested:** every day of the dates is drawn, on all four splits (`readConversionsByKind`). November has
      30 days and 21 Nov is 0 on each line.
    - Classification is only kept from 27 Oct on four other websites. Its line starts there, as before, and no day before
      it is drawn as 0.
11. **copilot.com isn't on Hakken's list of AI assistants.** GA5.13. One visit in 12 months was missed. The list is in
    `convex/utils/aiAssistants.ts`.
    - **Fixed, not yet on every figure:** copilot.com is on the list. Assistants by landing page are asked of Google with
      that list, so those rows take it in on the nightly run of 19 Dec.
12. **AI assistants' "Filed as" menu has no Organic Search.** GA5.9. Google filed one ChatGPT visit there in November.
    - **Fixed and retested:** the menu lists the channels Google used in the dates chosen. November offers AI Assistant and
      Organic Search. The Filed elsewhere box's (i) now says Google put them in another channel, as it counted Organic Search too.
13. **A conversion square and its list can differ when the map counts Times.** GA10.6, GA11.1. Last 12 months, Form
    sent: Referral's square says 10 and its list adds up to 6; Unassigned's say 3 and 2. Visits agree on all 31 squares
    checked. It was there before the fixes.
    - **Step that broke:** Worked out, most likely `less` (`convex/googleAnalyticsChannelReads.ts`), which takes the
      assistants' visits out of a channel and leaves each event's own times behind.
    - **Fixed and retested:** `less` now takes both of an event's own counts too. 39 squares on Last month, Last 3 months
      and Last 12 months were set beside their lists. All 39 agree in visits and in times.
14. **Tracking health says the wrong thing about its figure.** GA16.3, GA17.1. It says Google doesn't know where these
    visits came from and that they "aren't in any channel". On ronins.co.uk 30 visits have no first page, and only 1 has
    no channel. The eye is given the same words.
    - **Step that broke:** Shown. `messages/en.json`, `checks.TOO_MUCH_UNKNOWN`.
    - **Fixed and retested:** the check keeps which of the two it is, and the table, its own page, the Sources box and the
      eye say that one. Results saved before the fix didn't keep which it was, so a website's say "the channel or the
      first page" until its checks next run. This one's ran again on 18 December, and it's the first page (fault 3).
    - The check now counts Unassigned as Channels shows it. A visit from ChatGPT that Google left Unassigned is under AI
      assistants there, so it isn't counted as unknown.

15. **The eye would have called every visit a conversion.** GA10. Made by the first fix of 6, and found by the audit before
    anyone pressed the eye. It would have said "conversions rose to 285" where the page says 7.
    - **Fixed and retested:** an event that doesn't count has no conversions figure, in the table or on its own page. Not pressed: the eye
      costs money.
16. **Conversion charts lost six weeks.** GA10.5, GA12.10, GA12.11. From 27 July to 6 September, Form sent and Contact drew 0
    though both happened. Days from before visits were kept apart were added into weeks as nought.
    - **Fixed and retested:** those weeks show (`eventUnits`, `convex/googleAnalyticsRows.ts`). Last 6 months draws 41 for Form sent,
      where the box says 39. The chart starts on Monday 15 June, three days before the box.
    - **Its figures asked of Google again that evening,** on Anthony's "Yes fix them". Until then each day, week and month
      before 29 October took a conversion's times for its visits. Last 12 months now draws 136 visits that sent the form,
      sent 170 times, where the box says 135. All 91 days match the event list.
17. **A device nobody used showed old dates as the dates chosen.** GA15.7, GA15.8 and any list with a device picked. Age on
    Desktop for Last week was 9 to 15 November's. 61 saved lists on this website had it, and 75 on four others.
    - **Fixed and retested:** such a list reads as empty at once, and the nightly run now empties it (`slotOf`, `collectPeriod`).
18. **Visits by age said "No visits in these dates" when there were 24.** GA15.7, GA15.8. Google had named nobody's age.
    - **Fixed and retested:** it says Google didn't give an age for anyone in these dates. The table says the same. Google signals
      is no longer called off when Google only held the ages back.
19. **"Still being collected" for good.** GA7, GA15. Mobile and Tablet said it for age, gender and interests on every period,
    and Funnel's paths on Tablet. Nothing was coming: Google sends no list for a device nobody used. Visits also lost its four
    boxes there.
    - **Fixed and retested:** all 8 periods and 3 devices now say what's known. The boxes say 0.
20. **"Against the same days in the same days last week."** GA4, GA6, GA7. The line under the day charts on Overview, Campaigns
    and Funnel. Most dates were called "these dates".
    - **Fixed and retested:** "This week and the same days last week, lined up by date."

### Words and layout rules

- **No "same period last year"** in Compare with on Overview, Channels, Funnel, Conversions, Services and Visits
  (item 3). A page's conversion chart has it.
- **Charts titled "day by day" whatever the step** (item 23), seen on Conversions with weeks chosen. **Fixed and
  retested:** the titles say week by week or month by month. The line under each one names the dates drawn and follows
  Show and Columns. It had promised a comparison the chart can't draw on Last 3, 6 and 12 months.
- **An em dash** in the AI assistants page's description (item 23). **Fixed and retested.**
- **One-choice filters** where the rule is a tick list (item 2), seen on All pages, Services, Tracking health and
  Connection.
- **Two tables on one page** on Connection (item 5).
- **"1 visits"** on Channels and Funnel. **Fixed and retested.** "1 events" and "1 times" on the squares of
  Channels and Campaigns, and "1 visits" in two hovers, are fixed too. Those weren't seen on screen.
- **"Checked every week"** on Tracking health. The checks run at the end of every whole nightly collection. As found.
- **One measure, two names** (item 15): Events on Overview, Campaigns and Services, Conversions on Visits and Funnel.

## To check on the next run

- **More Handles hasn't been collected since the morning of 11 Dec.** Its newest day is 10 Dec, with no problem saved.
  The three other websites that are up to date hold 17 Dec. Find out why before testing it.
- **This week, Last 2 weeks and This month on Funnel** were built again on the evening of 18 Dec, with every other choice
  of dates. This week and This month had said nobody went on from the home page: it's 2 of 11 and 6 of 33 (fault 3 in
  More Handles' results).
- **A shop's Conversions box and its rows can be a few apart.** More Handles' purchases are 947 orders from 945 visits. The
  Purchases box and its row say 947, and the box for every conversion counts 945.
- **Direct is one visit higher than Google** on Last 3 months (151 against 150) and Last 6 months (279 against 278).
  Not explained.
- **"Most events: Direct"** on Channels is a three-way tie. Direct, Referral and AI assistants each have 2.
- **76 of All pages' 171 rows** had no visits or views in either month.
- **A page's "Scrolled to the bottom"** means two things. /ai-agency/'s box says 7.3% (people who scrolled that page),
  and its table of sources says 17.2% and 80.0% (visits that scrolled any page).
- **"Contact" and "Contact link click"** are marked as key events in Hakken, yet Google's reports show no key events
  for them.
- **Connection's two tables** say 6 events and 8 events for the last 30 days. Google says 8. The second was asked for
  later in the same collection, so it already had 17 Dec's form. Check they agree tomorrow.

## Every part

"Same" means Google Analytics' own report gives the same figure.

| Id | Dates | Compare with | Result | On screen | From the source | Step that broke |
|---|---|---|---|---|---|---|
| GA1 | Last 30 days | None | Looked at | The four columns show for every website | Not set beside Google for the others | |
| GA2.1–2.4 | Last month | October | Pass | 288 visits (245), 162 engaged (149), 189 people | Same | |
| GA2.5–2.6 | Last month | October | Pass after fix 9 | Each day adds up to 288 | All 30 days match by channel. 21 Nov has no visits in either | It was Shown: a 31st point |
| GA2.7–2.8 | Last month | October | Pass | Channels, devices 254 / 31 / 3, new 175, returning 70, unknown 43 | Same | |
| GA2.9 | Last month | October | Pass after fix 1 | Home 68, Kapferer 45, /ai-agency 35 | Same. The links open the wrong address | Read |
| GA3 | | | Not run | | | Asks Google |
| GA4.1–4.6, 4.8 | Last month | October | Pass | Organic Search 197, Direct 61, Referral 17, AI assistants 9, Social 3, Unassigned 1 | Organic Search 198 and AI Assistant 8. Google filed a ChatGPT visit under Organic Search, and Hakken moves it | |
| GA5.1–5.3, 5.6, 5.10, 5.12, 5.13 | Last month | October | Pass | AI assistants 9 visits, 2 conversions, each assistant, landing page and event | Same, with the ChatGPT visit moved | |
| GA5.4, 5.7–5.9, 5.11 | Last month | October | Part checked | Filed elsewhere 1. The "Filed as" menu is fault 12 | The other figures weren't set beside Google | |
| GA6 | Last month | October | Pass | 0 campaign visits, 288 from none | Google's sources show no campaign | |
| GA7.1–7.5 | Last month | October | Fault 9 | 288 visits, 43.8% left straight away, 1.2 pages a visit, 7 conversions | Same | Shown: a 31st point |
| GA7.6–7.7 | Last month | October | Fault 7, fixed | 39 visits went on | All 45 landing pages' visits match. Four pages' "left" is too high | Fetched: only links from the first page count |
| GA8.1 | Last month | October | Fault 4, fixed | No warning | 4.0 views a visit before 14 Oct, 1.3 after | Worked out: needs 500 visits |
| GA8.1 | Last 3 months | Before | Pass | "Pages a visit went from 5.1 to 2.1" | 1,535 views, and the fall on 14 Oct is in Google | |
| GA8.2–8.3 | Last month | October | Pass, see fault 4 | 338 views (622), 1.2 a visit | Same | |
| GA8.4–8.5 | Last month | October | Pass | Busy, falling 1. Quiet, rising 6 | By hand from the page list: the home page, and six pages up by 3 or more. Kapferer also rose but is busy | |
| GA8.6–8.7 | Last month | October | Pass, see fault 4 | / ▼ 61, /ai-agency/ ▼ 31 | Same | |
| GA8.8 | Last month | October | Fault 5, fixed | 64 pages with views in November, 69 in October | Every page's views are the same. Nine pages' visits counted by hand are the same | Shown: which move |
| GA9.1–9.4, 9.6, 9.9–9.11 | Last month | October | Pass | /ai-agency/: 40 views, 35 started here, 0 converted, 7.3% read to the end, desktop 80%. Google 29, typed in 5, Yahoo 1 | Same: 41 visits, 3 people scrolled, 34 visits on desktop and 7 on phones | |
| GA9.7–9.8 | Last month | None | Part checked | Visits by source | Visits are the same. Time and pages seen by source weren't set beside Google | |
| GA9 | Last month | October | Pass after fix 1 | /ai-agency: "This page wasn't viewed last month" | 41 visits | Read |
| GA10.1–10.4 | Last month | October | Pass | 7 conversions (10), Contact link click 2, the other five events 1 each | Same | |
| GA10.1, 10.7 | Last 6 months | Before | Fault 6, fixed | Box 71, table 77 | Form sent: 45 times in 39 visits | Worked out: two ways of counting |
| GA10.6, GA11.1 | Last month | None | Pass after fix 2 | 1, then "No page converted here" | 1 | Read: two names |
| GA12.7–12.10, 12.12 | Last month | October | Pass | Form sent 1 (5), 0.3% (2.0%) | Same: 1 and 5. The hours weren't set beside Google | |
| GA12.11 | Last month | None | Pass after fixes 2 and 10 | 29 days, then 30 | 30 days | It was Shown |
| GA13 | Last month | None | Not run | "Products shows for a website that sells online" | | No shop |
| GA14 | Last month | October | Pass | 37 services. /ai-agency/ 41, /ai-consultancy/ 13, /blockchain-development-company/ 8 | The 14 busiest services' visits are the same, counted by hand. The dots weren't checked | |
| GA15.1–15.7 | Last month | October | Pass | 288, 175 new, 70 returning, 1.5 a person. Classifications add up to 338 views | Same | |
| GA15.8 | Last month | October | Fault 8, fixed | Browsers, systems and new or returning are right. Age and gender show 0 conversions | Google holds them back | Shown: 0 for unknown |
| GA16.1, 16.2, 16.4 | Last 30 days | None | Pass | All good, and 6 of 6 events | Each event has happened in the last 12 months | |
| GA16.3, GA17.1 | Last 30 days | None | Fault 3, fixed in code. Pass on its words after fix 14 | 6 in 100 | 13 in 100 | Worked out: two spans |
| GA16.5, GA17.4 | Last 3 months | None | Pass, see fault 4 | / and /ai-agency/ | True of the 3 months, not since 14 Oct | |
| GA18.1 | Today | None | Pass | Figures up to 17 Dec, www.ronins.co.uk counted | Same | |
| GA18.2–18.3 | Last 30 days | None | One day behind | Events 6, address 8 | 8, with 17 Dec's form in | |
| GA19 | Last month | October | Pass | New: 175 visits, 74.9% engaged, 7 conversions | Same: 175 visits. Lands most on wasn't set beside Google | |

## The other dates

Visits and engaged visits, Hakken then Google. Channels and events were checked on the five longer ones marked \*.

| Dates | Hakken | Google | Result |
|---|---|---|---|
| This week | 29 / 14 | 30 / 15 | Pass, one visit added on 17 Dec |
| Last week \* | 39 / 18 | 39 / 18 | Pass |
| Last 2 weeks | 82 / 37 | 83 / 38 | Pass, as above |
| This month \* | 102 / 48 | 103 / 49 | Pass, as above |
| Last 3 months \* | 743 / 445 | 744 / 446 | Pass, as above |
| Last 6 months \* | 1,517 / 1,064 | 1,518 / 1,065 | Pass, as above |
| Last 12 months \* | 4,099 / 3,050 | 4,099 / 3,050 | Pass |

The dates before each also match: 1 to 17 Nov 165 / 88, 18 Jun to 17 Sep 773 / 618, 18 Dec 2025 to 17 Jun 2,574 / 1,977,
18 Dec 2024 to 17 Dec 2025 4,592 / 3,248.

## Tests after the fixes

- **Faults 1 to 3:** the whole suite passed, 11,732 of 11,732.
- **Faults 9 to 14 and the wording:** 11,736 of 11,737 passed in the whole run. The one that failed was an Italian line
  missing a fill-in. It was corrected and that test passes. The whole suite wasn't run again after that one line.
- **Faults 4 to 8 and 15 to 20:** the whole suite passed on the final code, 11,753 of 11,753, speed check included.
- **New tests:** the twin address, the AI assistants square and its list, the visits with no first page, October's 31st
  day, a day nobody came, a list that starts part way through the dates, copilot.com, the Filed as menu, squares counted
  in times, and Tracking health's three wordings.
- `npm run check:guards`, the type check and lint are clean. Coverage, the smoke tests and the production build have not
  been run.
- A fresh helper audited each round. In the second it found eight things, three of them serious and all made by the
  fixes themselves. They were fixed and it checked them again. Its last two small points were fixed after that, and it
  hasn't seen those two. For faults 4 to 8 it found seven things, then five more on its second look. The real ones are
  15, 16, 17 and 19. They were fixed, and 19's fix and the last look at 20 came after it had finished.
- Fresh readers read every new line. Chart titles keep "day by day" and "a line per channel", as the approved look has
  them, though a reader would rather they said "each day" and "by channel". Changing them is Anthony's word.

**Looked at again the same evening,** after morehandles.co.uk's faults were fixed in the same code
([its results](2026-12-18-google-analytics-morehandles.md)): Overview, Organic Search, Conversions and one month chart on Last
12 months, the `/ai-agency/` page on Last 3 months, and Visits and Services on Last month, with Tracking health. Conversions'
six rows add up to the 203 in its box. Visits' 12 classifications are each named once. Tracking health names the same two
faults. Nothing was wrong.

## Code-reading items this run settled

- **Confirmed:** 2, 3, 5, 12, 15, 17, 19 and 23 (its em dash and "day by day").
- **Not looked at:** 1, 4, 6 to 11, 13, 14, 16, 18, 20 to 22, 24 and 25.
