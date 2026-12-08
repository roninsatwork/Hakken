/**
 * The side menu of one site: every page, in the order the plan lists them,
 * and which of them exist yet.
 *
 * One shape from day one (docs/plans/active/user-sites-plan.md, Phase 1):
 * a page that is not built yet still appears, greyed and labelled, so
 * nothing moves when it arrives. `built` is the only thing that changes
 * as pages land. Copy lives in `messages/*.json` under `sites.menu`.
 */

export type SitePageGroup = "site" | "radar" | "local" | "reviews" | "keywords" | "competitors" | "backlinks";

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
    | "citedPages"
    | "localMapSearches"
    | "localMarket"
    | "localReviews";
};

// The setup note (`needs`: "No searches tracked yet") left with Google results on 30 November 2026, the last pages that
// needed it (google-results-removal-2026-11-30.md). Generative Search's layout says its own.

// Brand radar's group left with its pages on 26 November 2026 (brand-radar-generative-search-plan-2026-11-26.md).
// Organic search sits straight after Site (Anthony, 27 November 2026: "move organic search on the secondary menu to be the
// secondary nav item under site").
export const SITE_PAGE_GROUPS: SitePageGroup[] = ["site", "keywords", "local", "reviews", "competitors", "backlinks"];

export const SITE_PAGES: SitePage[] = [
  { id: "overview", group: "site", segment: "", built: true },
  // Your assets and Your pages came off on 30 November 2026 (Anthony: "Remove both"): every figure on each was already
  // on another page. Their old addresses forward, Your assets to Overview and Your pages to Pages
  // (docs/plans/active/your-assets-and-pages-removal-2026-11-30.md).
  { id: "siteAudit", group: "site", segment: "audit", built: true },

  // Brand radar's Overview, Websites AI cites and AI Overview gaps moved to Generative Search on 26 November 2026, in
  // a group of their own (brand-radar-generative-search-plan-2026-11-26.md); their old addresses forward there.

  // Mentions, Share of voice and Fan-out queries moved to Generative Search on 24 November 2026
  // (generative-search-mentions-plan-2026-11-24.md, G5; generative-search-share-of-voice-plan-2026-11-24.md, S1;
  // generative-search-fan-out-plan-2026-11-24.md, F1); their old addresses forward there.
  // Sources cited, Businesses recommended and Read but not cited moved to Generative Search's Your pages and Businesses
  // on 25 November 2026 (generative-search-four-pages-plan-2026-11-25.md, F6); their old addresses forward there.
  // Full answers came off on 30 November 2026, and with it the AI answers group (full-answers-removal-plan-2026-11-25.md;
  // Anthony: "Yes, remove it"). A question's page in Generative Search shows the same answers; its old address forwards
  // there. One answer's own page (`ai/answers/answer`) stays.

  // Google results came off on 30 November 2026, all six pages (google-results-removal-2026-11-30.md; Anthony: "Delete the
  // whole section. We don't need it"): each repeated a search's own page, New and lost, Organic competitors or Generative
  // Search's Fan-out queries. Their old addresses forward there. A feature's searches (`google/features/feature`) stays,
  // opened from the Overview.

  // Local: a business's Google profiles, one per office, and where each sits
  // on Google Maps (docs/plans/active/discovery-local-reputation-ai-plan.md, §7). Redone on 1 December 2026 as Google
  // Business Profile, Local rankings and Local competitors (local-redo-plan-2026-12-01.md). Rival activity joined Local
  // competitors, and its address forwards there. Your listings became Citations, a setup page opened from a link at the
  // top of the first and third, so it left the menu (L5). Their addresses stay.
  { id: "localProfile", group: "local", segment: "local", built: true },
  { id: "localMaps", group: "local", segment: "local/maps", built: true, count: "localMapSearches" },
  { id: "localMarket", group: "local", segment: "local/market", built: true, count: "localMarket" },
  // Its reviews, what they say and its competitors' (the same plan, step 2), redone on 1 December 2026 as Reviews, Review
  // sentiment and Competitor reviews (reviews-redo-plan-2026-12-01.md). Their addresses stay.
  { id: "reviewsYours", group: "reviews", segment: "reviews", built: true, count: "localReviews" },
  { id: "reviewsSay", group: "reviews", segment: "reviews/say", built: true },
  { id: "reviewsRivals", group: "reviews", segment: "reviews/rivals", built: true },

  { id: "keywordsAll", group: "keywords", segment: "keywords", built: true, count: "keywords" },
  // Tracked searches, the company's own, which it adds, pauses and stops itself (clients-mix-build-plan-2026-12-05.md;
  // Anthony picked the mix on 5 December 2026). Adding one is a page of its own under it (`keywords/tracked/add`).
  { id: "keywordsTracked", group: "keywords", segment: "keywords/tracked", built: true },
  { id: "keywordsPages", group: "keywords", segment: "keywords/pages", built: true, count: "pages" },
  { id: "keywordsBands", group: "keywords", segment: "keywords/bands", built: true, count: "top3" },
  { id: "keywordsNewLost", group: "keywords", segment: "keywords/new-lost", built: true },
  { id: "keywordsStructure", group: "keywords", segment: "keywords/structure", built: true },

  // Paid search came off on 30 November 2026, both pages (paid-search-removal-2026-11-30.md; Anthony: "lets remove this
  // section next and whatever it buys"). Their old addresses forward to the Overview.

  // Competitor overview, Market map until 1 December 2026, comes first (competitor-overview-plan-2026-12-01.md; Anthony:
  // "make it the first menu option in competitors"). Its address stays.
  { id: "competitorsMap", group: "competitors", segment: "competitors/map", built: true },
  { id: "competitorsSideBySide", group: "competitors", segment: "competitors", built: true },
  { id: "competitorsGap", group: "competitors", segment: "competitors/gap", built: true },
  // Organic competitors and Suggested competitors came off on 1 December 2026 (organic-suggested-removal-2026-12-01.md).
  // Their old addresses forward to Competitor overview, which lists every website found ranking for your keywords.

  // Backlinks was trimmed to Referring domains and Broken backlinks on 30 November 2026 (backlinks-trim-2026-11-30.md;
  // Anthony: "Yes I agree with you"). The other eight pages' old addresses forward to Referring domains, which carries
  // the count Summary did, as Broken backlinks carries Link quality's.
  { id: "backlinksDomains", group: "backlinks", segment: "backlinks/domains", built: true, count: "referringDomains" },
  { id: "backlinksBroken", group: "backlinks", segment: "backlinks/broken", built: true, count: "brokenBacklinks" },

  // Web mentions came off on 30 November 2026, all three pages (web-mentions-removal-2026-11-30.md; Anthony: "Remove where
  // to get listed too"). Their old addresses forward to the Overview.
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
  // Site audit left the dates on 30 November 2026 (site-audit-redo-plan-2026-11-30.md): the newest audit, and its
  // visits over the last 12 months. Rival activity left them on 1 December 2026 (local-redo-plan-2026-12-01.md): it
  // folded into Local competitors, whose chart is the last 12 months.
  // Reviews and Competitor reviews left the dates on 1 December 2026 (reviews-redo-plan-2026-12-01.md): their charts and
  // new reviews are the last 12 months.
  "keywords",
  "keywords/keyword",
  // Organic search › Pages left the dates on 30 November 2026: its chart is the last 12 months, its table the newest check.
  // A page's own screen follows the dates since Way 3 (27 November 2026).
  "keywords/pages/page",
  "keywords/bands",
  "keywords/new-lost",
  // Competitor comparison and a competitor's own page left the dates on 1 December 2026
  // (competitor-comparison-plan-2026-12-01.md): their charts are the last 12 months, their moves last month.
]);

