/**
 * The side menu of one site: every page, in the order the plan lists them,
 * and which of them exist yet.
 *
 * One shape from day one (docs/plans/active/user-sites-plan.md, Phase 1):
 * a page that is not built yet still appears, greyed and labelled, so
 * nothing moves when it arrives. `built` is the only thing that changes
 * as pages land. Copy lives in `messages/*.json` under `sites.menu`.
 */

export type SitePageGroup = "site" | "radar" | "ai" | "google" | "local" | "reviews" | "keywords" | "paid" | "competitors" | "backlinks" | "mentions";

export type SitePage = {
  id: string;
  group: SitePageGroup;
  /** The path under `/app/sites/[siteId]`; empty for the Overview. */
  segment: string;
  built: boolean;
  /** Which of the menu's stored counts sits beside the label. */
  count?:
    | "keywords"
    | "pages"
    | "top3"
    | "referringDomains"
    | "brokenBacklinks"
    | "aiNamed"
    | "trackedSearches"
    | "trackedFanOut"
    | "moves"
    | "suggestions"
    | "citedPages"
    | "yourPages"
    | "localMapSearches"
    | "localMarket"
    | "localRivalPosts"
    | "localListings"
    | "localReviews"
    | "assets";
  /**
   * What the page cannot show anything without, set up by the team for the
   * site: the questions asked of AI assistants, or the searches checked one
   * by one on Google. Unmet, the page shows one note saying so instead of an
   * empty screen (docs/plans/active/sites-ux-updates-plan.md §3, "an empty
   * section says so once"). Never a mark on the menu: Anthony, 2026-09-25,
   * "not on a menu never". A list with every entry paused is still set up:
   * the page keeps its history and says above it that nothing new is coming
   * (docs/plans/active/sites-audit-fixes-plan.md, 4.2).
   */
  needs?: SiteSetup;
};

export type SiteSetup = "questions" | "trackedSearches";

/** The counts in the site's header that say what is set up. */
type SetupCounts = { questionsSetUp: boolean; questionsPaused: boolean; trackedSearches: number; searchesPaused: boolean };

/** Whether a page's setup is in place, from the counts in the site's header: switched on or paused. */
export function setupMet(page: SitePage, counts: SetupCounts): boolean {
  if (page.needs === "questions") return counts.questionsSetUp;
  if (page.needs === "trackedSearches") return counts.trackedSearches > 0 || counts.searchesPaused;
  return true;
}

/** Whether everything a page's setup holds is paused: it still shows what came in before. */
export function setupPaused(page: SitePage, counts: SetupCounts): boolean {
  if (page.needs === "questions") return counts.questionsPaused;
  if (page.needs === "trackedSearches") return counts.searchesPaused;
  return false;
}

// Brand radar's group left with its pages on 26 November 2026 (brand-radar-generative-search-plan-2026-11-26.md).
// Organic search sits straight after Site (Anthony, 27 November 2026: "move organic search on the secondary menu to be the
// secondary nav item under site").
export const SITE_PAGE_GROUPS: SitePageGroup[] = ["site", "keywords", "ai", "google", "local", "reviews", "paid", "competitors", "backlinks", "mentions"];

