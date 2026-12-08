"use client";

import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { Sparkline } from "@/src/ui/components/screens/Sparkline";
import { formatDay, formatNumber } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import { everyDay } from "./ReadingChart";

/**
 * A row's views by day across the period, as one small line (boards 8 and 10,
 * the Trend column). Days with nothing draw as nought; a row with nothing at
 * all draws flat.
 *
 * Drawn by the kit's small line, so pointing along it shows each day's views
 * as every chart does (Anthony, 6 December 2026: "every chart needs a hover").
 * It was a hand-drawn line with no hover until then.
 */
export function TrendLine({ days, range, label, name }: {
  days: ReadonlyArray<{ day: string; views: number }>;
  range: { from: string; to: string };
  /** Said to a screen reader: "Views by day: <title>". */
  label: string;
  /** What the line counts, in the hover: "Views". */
  name: string;
}) {
  const byDay = new Map(days.map((day) => [day.day, day.views]));
  const shown = everyDay(range.from, range.to);
  return (
    <span data-part="trend-line" className="block w-24">
      <Sparkline
        values={shown.map((day) => byDay.get(day) ?? 0)}
        colour={CHART_SERIES_ORANGE}
        height={24}
        label={label}
        hover={{ days: shown.map((day) => formatDay(day)), figure: formatNumber, name }}
      />
    </span>
  );
}
