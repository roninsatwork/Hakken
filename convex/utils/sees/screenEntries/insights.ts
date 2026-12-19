import type { SeesScreen } from "../screens";

/**
 * Insights' pages in the eye's screen list (`screens.ts`): the SEO Report (insights-seo-report-plan-2026-12-07.md, phase
 * 9). Its writer is the Insights: SEO Report Agent, handed the report as it was saved, so the eye speaks of the month the
 * report covers and never of figures written since. The Reports list shows no one website's figures: its eye is chat only.
 *
 * Topical Authority's four pages (8 December 2026) are written by the Insights: Topical Authority specialist, from the
 * month's topic map: Google's rankings for every keyword in each topic, for the website and every website it tracks.
 */
const TOPICS_NEVER = [
  "money: what a topic or a keyword is worth",
  "visits, clicks or conversions: the map measures where Google ranks the website, not who came",
  "a figure the page doesn't show, or a topic that isn't on it",
  "writing the page for them: the eye says what's missing and where, and the client writes it",
] as const;
const MAPS_NEVER = [
  "money: what a page or a search is worth",
  "visits, clicks or conversions: the map says which pages a topic needs and which the website has, not who came",
  "a page that isn't on the map, or a figure the page doesn't show",
  "writing the page for them: the eye says what's missing and why, and the client writes it",
] as const;
const MAPS_PARTS = [
  "the four boxes: the share of the map's searches where Google shows the website on its first page, pages the website has with those that need work, pages to write and pages a person set",
  "the map: the key topics, their groups and their pages, each opening the level under it, with the pages that sell on one side and the guides and case studies on the other",
  "the pages to improve and to write that are searched most, the first in the plan, and the guides and case studies still to write",
];
const CENTRALITY_PARTS = [
  "the four boxes: the pages counted, those 1 click from the home page, those 2 or 3 clicks, and those nothing links to or 4 or more clicks away",
  "the map: the home page in the middle and every page further out the more clicks it takes to get there, or a dot for each classification on a big website",
  "the table: each page's place, 1st the easiest to get to, its fewest clicks from the home page, its internal links and its clicks from Google",
];
const CENTRALITY_NEVER = [
  "money: what a page or a click is worth",
  "that a link will move the page up Google by itself: it makes the page easier to get to, for people and for Google",
  "menu or footer links as internal links: they're left out here",
  "a page that isn't on the website, or a figure the page doesn't show",
  "changing the pages for them: the eye says which page should link to which, and the client adds it",
] as const;
export const INSIGHTS_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  // Insights → Pages → one page (insights-pages-plan-2026-12-15.md): what every section saved about one page, written
  // by the Page decisions specialist, whose discipline is what to do with each page.
  "insights.page": {
    writer: "INSIGHTS_PAGE_DECISIONS",
    about: "one page of a website, with what every section saved about it in the dates chosen: Google's clicks and the searches it's shown for, its visits and conversions, how far down people scroll it and where they get stuck, and the tracked questions whose AI answers cited it",
    parts: [
      "the four boxes: clicks from Google in the home country, conversions on the page, how far down people scroll it and the tracked questions whose AI answers cited it, each question once, with how many of their answers cited it",
      "bars of its last 16 whole months, whatever the dates chosen: one figure at a time, the last whole month and the same month a year back in colour, clicks and impressions from Search Console in the home country, as the boxes, visits and conversions from Google Analytics",
      "the chart of its clicks, impressions, visits and conversions each day in the dates chosen",
      "Google Analytics' chart of the visits that started on the page, one line for each channel",
      "Microsoft Clarity's view of where visitors get stuck, beside the whole website, and how far down they scroll each week, as bars weighted by visits",
      "the newest AI answer from each assistant to each question that cited the page, with how many answers cited it in all",
      "the tracked websites on Google for the page's keywords, from each website's newest check in Visibility whatever the dates chosen: how many of the page's keywords a tracked website is on Google for, how many a tracked website is above the page on, how many the page leads every tracked website on, the page's best position on any of them, and a row for each keyword with the page and the websites above and below it",
      "harmonic centrality, whatever the dates chosen: the page's place among the website's pages for how easy it is to get to, its internal links (other pages that link to it in their words, the menu and footer left out) beside a typical page's, its fewest clicks from the home page and the pages that only get there through the menu or footer",
      "the searches Google showed the page for: clicks, impressions, share clicked and average place",
    ],
    never: [
      "money: what the page, a visit or a conversion is worth",
      "another page of the website, or a figure the page doesn't show",
      "writing the page for them: the eye says what to change and where, and the client changes it",
    ],
  },
  // Insights → Pages → a page → a keyword (insights-page-tracked-ranks-plan-2026-12-18.md, 18 December 2026): opened from
  // the page's part 07, where the website and every tracked website rank on Google for one keyword.
  "insights.pageKeyword": {
    writer: "INSIGHTS_PAGE_DECISIONS",
    about: "one keyword a page of the website ranks for, with where the website and each of its tracked websites rank on Google for it at Visibility's newest check, whatever the dates chosen",
    // Read with Visibility's keyword screen's rules, from the same shape, so the two never disagree (`keywordEyeData`).
    parts: [
      "the four boxes: the website's position, the top position of any tracked website, how many tracked websites are above the website, and how many times a month people search for it on Google",
      "a dot for each website at its position on Google, the website's own in orange",
      "a table of the page Google showed for each website, its position, how many places it's above the website and the day Visibility checked it",
    ],
    never: [
      "money: what the keyword, a visit or a conversion is worth",
      "another keyword, or a figure the page doesn't show",
      "a tracked website's page as one the client can change: only the client's own page is theirs",
      "writing the page for them: the eye says what to change and where, and the client changes it",
    ],
  },
  // Insights → Cannibalisation → a pair's own page (insights-cannibalisation-plan-2026-12-16.md, 16 December 2026): two
  // pages Google showed for the same keywords, joined with what every section saved about each.
  "insights.cannibalisationPair": {
    writer: "INSIGHTS_CANNIBALISATION",
    about: "two pages of a website that Google showed for the same keywords in the dates chosen, each page getting at least 1 in 10 of a keyword's impressions, the home page and searches for the website's own name left out, with what every section saved about each page",
    parts: [
      "the four boxes: the keywords the two pages share, URL changes (each keyword's days Google changed the page it showed most, added up), the keywords your website is on Google's first page for, and the keywords tracked in Visibility where a tracked website ranks above your website",
      "the chart of each page's impressions or average position each day, for every keyword they share or those ticked, from the last 90 days Search Console keeps a day at a time",
      "the two pages side by side: each page's clicks from Google, visits, conversions, scroll depth and the tracked questions whose AI answers cited it",
      "each page's title, main heading, words on the page, its place on the topical map and the links to it from the website's other pages, from its last read",
      "the keywords they share: impressions, clicks, URL changes, average position and the page Google showed most",
    ],
    never: [
      "money: what a page, a visit or a conversion is worth",
      "a page of the website other than these two, or a figure the page doesn't show",
      "URL changes for dates past the last 90 days: they aren't counted, never guessed",
      "the word swaps: say URL changes for the boxes' and the table's count, as the page does, and the days the two pages' lines crossed for the chart's",
      "the word showings: always say impressions, as the page does",
      "writing the pages for them: the eye says which page should own the keywords, what to change and where, and the client changes it",
    ],
  },
  // Insights → Harmonic Centrality (internal-links-build-plan-2026-12-19.md, 19 December 2026): how easy each page of a
  // website is to get to from its other pages, and one group of a big website's pages.
  "insights.centrality": {
    writer: "INSIGHTS_TECHNICAL",
    about: "how easy it is to get to each page of a website from its other pages, its menu and footer left out, beside the clicks Google sent each page in the last whole month",
    parts: CENTRALITY_PARTS,
    never: CENTRALITY_NEVER,
  },
  "insights.centralityGroup": {
    writer: "INSIGHTS_TECHNICAL",
    about: "how easy it is to get to each page in one group of a big website's pages from the website's other pages, its menu and footer left out, beside the clicks Google sent each in the last whole month",
    parts: CENTRALITY_PARTS,
    never: CENTRALITY_NEVER,
  },
  // Insights → Freshness (sitemap-and-freshness-plan-2026-12-18.md, 19 December 2026): written by the specialist whose
  // discipline is what to do with each page. On a press the words of the old pages shown most are read too (`seesOldPages.ts`).
  "insights.freshness": {
    writer: "INSIGHTS_PAGE_DECISIONS",
    about: "when each page of a website last changed, by the dates in its sitemap, and which old pages people still find on Google",
    parts: [
      "the four boxes: the pages over a year old, the clicks Google sent them, their clicks from searches of 5 words or more, and the pages changed in the last 3 months",
      "the chart: the pages, their clicks or their impressions by how long since each page changed",
      "the table: each page with the day it last changed, its clicks, how they moved, its impressions and its long-tail clicks",
    ],
    never: [
      "money: what a page or a click is worth",
      "that changing a page's date moves it up Google: only changing what it says helps a reader",
      "that a page is out of date because of its age alone: an old page can still be right, so say it only of words the page itself shows",
      "what a Google update did to the website",
      "a page that isn't on the website, or a figure the page doesn't show",
      "changing the pages for them: the eye says which page to look at and what's out of date on it, and the client changes it",
    ],
  },
  "insights.seoReport": {
    writer: "INSIGHTS_SEO_REPORT",
    about: "a website's monthly SEO Report: its last 30 days set against the 30 before, from every section's saved figures, written once a month and kept as written",
    parts: [
      "the executive summary and its four boxes: Organic Search visits, conversions, clicks in Google and how often AI answers named the website",
      "Google's core updates in the report's dates, and how much Google's results moved each day",
      "the leaderboards: the website against every website it tracks on domain rank, Google traffic, keywords in the top 3 and AI Overview mentions",
      "Performance: Google Analytics' and Search Console's figures day by day over 90 days, against the 90 before",
      "pages up and down in Google clicks, keywords won and lost, and quick wins 4th to 15th in Google",
      "leads by channel, AI answers by assistant, site health and the pages Google hasn't indexed",
      "the tracked pages' clicks, and how far down people read the busiest pages in Microsoft Clarity",
    ],
    never: [
      "money: what anything was worth or earned",
      "a figure from after the report's dates: the report is kept as it was written",
      "a source the website hasn't connected: its part says so, and there's nothing to say about it",
      "advertising spend, CRM or won deals: the report measures only what the sources measure",
    ],
  },
  "insights.topics": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "a website's topic map: every topic its keywords fall into, and how much of each it ranks for against every website it tracks",
    parts: [
      "the four boxes: topics, topics it ranks in, topics it covers best and pages that rank",
      "the map: each topic group and how much of it the website covers against the best tracked website",
      "the topics it misses: the searches a month it has no page ranking for",
    ],
    never: TOPICS_NEVER,
  },
  "insights.everyTopic": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "every topic on a website's topic map in one list, with its share of each topic's keywords and the website that leads it",
    parts: ["the list of topics: its share of each one's keywords, the leader's share and the searches it misses"],
    never: TOPICS_NEVER,
  },
  "insights.topicGroup": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one group of topics on a website's topic map: each topic in it, its share of the keywords and who leads",
    parts: [
      "the group's topics: its share of each one's keywords, the leader's share and the searches it misses",
    ],
    never: TOPICS_NEVER,
  },
  // Topical Maps (topical-maps-build-plan-2026-12-10.md, step 7), written by the same specialist, from the website's map:
  // the pages each key topic needs, which the website has and the searches a month for each.
  "insights.topicalMaps": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "a website's topical maps: the pages each of its key topics needs on the website, which it has and which it still has to write",
    parts: MAPS_PARTS,
    never: MAPS_NEVER,
  },
  "insights.mapPages": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "every page on a website's topical maps in one list: each one's key topic, kind, whether the website has it and its searches a month",
    parts: ["the list of pages: pages that sell, with their guides and case studies folded under them", ...MAPS_PARTS.slice(0, 1)],
    never: MAPS_NEVER,
  },
  "insights.topicalMap": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one key topic's map: its main page, the pages that sell under it and the guides and case studies under those, with which the website has",
    parts: MAPS_PARTS,
    never: MAPS_NEVER,
  },
  "insights.mapPage": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one page on a key topic's map: whether the website has it, needs to improve it or needs to write it, why it's there, the searches it's for, its place on Google, its month in the plan and its links",
    parts: [
      "the four boxes: searches a month, searches the website shows for or its place, its page or closest page or the page it sends readers to, and its month in the plan",
      "for a page to improve, its place on Google month by month",
      "the links it should get from the map's other pages and give to them, with the words for each and whether the website has it",
      "why it's on the map, and whether a person set the page it has",
      "the searches it's for: each one's searches a month and the website's average place on Google over the last 3 months",
    ],
    never: [...MAPS_NEVER, "a search that isn't in the page's list"],
  },
  "insights.mapPlan": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one key topic's plan: the order to write and improve the pages on its map, a month at a time, at the pages a month set for the whole website",
    parts: [
      "the four boxes: pages in the plan, the months it takes, its first month and the searches a month it reaches",
      "the searches a month the pages each month reach, split into pages to improve and pages to write",
      "every page in the plan with its month, whether it's to write or improve, its kind and its searches",
    ],
    never: [...MAPS_NEVER, "a date a page will reach Google's first page: the plan says when to write it, not when Google will show it"],
  },
  "insights.mapLinks": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one key topic's links: which pages on its map should link to which, the words each link should use and whether the website has the link",
    parts: [
      "the three boxes: links the map needs, links the website has and links to add, with those on pages still to write",
      "the links each page needs from the map's other pages, the pages that need the most first",
      "every link with the page it goes on, the page it goes to, its words and whether the website has it",
    ],
    never: [...MAPS_NEVER, "a link from another website: these are links between the website's own pages"],
  },
};
