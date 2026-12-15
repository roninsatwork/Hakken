import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import type { StuckKind } from "@/convex/insightsPagesRead";
import { pathOfUrl } from "@/convex/utils/urlParts";

/**
 * The short figures Insights → Pages → one page hands its eye (15 December 2026; findings in
 * `convex/utils/sees/own/insightsPages.ts`). Each is the figure the page shows, from the page's own reads: a figure the
 * eye names is the figure on the screen. The eye keys every number and cuts long lists, so the page hands its boxes,
 * Clarity's view, the assistants citing it and the searches its table opens on.
 */

type Detail = NonNullable<FunctionReturnType<typeof api.insightsPages.pageDetail>>;
type Keywords = FunctionReturnType<typeof api.insightsPages.pageKeywords>;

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
 * page's own name for it.
 */
export function pageEyeData(
  detail: Detail,
  keywords: Keywords | undefined,
  dates: { now: string; comparedWith: string },
  words: { stuck: (kind: StuckKind) => string; engine: (engine: string) => string },
) {
  const { figures, then } = detail;
  const pair = (now: number | null, before: number | null | undefined) => ({ now, before: before ?? null });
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
      cited: pair(figures.cited, then?.cited),
    },
    scroll: { pagePercent: figures.scrolled, websitePercent: figures.siteScrolled, visits: figures.clarityVisits },
    stuck: detail.stuck.flatMap((row) => {
      const measure = STUCK_MEASURES[row.kind];
      return measure && row.share !== null && row.siteShare !== null ? [{ name: words.stuck(row.kind), measure, pagePercent: row.share, websitePercent: row.siteShare }] : [];
    }),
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
