"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SiteChartCard } from "./SiteChartCard";
import { SiteBarChart } from "./SiteCharts";
import { monthRow } from "./datedRows";
import { toCsv } from "./siteFormat";

export type YearBarPart = { key: string; name: string; colour: string };

/**
 * A stacked bar a month for the last 12 months, whatever the dates menu says (docs/plans/active/visibility-overview-
 * way-1-plan-2026-11-28.md; Anthony, 28 November 2026, of Organic positions: "keep this chart please and make it
 * reusable"). Each bar is split into parts, which a tick list picks ("can we add a multi select position drop down
 * here"); every bar has its hover.
 */
export function YearBars({ title, hint, exportName, months, parts, pick, value }: {
  title: string;
  hint?: string;
  exportName: string;
  /** The months to draw, oldest first (`lastTwelveMonths`). */
  months: readonly string[];
  /** The parts of each bar, bottom first, each with its colour from the chart palette. */
  parts: readonly YearBarPart[];
  /** The tick list's name: "Positions". */
  pick: string;
  /** A part's figure in a month, or null for a month with nothing to draw. */
  value: (month: string, part: string) => number | null;
}) {
  const t = useTranslations("sites.yearChart");
  const [ticked, setTicked] = useState<string[]>(parts.map((part) => part.key));
  const thisMonth = months[months.length - 1];
  const rows = months.flatMap((month) => {
    const values = Object.fromEntries(parts.map((part) => [part.key, value(month, part.key)]));
    return parts.some((part) => values[part.key] !== null) ? [monthRow(month, values, { part: month === thisMonth })] : [];
  });
  const drawn = parts.filter((part) => ticked.includes(part.key));
  return (
    <SiteChartCard
      title={title}
      hint={hint}
      exportName={exportName}
      csv={() => toCsv(["month", ...parts.map((part) => part.name)], rows.map((row) => [String(row.month), ...parts.map((part) => row[part.key] as number | null)]))}
      enoughData={rows.length > 0}
      dates={t("caption")}
      controls={<TickSelect label={pick} everyWord="" changed={false} choices={parts.map((part) => ({ key: part.key, label: part.name }))} ticked={ticked} onChange={setTicked} />}
    >
      <SiteBarChart data={rows} stacked height={260} series={drawn.map((part) => ({ key: part.key, name: part.name, colour: part.colour }))} />
    </SiteChartCard>
  );
}
