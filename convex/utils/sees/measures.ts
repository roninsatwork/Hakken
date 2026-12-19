/**
 * The figures a page's findings may speak of, by the name its query gives them (docs/plans/active/sees-every-page-plan-2026-10-31.md,
 * phase 3): each in plain words, whether it is a count or a percentage, and its key in the panel's words
 * (`ui.hakkenSees.measures.<key>`). A figure not named here is never a finding: a finding in a name the reader does not
 * know is worse than none. One list for every section, so the same figure reads the same way on every page.
 */

import { NEW_LOST_EYE_NEWEST } from "../searchConsoleViews";

export type Measure = {
  /** The words for the writer: "clicks from Google". */
  words: string;
  /**
   * A count or a percentage, which the general rules weigh; a place (a position on Google, lower the better), which they
   * weigh by the places it moved; or a score (a star rating, a spam score), which a page's own rules weigh
   * (ask-hakken-every-chart-page-plan-2026-11-03.md, shared work 5).
   */
  kind: "count" | "percent" | "place" | "score";
  /** A figure where less is better (errors, angry clicks): its rise is the bad news. */
  lessIsBetter?: boolean;
  /** Said with two decimals, as its page shows it (Click rate by position's "1.86"); one otherwise. */
  decimals?: 2;
  /** A percentage's own base, where its row holds it: a click rate is of the impressions, a conversion rate of the visits. */
  weighBy?: string;
  /**
   * A share of a whole (a device's share of the views): a list's shares always add up to the whole, so their average
   * says nothing (it gave "tablet: share 2.8%, against 33.3% on average" on every page). Set only against its own
   * reference where the row holds one: the whole website's (`website…`) or similar pages' (`group…`).
   */
  ofWhole?: boolean;
};

