import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import type { StuckKind } from "@/convex/insightsPagesRead";
import { pathOfUrl } from "@/convex/utils/urlParts";
import { pageCentralityEye } from "@/convex/utils/sees/eyeData/centrality";
import type { PageReachRead } from "../../../sites/_components/CentralityPart";
import { aheadFigures } from "./pageRanksFigures";

/**
 * The short figures Insights → Pages → one page hands its eye (15 December 2026; findings in
 * `convex/utils/sees/own/insightsPages.ts`). Each is the figure the page shows, from the page's own reads: a figure the
 * eye names is the figure on the screen. The eye keys every number and cuts long lists, so the page hands its boxes,
 * Clarity's view, the assistants citing it and the searches its table opens on.
 */

type Detail = NonNullable<FunctionReturnType<typeof api.insightsPages.pageDetail>>;
type Keywords = FunctionReturnType<typeof api.insightsPages.pageKeywords>;
type Months = FunctionReturnType<typeof api.insightsPageMonths.pageMonths>;
type Ranks = FunctionReturnType<typeof api.insightsPageRanks.pageRanks>;

/** Part 07's keywords the eye is handed, the most searched first, as the part lists them. */
const MOST_OUTRANKED_KEYWORDS = 15;

/**
 * The searches the eye is handed: the most clicks first, as the table opens, then those shown most of the rest, so a
 * search shown often and clicked little is in its view too.
 */
const MOST_CLICKED_KEYWORDS = 15;
const MOST_SHOWN_KEYWORDS = 10;

/** Each stuck kind's figure in the eye's words (`measures.ts`). Scrolling up and down has none, so the eye leaves it out. */
const STUCK_MEASURES: Partial<Record<StuckKind, string>> = { rage: "ragePercent", dead: "deadPercent", back: "wentBackPercent", errors: "errorPercent" };

/**
 * `comparedWith` names the dates the page's figures are set against: the Compare with chosen, or the period before
 * while none is, so the eye always has something to set them against. `words` gives each stuck kind and assistant the
 * page's own name for it, and `month` names a month ("2026-11" as "November 2026").
 *
 * `months` are the page's last 16 whole months, as its bars show them (16 December 2026: "The eye reads these totals
 * too"): the last whole month and the same month a year back side by side, and every month's four figures.
 */
export function pageEyeData(
  detail: Detail,
  keywords: Keywords | undefined,
  dates: { now: string; comparedWith: string },
  words: { stuck: (kind: StuckKind) => string; engine: (engine: string) => string; month: (month: string) => string },
  months?: Months,
  ranks?: Ranks,
  reach?: PageReachRead | null,
) {
  const { figures, then } = detail;
  const pair = (now: number | null, before: number | null | undefined) => ({ now, before: before ?? null });
  // Each assistant's questions whose newest answer cited the page, as the table lists them (16 December 2026: "latest each").
  const engines = new Map<string, number>();
  for (const row of detail.citations.rows) engines.set(words.engine(row.engine), (engines.get(words.engine(row.engine)) ?? 0) + 1);
  const rows = keywords?.rows ?? [];
  const clicked = [...rows].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, MOST_CLICKED_KEYWORDS);
  const shown = rows.filter((row) => !clicked.includes(row)).sort((a, b) => b.impressions - a.impressions).slice(0, MOST_SHOWN_KEYWORDS);
  return {
    page: pathOfUrl(detail.address),
    title: detail.title,
    dates: dates.now,
    comparedWith: then ? dates.comparedWith : null,
    figures: {
      // A year back Search Console's clicks are every country's, so this year's every country's are set against them.
      clicks: pair(then?.clicksNow !== undefined && then.clicksNow !== null ? then.clicksNow : figures.clicks, then?.clicks),
      impressions: pair(figures.impressions, then?.impressions),
      visits: pair(figures.visits, then?.visits),
      conversions: pair(figures.conversions, then?.conversions),
      // The box counts each question once, however often AI answered it (16 December 2026): the eye names that figure.
      citedQuestions: pair(figures.cited, then?.cited),
    },
    scroll: { pagePercent: figures.scrolled, websitePercent: figures.siteScrolled, visits: figures.clarityVisits },
    stuck: detail.stuck.flatMap((row) => {
      const measure = STUCK_MEASURES[row.kind];
      return measure && row.share !== null && row.siteShare !== null ? [{ name: words.stuck(row.kind), measure, pagePercent: row.share, websitePercent: row.siteShare }] : [];
    }),
    months: monthsOf(months, pair, words.month),
    tracked: trackedOf(ranks),
    // Part 08, as the part shows it, whatever the dates.
    centrality: pageCentralityEye(reach),
    answers: [...engines].map(([name, cited]) => ({ name, cited })),
    questions: detail.citations.questions,
    // Every search's clicks and impressions, so a share or a rate is of them all, not of the few handed.
    keywordTotals: { clicks: rows.reduce((sum, row) => sum + row.clicks, 0), impressions: rows.reduce((sum, row) => sum + row.impressions, 0) },
    keywords: [...clicked, ...shown].map((row) => ({
      name: row.keyword,
      clicks: row.clicks,
      impressions: row.impressions,
      ctrPercent: row.impressions > 0 ? Math.round((row.clicks / row.impressions) * 1000) / 10 : null,
      position: row.position,
    })),
  };
}

