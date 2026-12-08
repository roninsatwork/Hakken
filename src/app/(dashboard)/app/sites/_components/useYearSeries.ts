"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { lastTwelveMonths, type YearLines, type YearWebsite } from "./YearChart";

export type YearSeriesLine = NonNullable<FunctionReturnType<typeof api.siteCharts.siteSeries>>[number];
export type YearSeriesPoint = YearSeriesLine["points"][number];

/** A line's points by month, `2026-11`, as `siteSeries` answers by month. */
export function byMonth(line: YearSeriesLine | null | undefined): Map<string, YearSeriesPoint> {
  return new Map((line?.points ?? []).map((point) => [point.day.slice(0, 7), point]));
}

/**
 * A website's last 12 months for `YearChart`, a point a month, with the competitors' months and the two calendar years
 * read only once its Compare menu draws them (docs/plans/active/backlinks-charts-plan-2026-12-01.md). Shared by the
 * screens that drew it each for themselves: Top pages, Referring domains and Broken backlinks.
 *
 * `own`, `tracked` and `years` answer a figure with the screen's own `read`, which picks it from a month's point. A page
 * whose chart opens on its competitors says so (`openingLines`), and `everyone` holds their lines for its table and eye.
 * A competitor's page passes its competitor (`rival`), null while it isn't known yet.
 */
export function useYearSeries(siteId: Id<"companyWebsites">, openingLines: YearLines = "you", rival?: Id<"companyWebsites"> | null) {
  const today = ukDay();
  const months = useMemo(() => lastTwelveMonths(today), [today]);
  const first = `${months[0]}-01`;
  // The Compare choice the page's chart opens on (`YearChart`'s `openingLines`), so its competitors are read from the start.
  const [lines, setLines] = useState<YearLines>(openingLines);
  const series = useQuery(api.siteCharts.siteSeries, { siteId, from: first, to: today, step: "month" });
  // A competitor's own page reads its competitor alone (`rival`), so its line is there whichever five the others draw.
  const everyone = useQuery(api.siteCharts.siteSeries, lines === "tracked" && rival !== null ? { siteId, from: first, to: today, step: "month", withRivals: true, ...(rival ? { rival } : {}) } : "skip");
  const thisYear = Number(today.slice(0, 4));
  const twoYears = useQuery(api.siteCharts.siteSeries, lines === "years" ? { siteId, from: `${thisYear - 1}-01-01`, to: today, step: "month" } : "skip");
  const yearByMonth = useMemo(() => byMonth(series?.[0]), [series]);
  const trackedByMonth = useMemo(() => new Map((everyone ?? []).map((entry) => [entry.websiteId as string, byMonth(entry)])), [everyone]);
  const twoYearsByMonth = useMemo(() => byMonth(twoYears?.[0]), [twoYears]);
  const websites: YearWebsite[] = (everyone ?? []).map((entry) => ({ key: entry.websiteId, name: entry.host, isYou: entry.isYou }));
  return {
    months,
    /** Every tracked website's line, once the Compare menu draws them. */
    everyone,
    /** The website's own line, for the eye too: the months the chart draws. */
    series,
    setLines,
    websites,
    own: (month: string, read: (point: YearSeriesPoint) => number | null | undefined) => {
      const point = yearByMonth.get(month);
      return point ? (read(point) ?? null) : null;
    },
    tracked: (website: string, month: string, read: (point: YearSeriesPoint) => number | null | undefined) => {
      const point = trackedByMonth.get(website)?.get(month);
      return point ? (read(point) ?? null) : null;
    },
    years: (month: string, read: (point: YearSeriesPoint) => number | null | undefined) => {
      const point = twoYearsByMonth.get(month);
      return point ? (read(point) ?? null) : null;
    },
  };
}
