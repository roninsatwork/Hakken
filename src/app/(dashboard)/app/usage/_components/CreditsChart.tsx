"use client";

import { countLine, updatesFrom } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import { useMemo } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/convex/_generated/api";
import { BarsCard } from "@/src/ui/components/screens/BarsCard";
import type { ExplorerControl } from "@/src/ui/components/screens/ChartExplorer";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { parseSitePeriod } from "../../sites/_components/siteRange";
import { formatDayInWords, formatShortDay, formatShortMonth } from "../../sites/_components/siteFormat";
import type { UsageWords } from "./usageWords";

/**
 * Usage → Overview's chart, with dates of its own (usage-chart-dates-plan-2026-12-02.md, Way 2 of the canvas "Usage
 * Overview, dates two ways"; Anthony, 2 December 2026: "this is good please build it"). The month menu above still
 * moves the boxes and the table; this chart's Dates menu, in its card, moves only the chart.
 */

/** The chart's dates: the months credits are counted in, to the last 12. */
export const CHART_PERIODS = ["thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"] as const;
export type ChartPeriod = (typeof CHART_PERIODS)[number];
/** What the chart opens on, as the page does. */
const OPENING: ChartPeriod = "thisMonth";

/** The chart's dates, kept in the address (`?chart=last3Months`) beside the month; This month when none is. */
export function useChartPeriod(): [ChartPeriod, (next: ChartPeriod) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const chosen = params.get("chart");
  const period = (CHART_PERIODS as readonly string[]).includes(chosen ?? "") ? (chosen as ChartPeriod) : OPENING;
  const choose = (next: ChartPeriod) => {
    const search = new URLSearchParams(params.toString());
    if (next === OPENING) search.delete("chart");
    else search.set("chart", next);
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };
  return [period, choose];
}

type Step = "day" | "week" | "month";
/** The days the chart covers, the bars it draws them in, and the month when it shows one. */
export type ChartSpan = { from: string; to: string; step: Step; month: string | null };

const DAY_MS = 86_400_000;
const atNoon = (day: string) => Date.parse(`${day}T12:00:00Z`);
const shift = (day: string, by: number) => new Date(atNoon(day) + by * DAY_MS).toISOString().slice(0, 10);
const lastDayOf = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
const nextMonth = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1)).toISOString().slice(0, 7);
/** A day's Monday: weeks start on Monday, as every Sites chart's do. */
const mondayOf = (day: string) => shift(day, -((new Date(atNoon(day)).getUTCDay() + 6) % 7));

/**
 * The days a period covers and its bars, by the app's one rule (`stepOf`, through `parseSitePeriod`): a bar a day for a
 * month, a week for 3 or 6 months, a month for 12. A month is shown whole, the days still to come empty, as the chart
 * always has been; the other periods run to today.
 */
export function chartSpan(period: ChartPeriod, now: Date = new Date()): ChartSpan {
  const range = parseSitePeriod(new URLSearchParams({ period }), now, OPENING);
  if (period === "thisMonth" || period === "lastMonth") {
    const month = range.from.slice(0, 7);
    return { from: `${month}-01`, to: lastDayOf(month), step: "day", month };
  }
  return { from: range.from, to: range.to, step: range.step, month: null };
}

export type ChartBar = { label: string; heading: string; credits: number; day: string; lastDay: string };

