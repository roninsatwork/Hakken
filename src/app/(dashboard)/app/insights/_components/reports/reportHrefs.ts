/** Insights' Reports addresses (insights-seo-report-plan-2026-12-07.md, phase 8). */

/** Reports from the menu: it opens the company's first website's list. */
export const REPORTS_FRONT = "/app/insights/reports";

/** Every report written for one website, newest first. */
export const reportsHref = (siteId: string) => `/app/insights/${siteId}/reports`;

/** One report, as it was saved. */
export const reportHref = (siteId: string, reportId: string) => `${reportsHref(siteId)}/${reportId}`;

/**
 * The report's parts whose lists open from a link (`#<part>-details`, `DetailsFold`), each with the key of its title
 * under `insights.reports`. The eye's steps point at them, so a step about the pages that lost clicks opens that list and
 * stays inside Insights (Anthony, 2026-12-06: "a click on an Insights page opens an Insights page"). The eye's first
 * press on Ronins' website's report, 7 December 2026, had nowhere to point, so its four steps were all left off.
 */
export const REPORT_DETAILS = [
  { id: "pages-up-and-down", title: "pages.title" },
  { id: "keywords-won-and-lost", title: "keywords.title" },
  { id: "quick-wins", title: "quickWins.title" },
  { id: "leads", title: "leads.title" },
  { id: "ai-answers", title: "ai.title" },
  { id: "site-health", title: "health.title" },
  { id: "tracked-pages", title: "tracked.title" },
  { id: "how-people-read", title: "reading.title" },
] as const;

/** Where the eye's steps on a report may point: each list on the report, then the website's Topical Authority. */
export function reportEyeLinks(siteId: string, reportId: string, words: (key: string) => string, topics: { label: string; href: string }): Array<{ label: string; href: string }> {
  return [...REPORT_DETAILS.map((part) => ({ label: words(part.title), href: `${reportHref(siteId, reportId)}#${part.id}-details` })), topics];
}