/** Whether the screen at a path follows the date menu, and so draws it. */
export function showsDates(pathname: string, siteId: string): boolean {
  return DATED_SEGMENTS.has(restOf(pathname, siteId));
}

/**
 * The dated screens that read a period itself rather than its days, so custom dates are not offered on them; the address
 * carrying custom dates reads there as the period the website opens on (`periodOrOpening`). Empty since Rival activity,
 * the last, folded into Local competitors on 1 December 2026 (local-redo-plan-2026-12-01.md).
 */
export const PERIOD_ONLY_SEGMENTS: ReadonlySet<string> = new Set<string>([]);

/**
 * The dated screens whose charts always show the last 12 months, a point a month, whatever the dates say
 * (docs/plans/active/monthly-collection-plan-2026-11-30.md, part 2). Rankings are collected once a month, so on these
 * the Daily, Weekly and Monthly menu would change nothing: it isn't offered. Anthony picks the screens one at a time
 * ("lets do one screen at a time, i will pick the next one", 30 November 2026).
 */
export const MONTHLY_CHART_SEGMENTS: ReadonlySet<string> = new Set(["keywords", "keywords/bands", "keywords/new-lost"]);

/** Whether the screen at a path offers the Daily, Weekly and Monthly menu beside its dates. */
export function offersStep(pathname: string, siteId: string): boolean {
  const rest = restOf(pathname, siteId);
  return DATED_SEGMENTS.has(rest) && !MONTHLY_CHART_SEGMENTS.has(rest);
}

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
