"use client";

import type { Id } from "@/convex/_generated/dataModel";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { pagesUpdates } from "./pagesUpdates";
import { useState } from "react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { PagesSections } from "@/convex/insightsPagesRead";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_SLATE, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { ExplorerToolbar } from "@/src/ui/components/screens/ChartExplorer";
import { monthRow } from "../../../sites/_components/datedRows";
import { formatMonth, formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import type { ActionRead } from "@/src/hooks/useActionRead";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { useDayWithYear } from "./PagesWords";

/**
 * The four figures a month can show, in the page's colours (`PagesChart`): Search Console's clicks and impressions,
 * Google Analytics' visits and conversions. Conversions is amber here, where its teal bar read close to the grey months
 * beside it (Anthony, 16 December 2026, picked from four drawn: "3"). The day chart keeps teal, as amber there would sit
 * beside Clicks' orange line.
 */
const MEASURES = [
  { key: "clicks", colour: CHART_SERIES_ORANGE, analytics: false },
  { key: "impressions", colour: CHART_SERIES_VIOLET, analytics: false },
  { key: "visits", colour: CHART_SERIES_BLUE, analytics: true },
  { key: "conversions", colour: CHART_SERIES_AMBER, analytics: true },
] as const;
type MeasureKey = (typeof MEASURES)[number]["key"];

type Months = FunctionReturnType<typeof api.insightsPageMonths.pageMonths>;
/** The chart's height, as drawn on the approved board. */
const HEIGHT = 260;

/**
 * Insights → Pages → one page: its last 16 whole months, a bar each, straight under the figure boxes
 * (insights-pages-plan-2026-12-15.md, "A page's months as bars"; Anthony, 16 December 2026, on the board: "this is good
 * lets build this"). The last whole month and the same month a year back are in the figure's colour and the rest are
 * grey, so a month is set against last year's as two totals. After the last whole month comes the month still going, up
 * to the newest day held, drawn lighter and never in colour (Anthony, 18 December 2026: "Add December"). Show picks the figure, from the sections switched on. The page reads the months (`pageMonths`) and hands
 * them to its eye too.
 */
export function PageMonthsChart({ about, read, sections, host, exportName }: {
  /** The page it's about, for its Google updates. */
  about: { siteId: Id<"companyWebsites">; period: CalendarPeriod; keys: readonly string[] };
  read: ActionRead<Months>;
  sections: PagesSections;
  host: string;
  exportName: string;
}) {
  const t = useTranslations("insights.pages.months");
  const tc = useTranslations("insights.pages.chart");
  const tl = useTranslations("insights.pages");
  const tr = useTranslations("sites.range");
  const { platformName } = useSystemSettings();
  const dayWithYear = useDayWithYear();
  const offered = MEASURES.filter((measure) => (measure.analytics ? sections.analytics : sections.searchConsole));
  const [picked, setPicked] = useState<MeasureKey | null>(null);
  // Until one is picked, the first figure with bars: a website whose Search Console months aren't in yet opens on visits.
  const months0 = read === "FAILED" ? [] : (read?.months ?? []);
  const measure = offered.find((one) => one.key === picked) ?? offered.find((one) => months0.some((month) => month[one.key] !== null)) ?? offered[0];
  if (!measure) return null;
  const answer = read === "FAILED" ? undefined : read;
  const name = tc(measure.key);
  const months = answer?.months ?? [];
  // A month with no figure is drawn as nothing at 0, so the chart still hands its hover the month to say why.
  const rows = months.map((month) => monthRow(month.month, { [measure.key]: month[measure.key] ?? 0, empty: month[measure.key] === null }));
  // The month still going, after the whole months: lighter, named by its days ("1 to 17 December 2026").
  const soFar = answer?.soFar ?? null;
  const soFarDays = soFar ? t("soFar", { day: dayWithYear(soFar.to) }) : null;
  if (soFar && soFarDays) rows.push(monthRow(soFar.month, { [measure.key]: soFar[measure.key] ?? 0, empty: soFar[measure.key] === null }, { part: true, readout: soFarDays }));
  // Only a bar that shows is coloured: the last whole month and the same month a year back, each when above 0.
  const lit = answer ? litOf(answer, measure.key) : new Set<string>();
  const anything = months.some((month) => month[measure.key] !== null) || (soFar !== null && soFar[measure.key] !== null);
  const first = months[0]?.month;
  const last = months[months.length - 1]?.month;
  // The dates run to the newest day held when the month still going is drawn: "August 2025 to 17 December 2026".
  const to = soFar ? dayWithYear(soFar.to) : last ? formatMonth(last) : null;
  const caption = [host, first && to ? `${t("span", { from: formatMonth(first), to })} · ${tr("monthly")}` : null, platformName].filter(Boolean).join(" · ");
  const hint = answer && anything && to ? hintOf(answer, lit, to, t) : undefined;
  return (
    <ChartCard
      title={tc("title", { measures: name, step: "month" })}
      hint={hint}
      caption={caption}
      exportName={exportName}
      updates={pagesUpdates(about, [{ key: measure.key, noun: name }])}
      csv={() => toCsv(["month", name], [...months.map((month) => [month.month, month[measure.key]]), ...(soFar ? [[soFar.month, soFar[measure.key]]] : [])])}
      enoughData={read === undefined || (answer !== undefined && anything)}
      emptyText={read === "FAILED" ? tl("loadFailed") : answer ? emptyOf(answer, measure.analytics, t) : t("noneYet")}
      controls={offered.length > 1 ? (
        <ExplorerToolbar controls={[{ kind: "select", key: "show", label: tc("show"), value: measure.key, options: offered.map((one) => ({ value: one.key, label: tc(one.key) })), onChange: (next) => setPicked(next as MeasureKey) }]} />
      ) : undefined}
    >
      {answer ? (
        <SiteBarChart
          data={rows}
          height={HEIGHT}
          keyless
          series={[{ key: measure.key, name, colour: CHART_SERIES_SLATE }]}
          highlight={{ colour: measure.colour, rows: (row) => lit.has(String(row.month)) }}
          // The hover's mark in the bar's own colour: the figure's for the two months set side by side, grey for the rest.
          // A month with no bar says why in its hover.
          readout={({ row, heading }) => {
            const value = row.empty === true ? null : row[measure.key];
            const month = months.find((one) => one.month === row.month)
              // The month still going with nothing in: its days aren't in yet.
              ?? (soFar && soFar.month === row.month ? { month: soFar.month, searchMissing: "notKept" as const, analyticsMissing: "notIn" as const } : undefined);
            const why = typeof value === "number" || !month ? null : whyEmpty(month, measure.analytics, t);
            return (
              <ChartTooltipSurface heading={heading}>
                {why ? <p className="whitespace-nowrap text-[12px] text-secondary">{why}</p> : (
                  <ChartTooltipRow colour={lit.has(String(row.month)) ? measure.colour : CHART_SERIES_SLATE} value={typeof value === "number" ? formatNumber(value) : "–"} label={name} />
                )}
              </ChartTooltipSurface>
            );
          }}
        />
      ) : (
        <LoadingBlock style={{ height: HEIGHT }} />
      )}
    </ChartCard>
  );
}

type Words = ReturnType<typeof useTranslations<"insights.pages.months">>;

/**
 * The words under the title, as Search Console's Performance chart says them ("November and October, lined up by
 * date."): the months drawn, and the two in colour. No figures and no change: those are each bar's hover and the eye's.
 */
function hintOf(answer: Months, lit: Set<string>, to: string, t: Words): string | undefined {
  const first = answer.months[0]?.month;
  if (!first) return undefined;
  const dates = { from: formatMonth(first), to, month: answer.now ? formatMonth(answer.now) : "", year: answer.year ? formatMonth(answer.year) : "" };
  const now = answer.now !== null && lit.has(answer.now);
  const year = answer.year !== null && lit.has(answer.year);
  if (now && year) return t("hint", dates);
  if (now) return t("hintNow", dates);
  if (year) return t("hintYear", dates);
  return t("hintDates", dates);
}

/** The bars in colour: the last whole month and the same month a year back, each only when its bar shows. */
function litOf(answer: Months, key: MeasureKey): Set<string> {
  const shows = (month: string | null) => answer.months.some((one) => one.month === month && (one[key] ?? 0) > 0);
  return new Set([answer.now, answer.year].filter((month): month is string => month !== null && shows(month)));
}

/** Why one month has no bar, for its hover: Google doesn't keep it, it isn't in yet, or its section needs connecting again. */
function whyEmpty(month: Pick<Months["months"][number], "month" | "searchMissing" | "analyticsMissing">, analytics: boolean, t: Words): string | null {
  const name = formatMonth(month.month);
  const one = { count: 1, month: name, last: name };
  if (analytics) {
    if (month.analyticsMissing === "connectAgain") return t("analyticsConnectAgain", one);
    if (month.analyticsMissing === "notIn") return t("analyticsNotIn", one);
    return null;
  }
  if (month.searchMissing === "tooOld") return t("tooOld", { month: name });
  if (month.searchMissing === "settling") return t("settling", { month: name });
  if (month.searchMissing === "connectAgain") return t("connectAgain", one);
  if (month.searchMissing === "notKept") return t("notIn", one);
  return null;
}

/** With no bar to draw, why: the months that aren't in, named together ("from September 2025 to November 2026"). */
function emptyOf(answer: Months, analytics: boolean, t: Words): string {
  const range = (list: string[]) => ({ count: list.length, month: formatMonth(list[0]!), last: formatMonth(list[list.length - 1]!) });
  const of = (test: (one: Months["months"][number]) => boolean) => answer.months.filter(test).map((one) => one.month);
  const lines = analytics
    ? [
      [of((one) => one.analyticsMissing === "connectAgain"), "analyticsConnectAgain"] as const,
      [of((one) => one.analyticsMissing === "notIn"), "analyticsNotIn"] as const,
    ]
    : [
      [of((one) => one.searchMissing === "connectAgain"), "connectAgain"] as const,
      [of((one) => one.searchMissing === "notKept" || one.searchMissing === "settling"), "notIn"] as const,
    ];
  const said = lines.filter(([list]) => list.length > 0).map(([list, key]) => t(key, range(list)));
  return said.length > 0 ? said.join(" ") : t("noneYet");
}
