"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SiteChartCard } from "./SiteChartCard";
import { SiteBarChart, SiteStackedAreaChart } from "@/src/ui/components/charts/SiteCharts";
import { monthRow } from "./datedRows";
import { toCsv } from "./siteFormat";

export type YearBarPart = { key: string; name: string; colour: string };

/**
 * A stacked bar a month for the last 12 months, whatever the dates menu says (docs/plans/active/visibility-overview-
 * way-1-plan-2026-11-28.md; Anthony, 28 November 2026, of Organic positions: "keep this chart please and make it
 * reusable"). Each bar is split into parts, which a tick list picks ("can we add a multi select position drop down
 * here"); every bar has its hover.
 *
 * With `areas`, the parts are filled bands, one on another, rather than bars: Keywords' Organic positions, as drawn on
 * 30 November 2026 (Anthony: "i like this version and chart", then the same filled look for Backlinks).
 *
 * Every one of the 12 months is on the axis, a month with nothing drawn left empty (Anthony, 30 November 2026: "when
 * we show graphs over time and say the last 12 months show the last 12 months"). With `visits`, a bar is a visit, such
 * as a site audit's, and the newest month is drawn whole rather than as a month still running.
 */
export function YearBars({ title, hint, exportName, months, parts, pick, value, areas = false, visits = false, grouped = false }: {
  title: string;
  hint?: string;
  exportName: string;
  /** The months to draw, oldest first (`lastTwelveMonths`). */
  months: readonly string[];
  /** The parts of each bar, bottom first, each with its colour from the chart palette. */
  parts: readonly YearBarPart[];
  /** The tick list's name: "Positions". None for a chart with one part, which has nothing to pick. */
  pick?: string;
  /** A part's figure in a month, or null for a month with nothing to draw. */
  value: (month: string, part: string) => number | null;
  /** Filled bands, one on another, in place of bars. */
  areas?: boolean;
  /** Each bar is one visit, whole when it's drawn, so the newest month isn't drawn lighter. */
  visits?: boolean;
  /** Bars side by side rather than one on another: websites against each other, as a page's own screen draws them. */
  grouped?: boolean;
}) {
  const t = useTranslations("sites.yearChart");
  const [ticked, setTicked] = useState<string[]>(parts.map((part) => part.key));
  const thisMonth = months[months.length - 1];
  const rows = months.map((month) => monthRow(month, Object.fromEntries(parts.map((part) => [part.key, value(month, part.key)])), { part: !visits && month === thisMonth }));
  const drawnMonths = rows.filter((row) => parts.some((part) => row[part.key] !== null && row[part.key] !== undefined));
  const drawn = parts.filter((part) => ticked.includes(part.key));
  return (
    <SiteChartCard
      title={title}
      hint={hint}
      exportName={exportName}
      csv={() => toCsv(["month", ...parts.map((part) => part.name)], drawnMonths.map((row) => [String(row.month), ...parts.map((part) => row[part.key] as number | null)]))}
      enoughData={drawnMonths.length > 0}
      dates={t("caption")}
      controls={pick && parts.length > 1 ? <TickSelect label={pick} everyWord="" changed={false} choices={parts.map((part) => ({ key: part.key, label: part.name }))} ticked={ticked} onChange={setTicked} /> : undefined}
    >
      {areas ? (
        <SiteStackedAreaChart data={rows} series={drawn.map((part) => ({ key: part.key, name: part.name, colour: part.colour }))} />
      ) : (
        <SiteBarChart data={rows} stacked={!grouped} height={260} series={drawn.map((part) => ({ key: part.key, name: part.name, colour: part.colour }))} />
      )}
    </SiteChartCard>
  );
}
