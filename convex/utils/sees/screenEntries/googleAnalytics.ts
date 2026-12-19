import type { SeesScreen } from "../screens";
import { CONVERSIONS_AS_TIMES, NO_MONEY } from "./never";

/**
 * What Tracking health and a check's own page never talk about: money, the website's figures moving as news, a check with no
 * effect as figures being wrong, and the tracking as sound past what the weekly checks found.
 */
const TRACKING_HEALTH_NEVER = [
  ...NO_MONEY,
  "the website's visits or conversions going up or down as news: these pages say whether the figures are counted properly, not how the website did. A sudden drop is said as a sign the tracking may have broken",
  "a check that's No effect as figures being wrong: visits from other websites are left out of them, and no page shows value",
  "a check as fixed, or the tracking as sound, past what the checks found: they run once a week",
];

/** Google Analytics' pages in the eye's screen list (`screens.ts`), by key. */
export const GOOGLE_ANALYTICS_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  // Google Analytics.
  "googleAnalytics.conversions": {
    writer: "INSIGHTS_CONVERSION",
    about: "Conversions: every conversion this website counts",
    parts: [
      "the chart: how many visits it took for one conversion, day by day",
      "the map: each conversion by classification, channel, device or country, as visits, a rate or events",
      "the table: each event the website counts, with its conversions, visits and change",
    ],
    never: NO_MONEY,
  },
  "googleAnalytics.event:": {
    writer: "INSIGHTS_CONVERSION",
    about: "one conversion's own screen",
    parts: ["the chart: the share of each day's visits that did it", "the lines: the conversion by channel, day by day", "when people convert: by hour and day of the week"],
    never: NO_MONEY,
  },
  "googleAnalytics.event": { about: "one event's own screen: how often it happened, and where", never: NO_MONEY },
  // Google Analytics' chart pages, each with its own rules (ask-hakken-every-chart-page-plan-2026-11-03.md, section 5;
  // own/googleAnalytics.ts, 2026-11-04). Money never, on any of them (decision 1, Anthony, 2026-11-03: "Take money off").
  "googleAnalytics.overview": {
    about: "the Google Analytics overview: how many came, what came of it, and who brought the people who bought or got in touch. `kind` says which sort of website this is: a shop counts what was bought, and any other website counts its events",
    figuresFirst: ["website", "squares", "events", "channels", "classifications", "devices", "visitors", "topPages", "whatEachDid", "squaresBy", "days", "daysBefore"],
    parts: [
      "the four boxes: visits; bought on a shop, or events on any other website, with how many for every 100 visits; the channel with the biggest change in visits; and the channel that does best for its visits, from 100 visits up",
      "the website's figures each day, against the same days before where those are held: visits, page views, pages a visit, stayed, left straight away, and what the website counts",
      "the squares: out of every 100 visits, or every 1,000 where the thing that counts is rare, how visits ended. On a shop: left straight away, looked around, added to basket, started checkout, bought. On any other website: left straight away, looked around, clicked to get in touch, sent a form",
      "the bands: where 100 visits came from against where 100 sales or 100 events came from, by channel, Classification, device, or new and returning",
      "top pages: the pages people started on, with their visits, how much that moved, the share who left straight away, and bought or events",
    ],
    never: [
      ...NO_MONEY,
      "Search Console's clicks: they are on Search Console's own pages, never this one",
      CONVERSIONS_AS_TIMES,
      "one list's visits set against another's, or a list's sum against the whole website's total, as a difference to explain: Google counts each list on its own",
      "conversions on a service business (`kind` is service): they are called events on this page. Never sales, bought, baskets or checkout there either. On a shop it leads with what was bought, not conversions",
      "that tracking is broken, or anything else that explains a fall: say what the figures show, and make finding out why a step",
      "a first step as the real thing: a click on Apply now is never called an application, and a click on a phone number is never called a call",
      "a figure that stepped and stayed (`Pages a visit` or `Left straight away` from one day on, with visits flat) as a real fall or rise, or why it changed. Say it in two short sentences: it went to this from that on that day and stayed there, and the days either side can't be compared. While one is among the findings, never compare left straight away, stayed, page views or the squares with the dates before",
      "bought as a noun (\"visits and bought fell\"): say sales, or that people bought",
      "an event done far more times than the visits that did it as more interest: it's a question for the tracking, as the same form may be counting twice",
      "pages not sorted into a Classification yet: they are sorted for the reader",
    ],
  },
  // Live's figures are asked of Google each minute and never saved: pressing writes a piece about right now against a
  // usual half hour last month, worked out from saved figures (decision 3, Anthony, 2026-11-03: "Yes, write one").
  "googleAnalytics.live": {
    writer: "INSIGHTS_BEHAVIOUR",
    about: "Live: who is on the website right now and what they did in the last 30 minutes, against a usual half hour last month",
    parts: [
      "the four boxes: people on the website now, the busiest page, the busiest town and the newest conversion",
      "people each minute over the last 30 minutes",
      "the last half hour against usual: people, views and conversions, with conversions also at this time of the week",
      "what people are looking at: the views in the last 30 minutes by the website's own Classifications",
      "the table: the list chosen, pages with their addresses, places, devices or events in times",
    ],
    never: [
      ...NO_MONEY,
      "why it is busy or quiet: the figures say what is happening now, never its cause (an advert, a sale, a post)",
      "where visitors came from: Google's live figures carry no channel, and the Channels page has that for whole days",
      "a usual half hour as an exact count: it's a guide from last month, for the home country, where Live counts every country",
      "a usual half hour of under one as a figure: its key reads as nought, so say it in words, as under one person",
      "an event's people: Google gives an event its times live, never its people",
    ],
  },
  // Channels, redone (channels-new-page-plan-2026-11-06.md, step 8).
  "googleAnalytics.channelsPage": {
    about: "Channels: where the website's visits came from, and where they started on the website. Each channel goes by Google's own name, with AI assistants as their own. A shop counts what was bought. Any other website counts its events. A whole-website figure is Google's own total, and Google counts each list on its own, so a list of channels can add up to a little more or less",
    parts: [
      "the four boxes, each naming a channel: the most visits with its share of all visits; the most bought with its share of everything bought; the best for its visits from 100 visits up, against the whole website; and the biggest change in visits against the span before",
      "visits each day, by channel: a line for each channel ticked and one for the rest. Ticking events makes each line count those instead, as times",
      "where each channel's visits started: a square for each channel and Classification, or each channel and device, as visits, bought, bought for every 100 visits or conversions, against the span before if chosen",
      "how far people got, on a website that sells: arrived, stayed, in basket, at checkout and bought, in visits, for everywhere or one channel",
      "the table: each channel with its visits, the share that left straight away, and the visits that added to basket or started checkout, and what was bought, each for every 100 visits",
    ],
    never: [
      ...NO_MONEY,
      "what a channel cost or earned, or whether it paid for itself: no ad spend is held",
      CONVERSIONS_AS_TIMES,
      "conversions on a website with nothing bought: they are called events on this page",
      "one list's visits set against another's, or a list's sum against the whole website's total, as a difference to explain: Google counts each list on its own",
      "pages not sorted into a Classification yet: they are sorted for the reader",
    ],
  },
  "googleAnalytics.channels": { about: "the channels visits came by, each with its conversions", never: NO_MONEY },
  "googleAnalytics.channelPage": {
    about: "one channel's own screen: its visits and conversions against the span before and the whole website, where it lands, and the pages behind its change",
    parts: [
      "the four boxes: the channel's visits, conversions, conversions it started and its visits that stayed to look around",
      "the channel's visits a day against the span before (AI assistants: each assistant over time)",
      "where its visits land, by page group",
      "the pages behind the change: the biggest gains and losses",
      "the table: its landing pages, page groups, key events or sources",
    ],
    never: [...NO_MONEY, CONVERSIONS_AS_TIMES],
  },
  "googleAnalytics.channel": { about: "one channel's own screen: its visits, pages and conversions", never: NO_MONEY },
  "googleAnalytics.campaigns": {
    about: "Campaigns: people who came from a link tagged for a campaign (an ad, an email, a social post), each campaign against the span before, and all of them against the whole website. A campaign's name is what its link was tagged with. A website with nothing bought shows conversions in place of what was bought",
    parts: [
      "the four boxes: visits from campaigns, their share of all visits, what was bought from campaigns, and its share of everything bought, each against the span before",
      "visits from campaigns each day, against the same days of the span before, with up or down under it in whole weeks",
      "a map of the campaigns, each box sized by its visits, orange if it went up and grey if it went down",
      "what people did after they arrived: the busiest campaigns and each counted thing, as the times it happened, those for every 100 visits, or the conversion rate, which is the share of a campaign's visits that did it at least once. Only that rate is a percentage",
      "the table: each campaign with where its link came from, its visits, the span before, up or down, what was bought and its conversions, each for every 100 visits; or the words tagged links carry",
      "the visits from no campaign, beside the table",
    ],
    never: [
      ...NO_MONEY,
      "what a campaign cost or earned: no ad spend is held",
      CONVERSIONS_AS_TIMES,
      "a step asking the reader to look at one campaign on another screen: Funnel, All pages, Products and Conversions show the whole website and can't be split by campaign. For one campaign, a step says what to check in the ad account, or what to change about its link, and names the screen only for what that screen really shows",
    ],
  },
  // One campaign's own page, opened from Campaigns' table (Anthony, 18 December 2026: "yes").
  "googleAnalytics.campaign": {
    about: "one campaign's own page, opened from Campaigns' table, in the dates, device and country chosen. Its name is what its link was tagged with, and the page says where the link was. A website that sells nothing shows its events in place of what was bought",
    parts: [
      "the title: the campaign's name, and where its link was",
      "the four boxes: its visits, the share of them that left straight away, what was bought and its conversions, each against the span before. A website that sells nothing has its events, and those for every 100 visits, in place of the last two",
      "its visits each day, or what was bought, its conversions or those who left straight away, against the same days of the span before",
      "what people did after they arrived: each counted thing, as the times it happened, those for every 100 visits, or the share of its visits that did it. Only that share is a percentage",
    ],
    never: [
      ...NO_MONEY,
      "what a campaign cost or earned: no ad spend is held",
      CONVERSIONS_AS_TIMES,
      "how this campaign compares with another campaign: this page shows no other",
      "a step asking the reader to look at this campaign on another screen: Funnel, All pages, Products and Conversions show the whole website and can't be split by campaign. A step says what to check in the ad account, or what to change about its link",
    ],
  },
  // One source of a page's visits, opened from the page's own table (Anthony, 18 December 2026: "yes").
  "googleAnalytics.pageSource": {
    about: "one source of one page's visits, opened from that page's own screen: the visits that came from it and started on the page, in the dates, device and country chosen. A source is a website, an app or an email that sent people, or an address typed in",
    parts: [
      "the title: the source's name, and the page the visits started on",
      "the four boxes: its visits, the pages each visit saw, the time each spent on the website, and the conversions they went on to make anywhere on the website",
      "the page's busiest sources beside this one: their visits, pages seen, time spent, conversions, how often people read any page to the bottom, or how many had been before",
    ],
    never: [...NO_MONEY, CONVERSIONS_AS_TIMES, "the span before, or anything going up or down: this page holds only the dates chosen"],
  },
  // Services (services-new-page-plan-2026-11-07.md, step 6): a service business's own Products.
  "googleAnalytics.services": {
    about: "Services: for a website that sells services, each service page's visits and events against the dates before. A service is a page in a Classification whose type is Service. Events are the times something the website counts happened on that page, such as a contact form or a phone number clicked. A visit that looks at two services counts once on each, and an event counts on the page where it happened, so events on other pages, such as the home page, belong to no service",
    parts: [
      "the four boxes: one for each group of services, each named by its numbers, never busy or quiet: the middle service's visits across, and the whole website's events for every 100 visits up. Each says how many services, their visits and their events",
      "visits, events, events for every 100 visits or page views of each service ticked, each day, week or month, by service, by channel or as one line, against the dates before or the whole website",
      "the dots: each service by its visits and its events for every 100 visits, with the two lines that make the groups",
      "a map of the services, each box sized by its visits, orange if it went up and grey if it went down",
      "the table: each service with its address, visits, up or down and events, with its events for every 100 visits",
    ],
    // Not NO_MONEY or CONVERSIONS_AS_TIMES, which say "conversions": a service business says events (Anthony, 2026-11-06), and the
    // first real press on Ronins (7 November) wrote "65.7% of all website conversions".
    never: [
      "money: what anything earned or cost",
      "conversions, enquiries, sales, bought, baskets or anything sold: this page calls them events. Say events, and events for every 100 visits, never conversions or a conversion rate",
      "events for every 100 visits as a percentage: an event is counted each time it happens, so one visit can make several",
      "a group as busy, quiet, working or not working: groups are named by their numbers",
    ],
  },
  // Funnel (was Landing pages: its eye key kept).
  "googleAnalytics.landing": {
    about: "Funnel: where people arrive on the website and what they do next. Two figures say leaving. Left straight away is people who stayed under 10 seconds and did nothing. Left in the table is people who saw one page, however long they stayed",
    parts: [
      "the four boxes: visits, left straight away, pages a visit and conversions, each against the span before",
      "people who left straight away each day, or those who stayed, or conversions, against the same days of the span before",
      "where people went next: the first page and the four after it, ten pages by name in each column and every other page in its Classification. Ticks in the table choose the pages in the first column",
      "the table: each page people started on, with its visits, those that left, those that stayed, the page most went to next, and its conversions per 100 visits",
    ],
    never: [...NO_MONEY, CONVERSIONS_AS_TIMES, "pages not sorted into a group yet: they are sorted for the reader", "search, basket or account pages as a page people left: only ever together"],
  },
  "googleAnalytics.landingPage": { about: "one landing page's own screen", never: NO_MONEY },
  "googleAnalytics.allPages": {
    about: "All pages: how often people looked at each page of the website, and whether that went up or down against the span before. It opens with the shop's own search, basket and account pages left out",
    parts: [
      "the four boxes: page views and pages a visit for the whole website, then busy pages with fewer views and quiet pages with more views",
      "a map of the 40 most viewed or visited pages: orange went up and grey went down, deeper for a bigger move",
      "views each day: the whole website's line, with a line added for each page the reader ticks in the table, or visits or conversions if the reader chooses",
      "the table: each page with its visits, views, conversions and whether its views went up or down. Its time on page and conversion rate are on the page's own screen",
      "a Show menu narrowing the table to the pages that gained views, lost views, kept the same or had none",
    ],
    never: [
      ...NO_MONEY,
      CONVERSIONS_AS_TIMES,
      "search, basket or account pages as a page that moved: only ever together",
    ],
  },
  // A page's own screen, redone (page-screen-redo-plan-2026-11-03.md, step 2; boards 2 and 3, approved 2026-11-03).
  "googleAnalytics.page": {
    about: "one page's own screen: how often it was seen, the visitors who started on it and where they came from, who looks at it, and on a product's page the items added to baskets and bought",
    parts: [
      "the four boxes: on a product's page views, items added to basket, items bought and visits that started here; on any other page views, visits that started here, visitors who bought and how many scrolled to the bottom",
      "views each day, or, as the reader chooses, its time on page or its conversion rate each day",
      "visitors each day, a line for each channel they came by",
      "the websites that sent visitors",
      "who looks at the page: by device, country, age or gender, against the whole website",
      "the busiest days of the week",
      "where visitors came from: a row for each source",
    ],
    never: [
      ...NO_MONEY,
      "people as a count of persons, pages a visit, the page before or links clicked: this page no longer shows them",
    ],
  },
  "googleAnalytics.conversionPages": {
    about: "the pages behind one square of the Conversions map: for one conversion and one group (a channel, a classification, a device or a country), each page its visits that did it came through",
    parts: [
      "the title: the conversion and the group of the square",
      "the table: each page with its visits, the visits that did the conversion, and their share",
    ],
    never: [...NO_MONEY, "the span before: this page holds only the dates chosen"],
  },
  // Screen 4 of the canvas "Products page, three ways" (products-screen-4-plan-2026-11-02.md): visits and items, never money.
  "googleAnalytics.products": {
    about: "the shop's products: the visits left at each of the shop's steps before a sale, and the products bought, left in baskets, and selling more or less",
    // Its figures as the page hands them (page-screen-redo-plan-2026-11-03.md, step 3): the boxes with the period before,
    // the shop's steps, Selling more and Selling less with each product's items bought now and before, the table's page.
    parts: [
      "the four boxes: baskets left behind, checkouts not finished, visits that bought, products added and never bought",
      "Bought or left behind, for the steps and sale the shop picked",
      "the products chart: the view on screen, and the products selling more and selling less than before",
      "the products table: the page of products on screen",
    ],
    // Seen on MoreHandles, 2026-11-02: the writer brought in Referral and Paid Search, which this page never shows.
    never: [...NO_MONEY, "where visits came from: channels, sources and campaigns are on their own pages, never on this one"],
  },
  // Visits (visits-redo-plan-2026-11-03.md, step 2): every figure in visits or views, never people. Written by the Visitor
  // behaviour specialist, as the page is about who visits and what they look at (the plan's question 8, my recommendation).
  // A group's own page, opened from Visits' table (Seven tables made lean, 17 December 2026).
  "googleAnalytics.visitorGroup": {
    writer: "INSIGHTS_BEHAVIOUR",
    about: "one group of visitors' own page, opened from Visits' table: new or returning visitors, a browser, an operating system, an age, a gender or an interest, in the dates, device and country chosen",
    parts: [
      "the title: the group's name, and who its visits come from",
      "the four boxes: its visits against the dates before, from how many people; the share of its visits that were engaged; its conversions, with its conversion rate, as Visits' table shows it: conversions out of visits as a percentage, counting every conversion, not visits that converted; and the Classification its visits start on most, with its share. A group with no visits in the dates shows none",
    ],
    never: [
      ...NO_MONEY,
      "where visits came from: channels, sources and campaigns are on their own pages, never on this one",
      "how this group compares with other groups or the whole website: this page doesn't show them",
    ],
  },
  "googleAnalytics.visitors": {
    writer: "INSIGHTS_BEHAVIOUR",
    about: "Visits: how many visits the website had, new and returning, who made them where Google can tell, what they used, and the classifications people looked at",
    parts: [
      "the four boxes: visits, new visits, returning visits and visits a person, each against the span before",
      "new and returning visits by day, with the span before to compare",
      "what people looked at: each page group's views, Not sorted among them",
      "who visits: the visits of each group in the list chosen (new or returning, age, gender, browser, operating system or interest), against the span before",
      "the table: each group in the list chosen, with its visits, engaged share, conversions and change. Each group opens its own page, with its people and the classification its visits start on most",
    ],
    never: [
      ...NO_MONEY,
      "where visits came from: channels, sources and campaigns are on their own pages, never on this one",
      "conversion rates from this page's lists: they count every conversion, not visits that converted, so a rate can pass 100%",
      "people as a total: the page counts visits, and one person can be new and returning in the same span",
      "asking the reader to sort or group pages: that is done for them",
    ],
  },
  // Tracking health and a check's own page have an eye again since 12 December 2026: the fixed "How it gets fixed" line came off
  // a check's page, and the eye says what to do when pressed (advice-in-ask-hakken-2026-12-12.md). Their figures are built by
  // `eyeData/googleAnalyticsTrackingHealth.ts`. The websites list still carries none (Anthony, 2026-11-03: "We dont need the
  // eye on non website data related pages").
  "googleAnalytics.trackingHealth": {
    about: "Tracking health: the weekly checks on whether Google Analytics counts this website properly. Each check's result is Not right, when some figures are out; No effect, when it found something that changes no figure the reader sees, as visits from other websites are left out and no page shows value; or All good. The checks run once a week on the figures already saved: nothing here is asked of Google, and nothing is for the dates chosen",
    parts: [
      "a line on how things stand: a day with no visits first, as it stops every figure, else how many checks are not right",
      "the four boxes, one for each kind of figure, each saying how far it can be trusted: visits (counted every day, stopped or dropped), where visitors came from (how many in 100 visits Google knows), events (how many of those counted have happened) and pages (each counted once a visit, or too often). Pressing a box narrows the table to its checks",
      "the table: every check with its result, what it found and what it affects, those not right first. Each check opens its own page",
    ],
    never: TRACKING_HEALTH_NEVER,
  },
  "googleAnalytics.trackingHealthCheck": {
    about: "one Tracking health check's own page: what the weekly check found, why it matters and what it affects, then what it names. Its result is Not right, when some figures are out; No effect, when it changes no figure the reader sees; or All good. The check runs once a week on the figures already saved: nothing here is asked of Google",
    parts: [
      "the title: the check's name, what it checks and when it last ran, with its result",
      "what it found, why it matters and what it affects",
      "what it names, when it isn't all good: its events, each with the times it happened in the last 30 days; its addresses, with their visits or events in the last 30 days where the check counts them; or the few pages Google counts most often in one visit. On a check about events, a button to choose which events count, for whoever can change the connection",
    ],
    never: TRACKING_HEALTH_NEVER,
  },
};