/** Counts, most telling first: a table's main figure is the first of these it holds. */
const COUNTS: Record<string, Measure> = {
  conversions: { words: "conversions", kind: "count" },
  purchases: { words: "purchases", kind: "count" },
  visitsThatDidIt: { words: "visits that converted", kind: "count" },
  clicks: { words: "clicks", kind: "count" },
  visits: { words: "visits", kind: "count" },
  // The SEO Report's box: only Organic Search's visits, so never said as every visit.
  organicVisits: { words: "Organic Search visits", kind: "count" },
  sessions: { words: "visits", kind: "count" },
  views: { words: "views", kind: "count" },
  users: { words: "people", kind: "count" },
  people: { words: "people", kind: "count" },
  estimatedTraffic: { words: "estimated visitors from Google", kind: "count" },
  traffic: { words: "estimated visitors from Google", kind: "count" },
  etv: { words: "estimated visitors from Google", kind: "count" },
  impressions: { words: "impressions", kind: "count" },
  keywords: { words: "searches ranked for", kind: "count" },
  searches: { words: "searches", kind: "count" },
  rankedKeywordsTotal: { words: "searches ranked for", kind: "count" },
  top3: { words: "searches in Google's top 3", kind: "count" },
  pages: { words: "pages", kind: "count" },
  /** Countries and devices' "Countries with a click" (search-console-countries-and-devices-way-1-plan-2026-11-18.md). */
  countries: { words: "countries", kind: "count" },
  /** Countries and devices' devices: each one's share of the country chosen's clicks, never every country's (2026-11-18). */
  deviceClicks: { words: "clicks in the country chosen", kind: "count" },
  /** Demand by Classification's share of the clicks Google ties to a page, never all the country's (2026-11-18). */
  pageClicks: { words: "clicks on your pages", kind: "count" },
  // A tracked row's share of what everything tracked brought (search-console-tracked-way-1-plan-2026-11-18.md): never "of all the clicks".
  trackedKeywordClicks: { words: "clicks from the keywords you track", kind: "count" },
  trackedPageClicks: { words: "clicks on the pages you track", kind: "count" },
  // The SEO Report's quick wins (insights-seo-report-plan-2026-12-07.md): searches Search Console shows the website 4th to 15th for.
  quickWins: { words: "searches where you're 4th to 15th in Google", kind: "count" },
  /** Indexing's pages Google gave a reason for, and the pages it has an answer for (search-console-indexing-v1-plan-2026-11-18.md). */
  notIndexedPages: { words: "pages not in Google", kind: "count" },
  checkedPages: { words: "pages checked", kind: "count" },
  notIndexedClicks: { words: "clicks on pages not in Google", kind: "count" },
  backlinks: { words: "links", kind: "count" },
  referringDomains: { words: "linking websites", kind: "count" },
  linkingWebsites: { words: "linking websites", kind: "count" },
  domains: { words: "linking websites", kind: "count" },
  mentions: { words: "mentions", kind: "count" },
  named: { words: "AI answers naming it", kind: "count" },
  recommended: { words: "AI answers recommending it", kind: "count" },
  cited: { words: "AI answers citing it", kind: "count" },
  reviews: { words: "reviews", kind: "count" },
  volume: { words: "monthly searches", kind: "count" },
  searchVolume: { words: "monthly searches", kind: "count" },
  addToCarts: { words: "basket additions", kind: "count" },
  // A shop's steps, as the Products screen names them.
  bought: { words: "purchases", kind: "count" },
  checkout: { words: "checkouts started", kind: "count" },
  basket: { words: "basket additions", kind: "count" },
  looks: { words: "product views", kind: "count" },
  // The Products screen's steps count looks, not visits: its visits are a list of their own (`visits.looked`).
  looked: { words: "product views", kind: "count" },
  itemsViewed: { words: "product views", kind: "count" },
  itemsPurchased: { words: "products bought", kind: "count" },
  // Products' items (products-screen-4-plan-2026-11-02.md): bought, put in a basket, and put in and not bought.
  itemsBought: { words: "items bought", kind: "count" },
  itemsAdded: { words: "items added to baskets", kind: "count" },
  itemsLeft: { words: "items left in baskets", kind: "count", lessIsBetter: true },
  // Products' four boxes (page-screen-redo-plan-2026-11-03.md, step 3): visits and products, never money.
  basketsLeft: { words: "baskets left behind", kind: "count", lessIsBetter: true },
  checkoutsLeft: { words: "checkouts not finished", kind: "count", lessIsBetter: true },
  visitsThatBought: { words: "visitors who bought", kind: "count" },
  /** A product's items added to baskets and never bought, as a share of those added (pageOwnFindings.ts). */
  leftInBasketPercent: { words: "of the items added were left in baskets", kind: "percent", lessIsBetter: true },
  /** Products put in a basket, every one: what Products' "added but never bought" is a share of (pageOwnFindings.ts). */
  productsAdded: { words: "products added to baskets", kind: "count" },
  productsNeverBought: { words: "products added but never bought", kind: "count", lessIsBetter: true },
  crawled: { words: "pages read by the search engine", kind: "count" },
  inIndex: { words: "pages in the index", kind: "count" },
  errors: { words: "errors", kind: "count", lessIsBetter: true },
  errorClicks: { words: "clicks that hit an error", kind: "count", lessIsBetter: true },
  quickBack: { words: "quick backs", kind: "count", lessIsBetter: true },
  rage: { words: "angry clicks", kind: "count", lessIsBetter: true },
  dead: { words: "dead clicks", kind: "count", lessIsBetter: true },
  brokenBacklinks: { words: "broken links", kind: "count", lessIsBetter: true },
  issues: { words: "problems", kind: "count", lessIsBetter: true },
  // Shared work 5 (ask-hakken-every-chart-page-plan-2026-11-03.md): figures the rules could not name before.
  brandClicks: { words: "clicks on searches for the brand", kind: "count" },
  /** Visits on an average day of a part of the week: Visits' weekends against weekdays (pageOwnFindings.ts). */
  visitsADay: { words: "visits a day", kind: "count" },
  // First named for Insights' pages (ask-hakken-every-chart-page-plan-2026-11-03.md section 9), which went on 4 December
  // 2026; kept, as any page's figures may use the same names. Last, so no other table's main figure changes.
  enquiries: { words: "enquiries", kind: "count" },
  visitors: { words: "visitors", kind: "count" },
  googleVisits: { words: "visits from Google", kind: "count" },
  googleEnquiries: { words: "enquiries from Google", kind: "count" },
  aiVisits: { words: "visits from AI assistants", kind: "count" },
  aiMentions: { words: "times AI answers name it", kind: "count" },
  aiOverviews: { words: "searches showing it in Google's AI Overviews", kind: "count" },
  aiCitedPages: { words: "pages AI assistants cite", kind: "count" },
  findings: { words: "findings", kind: "count" },
  checkedFindings: { words: "findings checked", kind: "count" },
  pagesToChange: { words: "pages the plan would change", kind: "count" },
  pagesGoing: { words: "pages to merge, redirect or remove", kind: "count" },
  // Topical Authority's own (own/insightsTopics.ts, 8 December 2026), in the Topics screens' words.
  topicsCoveredBest: { words: "topics covered best", kind: "count" },
  topicsRankedIn: { words: "topics ranked in", kind: "count" },
  topicCount: { words: "topics", kind: "count" },
  rankingPages: { words: "pages that rank", kind: "count" },
  missingSearches: { words: "searches a month for keywords you miss", kind: "count" },
  keywordsRanked: { words: "keywords ranked for", kind: "count" },
  pageOneKeywords: { words: "keywords on Google's page one", kind: "count" },
  // Topical Maps' own (own/insightsMaps.ts, 11 December 2026), in the Topical Maps screens' words.
  mapPages: { words: "pages on the map", kind: "count" },
  // A key topic's own map, beside the whole website's, and the pages under one page of it: the panel says "1 of the 5 pages
  // on its map" and "8 of the 12 pages under this page", never "pages on the map" for either (Ronins' first press, 11
  // December 2026).
  topicMapPages: { words: "pages on its map", kind: "count" },
  pagesUnder: { words: "pages under this page", kind: "count" },
  pagesToWrite: { words: "pages to write", kind: "count" },
  searchesToWrite: { words: "searches a month for pages to write", kind: "count" },
  mapSearches: { words: "searches a month on the map", kind: "count" },
  pageSearches: { words: "searches the page is for", kind: "count" },
  // The full map's (topical-maps-full-map-plan-2026-12-11.md): a key topic's plan, its links, and a page's links.
  pagesYouHave: { words: "pages you have", kind: "count" },
  planPages: { words: "pages in your plan", kind: "count" },
  planSearches: { words: "searches a month the plan reaches", kind: "count" },
  mapLinks: { words: "links the map needs", kind: "count" },
  linksToAdd: { words: "links to add", kind: "count" },
  pageLinksIn: { words: "links to this page the map needs", kind: "count" },
  pageLinksOut: { words: "links from this page the map needs", kind: "count" },
  // Bing Webmaster's own (own/bing.ts, ask-hakken-every-chart-page-plan-2026-11-03.md section 7): Bing set against Google,
  // its lists' churn, and its money pages. Last, and named for Bing alone, so no other table's main figure changes.
  searchClicks: { words: "clicks from Bing and Google", kind: "count" },
  searchesWithClicks: { words: "keywords that brought clicks", kind: "count" },
  pagesWithClicks: { words: "pages that brought clicks", kind: "count" },
  searchesOnBoth: { words: "keywords on both Bing and Google", kind: "count" },
  moneyPages: { words: "money pages", kind: "count" },
  robotsBlocked: { words: "pages blocked by robots.txt", kind: "count", lessIsBetter: true },
  daysSinceRead: { words: "days since the search engine last read it", kind: "count", lessIsBetter: true },
  // Visibility's second half (own/visibility.ts, ask-hakken-every-chart-page-plan-2026-11-03.md section 10): adverts by
  // their searches and visits, never their cost; rivals above you; the moves, features, AI asks and answers, mentions,
  // reviews and crawls its pages count. Last, so no other table's main figure changes.
  paidKeywords: { words: "searches with adverts", kind: "count" },
  paidTraffic: { words: "visits a month from adverts", kind: "count" },
  sharedKeywords: { words: "searches shared with you", kind: "count" },
  aboveYou: { words: "searches where it ranks above you", kind: "count", lessIsBetter: true },
  searchesChecked: { words: "searches checked", kind: "count" },
  featureShown: { words: "searches where it shows", kind: "count" },
  rankedUp: { words: "searches that moved up", kind: "count" },
  rankedDown: { words: "searches that moved down", kind: "count", lessIsBetter: true },
  newSearches: { words: "new searches ranked for", kind: "count" },
  websites: { words: "websites", kind: "count" },
  aiAsks: { words: "asks of AI a month", kind: "count" },
  questions: { words: "questions", kind: "count" },
  aiAnswers: { words: "AI answers", kind: "count" },
  newReviews: { words: "new reviews", kind: "count" },
  badMentions: { words: "pages speaking badly of it", kind: "count", lessIsBetter: true },
  brokenPages: { words: "broken pages", kind: "count", lessIsBetter: true },
  pagesCrawled: { words: "pages crawled", kind: "count" },
  localPacks: { words: "searches in the local pack", kind: "count" },
  featuredSnippets: { words: "searches whose answer box is one of its pages", kind: "count" },
  // Microsoft Clarity's own (own/clarity.ts, ask-hakken-every-chart-page-plan-2026-11-03.md section 8): visits that hit
  // a problem, and the pages with errors. Worked out by its rules, never a field a page hands. Last, so no other table's
  // main figure changes.
  errorVisits: { words: "visits that hit an error", kind: "count", lessIsBetter: true },
  wentBack: { words: "visits that went straight back", kind: "count", lessIsBetter: true },
  errorPages: { words: "pages with errors", kind: "count", lessIsBetter: true },
  // Search Console's own (own/searchConsole.ts, ask-hakken-every-chart-page-plan-2026-11-03.md section 6): a day's
  // clicks and impressions, inside the dates or at weekends; searches new and lost a day; searches on Google's first
  // page. Worked out by its rules, never a field a page hands. Last, so no other table's main figure changes.
  clicksADay: { words: "clicks a day", kind: "count" },
  impressionsADay: { words: "impressions a day", kind: "count" },
  lostADay: { words: "searches lost a day", kind: "count", lessIsBetter: true },
  newADay: { words: "new searches a day", kind: "count" },
  pageOne: { words: "searches on Google's first page", kind: "count" },
  /** New and lost's own: the searches lost, and those new, on a busy day against the average (own/searchConsole.ts). */
  searchesLost: { words: "searches lost", kind: "count", lessIsBetter: true },
  searchesGained: { words: "new searches", kind: "count" },
  /**
   * Their first-page shares, which are of the newest `NEW_LOST_EYE_NEWEST` of each, not of all of them
   * (search-console-new-and-lost-audit-2026-11-19.md): the first press read "29.8% of all the searches lost" when it was
   * 149 of the newest 500. The words name the number; `measuresWords.test.ts` holds them to the limit.
   */
  newestLost: { words: `newest ${NEW_LOST_EYE_NEWEST} searches lost`, kind: "count", lessIsBetter: true },
  newestGained: { words: `newest ${NEW_LOST_EYE_NEWEST} searches gained`, kind: "count" },
  /** Shown but not clicked's shortfall: the clicks a position's pages are short of what the website usually gets there (own/searchConsoleLowCtr.ts). */
  clicksShort: { words: "clicks short of what you usually get", kind: "count", lessIsBetter: true },
  /**
   * Its pages a Classification holds a share of (own/searchConsoleLowCtr.ts): never "of all the pages", which the first press
   * said of Handles' 21.5% when it was 28 of the 130 pages listed, not of the 6,439 Google showed (20 November 2026).
   */
  lowCtrPages: { words: "pages shown a lot, clicked a little", kind: "count" },
  /**
   * Keyword cannibalisation's own (own/searchConsoleCannibalisation.ts, 20 November 2026): the keywords two pages share, a
   * page's share of a keyword's impressions (the home page left out, as the rule counts them), and the days Google swapped
   * the page it showed most. Named for this page alone, so no other page's figure changes.
   */
  cannibalisedKeywords: { words: "keywords two pages share", kind: "count" },
  keywordsShown: { words: "keywords Google showed", kind: "count" },
  // Keyword cannibalisation's shares leave the home page out, as its rule does (`cannibalisationRule.ts`): said so, as
  // "handles" read 44% on one page while the home page took 88% of its impressions (fix 5, 21 November 2026).
  impressionSharePercent: { words: "share of its impressions, the home page left out", kind: "percent" },
  swaps: { words: "days Google swapped pages", kind: "count", lessIsBetter: true },
  // Insights → Cannibalisation → a pair's page (insights-cannibalisation-plan-2026-12-16.md): the days of the dates in view
  // Google swapped which of the two pages it showed most, and the keywords the pair shares Google showed one page for most.
  swapDays: { words: "days the two pages' lines crossed on the chart", kind: "count", lessIsBetter: true },
  pairKeywords: { words: "keywords the two pages share", kind: "count" },
  // A shared keyword's impressions each of the two pages took, in per cent of the two together: the home page is never one of them.
  pairSharePercent: { words: "share of the two pages' impressions", kind: "percent" },
  // Harmonic centrality (own/insightsCentrality.ts; internal-links-build-plan-2026-12-19.md): a page's links from the
  // words of the website's other pages, its menu and footer left out, and pages counted as one part of a website.
  internalLinks: { words: "internal links", kind: "count" },
  pageCount: { words: "pages", kind: "count" },
  // Insights → Freshness (own/insightsFreshness.ts; sitemap-and-freshness-plan-2026-12-18.md).
  longTailClicks: { words: "long-tail clicks", kind: "count" },
  oldPageClicks: { words: "clicks to pages over a year old", kind: "count" },
  oldLongTailClicks: { words: "long-tail clicks to pages over a year old", kind: "count" },
  // Site audit → a page's own (own/insightsCentrality.ts), by its boxes' names.
  pageScore: { words: "page score, out of 100", kind: "score" },
  loadSeconds: { words: "seconds to load", kind: "score", lessIsBetter: true },
  sizeKb: { words: "KB in size", kind: "count", lessIsBetter: true },
  wordCount: { words: "words", kind: "count" },
  pageProblems: { words: "problems", kind: "count", lessIsBetter: true },
  // Visibility's Backlinks and Keywords (own/visibility.ts, `linksAndKeywords`; ask-hakken-every-chart-page-plan-2026-11-03.md
  // section 10): links gained and lost, the servers links come from, the searches on Google's first page as each Keywords
  // page counts them, and the tracked websites. Last, and named for these pages alone, so no other table's main figure changes.
  // A rival is a tracked website on Visibility (Anthony, 27 November 2026), so the share reads "of all the tracked websites".
  linksGained: { words: "links gained", kind: "count" },
  linksLost: { words: "links lost", kind: "count", lessIsBetter: true },
  linkServers: { words: "servers linking here", kind: "count" },
  pageOneSearches: { words: "searches on Google's first page", kind: "count" },
  rivalsWatched: { words: "tracked websites", kind: "count" },
  // Local listings count rivals' Google profiles, not websites, so they keep the listings table's own name ("Rivals you watch").
  localRivalsWatched: { words: "rivals you watch", kind: "count" },
  // Google Analytics' own (own/googleAnalytics.ts, 2026-11-04): the visits or views a few pages lost or gained, as a share
  // of all a channel or the website lost, and Live's people in the last 30 minutes. Worked out by its rules, never a field.
  visitsLost: { words: "visits lost", kind: "count", lessIsBetter: true },
  // Channels' own (own/googleAnalyticsChannels.ts): what one channel lost or all the others gained, and a website with nothing bought's events.
  visitsGained: { words: "visits gained", kind: "count" },
  boughtLost: { words: "purchases lost", kind: "count", lessIsBetter: true },
  eventsLost: { words: "events lost", kind: "count", lessIsBetter: true },
  events: { words: "events", kind: "count" },
  // The client Dashboard's Bought box, counted as the redone Overview counts it: "100 sales" (own/dashboard.ts).
  sales: { words: "sales", kind: "count" },
  // Overview's own (own/googleAnalyticsOverview.ts): how many times a thing was done, and how many of every 100 visits added to a basket.
  timesDone: { words: "times", kind: "count" },
  addedPerHundred: { words: "visits that added to a basket, for every 100 visits", kind: "score" },
  viewsLost: { words: "views lost", kind: "count", lessIsBetter: true },
  viewsGained: { words: "views gained", kind: "count" },
  peopleInHalfHour: { words: "people in the last 30 minutes", kind: "count" },
  peopleInAMinute: { words: "people in one minute", kind: "count" },
  // Visibility's Local, Brand radar and Backlinks records (own/visibilityLocal.ts, own/visibilityRadar.ts; visibility-16-eyes,
  // 22 November 2026): a profile's photos, posts and details, the map searches a business tops, the businesses nearby, and
  // how often Google's AI quotes a website. Last, and named for these pages alone, so no other table's main figure changes.
  photos: { words: "photos", kind: "count" },
  posts: { words: "posts", kind: "count" },
  postsInAYear: { words: "posts in 12 months", kind: "count" },
  profileDetails: { words: "details on your profile", kind: "count" },
  /** Every office side by side (local-redo-plan-2026-12-01.md): an office's details to put right, fewer the better. */
  detailsToFix: { words: "details to fix", kind: "count", lessIsBetter: true },
  mapFirsts: { words: "top spots on the map", kind: "count" },
  businessesNearby: { words: "businesses of your kind nearby", kind: "count" },
  businessesNamed: { words: "businesses the answer names", kind: "count" },
  // Brand radar says "cited" (its menu, Sources and Overview): the website screen's "times cited", beside you and in all.
  quotes: { words: "times cited", kind: "count" },
  citedBesideYou: { words: "times cited beside you", kind: "count" },
  // "Cited", Brand radar's word since it moved to Generative Search (26 November 2026): "quoted" read as another thing.
  quotedBeside: { words: "times Google's AI named them and cited this website", kind: "count" },
  // A part of a list set against the list on screen, named in the figure itself so the panel's "4 of the 50 links listed
  // here" says which 50 (the second fresh reader, 22 November 2026): never "of all", never a set the reader can't see.
  linksListed: { words: "links listed here", kind: "count" },
  listedClicks: { words: "clicks on the pages listed here", kind: "count" },
  checkedVolume: { words: "searches a month across every search checked on Google Maps", kind: "count" },
  movedVolume: { words: "searches a month for what moved between these bands", kind: "count" },
  citedVolume: { words: "times a month people ask the questions this website answers", kind: "count" },
  postsLast30Days: { words: "posts in the last 30 days", kind: "count" },
  // Local's 12-month charts (local-redo-plan-2026-12-01.md).
  postsLast12Months: { words: "posts in the last 12 months", kind: "count" },
  searchesInLocalPackLastMonth: { words: "searches in the local pack last month", kind: "count" },
  rivalPosts: { words: "posts by your rivals", kind: "count" },
  sitemapPages: { words: "pages in your sitemap", kind: "count" },
  // "Cited", as Brand radar says it (26 November 2026): the writer echoed "quoted pages" from this.
  quotedPages: { words: "pages cited", kind: "count" },
  // Generative Search's own (own/generativeSearch.ts; generative-search-four-pages-plan-2026-11-25.md, F7): the links AI
  // answers gave a page, the times ChatGPT read a page and linked elsewhere, the answers showing a business as a card, and
  // the pages linked in place of yours. Last, and named for these pages alone, so no other table's main figure changes.
  aiLinks: { words: "links from AI answers", kind: "count" },
  readNoLink: { words: "times ChatGPT read one of your pages without linking to it", kind: "count" },
  pageReads: { words: "times ChatGPT read this page", kind: "count" },
  cardShowings: { words: "AI answers that showed it as a card", kind: "count" },
  cardAnswers: { words: "AI answers that showed cards", kind: "count" },
  linkedInstead: { words: "times linked in place of this page", kind: "count" },
  newestAnswers: { words: "newest AI answers named it", kind: "count" },
  answersSoFar: { words: "AI answers so far", kind: "count" },
  // Brand radar's pages in Generative Search (own/brandRadar.ts; brand-radar-generative-search-plan-2026-11-26.md, step
  // 5): searches whose AI Overview cites others, a page's questions, and the websites an AI Overview cites. Last, and
  // named for these pages alone, so no other table's main figure changes.
  overviewSearches: { words: "searches showing an AI Overview", kind: "count" },
  // Named for the set they count, as the panel says "1 of the 8 …" with the measure's own words.
  citingOthers: { words: "searches where the AI Overview cites others", kind: "count" },
  // Brand radar's Overview reads Google's AI Overviews, never the assistants: "pages AI assistants cite" said otherwise.
  overviewCitedPages: { words: "pages Google's AI Overviews cite", kind: "count" },
  citingOthersVolume: { words: "searches a month where the AI Overview cites others", kind: "count" },
  searchesTracked: { words: "searches you track", kind: "count" },
  searchedMonthly: { words: "searches a month", kind: "count" },
  citedQuestions: { words: "questions it's cited for", kind: "count" },
  overviewCites: { words: "websites the AI Overview cites", kind: "count" },
  searchResults: { words: "websites in Google's results", kind: "count" },
  topTenResults: { words: "websites in Google's top 10", kind: "count" },
};

