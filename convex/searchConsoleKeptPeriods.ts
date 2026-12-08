import type { FAN_OUT_PERIODS } from "./searchConsoleSchema";
import { shiftDay } from "./searchConsoleDays";
import { addUp, bySide, firstDayKeptFor, monthStart, type Packed } from "./utils/searchConsolePacks";
import { bandOf, isBrand } from "./utils/searchConsoleViews";
import { dayVolatility, periodVolatility, type Volatility } from "./utils/searchConsoleVolatility";
import { chartPeriods, daysBetween, daysFrom, isNearPlace, lastDayOf, type ChartPeriod } from "./utils/searchConsoleChartDays";

/**
 * The kept records a Search Console period or chart counts, and the chart's figures added up from them: the rule the
 * nightly build's own sums are proven against (`searchConsoleKeptSums.test.ts`). Moved out of `searchConsolePeriods.ts`
 * on 7 December 2026, unchanged, when the SEO Report's weeks took that file past the size limit
 * (`src/module-size-drift.test.ts`). It re-exports each, so nothing that reads them changed. No database here.
 */

export type PeriodSpan = { from: string; to: string };

/**
 * Fan-out's own days (14 or 28), ending on the newest day held: never before
 * the oldest day held.
 */
export function daysSpan(period: (typeof FAN_OUT_PERIODS)[number], newest: string, oldest: string): PeriodSpan {
  const from = shiftDay(newest, 1 - Number(period));
  return { from: from < oldest ? oldest : from, to: newest };
}

export type Kept = { grain: "DAY" | "WEEK" | "MONTH"; start: string; packed: Packed };

/**
 * The days a kept record holds. A week holds only the days rolled into it —
 * those before the first day still kept as a day — so the week the 90-day
 * line falls in holds just its first few days. A month holds its own days.
 */
function daysHeld(record: Kept, dayLine: string): PeriodSpan {
  if (record.grain === "DAY") return { from: record.start, to: record.start };
  if (record.grain === "WEEK") {
    const end = shiftDay(record.start, 6);
    return { from: record.start, to: end < dayLine ? end : shiftDay(dayLine, -1) };
  }
  return { from: record.start, to: shiftDay(monthStart(shiftDay(record.start, 31)), -1) };
}

/**
 * The kept records counting towards a span: its days, and each week or month
 * with most of the days it holds inside the span. Since 2026-10-16 the build
 * adds its periods up as it reads (`searchConsoleKeptSums.ts`); this and
 * `chartFigures` are the rule it is proven against, figure by figure
 * (`searchConsoleKeptSums.test.ts`; search-console-streamed-lists-plan.md, SL6). A period reaching past 90
 * days ends on a week's or a month's edge, the nearest one — rolled up, those
 * days cannot be told apart — and never counts the days just before the
 * 90-day line twice over (§14.3, items 2 and 4).
 */
export function keptIn(kept: readonly Kept[], span: PeriodSpan, newest: string, searchType = "web"): Packed[] {
  const dayLine = firstDayKeptFor(searchType, newest);
  return kept
    .filter((record) => {
      const held = daysHeld(record, dayLine);
      const from = held.from > span.from ? held.from : span.from;
      const to = held.to < span.to ? held.to : span.to;
      return from <= to && daysBetween(from, to) * 2 >= daysBetween(held.from, held.to);
    })
    .map((record) => record.packed);
}


/**
 * Each day, week and month the charts reach — its keywords by band of
 * position and its clicks from brand searches and the rest — added up from
 * the kept pairs counting towards it by the same rule as every period
 * (`keptIn`): its days, and a rolled-up week in the month most of its days
 * fall in (§14.3, item 4).
 */
export function chartFigures(kept: readonly Kept[], newest: string, oldest: string, brandWords: readonly string[], chartWeeks: number, searchType = "web"): ChartPeriod[] {
  const volatilityOn = dailyVolatility(kept);
  return chartPeriods(newest, oldest, chartWeeks, firstDayKeptFor(searchType, newest)).map(({ grain, start }) => {
    const end = lastDayOf(grain, start);
    const held = { from: start > oldest ? start : oldest, to: end < newest ? end : newest };
    const figures: ChartPeriod = { grain, week: start, days: daysBetween(held.from, held.to), top3: 0, top10: 0, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0, near: 0 };
    for (const keyword of bySide(addUp(keptIn(kept, { from: start, to: end }, newest, searchType)), "query").values()) {
      if (keyword.impressions > 0) {
        if (isNearPlace(keyword.positionSum / keyword.impressions)) figures.near! += 1;
        const band = bandOf(keyword.positionSum / keyword.impressions);
        if (band === "1-3") figures.top3 += 1;
        else if (band === "4-10") figures.top10 += 1;
        else if (band === "11-20") figures.top20 += 1;
        else figures.rest += 1;
      }
      if (isBrand(keyword.key, brandWords)) figures.brandClicks += keyword.clicks;
      else figures.otherClicks += keyword.clicks;
    }
    const scored = grain === "DAY" ? [volatilityOn(start)] : daysFrom(held.from, held.to).map(volatilityOn);
    const days = scored.filter((day): day is Volatility => day !== null);
    return days.length === 0 ? figures : { ...figures, ...(grain === "DAY" ? days[0] : periodVolatility(days)) };
  });
}

/**
 * Each day's volatility against the day before (search-console-volatility-
 * plan.md §3), from the days kept as days — null where either day is not one,
 * as a day past the 60 kept, rolled into its week, cannot be told apart.
 */
function dailyVolatility(kept: readonly Kept[]): (day: string) => Volatility | null {
  const partsOf = new Map<string, Packed[]>();
  for (const record of kept) {
    if (record.grain !== "DAY") continue;
    partsOf.set(record.start, [...(partsOf.get(record.start) ?? []), record.packed]);
  }
  const keywords = new Map<string, ReturnType<typeof bySide>>();
  const keywordsOn = (day: string) => {
    const parts = partsOf.get(day);
    if (!parts) return null;
    if (!keywords.has(day)) keywords.set(day, bySide(addUp(parts), "query"));
    return keywords.get(day)!;
  };
  return (day) => {
    const today = keywordsOn(day);
    const before = keywordsOn(shiftDay(day, -1));
    return today && before ? dayVolatility(today, before) : null;
  };
}