export const SITE_PAGES: SitePage[] = [
  { id: "overview", group: "site", segment: "", built: true },
  // Every place people can find the business (discovery-local-reputation-ai-plan.md, step 5).
  { id: "assets", group: "site", segment: "assets", built: true, count: "assets" },
  // Every page of the website once, against its sitemap (docs/plans/active/page-groups-plan.md, decision 4).
  { id: "yourPages", group: "site", segment: "your-pages", built: true, count: "yourPages" },
  { id: "siteAudit", group: "site", segment: "audit", built: true },

  // Brand radar's Overview, Websites AI cites and AI Overview gaps moved to Generative Search on 26 November 2026, in
  // a group of their own (brand-radar-generative-search-plan-2026-11-26.md); their old addresses forward there.

  // Mentions, Share of voice and Fan-out queries moved to Generative Search on 24 November 2026
  // (generative-search-mentions-plan-2026-11-24.md, G5; generative-search-share-of-voice-plan-2026-11-24.md, S1;
  // generative-search-fan-out-plan-2026-11-24.md, F1); their old addresses forward there.
  // Sources cited, Businesses recommended and Read but not cited moved to Generative Search's Your pages and Businesses
  // on 25 November 2026 (generative-search-four-pages-plan-2026-11-25.md, F6); their old addresses forward there. Full
  // answers stays until its buyer-question panel has a home (full-answers-removal-plan-2026-11-25.md, C3).
  { id: "aiAnswers", group: "ai", segment: "ai/answers", built: true, needs: "questions" },

  // Wins and losses and Search features read every keyword the site ranks
  // for as well, so they have something to show without tracked searches.
  { id: "googleSearches", group: "google", segment: "google/searches", built: true, count: "trackedSearches", needs: "trackedSearches" },
  // The fan-out queries ticked to check on Google every run: a focused view of
  // the ones among Your searches that came from Fan-out queries (Anthony,
  // 2026-10-03). It says itself when none are ticked, so it needs no setup.
  { id: "googleTrackedFanOut", group: "google", segment: "google/fan-out", built: true, count: "trackedFanOut" },
  { id: "googleMoves", group: "google", segment: "google/moves", built: true, count: "moves" },
  { id: "googleAbove", group: "google", segment: "google/above", built: true, needs: "trackedSearches" },
  { id: "googleFeatures", group: "google", segment: "google/features", built: true },
  { id: "googleQuestions", group: "google", segment: "google/questions", built: true, needs: "trackedSearches" },

  // Local: a business's Google profiles, one per office, and where each sits
  // on Google Maps (docs/plans/active/discovery-local-reputation-ai-plan.md, §7).
  { id: "localProfile", group: "local", segment: "local", built: true },
  { id: "localMaps", group: "local", segment: "local/maps", built: true, count: "localMapSearches" },
  { id: "localMarket", group: "local", segment: "local/market", built: true, count: "localMarket" },
  { id: "localActivity", group: "local", segment: "local/activity", built: true, count: "localRivalPosts" },
  { id: "localListings", group: "local", segment: "local/listings", built: true, count: "localListings" },
  // Its reviews, against rivals', and what they say (the same plan, step 2).
  { id: "reviewsYours", group: "reviews", segment: "reviews", built: true, count: "localReviews" },
  { id: "reviewsSay", group: "reviews", segment: "reviews/say", built: true },
  { id: "reviewsRivals", group: "reviews", segment: "reviews/rivals", built: true },

  { id: "keywordsAll", group: "keywords", segment: "keywords", built: true, count: "keywords" },
  { id: "keywordsPages", group: "keywords", segment: "keywords/pages", built: true, count: "pages" },
  { id: "keywordsBands", group: "keywords", segment: "keywords/bands", built: true, count: "top3" },
  { id: "keywordsNewLost", group: "keywords", segment: "keywords/new-lost", built: true },
  { id: "keywordsStructure", group: "keywords", segment: "keywords/structure", built: true },

  // Phase 5: paid search, read from the ranked-keywords answers already bought.
  { id: "paidSummary", group: "paid", segment: "paid", built: true },
  { id: "paidKeywords", group: "paid", segment: "paid/keywords", built: true },

  { id: "competitorsSideBySide", group: "competitors", segment: "competitors", built: true },
  { id: "competitorsOrganic", group: "competitors", segment: "competitors/organic", built: true },
  { id: "competitorsGap", group: "competitors", segment: "competitors/gap", built: true },
  { id: "competitorsMap", group: "competitors", segment: "competitors/map", built: true },
  { id: "competitorsSuggested", group: "competitors", segment: "competitors/suggested", built: true, count: "suggestions" },

  { id: "backlinksSummary", group: "backlinks", segment: "backlinks", built: true, count: "referringDomains" },
  { id: "backlinksCompared", group: "backlinks", segment: "backlinks/compared", built: true },
  { id: "backlinksQuality", group: "backlinks", segment: "backlinks/quality", built: true, count: "brokenBacklinks" },
  { id: "backlinksWhere", group: "backlinks", segment: "backlinks/where", built: true },
  { id: "backlinksAll", group: "backlinks", segment: "backlinks/all", built: true },
  { id: "backlinksDomains", group: "backlinks", segment: "backlinks/domains", built: true },
  { id: "backlinksAnchors", group: "backlinks", segment: "backlinks/anchors", built: true },
  { id: "backlinksIps", group: "backlinks", segment: "backlinks/ips", built: true },
  { id: "backlinksBroken", group: "backlinks", segment: "backlinks/broken", built: true },
  { id: "backlinksNewLost", group: "backlinks", segment: "backlinks/new-lost", built: true },

  // Web mentions: pages across the web naming the business (discovery-local-reputation-ai-plan.md, step 6).
  { id: "mentionsAll", group: "mentions", segment: "mentions", built: true },
  { id: "mentionsRivals", group: "mentions", segment: "mentions/rivals", built: true },
  { id: "mentionsListed", group: "mentions", segment: "mentions/listed", built: true },
];

