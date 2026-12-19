"use client";

import type { ReactNode } from "react";
import { ChartReadoutTable, type ChartReadoutTableProps } from "@/src/ui/components/charts/ChartReadoutTable";
import type { CardUpdates } from "@/src/ui/components/charts/ChartUpdates";
import { SiteBarChart, SiteLineChart, type SiteSeries } from "@/src/ui/components/charts/SiteCharts";
import { SearchConsoleChartCard } from "@/src/app/(dashboard)/app/search-console/_components/SearchConsoleChartCard";
import { Select } from "./Select";
import { TickSelect } from "./TickSelect";
import type { ExplorerStep } from "./chartExplorerRule";

/** A dropdown on the toolbar: one choice (what to show, what each line is, what to set it against), or tick boxes. */
export type ExplorerControl =
  | { kind: "select"; key: string; label: string; value: string; options: ReadonlyArray<{ value: string; label: string }>; onChange: (value: string) => void }
  | { kind: "ticks"; key: string; label: string; everyWord: string; said?: string | null; choices: ReadonlyArray<{ key: string; label: string }>; ticked: readonly string[]; onChange: (next: string[]) => void };

/** The toolbar of dropdowns, in a chart's card: every chip the same, the words saying the choice. `PageMap`'s card uses it too. */
export function ExplorerToolbar({ controls }: { controls: readonly ExplorerControl[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {controls.map((control) => (control.kind === "select" ? (
        <Select
          key={control.key}
          aria-label={control.label}
          value={control.value}
          onChange={control.onChange}
          chip={{ label: control.label, choice: control.options.find((option) => option.value === control.value)?.label ?? null, changed: false }}
        >
          {control.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </Select>
      ) : (
        <TickSelect key={control.key} label={control.label} everyWord={control.everyWord} said={control.said} choices={control.choices} ticked={control.ticked} onChange={control.onChange} changed={false} />
      )))}
    </div>
  );
}

/**
 * A configurable chart: the style every chart a reader can explore takes (docs/developer/screen-kit.md, "Configurable
 * charts"; built for a page's "Visits needed for one conversion, by channel" and locked in 2026-10-20, Anthony: "I
 * think this is great, let's lock this in as a component style"). In its card, in this order:
 *
 * - **A toolbar of dropdowns**, each a chip saying its label and choice. Every chip looks the same whatever is
 *   picked — the words say the choice ("I don't understand how these button colours are supposed to work"; "same").
 *   Tick boxes open with "Select all" and "Deselect all".
 * - **The chart**: lines over the page's dates, stepping by day, week or month as the dates call for; a line breaks
 *   where a step has no figure; a week or month the dates cut is an open ring, its hover naming its days.
 * - **Its hover**: a small table, a row a line with their total (`ChartReadoutTable`), every line its own row.
 *
 * No table under it: the Up or down table came off on 15 December 2026 (Anthony: "Remove it everywhere"). On Last
 * month it read only the last day and the last three, a handful of visits, and nothing of the month picked.
 *
 * A dropdown with nothing ticked puts words in place of the chart, saying what to tick.
 *
 * As bars (`bars`), for figures over the dates chosen rather than over time (Anthony, 2026-10-20: a page's "Visitors to
 * this page", page-visitors-explorer-plan.md): bars along, each saying its figure, the same toolbar and hover table.
 */
export function ChartExplorer({ title, hint, exportName, csv, host, from, to, step, waiting, controls, nothingTicked, data, series, readout, anything, empty, bars, height, updates }: {
  /** What the chart shows and what each line is, as the dropdowns set them: "Conversions, by channel". */
  title: string;
  hint: ReactNode;
  exportName: string;
  csv: () => string;
  host: string;
  from: string | null;
  to: string | null;
  /** What each point is; none for bars, which stand for the dates chosen. */
  step?: ExplorerStep;
  /** Undefined while the figures load (nothing drawn); words in place of everything while they cannot be drawn ("Still being collected"); null once they can. */
  waiting: string | null | undefined;
  controls: readonly ExplorerControl[];
  /** Words in place of the chart when a dropdown has nothing ticked: "Tick at least one channel". */
  nothingTicked: string | null;
  data: Array<Record<string, unknown>>;
  series: SiteSeries[];
  /** The hover's table for a point: its rows, columns and total, drawn by `ChartReadoutTable`. */
  readout: (point: { row: Record<string, unknown>; heading: ReactNode }) => ChartReadoutTableProps;
  /** Whether any line has a figure in the dates; without one, `empty` is said in place of the chart. */
  anything: boolean;
  empty: string;
  /**
   * Draw bars along rather than lines over time: each bar's own words, stacked for a split. `upright` stands them up, the
   * rows along the bottom, for a count each day: Indexing's pages not indexed each day, as Google's own chart draws them
   * (18 November 2026). Along is the default every other card draws.
   */
  bars?: { labels: (value: number, key: string, row: Record<string, unknown>) => string | null; stacked?: boolean; upright?: boolean; keyless?: boolean; formatScale?: (value: number) => string; highlight?: { colour: string; rows: (row: Record<string, unknown>) => boolean } };
  /** The lines' height, where the chart sits over a long table and should stay short: All pages' Views each day. */
  height?: number;
  /** A chart over time's Google updates (`ChartCard`). Bars of named things have none. */
  updates?: CardUpdates;
}) {
  const table = (point: { row: Record<string, unknown>; heading: ReactNode }) => <ChartReadoutTable {...readout(point)} />;
  return (
    <SearchConsoleChartCard title={title} hint={hint} exportName={exportName} csv={csv} host={host} from={from} to={to} step={step} updates={waiting === null ? updates : undefined} controls={waiting === null ? <ExplorerToolbar controls={controls} /> : undefined}>
      {waiting === undefined ? null : waiting !== null ? <p className="py-10 text-center text-[12px] text-muted">{waiting}</p> : (
        <div className="flex flex-col gap-5">
          {nothingTicked !== null ? <p className="py-10 text-center text-[13px] text-muted">{nothingTicked}</p>
            : !anything ? <p className="py-10 text-center text-[12px] text-muted">{empty}</p>
              : bars ? <SiteBarChart horizontal={!bars.upright} data={data} series={series} stacked={bars.stacked} labels={bars.labels} readout={table} keyless={bars.keyless} formatScale={bars.formatScale} highlight={bars.highlight} height={height} />
                : <SiteLineChart data={data} series={series} height={height} sharedScale readout={table} keepEmptyRows breakGaps />}
        </div>
      )}
    </SearchConsoleChartCard>
  );
}