/** The page's months as its bars show them, or null while they load or none are kept. */
function monthsOf(
  months: Months | undefined,
  pair: (now: number | null, before: number | null | undefined) => { now: number | null; before: number | null },
  name: (month: string) => string,
) {
  if (!months?.now || !months.year) return null;
  const of = (month: string) => months.months.find((one) => one.month === month);
  const now = of(months.now);
  const year = of(months.year);
  return {
    month: name(months.now),
    yearBack: name(months.year),
    // Search Console's clicks and impressions are the home country's here, as the boxes, Google Analytics' visits and conversions as its own.
    figures: {
      clicks: pair(now?.clicks ?? null, year?.clicks),
      impressions: pair(now?.impressions ?? null, year?.impressions),
      visits: pair(now?.visits ?? null, year?.visits),
      conversions: pair(now?.conversions ?? null, year?.conversions),
    },
    each: months.months.map((one) => ({ name: name(one.month), clicks: one.clicks, impressions: one.impressions, visits: one.visits, conversions: one.conversions })),
  };
}

/**
 * Part 07 as the page shows it (insights-page-tracked-ranks-plan-2026-12-18.md): the keywords where a tracked website is
 * above the page on Google at Visibility's newest check, its four boxes' figures and the websites above it on each.
 */
export function trackedOf(ranks: Ranks | undefined) {
  if (!ranks || ranks.state !== "READY") return null;
  // The boxes' own figures, worked out once for both (`aheadFigures`).
  const boxes = aheadFigures(ranks);
  return {
    checkedOn: ranks.day,
    keywords: ranks.keywords,
    // The boxes as part 07 shows them: its keywords, those a tracked website is above the page on, those the page
    // leads on, and its best position on any of them.
    keywordsWithTracked: boxes.keywords,
    outranked: boxes.outranked,
    youLeadOn: boxes.lead,
    bestPosition: boxes.best?.position ?? null,
    bestKeyword: boxes.best?.keyword ?? null,
    // Tracked websites Visibility hasn't checked yet: no place known, never "not on Google".
    notCheckedYet: ranks.websites.filter((website) => !website.checked).map((website) => website.host),
    rows: ranks.rows.slice(0, MOST_OUTRANKED_KEYWORDS).map((row) => ({
      name: row.keyword,
      volume: row.volume,
      position: row.position,
      checkedOn: row.day,
      // Each website's own check day: a tracked website Visibility checked on another day says so.
      above: row.above.map((standing) => ({ name: standing.host, position: standing.position, checkedOn: standing.day })),
      below: row.below.map((standing) => ({ name: standing.host, position: standing.position, checkedOn: standing.day })),
    })),
  };
}
