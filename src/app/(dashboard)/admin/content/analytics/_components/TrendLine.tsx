"use client";

import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { DayBars } from "@/src/ui/components/screens/DayBars";
import { formatDay, formatNumber } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import { everyDay } from "./ReadingChart";

/**
 * A row's views by day across the period, as small upright bars (boards 8 and
 * 10, the Trend column). Days with nothing keep a stub; a row with nothing at
 * all draws a row of stubs.
 *
 * Drawn by the kit's `DayBars`, so pointing at a bar shows that day's views as
 * every chart does (Anthony, 6 December 2026: "every chart needs a hover"). A
 * line until 18 December 2026, when every small line became bars (Anthony:
 * "can we make these hero boxes vertical bar charts instead of lien graphs",
 * then "Everywhere").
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
      <DayBars
        values={shown.map((day) => byDay.get(day) ?? 0)}
        colour={CHART_SERIES_ORANGE}
        height={24}
        label={label}
        hover={{ days: shown.map((day) => formatDay(day)), figure: formatNumber, name }}
      />
    </span>
  );
}