/**
 * Places, lower the better: a search's place on Google or Bing (`position`, Search Console's `averagePosition`). Weighed
 * by the places moved, never as a count, so a move from 9th to 4th reads as a climb.
 */
const PLACES: Record<string, Measure> = {
  position: { words: "place in search results", kind: "place" },
  averagePosition: { words: "place in search results", kind: "place" },
  // Visibility's second half (own/visibility.ts): a search's place set beside another (its best, a rival's), where the
  // higher number is the worse, so its colour turns round. Not one of the general rules' places, which move.
  placeOnGoogle: { words: "place on Google", kind: "place", lessIsBetter: true },
  /** A business's place on Google Maps for one search (local-redo-plan-2026-12-01.md): Local rankings and a search's page. */
  localRank: { words: "local rank on Google Maps", kind: "place", lessIsBetter: true },
};

/** Scores, each on its own scale: weighed by a page's own rules, against before or a rival. */
const SCORES: Record<string, Measure> = {
  // All pages' second box: the whole website's views for each visit, to a tenth.
  pagesAVisit: { words: "pages a visit", kind: "score" },
  rating: { words: "star rating", kind: "score" },
  spamScore: { words: "spam score", kind: "score", lessIsBetter: true },
  domainRank: { words: "domain rank", kind: "score" },
  // A linking page's own strength, from 0 to 100 (backlinks-charts-plan-2026-12-01.md): a backlink's own page.
  pageRank: { words: "page rank", kind: "score" },
  difficulty: { words: "how hard it is to rank for", kind: "score", lessIsBetter: true },
  volatility: { words: "how much the results moved", kind: "score" },
  // First named for Insights' pages (gone 4 December 2026): how many it takes for one enquiry, a visit for each Google click, a strength.
  visitsPerEnquiry: { words: "visits for one enquiry", kind: "score", lessIsBetter: true },
  // The client Dashboard's own (own/dashboard.ts), by its boxes' names: the visits it took for one sale (Bought), or for one
  // event where there's no shop (Events), as the redone Overview says "100 sales" and "events for every 100 visits".
  visitsPerSale: { words: "visits for one sale", kind: "score", lessIsBetter: true },
  visitsPerEvent: { words: "visits for one event", kind: "score", lessIsBetter: true },
  visitorsPerEnquiry: { words: "visitors for one enquiry", kind: "score", lessIsBetter: true },
  googleClicksPerEnquiry: { words: "Google clicks for one enquiry", kind: "score", lessIsBetter: true },
  peoplePerConversion: { words: "people for one conversion", kind: "score", lessIsBetter: true },
  visitsPerHundredClicks: { words: "visits for every 100 Google clicks", kind: "score" },
  strength: { words: "strength in Google's eyes, out of 1,000", kind: "score" },
  // Visibility's second half (own/visibility.ts).
  visitsPerSearch: { words: "estimated visitors for each search ranked for", kind: "score" },
  daysToAnswer: { words: "days to answer a review", kind: "score", lessIsBetter: true },
  onPageScore: { words: "technical score, out of 100", kind: "score" },
  paidVisitsPerSearch: { words: "visits a month for each search with adverts", kind: "score" },
  // Rivals' activity's (own/visibilityLocal.ts): how long a rival has gone without posting on its Google profile.
  daysSincePost: { words: "days since its last post", kind: "score", lessIsBetter: true },
  // Search Console's (own/searchConsole.ts): a click rate under 2%, said as clicks for every 1,000 impressions, since a
  // percentage keeps one decimal and 0.85% against 0.92% read "0.9% against 0.9%".
  clicksPerThousand: { words: "clicks for every 1,000 impressions", kind: "score" },
  // Click rate by position's own (search-console-breakdowns-plan-2026-11-20.md): said as its boxes say it, for every 100
  // impressions with two decimals ("1.86"), never per 1,000 beside boxes per 100.
  clicksPerHundred: { words: "clicks for every 100 impressions", kind: "score", decimals: 2 },
  // Visibility's Backlinks and Keywords (own/visibility.ts, `linksAndKeywords`): how many links each linking website gives,
  // on average, beside a typical rival's (many links from few websites: one site's footer on every page).
  linksPerWebsite: { words: "links from each linking website, on average", kind: "score" },
  // Google Analytics' (own/googleAnalytics.ts, 2026-11-04): its lists count conversions as times, so a rate can pass 100%:
  // said as conversions for every 100 visits, never a percentage (ask-hakken-every-chart-page-plan-2026-11-03.md, section 5).
  conversionsPerHundred: { words: "conversions for every 100 visits", kind: "score" },
  // Campaigns' own (campaigns-new-page-plan-2026-11-05.md, step 8): what was bought, and each thing people did, for every 100 visits.
  boughtPerHundred: { words: "bought for every 100 visits", kind: "score" },
  timesPerHundred: { words: "times for every 100 visits", kind: "score" },
  visitsDidPercent: { words: "of visits did this", kind: "percent" },
  // Campaigns' share of the whole website's sales and conversions, set against their share of its visits.
  shareOfBought: { words: "share of everything bought", kind: "percent" },
  shareOfConversions: { words: "share of all conversions", kind: "percent" },
  // Channels' own (channels-new-page-plan-2026-11-06.md, step 8): a website with nothing bought counts events; what one square holds of its channel; a step's visits that went on.
  eventsPerHundred: { words: "events for every 100 visits", kind: "score" },
  shareOfEvents: { words: "share of all events", kind: "percent" },
  // Services' own (own/googleAnalyticsServices.ts, services-new-page-plan-2026-11-07.md): the services people looked at, some with no events.
  servicesLookedAt: { words: "services people looked at", kind: "count" },
  shareOfChannelBought: { words: "of this channel's purchases", kind: "percent" },
  shareOfChannelEvents: { words: "of this channel's events", kind: "percent" },
  wentOnPercent: { words: "went on to the next step", kind: "percent" },
};

