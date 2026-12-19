import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { updatesAsked, type ChartUpdates } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import { formatNumber } from "../../../sites/_components/siteFormat";

/**
 * A chart of pages' Google updates on Insights → Pages (`insightsUpdateChanges.pagesUpdates`): clicks and impressions from
 * Search Console, visits and conversions from Google Analytics, each its own line, as they can't be added together.
 */
export function pagesUpdates(of: { siteId: Id<"companyWebsites">; period: CalendarPeriod; keys: readonly string[] }, measures: ReadonlyArray<{ key: "clicks" | "impressions" | "visits" | "conversions"; noun: string }>): ChartUpdates | undefined {
  if (of.keys.length === 0) return undefined;
  return {
    source: updatesAsked(api.insightsUpdateChanges.pagesUpdates, { siteId: of.siteId, period: of.period, keys: [...of.keys] }),
    lines: measures.map(({ key, noun }) => ({ key, noun: inSentence(noun), moves: "count", count: (parts) => parts[key] ?? Number.NaN, say: formatNumber })),
  };
}
