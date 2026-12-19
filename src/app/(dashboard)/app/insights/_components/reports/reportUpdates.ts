"use client";

import { useTranslations } from "next-intl";
import type { FunctionArgs } from "convex/server";
import { api } from "@/convex/_generated/api";
import { together, updatesAsked, type ChartUpdates, type UpdateLine } from "@/src/ui/components/charts/ChartUpdates";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useReport } from "./ReportWords";

type Parts = Record<string, number>;
export type ReportChart = FunctionArgs<typeof api.insightsUpdateChanges.reportUpdates>["chart"];

/** A count of one part of what was added up: "clicks", or a line's own by its place, "0:clicks". */
export const reportCount = (key: string, noun: string, part: string): UpdateLine => ({ key, noun, moves: "count", count: (parts: Parts) => parts[part] ?? 0, say: formatNumber });

/** A report's chart's Google updates (`insightsUpdateChanges.reportUpdates`): its lines, and all of them together where they're one figure. */
export function useReportUpdates(): (chart: ReportChart, lines: readonly UpdateLine[], how?: { apart?: boolean }) => ChartUpdates | undefined {
  const { siteId } = useReport();
  const t = useTranslations("sites.googleUpdates");
  return (chart, lines, { apart = false } = {}) => (lines.length === 0 ? undefined : {
    source: updatesAsked(api.insightsUpdateChanges.reportUpdates, { siteId, chart }),
    lines,
    ...(lines.length > 1 && !apart ? { together: together(lines, t("together")) } : {}),
  });
}
