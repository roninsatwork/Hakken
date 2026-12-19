"use client";

import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { AnalyticsUpdateLines } from "@/convex/googleAnalyticsUpdateChanges";
import { partOf, together, updatesFrom, type ChartUpdates, type UpdateLine } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import { formatNumber } from "../../sites/_components/siteFormat";
import { useAnalyticsArgs } from "./useAnalytics";

export { inSentence, partOf };

/** A count, or a count for every so many of something, as a chart's Google updates say it. */
export function analyticsLine(line: Pick<UpdateLine, "key" | "noun" | "count"> & Partial<UpdateLine>): UpdateLine {
  const rate = line.per !== undefined;
  return { moves: rate ? "rate" : "count", say: rate ? (value) => value.toFixed(1) : formatNumber, ...line };
}

/**
 * A Google Analytics chart's Google updates (`convex/googleAnalyticsUpdateChanges.ts`): what its lines are, and how each
 * one's figure is worked out from what was added up. Several lines of one figure are also added up together, as the change
 * over the chart; `apart` is for lines that can't be.
 */
export function useAnalyticsUpdates(): (ask: { lines: AnalyticsUpdateLines; events?: readonly string[]; drawn: readonly UpdateLine[]; also?: readonly UpdateLine[]; /** All of them as one, where the lines can't simply be added up. */ together?: UpdateLine }) => ChartUpdates {
  const t = useTranslations("sites.googleUpdates");
  const { siteId, device, ...rest } = useAnalyticsArgs();
  const country = "country" in rest ? rest.country : undefined;
  return ({ lines, events, drawn, also = [], together: whole }) => ({
    source: updatesFrom(api.googleAnalyticsUpdateChanges.analyticsUpdates, { siteId, device, ...(country ? { country } : {}), lines, ...(events?.length ? { events: [...events] } : {}) }),
    lines: [...drawn, ...also],
    ...(drawn.length > 1 ? { together: whole ?? together(drawn, t("together")) } : {}),
  });
}