/** Percentages, each weighed by its row's main count. */
const PERCENTS: Record<string, Measure> = {
  // Topical Authority's own (own/insightsTopics.ts, 8 December 2026): your share of a group's or topic's keywords, and a
  // part of topical authority as its screen draws it, each set beside the leading tracked website's.
  keywordShare: { words: "share of the keywords in it you rank for", kind: "percent" },
  partShare: { words: "score on this part", kind: "percent" },
  ctrPercent: { words: "share clicked", kind: "percent", weighBy: "impressions" },
  conversionRatePercent: { words: "conversion rate", kind: "percent", weighBy: "visits" },
  ratePercent: { words: "conversion rate", kind: "percent", weighBy: "visits" },
  scroll: { words: "how far people scroll", kind: "percent", weighBy: "visits" },
  sharePercent: { words: "share", kind: "percent", ofWhole: true },
  engagementRatePercent: { words: "share of engaged visits", kind: "percent" },
  bounceRatePercent: { words: "share of visits that left at once", kind: "percent", lessIsBetter: true },
  // A page's own screen, redone (page-screen-redo-plan-2026-11-03.md, step 2): shares and rates handed as fractions,
  // read as percentages (`pageData.ts`), each beside the whole website's or similar pages' where the page shows it.
  viewsSharePercent: { words: "share of views", kind: "percent", ofWhole: true },
  peopleSharePercent: { words: "share of people", kind: "percent", ofWhole: true },
  boughtRatePercent: { words: "visitors who bought", kind: "percent", weighBy: "visits" },
  scrolledToBottomRatePercent: { words: "scrolled to the bottom", kind: "percent", weighBy: "visits" },
  cameBackRatePercent: { words: "came back later", kind: "percent", weighBy: "visits" },
  // First named for Insights' pages (gone 4 December 2026): enquiries as a share of visits, of the whole and of the market.
  enquiryRatePercent: { words: "enquiry rate", kind: "percent", weighBy: "visits" },
  enquiriesSharePercent: { words: "share of enquiries", kind: "percent", ofWhole: true },
  visitsSharePercent: { words: "share of visits", kind: "percent", ofWhole: true },
  marketSharePercent: { words: "share of the market's visitors from Google", kind: "percent", ofWhole: true },
  namedSharePercent: { words: "share of its answers naming the website", kind: "percent" },
  // Bing Webmaster's (own/bing.ts): Bing's share of a page's or a week's clicks from Bing and Google, and a kind of
  // page's share of each engine's clicks.
  bingSharePercent: { words: "share of its clicks from Bing and Google that came from Bing", kind: "percent", ofWhole: true },
  clicksSharePercent: { words: "share of Bing's clicks", kind: "percent", ofWhole: true },
  // Visibility's second half (own/visibility.ts): worked out by its rules, never a field a page hands.
  aiSharePercent: { words: "of the asks made to AI", kind: "percent" },
  voiceSharePercent: { words: "of the mentions in AI answers", kind: "percent" },
  // Generative Search's Your pages (own/generativeSearch.ts): a website's share of the links AI answers gave.
  linkSharePercent: { words: "of the links in AI answers", kind: "percent" },
  noLinkSharePercent: { words: "of the pages naming it have no link", kind: "percent", lessIsBetter: true },
  // Reviews' (own/visibilityMarket.ts, reviews-redo-plan-2026-12-01.md): the share of a business's reviews replied to, and
  // the share that gave five stars.
  repliedSharePercent: { words: "of its reviews replied to", kind: "percent" },
  fiveStarSharePercent: { words: "of its reviews with five stars", kind: "percent" },
  // Microsoft Clarity's own (own/clarity.ts): each problem as a share of the visits it could happen on, set against the
  // whole website, another device or the span before. Worked out by its rules, never a field a page hands.
  wentBackPercent: { words: "share of visits that went straight back", kind: "percent", lessIsBetter: true, weighBy: "visits" },
  errorPercent: { words: "share of visits that hit an error", kind: "percent", lessIsBetter: true, weighBy: "visits" },
  deadPercent: { words: "share of visits with a dead click", kind: "percent", lessIsBetter: true, weighBy: "visits" },
  ragePercent: { words: "share of visits with an angry click", kind: "percent", lessIsBetter: true, weighBy: "visits" },
  errorClicksPercent: { words: "share of visits with a click that failed", kind: "percent", lessIsBetter: true, weighBy: "visits" },
  // Search Console's (own/searchConsole.ts): a device's or a country's share of one search's or page's clicks from
  // Google, set beside the whole website's.
  ownClicksSharePercent: { words: "of its clicks from Google", kind: "percent", ofWhole: true },
  // Visibility's Backlinks and Keywords (own/visibility.ts, `linksAndKeywords`): shares worked out beside each page's
  // figures (`eyeData/visibilityBacklinks.ts`, `eyeData/visibilityKeywords.ts`), each set against a typical rival's or the share it is of something else.
  nofollowWebsitesPercent: { words: "of linking websites ask Google not to follow their links", kind: "percent" },
  linksSharePercent: { words: "of the links", kind: "percent" },
  pageOnePercent: { words: "of its searches on Google's first page", kind: "percent" },
  top3Percent: { words: "of its searches in Google's top 3", kind: "percent" },
  furtherPercent: { words: "of its searches past Google's second page", kind: "percent", lessIsBetter: true },
  pageTwoPercent: { words: "of its searches on Google's second page", kind: "percent" },
  trafficPercent: { words: "of the estimated visitors from Google", kind: "percent" },
  searchesPercent: { words: "of the searches ranked for", kind: "percent" },
  fellPercent: { words: "of its searches fell at the newest check", kind: "percent", lessIsBetter: true },
  newPercent: { words: "of its searches were new at the newest check", kind: "percent" },
  // Google Analytics' (own/googleAnalytics.ts, 2026-11-04): the share of visits that left at once, as it moved against the
  // span before; and a landing page's visits that left without seeing another page. Worked out by its rules.
  leftAtOncePercent: { words: "share of visits that left straight away", kind: "percent", lessIsBetter: true },
  leftWithoutAnotherPercent: { words: "share who left without seeing another page", kind: "percent", lessIsBetter: true, weighBy: "visits" },
};

export const MEASURES: Readonly<Record<string, Measure>> = { ...COUNTS, ...PERCENTS, ...PLACES, ...SCORES };
/** The counts in the order a table's main figure is chosen. */
export const COUNT_ORDER: readonly string[] = Object.keys(COUNTS);

/** A figure's words for the writer, or the field's own name where it has none. */
export const measureWords = (field: string | number | undefined): string => MEASURES[String(field)]?.words ?? String(field ?? "");
