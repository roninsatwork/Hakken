"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { SITE_SERIES_COLOURS, SiteLineChart } from "@/src/ui/components/charts/SiteCharts";
import { chartMonths } from "./mapsModel";
import { longMonth, shortMonth } from "./MapParts";

/**
 * Topical Maps' parts for words and the charts of a month at a time (the full map's canvas, agreed 11 December 2026): a plain
 * paragraph, a part of a brief with its title, numbered lines, a link in a line, and the 12-month line of how much you cover
 * or a page's place, where a month before the first map says "Not checked yet".
 */

export const Plain = ({ children }: { children: ReactNode }) => <p className="max-w-2xl text-[13px] text-secondary">{children}</p>;

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-foreground">{title}</span>
      {children}
    </div>
  );
}

/** Numbered lines. `source` marks words written by Google, shown as written. */
export function Lines({ items, source = false }: { items: readonly ReactNode[]; source?: boolean }) {
  return (
    <div className="flex flex-col gap-1" {...(source ? { "data-words": "source" } : {})}>
      {items.map((item, at) => (
        <div key={at} className="flex gap-2 text-[13px] text-secondary">
          <span className="w-4 shrink-0 text-right font-mono text-[12px] text-muted">{at + 1}</span>
          <span className="min-w-0">{item}</span>
        </div>
      ))}
    </div>
  );
}

export const LineLink = ({ href, children }: { href: string; children: ReactNode }) =>
  <Link href={href} className="text-foreground underline-offset-2 hover:underline">{children}</Link>;

/**
 * A figure a month for the 12 months to the map's: how much of a map you cover, or a page's place on Google. A month with no
 * map made says "Not checked yet" on hover, and the line breaks there.
 */
export function MonthsLine({ month, held, name, percent = false, reversed = false, checked = [] }: {
  /** The map's month, the last on the chart. */
  month: string;
  held: ReadonlyArray<{ month: string; value: number }>;
  /**
   * The months a map was made: one with no figure held says Search Console had none, never "not checked yet" (the fresh
   * reader, 11 December 2026). A page's place is held only where Search Console had one.
   */
  checked?: readonly string[];
  /** What the line is, on hover: the website or the page. */
  name: string;
  /** A share, drawn as a percent. */
  percent?: boolean;
  /** A place on Google: 1 at the top. */
  reversed?: boolean;
}) {
  const t = useTranslations("insights.topicalMaps");
  const byMonth = new Map(held.map((each) => [each.month, each.value]));
  const made = new Set(checked);
  const data = chartMonths(month).map((each) => ({ label: shortMonth(each), month: each, own: byMonth.get(each) ?? null }));
  const words = (value: number) => (percent ? `${value}%` : value.toLocaleString("en-GB"));
  return (
    <SiteLineChart
      keyless
      breakGaps
      keepEmptyRows
      reversed={reversed}
      updateKey={false}
      data={data}
      series={[{ key: "own", name, colour: SITE_SERIES_COLOURS[0] }]}
      formatScale={(value) => words(value)}
      readout={({ row }) => (
        <ChartReadoutTable
          heading={longMonth(String(row.month))}
          columns={[{ key: "value", label: percent ? t("chart.cover") : t("chart.place"), tone: "band" }]}
          rows={[{ key: "own", name, colour: SITE_SERIES_COLOURS[0], cells: { value: typeof row.own === "number" ? { text: words(row.own) } : { text: made.has(String(row.month)) ? t("chart.noPlace") : t("chart.notChecked"), quiet: true } } }]}
        />
      )}
    />
  );
}