/** The chart's bars: each day, week or month in the span with its credits, named along the axis and in full on hover. */
export function chartBars(span: ChartSpan, credits: ReadonlyMap<string, number>, words: UsageWords): ChartBar[] {
  const sum = (from: string, to: string) => {
    let total = 0;
    for (let day = from; day <= to; day = shift(day, 1)) total += credits.get(day) ?? 0;
    return total;
  };
  const bars: ChartBar[] = [];
  if (span.step === "day") {
    for (let day = span.from; day <= span.to; day = shift(day, 1)) {
      bars.push({ label: span.month ? String(Number(day.slice(8, 10))) : formatShortDay(day), heading: words.weekday(atNoon(day)), credits: credits.get(day) ?? 0, day, lastDay: day });
    }
    return bars;
  }
  if (span.step === "week") {
    for (let start = mondayOf(span.from); start <= span.to; start = shift(start, 7)) {
      const first = start < span.from ? span.from : start;
      const last = shift(start, 6) > span.to ? span.to : shift(start, 6);
      bars.push({ label: formatShortDay(start), heading: words.t("overview.weekStarting", { day: formatDayInWords(start) }), credits: sum(first, last), day: first, lastDay: last });
    }
    return bars;
  }
  for (let month = span.from.slice(0, 7); month <= span.to.slice(0, 7); month = nextMonth(month)) {
    const first = `${month}-01` < span.from ? span.from : `${month}-01`;
    const last = lastDayOf(month) > span.to ? span.to : lastDayOf(month);
    bars.push({ label: formatShortMonth(month), heading: words.month(month), credits: sum(first, last), day: first, lastDay: last });
  }
  return bars;
}

/** The credits used in the chart's dates, a bar a day, week or month, each named in full on hover. */
export function CreditsChart({ words }: { words: UsageWords }) {
  // The Dates menu's own words, from the whole dictionary: this file also asks Usage's words for its titles.
  const root = useTranslations();
  const periods = (key: string, values?: Record<string, string>) => root(`common.periods.${key}`, values);
  const [period, choose] = useChartPeriod();
  const span = useMemo(() => chartSpan(period), [period]);
  const data = useQuery(api.creditUsage.usageDays, { from: span.from, to: span.to });
  const byDay = useMemo(() => {
    const out = new Map<string, number>();
    for (const row of data?.days ?? []) out.set(row.day, row.credits);
    // A collection under way counts in, on today (finish-off-plan.md, item 4).
    if (data && data.counting > 0) out.set(data.today, (out.get(data.today) ?? 0) + data.counting);
    return out;
  }, [data]);
  const rows = data ? chartBars(span, byDay, words) : [];
  const when = span.month ? words.monthName(span.month) : periods(`inline.${period}`);
  const credits = words.t("websites.columns.credits");
  const controls: ExplorerControl[] = [{
    kind: "select",
    key: "dates",
    label: periods("label"),
    value: period,
    options: CHART_PERIODS.map((value) => ({ value, label: periods(value) })),
    onChange: (value) => choose(value as ChartPeriod),
  }];
  return (
    <BarsCard
      title={words.t(span.step === "day" ? "overview.eachDay" : span.step === "week" ? "overview.eachWeek" : "overview.eachMonth")}
      hint={span.step === "day" ? words.t("overview.eachDayHint", { month: when }) : words.t(span.step === "week" ? "overview.eachWeekHint" : "overview.eachMonthHint", { when })}
      exportName="usage-credits"
      updates={{ source: updatesFrom(api.creditUsage.usageUpdates, {}), lines: [countLine("credits", inSentence(credits), words.number)] }}
      host="usage"
      waiting={data === undefined ? undefined : null}
      controls={controls}
      rows={rows}
      series={[{ key: "credits", name: credits, colour: CHART_SERIES_ORANGE }]}
      figure={credits}
      csvHeading={periods("stepColumn", { step: span.step })}
      upright
      // Hover, not labels (chart standards): the day in full, "Thursday 5 November", the week or the month.
      labels={() => null}
      readout={({ row }) => ({
        heading: String(row.heading),
        columns: [{ key: "figure", label: credits, tone: "band" }],
        rows: [{ key: "credits", name: credits, colour: CHART_SERIES_ORANGE, cells: { figure: { text: words.number(Number(row.credits)) } } }],
      })}
      anything={rows.some((row) => row.credits !== 0)}
      empty={words.t("nothingYet")}
    />
  );
}
