import { changeOf, wholeFrom } from "./wholeMoved";
import { isNumber, isRow, type OwnFound, type Row } from "./shared";
import { topicsFindings } from "./insightsTopics";
import { mapLinksFindings, mapPageFindings, mapPlanFindings, mapsFindings } from "./insightsMaps";
import { insightsPageFindings, insightsPageKeywordFindings } from "./insightsPages";
import { insightsCannibalisationPairFindings } from "./insightsCannibalisation";
import { centralityFindings } from "./insightsCentrality";
import { freshnessFindings } from "./insightsFreshness";
import { fairHealth, fairNamedInAi } from "../../seoReportFair";
import type { SeoReportBody } from "../../seoReportShape";

/**
 * The SEO Report's own findings (insights-seo-report-plan-2026-12-07.md, phase 9). It reads the report as it was saved
 * (`reports.body`), which the page hands its eye: each headline figure for the report's 30 days against the 30 before, from
 * every source the website has connected. Each is set against the 30 before and ranked by how far it moved, so the biggest
 * change leads. The report's dates are fixed, so its findings never change once it's written. No database here.
 *
 * A move is kept when it's big enough to trust (`MOVE_LEAST`) on a figure big enough to mean something (`LEAST`), never
 * because the month was quiet. A part whose source isn't connected hands nothing, so nothing is said about it.
 */
const MOVE_LEAST = 0.02;
/** The least a figure must reach, now or before, for its move to be worth saying. Scores and shares have no floor. */
const LEAST: Readonly<Record<string, number>> = { organicVisits: 50, visits: 50, conversions: 5, clicks: 20, aiMentions: 5, quickWins: 10, trackedPageClicks: 20, errorVisits: 10 };
const SPAN = "the 30 days before";

type Measure = { now: number; before: number | null };

const measureOf = (value: unknown): Measure | null => {
  if (!isRow(value) || !isNumber(value.now)) return null;
  return { now: value.now, before: isNumber(value.before) ? value.before : null };
};

/** Each headline figure of the report, by the list and measure it's said under. */
function figuresOf(data: Row): Array<{ list: string; measure: string; figure: Measure | null }> {
  const summary = isRow(data.summary) ? data.summary : {};
  const quickWins = isRow(data.quickWins) ? data.quickWins : {};
  const tracked = isRow(data.trackedPages) ? data.trackedPages : {};
  // As the page shows them: no score from an audit that read too little, no rise that came with more answers.
  const body = data as Partial<SeoReportBody>;
  const reading = isRow(data.reading) ? data.reading : null;
  return [
    // Only Organic Search's visits, so said as such: "visits" alone would read as every visit.
    { list: "analytics", measure: "organicVisits", figure: measureOf(summary.organicVisits) },
    { list: "analytics", measure: "conversions", figure: measureOf(summary.conversions) },
    { list: "searchConsole", measure: "clicks", figure: measureOf(summary.clicks) },
    { list: "ai", measure: "aiMentions", figure: measureOf(fairNamedInAi(body).figure) },
    { list: "searchConsole", measure: "quickWins", figure: measureOf(quickWins.count) },
    { list: "trackedPages", measure: "trackedPageClicks", figure: measureOf(tracked.clicks) },
    { list: "siteHealth", measure: "onPageScore", figure: measureOf(fairHealth(body).score) },
    ...(reading ? [
      { list: "clarity", measure: "visits", figure: measureOf(reading.visits) },
      { list: "clarity", measure: "scroll", figure: measureOf(reading.scroll) },
      { list: "clarity", measure: "errorVisits", figure: measureOf(reading.broke) },
    ] : []),
  ];
}

export function seoReportFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  for (const { list, measure, figure } of figuresOf(data)) {
    if (!figure || figure.before === null || figure.before <= 0) continue;
    if (Math.max(figure.now, figure.before) < (LEAST[measure] ?? 0)) continue;
    const change = changeOf(figure.now, figure.before);
    if (Math.abs(change) < MOVE_LEAST) continue;
    found.push(wholeFrom(list, measure, figure.now, figure.before, Math.min(2, Math.abs(change)), SPAN));
  }
  return found.sort((a, b) => b.score - a.score);
}

export const INSIGHTS_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "insights.seoReport": { general: false, find: seoReportFindings },
  // Topical Authority (8 December 2026): Topics, Every topic and a group's page read the same short figures, a topic its own.
  "insights.topics": { general: false, find: topicsFindings },
  "insights.everyTopic": { general: false, find: topicsFindings },
  "insights.topicGroup": { general: false, find: topicsFindings },
  // Topical Maps (11 December 2026): its front page, Every page and a key topic's map read the same short figures, a page its own.
  "insights.topicalMaps": { general: false, find: mapsFindings },
  "insights.mapPages": { general: false, find: mapsFindings },
  "insights.topicalMap": { general: false, find: mapsFindings },
  "insights.mapPage": { general: false, find: mapPageFindings },
  "insights.mapPlan": { general: false, find: mapPlanFindings },
  "insights.mapLinks": { general: false, find: mapLinksFindings },
  // Pages (15 December 2026): one page's figures from every section, joined.
  "insights.page": { general: false, find: insightsPageFindings },
  // A page's keyword (18 December 2026): where the website and each tracked website rank on Google for it.
  "insights.pageKeyword": { general: false, find: insightsPageKeywordFindings },
  // Cannibalisation (16 December 2026): a pair of pages Google showed for the same keywords, each page's figures beside.
  "insights.cannibalisationPair": { general: false, find: insightsCannibalisationPairFindings },
  // Harmonic Centrality (19 December 2026): how easy each page of a website is to get to, and one group of a big one's.
  "insights.centrality": { general: false, find: centralityFindings },
  "insights.centralityGroup": { general: false, find: centralityFindings },
  // Freshness (19 December 2026): which pages nobody has changed in a year, and what Google still sends them.
  "insights.freshness": { general: false, find: freshnessFindings },
};
