/**
 * The Visibility screens Ask Hakken reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10: "today it can't
 * read any Visibility list and draws only websites and positions at the newest check"): here, apart from the reads, so
 * the tool's handler names them without reaching a module that defines functions. `overview` is the website's Overview.
 * Built with Visibility's second half; Backlinks, Keywords and Keyword research are read from their own screens' reads
 * once added here. Google results' four screens left with the section on 30 November 2026
 * (google-results-removal-2026-11-30.md), Paid search's and Web mentions' the same day
 * (paid-search-removal-2026-11-30.md, web-mentions-removal-2026-11-30.md).
 */
export const VISIBILITY_SCREENS = [
  "overview",
  "competitors", "competitorsMap", "competitorsRival",
  "aiMentions", "aiShare", "radar",
  "reviews", "reviewsRivals",
  "audit",
] as const;
export type VisibilityScreen = (typeof VISIBILITY_SCREENS)[number];

/** Each screen's address under the website's Visibility section. */
export const VISIBILITY_SEGMENT: Record<VisibilityScreen, string> = {
  overview: "",
  competitors: "competitors", competitorsMap: "competitors/map", competitorsRival: "competitors/rival",
  aiMentions: "ai/mentions", aiShare: "ai/share-of-voice", radar: "radar",
  reviews: "reviews", reviewsRivals: "reviews/rivals",
  audit: "audit",
};

/**
 * The screens whose figures follow the date menu (`sitePages.ts`, `DATED_SEGMENTS`): read over the period asked. The
 * rest show their newest check, or the last 12 months, whatever the dates.
 */
export const VISIBILITY_DATED: ReadonlySet<VisibilityScreen> = new Set([
  "overview", "competitors", "competitorsRival", "aiMentions", "aiShare", "audit",
  // Reviews and Competitor reviews left the dates on 1 December 2026 (reviews-redo-plan-2026-12-01.md).
]);

/** The figures a Visibility line chart can draw for the website and its rivals over time. */
export const VISIBILITY_LINE_MEASURES = ["estimatedVisitors", "searches", "topThree", "linkingWebsites"] as const;
export type VisibilityLineMeasure = (typeof VISIBILITY_LINE_MEASURES)[number];