/** The part of a path after the site, without its slashes: "keywords/pages" for Top pages. */
function restOf(pathname: string, siteId: string): string {
  const base = `/app/sites/${siteId}`;
  return pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\//, "").replace(/\/$/, "") : "";
}

/**
 * The page a path under the site opens, or the Overview.
 *
 * A record's own screen — a keyword, a page (docs/plans/active/
 * sites-ux-updates-plan.md §3) — sits under the menu page it belongs to, so it
 * answers that page: the longest page path it sits under.
 */
export function sitePageForPath(pathname: string, siteId: string): SitePage {
  const rest = restOf(pathname, siteId);
  const exact = SITE_PAGES.find((page) => page.segment === rest);
  if (exact) return exact;
  const under = SITE_PAGES
    .filter((page) => page.segment !== "" && rest.startsWith(`${page.segment}/`))
    .sort((left, right) => right.segment.length - left.segment.length);
  return under[0] ?? SITE_PAGES[0];
}

/**
 * The same page on another of the company's sites (docs/plans/active/
 * sites-website-switcher-plan.md, W3): Paid keywords on one opens Paid keywords
 * on the next. A record's screen opens the menu page it sits under, since the
 * record belongs to the site being left. `query` carries the shared dates.
 */
export function switchHref(pathname: string, fromSiteId: string, toSiteId: string, query: string): string {
  const segment = sitePageForPath(pathname, fromSiteId).segment;
  return `/app/sites/${toSiteId}${segment ? `/${segment}` : ""}${query}`;
}

/**
 * The screens the date menu changes, and so the only ones it shows on
 * (docs/plans/active/calendar-periods-plan.md, item 11.1; Anthony, 2026-10-20:
 * "ok i agree i get it now"): those that chart or count over the dates chosen,
 * a keyword's and a rival's own screens among them. The rest show the latest
 * check, dated by the header's "Last checked", or — Brand radar and AI demand —
 * monthly figures over the last 12 months, and draw no menu.
 * `src/calendar-periods-drift.test.ts` holds this list to the screens that read
 * the dates.
 */
export const DATED_SEGMENTS: ReadonlySet<string> = new Set([
  "",
  "audit",
  "ai/answers",
  "google/searches",
  "google/moves",
  "google/features",
  "local/activity",
  "reviews",
  "reviews/rivals",
  "keywords",
  "keywords/keyword",
  "keywords/pages",
  // A page's own screen follows the dates since Way 3 (27 November 2026).
  "keywords/pages/page",
  "keywords/bands",
  "keywords/new-lost",
  "paid",
  "competitors",
  "competitors/rival",
  "backlinks",
  "backlinks/quality",
  "backlinks/new-lost",
  "mentions",
  "mentions/rivals",
]);

/** Whether the screen at a path follows the date menu, and so draws it. */
export function showsDates(pathname: string, siteId: string): boolean {
  return DATED_SEGMENTS.has(restOf(pathname, siteId));
}

/**
 * The dated screens that read a period itself rather than its days — reviews, mentions, local activity and rivals'
 * moves ask the server by period — so custom dates are not offered on them; the address carrying custom dates reads
 * there as the period the website opens on (`periodOrOpening`).
 */
export const PERIOD_ONLY_SEGMENTS: ReadonlySet<string> = new Set(["reviews", "reviews/rivals", "mentions", "mentions/rivals", "local/activity", "competitors"]);

/** Whether the screen at a path offers custom dates. */
export function offersCustomDates(pathname: string, siteId: string): boolean {
  const rest = restOf(pathname, siteId);
  return DATED_SEGMENTS.has(rest) && !PERIOD_ONLY_SEGMENTS.has(rest);
}

/** Whether a path is one of the menu's own pages, rather than a record's screen under one. */
export function isSiteMenuPath(pathname: string, siteId: string): boolean {
  const rest = restOf(pathname, siteId);
  return SITE_PAGES.some((page) => page.segment === rest);
}
