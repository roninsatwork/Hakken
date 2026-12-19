import type { SeesScreen } from "../screens";
import { LINKS_KEYWORDS_NEVER, MARKET_MONEY, MARKET_NEVER } from "./never";

/** The agreed SEO term (visibility-seo-terms-2026-11-30.md): a real press on 1 December 2026 still wrote "rival" twice. */
const COMPETITOR_NOT_RIVAL = "the words rival and competitor for a website you track: these pages say tracked website, and organic competitor for a website found ranking for the same keywords";
/** Local's and Reviews' own (4 December 2026): their businesses on Google's map keep the words they had until Anthony says otherwise. */
const LOCAL_NOT_RIVAL = "the word rival: these pages say competitor, and an organic competitor for a website found ranking for the same keywords";

/** Visibility's pages in the eye's screen list (`screens.ts`), by key. */
export const VISIBILITY_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  // Visibility's Overview (the second half's, section 10): its panels, chart and sections top to bottom.
  "visibility.overview": {
    about: "Overview: the website on Google at a glance — its searches ranked for, estimated visitors, links and AI answers at the newest check in the dates, each against the check before them, and beside its tracked websites",
    parts: [
      "the Search panel: searches ranked for with those in the top 3, and visits a month",
      "the Backlink profile panel: website strength, home page strength, links and linking websites",
      "the AI answers panel: searches whose AI Overview names the website, and each assistant naming it",
      "the performance chart: the figures ticked over the dates, the tracked websites on one figure, or this year against last",
      "organic positions: the searches in each band of Google's results",
      "pages by kind and by visits, and the searches by what they are for",
      "the tracked websites: their visitors and searches, and the searches and visits you share",
    ],
    never: MARKET_NEVER,
  },
  // Visibility's Keywords (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): each page's parts top to bottom;
  // their own rules in `own/visibility.ts` (`linksAndKeywords`) set yours against your rivals' at the same check. Backlinks'
  // Summary, Compared with rivals, Link quality, Where links come from, Anchors, Referring IPs and New and lost links came
  // off on 30 November 2026 (backlinks-trim-2026-11-30.md).
  "visibility.keywords": {
    about: "Keywords: every search the website ranks for on Google, with what rose and fell at the newest check, against your tracked websites",
    parts: [
      "the chart: the website's searches by place on Google (top 3, 4 to 10, page two, further down) at each check in the dates",
      "the table: each search with its place, its move, monthly searches, estimated visitors and ranking page",
    ],
    never: LINKS_KEYWORDS_NEVER,
  },
  "visibility.keywordRecord": {
    // Way 3, picked 27 November 2026: every figure from a check follows the dates; the tracked websites sit beside it.
    about: "one search's own screen: where the website and its tracked websites ranked for it at the newest check in the dates chosen, and how that moved",
    parts: [
      "three figures: its position, and Google's estimated searches a month and estimated visits (both estimates, never counts)",
      "the chart: its position and each tracked website's at each check in the dates",
      "the tracked websites on the same search, what's known about the search, and how AI answers ran it",
    ],
    never: LINKS_KEYWORDS_NEVER,
  },
  "visibility.keywordsBands": {
    about: "Keywords › Position bands: the searches on Google's first page, in its top three, on page two and further down, against your tracked websites",
    parts: [
      "three boxes: page one with its top three, page two, and further down",
      "the chart: page one, page two and further down at each check in the dates",
      "the grid of moves between bands at the newest check, the searches that moved, and those just off page one",
    ],
    never: LINKS_KEYWORDS_NEVER,
  },
  "visibility.keywordsNewLost": {
    about: "Keywords › New and lost: the searches gained, up, down and lost at each check in the dates, against your tracked websites",
    parts: [
      "the chart: searches new, up, down and lost at each check",
      "the newest check's moves, one list at a time",
      "the table: each check with its four counts and the net",
    ],
    never: LINKS_KEYWORDS_NEVER,
  },
  // One square of Position bands' grid (visibility-16-eyes, 22 November 2026): its rules in `own/visibilityBandsAndPages.ts`.
  "visibility.keywordsBandsMoved": {
    about: "Keywords › Position bands › one square: the searches that moved from one band of Google's results to another at the newest check, each with where it was and is",
    parts: [
      "the title: the two bands, from and to",
      "the table: each search with its place before and now, its band and its monthly searches, the most searched first",
    ],
    never: [...LINKS_KEYWORDS_NEVER, "the date menu: this page shows the newest check's moves whatever dates are chosen"],
  },
  "visibility.keywordsPages": {
    about: "Keywords › Top pages: the website's pages that rank on Google, each with its searches and estimated visitors, and each classification",
    parts: ["the chart: ranking pages and estimated visitors at each check in the dates", "the table: each page with its kind, estimated visitors, searches, best place and linking websites"],
    never: [...LINKS_KEYWORDS_NEVER, "asking the reader to sort, group or classify pages, or pages not sorted yet: that is done for them"],
  },
  "visibility.pageRecord": {
    // Way 3, picked 27 November 2026: every figure from a check follows the dates; the tracked websites sit beside it.
    about: "one page's own screen: the searches it ranks for at each check in the dates chosen, and how many of them it and its tracked websites have on Google's first page",
    parts: [
      "four figures: the searches it ranks for, its best position, its estimated visits a month (an estimate, known for the newest check only) and the websites whose links still point at it",
      "the chart: how many of its searches it and each tracked website had on page one, at each check in the dates",
      "its searches with their positions and moves, and what's known about the page: its biggest search, folder, strength, the site audit and AI answers",
    ],
    never: LINKS_KEYWORDS_NEVER,
  },
  // Tracked searches joined Organic search on 5 December 2026 (clients-mix-build-plan-2026-12-05.md): the company's own
  // searches, which it adds, pauses and stops there. Its rules in `own/visibilityLinks.ts`.
  "visibility.keywordsTracked": {
    about: "Keywords › Tracked searches: the Google searches this company checks every month for this website, each with its place on Google at the newest check, how it stands and the day it was last checked; some may be paused",
    parts: ["the table: each search with its place on Google, how it stands (top 3, page one, dropping, dropped out, below page one, not found yet, paused) and the day it was last checked"],
    never: [...LINKS_KEYWORDS_NEVER, "the dates chosen: this page has no dates menu, and shows each search at its newest check", "what tracking a search costs"],
  },
  "visibility.keywordsStructure": {
    about: "Keywords › Site structure: the website's sections, each with its pages, searches, top-three places and estimated visitors",
    parts: ["the sections as a map, each sized by its searches", "the table: each section with its pages, searches, top three and estimated visitors"],
    never: LINKS_KEYWORDS_NEVER,
  },
  // Visibility's second half (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): Competitors, AI answers, Brand
  // radar, Reviews and Site audit, each page's parts top to bottom; their own rules in
  // `own/visibility.ts` (the second half's block). Each writer as its prefix below named it. Google results' pages left
  // with the section on 30 November 2026 (google-results-removal-2026-11-30.md).
  "visibility.competitors": {
    writer: "INSIGHTS_MARKET",
    about: "Competitors › Tracked websites (Competitor comparison until 4 December 2026, Side by side until 1 December 2026): this website beside its tracked websites — their organic traffic, organic keywords, referring domains and Domain rank over the last 12 months, where each stands at its newest check, and what each tracked website did last month",
    parts: [
      "the chart: the last 12 months of this website and its tracked websites, by organic traffic, organic keywords, referring domains or Domain rank",
      "the table, Where you stand: each website's organic traffic, up or down since the month before, organic keywords and referring domains",
      "the table, Last month: each tracked website's new keywords, keywords that climbed and fell, and its organic traffic up or down",
    ],
    never: [...MARKET_NEVER, "the dates chosen: this page has no dates menu, its chart is the last 12 months and its moves last month", COMPETITOR_NOT_RIVAL],
  },
  "visibility.competitorsMap": {
    writer: "INSIGHTS_MARKET",
    about: "Competitors › Competitor overview (Market map until 1 December 2026): every website in this one's market by its organic keywords and the organic traffic those bring — this website, its tracked websites and the organic competitors found ranking for the same keywords",
    parts: [
      "the chart, the competitive map: each website a dot, its organic keywords against its organic traffic; its Show menu picks competitors only or every website",
      "the table: each website with who it is, its organic keywords, organic traffic and the keywords it has in common with you; an organic competitor opens its own page",
    ],
    never: [...MARKET_NEVER, "how the market moved: the map shows each website's newest check", COMPETITOR_NOT_RIVAL],
  },
  "visibility.competitorsWebsite": {
    writer: "INSIGHTS_MARKET",
    about: "Competitors › an organic competitor's own page: a website found ranking for some of the same keywords, its organic traffic and organic keywords beside this website's, the keywords you have in common, its average position on them, and a chart setting it beside you and your tracked websites",
    parts: [
      "the line under the title: what kind of website it might be, and the day it was last checked",
      "the four boxes: its organic traffic and organic keywords with yours under each, the keywords in common, its average position on them",
      "the chart: this website beside yours and your tracked websites, by organic traffic, organic keywords or keywords in common",
    ],
    never: [
      ...MARKET_NEVER,
      "which keywords you have in common: only how many is kept",
      "how it moved: the page shows its newest check",
      "Content gap for this website: Content gap lists only what your tracked websites rank for, and this website isn't one of them",
      COMPETITOR_NOT_RIVAL,
    ],
  },
  "visibility.competitorsRival": {
    writer: "INSIGHTS_MARKET",
    about: "Competitors › a tracked website's own page: its organic traffic, organic keywords, referring domains and Domain rank beside this website's, both over the last 12 months, what it did last month beside your tracked websites' average, the keywords you both rank for and who is ahead, and its pages AI answers cite",
    parts: [
      "under its name: whether it ranks above or below you on your tracked keywords, on how many, and the day it was last checked",
      "the four boxes: its figures, with yours under each",
      "the chart: the last 12 months of it and you",
      "last month: its new keywords, keywords that climbed and fell, each beside your tracked websites' average, and its biggest new keyword",
      "the table: the keywords you both rank for, where it is ahead, where you are, or all, with both positions; or its pages AI answers cite",
    ],
    never: [...MARKET_NEVER, "the dates chosen: this page has no dates menu, its chart is the last 12 months and its moves last month", COMPETITOR_NOT_RIVAL],
  },
  "visibility.aiMentions": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "AI answers › Mentions: how each AI assistant treats this website on each question it is measured on, how often each named it, and the answers naming it over the dates",
    parts: [
      "the chart: the answers naming the website, per assistant, in each step of the dates",
      "the table: each question and assistant, named of asked, recommended, and its latest answer",
    ],
    never: [...MARKET_MONEY, "tracked websites named in the answers: this page is about this website only; Share of voice sets it beside its tracked websites"],
  },
  "visibility.aiShare": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "AI answers › Share of voice: how often each AI assistant names this website against its tracked websites, at the newest answers",
    parts: [
      "the note: counted against the websites tracked only",
      "the chart: each website's share of the times the group was named, on each assistant",
      "the table: each website's share on each assistant and on all of them",
    ],
    never: [...MARKET_MONEY, "how the shares moved: this page counts the newest answers"],
  },
  "visibility.radarOverview": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Brand radar › Overview: how often Google's AI Overviews name this website beside its tracked websites, month by month over the last 12 months, and the real questions behind them",
    parts: [
      "the four boxes: AI answers naming you against the month before, how often those questions are asked, your share of voice and place, and your pages cited",
      "the chart: each business's share of voice a month",
      "you against your tracked websites: each business's mentions, change, share, asks and pages cited",
      "the questions: each with how often it is searched, your place, and the tracked websites named",
    ],
    never: [...MARKET_MONEY, "the date menu: this page shows the last 12 months whatever dates are chosen"],
  },
  "visibility.reviews": {
    writer: "INSIGHTS_LOCAL",
    about: "Reviews: every review on the business's Google profiles, and whether each has a reply, beside its competitors over the last 12 months",
    parts: [
      "the four boxes: the rating, new reviews in 12 months, reviews replied to, and 5-star reviews, each beside the competitors",
      "the chart: new reviews and all reviews each month, yours or beside the competitors",
      "the table: every review, newest first",
    ],
    never: [...MARKET_MONEY, "the people who wrote reviews: never name or quote a reviewer", "the date menu: this page shows the last 12 months", LOCAL_NOT_RIVAL],
  },
  // A review's own page has its eye since 12 December 2026: its reply came off the page, and a press on a review still
  // waiting, with words, writes it in the business's voice (advice-in-ask-hakken-2026-12-12.md; `seesAdvice.ts`).
  "visibility.review": {
    writer: "INSIGHTS_LOCAL",
    about: "Reviews › a review's own page: one review of the business, on its Google profile or another review site, shown in full. Its stars beside the profile's average, whether it has a reply or how many days it has waited for one, and the topic it praises with how many of the profile's reviews praise it. It shows this one review, so it has no date menu",
    parts: [
      "the title: who wrote it, whether it has a reply yet, and whether the reviewer is a Local Guide, with a link to open it on Google",
      "the three boxes: its stars beside your average; how long it has waited for a reply, or the day it was replied to; and the topic it praises, with how many of your reviews praise it",
      "the review: its words in full, or that it gave stars only",
    ],
    never: [
      ...MARKET_MONEY,
      "the people who wrote reviews: never name or quote a reviewer",
      "the date menu: this page shows one review",
      "a reply written out: on a review still waiting, with words, a press writes the reply to copy, and nothing else writes one",
      LOCAL_NOT_RIVAL,
    ],
  },
  "visibility.reviewsSay": {
    writer: "INSIGHTS_LOCAL",
    about: "Reviews › Review sentiment: the topics the business's reviews praise and complain about, as its AI read them, beside how often its competitors' reviews mention each, as Google counts them",
    parts: [
      "the four boxes: the topic praised most, the complaints, the competitors' top topic, and the reviews read",
      "the chart: the topics mentioned most, your reviews beside your competitors'",
      "the table: each topic's praise, complaints, competitors' mentions and your newest review naming it",
    ],
    never: [...MARKET_MONEY, "the people who wrote reviews: never name or quote a reviewer", "competitors' praise: their reviews' words aren't kept, so say they mention a topic, never that they praise it", LOCAL_NOT_RIVAL],
  },
  "visibility.reviewsRivals": {
    writer: "INSIGHTS_LOCAL",
    about: "Reviews › Competitor reviews: the business's reviews beside the competitors tracked near the office: how many, how good, how many new in the last 12 months, and how many each replied to",
    parts: [
      "the four boxes: your reviews and your place, the average rating, new reviews in the last 12 months, and the share replied to",
      "the chart: each business's Google reviews at the end of each month over the last 12 months",
      "the table: each business's rating, reviews, new reviews, share replied to and newest review, or its reviews by stars",
    ],
    never: [...MARKET_MONEY, "the people who wrote reviews: never name or quote a reviewer", "the date menu: this page shows the last 12 months whatever dates are chosen", LOCAL_NOT_RIVAL],
  },
  "visibility.audit": {
    writer: "INSIGHTS_TECHNICAL",
    about: "Site audit: what the newest site audit of the website found — its Site health, the crawled pages, and each problem as a count of pages, worst first — with each visit's problems over the last 12 months",
    parts: [
      "the boxes: Site health, crawled pages, errors, warnings and notices",
      "the chart: each visit's problems over the last 12 months, split into errors, warnings and notices",
      "the table: each problem, how serious it is, and its pages",
    ],
    never: [...MARKET_MONEY, "a crawl the website turned away: say only that too little was read to judge"],
  },
  // A page's own site audit, with how easy it is to get to from the website's other pages (19 December 2026).
  "visibility.auditPage": {
    writer: "INSIGHTS_TECHNICAL",
    about: "Site audit › a page: what the newest site audit found on one page of the website, beside a typical page of it, and how easy the page is to get to from the website's other pages",
    parts: [
      "the boxes: page score, page speed, page size and words, each beside a typical page's",
      "the chart: the page's problems at each visit over the last 12 months",
      "harmonic centrality: the page's place among the website's pages, its internal links (other pages that link to it in their words, the menu and footer left out), its fewest clicks from the home page, and the pages that only get there through the menu or footer, with the pages 1, 2 and 3 clicks away",
      "the table: each problem on the page and how serious it is",
    ],
    never: [...MARKET_MONEY, "another page's problems, or a figure the page doesn't show", "milliseconds or bytes: the page says seconds and KB"],
  },
  "visibility.auditLinkers": {
    writer: "INSIGHTS_TECHNICAL",
    about: "Site audit › a page › Pages linking here: every page of the website that links to one page, the menu and footer left out, with the words each links with",
    parts: ["the table: each page that links to it, its link words, its place for how easy it is to get to, 1st the easiest, and its fewest clicks from the home page"],
    never: [...MARKET_MONEY, "menu or footer links: they're left out here", "a page that isn't listed, or a figure the page doesn't show"],
  },

  // Backlinks' lists and records, Local, and Brand radar's Sources, a source website and a question (visibility-16-eyes,
  // 22 November 2026): their rules in `own/visibilityLinkLists.ts`, `own/visibilityLocal.ts` and `own/visibilityRadar.ts`.
  // Each shows the newest check or month whatever dates are chosen, but Rivals' activity, which counts the dates.
  "visibility.backlinksDomains": {
    writer: "INSIGHTS_LINKS",
    about: "Backlinks › Referring domains: every website linking here at the newest check, the strongest first, with two charts of the last 12 months above the list",
    parts: [
      "the chart of referring domains, backlinks and domain rank, a point a month over the last 12 months, beside the tracked websites or last year",
      "the chart of websites that started and stopped linking each month",
      "the table: each website with its domain rank, backlinks, spam score, when it first linked and its status",
    ],
    never: [...LINKS_KEYWORDS_NEVER, "the date menu: this page shows the newest list and the last 12 months whatever dates are chosen", "Organic search's New and lost page for lost backlinks: it counts keywords. Lost backlinks are on Referring domains and each website's own page, with Status set to Lost"],
  },
  "visibility.backlinksDomain": {
    writer: "INSIGHTS_LINKS",
    about: "Backlinks › one linking website: how many backlinks it gives this website, how strong it is against the other websites linking here, and its backlinks listed",
    parts: [
      "the line under its name: when it first linked, its pages with nofollow links and its broken backlinks",
      "the figures: its domain rank, backlinks, referring pages and spam score",
      "the chart: this website beside the 10 strongest websites linking here, by domain rank or backlinks",
      "the table: each backlink listed with the page it's on, the page it links to, its status and when it was first seen",
    ],
    never: [...LINKS_KEYWORDS_NEVER, "the date menu: this page shows the newest list whatever dates are chosen", "Organic search's New and lost page for lost backlinks: it counts keywords. Lost backlinks are on Referring domains and each website's own page, with Status set to Lost"],
  },
  "visibility.backlinksBroken": {
    writer: "INSIGHTS_LINKS",
    about: "Backlinks › Broken backlinks: links from other websites that point at pages of this one that no longer work",
    parts: [
      "the chart of broken backlinks a month over the last 12 months, counted since 23 September 2026, beside the tracked websites",
      "the table: each broken backlink with the page it's on, the page it points at, the error that page gives, its words and the linking website's domain rank",
    ],
    never: [...LINKS_KEYWORDS_NEVER, "the date menu: this page shows the newest list and the last 12 months whatever dates are chosen"],
  },
  "visibility.backlinksLink": {
    writer: "INSIGHTS_LINKS",
    about: "Backlinks › one linking website › one backlink: the link in full, where it sits, its words, whether it passes on rank, and when it was seen",
    parts: [
      "the header: the website it comes from and whether it still links",
      "the details: the page it's on, the page it links to, its words, dofollow or nofollow, where on the page it sits, its spam score, page rank, backlinks from that page, and when it was first and last seen",
    ],
    never: [...LINKS_KEYWORDS_NEVER, "the date menu: this page shows the newest list whatever dates are chosen", "Organic search's New and lost page for lost backlinks: it counts keywords. Lost backlinks are on Referring domains and each website's own page, with Status set to Lost"],
  },
  "visibility.localProfile": {
    writer: "INSIGHTS_LOCAL",
    about: "Local › Google Business Profile (Business profile until 1 December 2026): the office's Google profile, its rating, reviews, photos and place in the local pack beside the competitors tracked, and each detail to put right",
    parts: [
      "the boxes: average rating and photos beside the competitors' averages, reviews with the new ones in the last 30 days, and the searches checked the office is in the local pack for",
      "the chart: rating, photos and searches in the local pack, month by month over the last 12 months, the office beside the competitors tracked",
      "the table, by its Show menu: each detail Google holds on the profile and whether to put it right, the fixes written for it, or the businesses people also look at",
    ],
    never: [...MARKET_MONEY, "what reviews talk about: that is on Reviews, not this page", "the people who wrote reviews: never name or quote a reviewer", "the date menu: this page shows the newest check and the last 12 months whatever dates are chosen", LOCAL_NOT_RIVAL],
  },
  "visibility.localMaps": {
    writer: "INSIGHTS_LOCAL",
    about: "Local › Local rankings (Map rankings until 1 December 2026): where the office ranks on Google Maps for its tracked searches and its most searched keywords that show a local pack, beside the competitors tracked",
    parts: [
      "the chart: the searches the office and each competitor tracked are in the local pack for, and their average local rank, month by month over the last 12 months",
      "the table: each search with its monthly searches, the office's local rank, how that moved since the check before, whether it's in the local pack, and its place on Google's results",
    ],
    never: [...MARKET_MONEY, "who tops the map for each search: that is on each search's own page, which its row opens", "the date menu: this page shows the newest check and the last 12 months whatever dates are chosen", LOCAL_NOT_RIVAL],
  },
  "visibility.localOffices": {
    writer: "INSIGHTS_LOCAL",
    about: "Local › Google Business Profile, every office side by side: each office's profile beside the others, so the weaker one shows, and each search with each office's local rank",
    parts: [
      "the boxes: how many offices, their reviews together with the new ones in the last 30 days, the searches they're in the local pack for, and the details to fix",
      "the offices table: each office with its rating, reviews, replies, photos, local pack searches and details to fix",
      "the searches table: each search with its monthly searches, each office's local rank and who tops the map",
    ],
    never: [...MARKET_MONEY, "the people who wrote reviews: never name or quote a reviewer", "the date menu: this page shows the newest check whatever dates are chosen", LOCAL_NOT_RIVAL],
  },
  "visibility.localMapSearch": {
    writer: "INSIGHTS_LOCAL",
    about: "Local › one search on Google Maps: every business Google Maps showed for one search from the office, in Google's order, with the office's local rank beside them",
    parts: [
      "the boxes: the office's local rank and how it moved since the check before, its place on Google's results, and its rating and reviews beside the local pack's averages",
      "the chart: the office's local rank and the local pack's, month by month over the last 12 months",
      "the table: each business with its local rank, how that moved since the check before, its rating and its reviews",
    ],
    never: [...MARKET_MONEY, "why Google ranks a business where it does: say where it ranks, never guess why", "the date menu: this page shows the newest check and the last 12 months whatever dates are chosen", LOCAL_NOT_RIVAL],
  },
  "visibility.localMarket": {
    writer: "INSIGHTS_LOCAL",
    about: "Local › Local competitors (Local market and Rival activity until 1 December 2026): the businesses like yours near the office, and what the competitors tracked did on Google",
    parts: [
      "the chart: posts and profile changes, month by month over the last 12 months, the office beside the competitors tracked",
      "the table: each business near the office with its distance, rating, reviews and the searches it's in the local pack for, and how many there are in all",
    ],
    never: [...MARKET_MONEY, "what a post says: never quote or sum up a competitor's post", "why a competitor posted or changed its profile: say what happened, never guess why", "the date menu: this page shows the newest check and the last 12 months whatever dates are chosen", LOCAL_NOT_RIVAL],
  },
  "visibility.business": {
    writer: "INSIGHTS_LOCAL",
    about: "Local › one business: a business near the office against this one, its reviews, rating, local ranks, posts and how Google's AI answers name it",
    parts: [
      "the boxes: its rating, reviews, new reviews and replies beside yours when it's a competitor tracked, or its rating, reviews and the searches it's in the local pack for when it isn't",
      "the chart: its posts, reviews, rating and photos month by month over the last 12 months when it's tracked, or its local pack searches and average local rank when it isn't",
      "the table, by its Show menu: its reviews, its posts and profile changes, its local ranks beside yours, the AI answers naming it, or the pages mentioning it",
    ],
    never: [...MARKET_MONEY, "what a post says: never quote or sum up its posts", "the people who wrote reviews: never name or quote a reviewer", LOCAL_NOT_RIVAL],
  },
  "visibility.question": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Brand radar › one question: how often it's asked a month, the businesses Google's AI answer names for it and in what place, and the pages the answer quotes",
    parts: ["the figures: monthly searches and the place you're named in", "the businesses the answer names, in order", "the pages it quotes, with the kind of website each is"],
    never: [...MARKET_MONEY, "the date menu: Brand radar reads the answers once a month, and this page shows the newest month"],
  },
  "visibility.radarSources": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Brand radar › Websites AI cites: the websites Google's AI answers quote when they talk about this kind of work, and whether this business is named beside them",
    parts: [
      "the summary: websites quoted, those in answers naming you, and those beside your tracked websites and never beside you",
      "the table: each website with its kind, the times it's quoted, and how often beside you and beside your tracked websites",
      "your tracked websites' pages quoted most",
    ],
    never: [...MARKET_MONEY, "the date menu: Brand radar reads the answers once a month, and this page shows the newest month"],
  },
  "visibility.website": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Brand radar › one website AI cites: how often Google's AI answers quote it beside this business and beside its tracked websites, its pages quoted and the questions it's quoted for",
    parts: [
      "the figures: times quoted, beside you and beside your tracked websites, and its pages that name you",
      "the businesses quoted beside it",
      "its pages quoted, and the questions it's quoted for, with who each answer names",
    ],
    never: [...MARKET_MONEY, "the date menu: Brand radar reads the answers once a month, and this page shows the newest month"],
  },
};
