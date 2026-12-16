import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { daysSwapped } from "@/convex/utils/cannibalisationPairs";

/**
 * The short figures Insights → Cannibalisation → a pair's page hands its eye (insights-cannibalisation-plan-2026-12-16.md;
 * findings in `convex/utils/sees/own/insightsCannibalisation.ts`). Each is a figure the page shows, from the page's own
 * reads: a figure the eye names is the figure on the screen.
 */

type Detail = FunctionReturnType<typeof api.insightsCannibalisation.pairDetail>;
type Days = FunctionReturnType<typeof api.insightsCannibalisation.pairDays>;

/** The shared keywords the eye is handed, the most impressions first, as the table opens. */
const MOST_KEYWORDS_HANDED = 15;

const round1 = (value: number) => Math.round(value * 10) / 10;

/** `days` is the chart's read for every keyword the two share; undefined while it loads or when it failed. */
export function pairEyeData(detail: Detail, days: Days | undefined, dates: string) {
  const pair = detail.pair;
  if (!pair) return null;
  const { row, keywords, visibility } = pair;
  const most = { a: 0, b: 0, both: 0 };
  for (const keyword of keywords) most[keyword.shownMost] += 1;
  const { sections, figures } = detail;
  const both = (field: "clicks" | "visits" | "conversions" | "scrolled" | "cited") => ({ a: figures.a?.[field] ?? null, b: figures.b?.[field] ?? null });
  return {
    a: row.a.path,
    b: row.b.path,
    dates,
    keywords: row.keywords,
    impressions: row.impressions,
    pageOne: row.pageOne,
    trackedChecked: visibility.checked,
    trackedAbove: visibility.above,
    shownMost: most,
    swapDays: days ? daysSwapped(days.days.map((day) => ({ a: day.a.impressions, b: day.b.impressions }))) : null,
    daysHeld: days ? days.days.length : null,
    figures: {
      clicks: both("clicks"),
      ...(sections.analytics ? { visits: both("visits"), conversions: both("conversions") } : {}),
      ...(sections.clarity ? { scroll: both("scrolled") } : {}),
      ...(sections.generative ? { citedQuestions: both("cited") } : {}),
    },
    topKeywords: [...keywords].sort((left, right) => right.impressions - left.impressions).slice(0, MOST_KEYWORDS_HANDED).map((keyword) => ({
      name: keyword.keyword,
      impressions: keyword.impressions,
      clicks: keyword.clicks,
      aPercent: keyword.impressions > 0 ? round1((keyword.a.impressions / keyword.impressions) * 100) : null,
      swaps: keyword.swaps,
      position: keyword.position,
    })),
  };
}
