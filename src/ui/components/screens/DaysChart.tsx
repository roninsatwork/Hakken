"use client";

import type { ReactNode } from "react";
import { coarserThanStep, monthsMatch, perStep, splitAtMonths, stepKey } from "@/src/app/(dashboard)/app/analytics/_components/stepScale";
import { datedRow, partMonth } from "@/src/app/(dashboard)/app/sites/_components/datedRows";
import type { CardUpdates } from "@/src/ui/components/charts/ChartUpdates";
import type { SiteSeries } from "@/src/ui/components/charts/SiteCharts";
import { formatMonth, formatNumber, formatShortDay, toCsv } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import type { ChartReadoutTableProps, ReadoutCell } from "@/src/ui/components/charts/ChartReadoutTable";
import { ChartExplorer, type ExplorerControl } from "./ChartExplorer";
import type { ExplorerStep } from "./chartExplorerRule";

/**
 * Figures over the page's dates, stepping by day, week or month, with their menus and their hover: the kit's chart with
 * menus (`ChartExplorer`), with the sums every such chart needs done once (Anthony, 2026-11-05: "I only want reusable shared
 * components"; docs/plans/active/campaigns-new-page-plan-2026-11-05.md). Visits, All pages, Funnel and Campaigns each wrote
 * their own until then. It's given plain figures and reads nothing: the page does the reading and hands over the words.
 *
 * A week or month held whole is drawn as its average for the step, so it sits on the same scale as the points beside it. A line
 * can be laid under the dates step by step (`under`, the first under the first), or have no figure where it has no point (`gaps`).
 */

export type DaysPoint = { day: string; lastDay?: string; value: number };

export type DaysLine = {
  key: string;
  name: string;
  colour: string;
  dashed?: boolean;
  points: readonly DaysPoint[];
  /** The span before, laid under the dates step by step, so a month's weekends need not line up. */
  under?: boolean;
  /** A step this line has no point in has no figure, rather than none: 31 October against a September with 30 days. */
  gaps?: boolean;
  /**
   * A figure for every 100 of something (Services' events for every 100 visits, services-new-page-plan-2026-11-07.md): each
   * step's points added up, for every 100 of these added up over the same days. A rate is the same whatever the step, so it's
   * never averaged for a long one, and a step with none of these has no figure.
   */
  per?: readonly DaysPoint[];
  /**
   * What `per` counts for: 100 unless given. Search Console's average position is 1 — each day's position times its
   * impressions, for every one impression — so a week's or month's position is weighed by impressions, as Google
   * weighs it (search-console-performance-way-3-plan-2026-11-17.md).
   */
  perScale?: number;
};

type Bucket = { first: string; last: string; sum: number };

function bucketsOf(points: readonly DaysPoint[], step: ExplorerStep): Array<[string, Bucket]> {
  const buckets = new Map<string, Bucket>();
  for (const point of splitAtMonths(step, points)) {
    const key = stepKey(step, point.day, point.lastDay);
    const bucket = buckets.get(key) ?? { first: point.day, last: point.day, sum: 0 };
    if (point.day < bucket.first) bucket.first = point.day;
    const last = point.lastDay ?? point.day;
    if (last > bucket.last) bucket.last = last;
    bucket.sum += point.value;
    buckets.set(key, bucket);
  }
  return [...buckets.entries()].sort(([left], [right]) => left.localeCompare(right));
}

const shown = (bucket: Bucket, step: ExplorerStep) => Math.round(perStep(bucket.sum, bucket.first, bucket.last, step) * 10) / 10;
/** Some count for every 100 of another (or every `scale`), to one place: null with none of the other. */
const perHundred = (count: number, of: number, scale = 100) => (of > 0 ? Math.round((10 * scale * count) / of) / 10 : null);

/** Where a row keeps a `per` line's own count for the step. */
export const perKey = (key: string) => `${key}:per`;

/** A chart's rows: each step's first and last day, and each line's figure. Plain code, so a chart and its tests share one sum. */
export function daysChartRows(step: ExplorerStep, lines: readonly DaysLine[]): Array<Record<string, unknown>> {
  const steps = new Map<string, { first: string; last: string; sums: Map<string, number>; pers: Map<string, number> }>();
  for (const line of lines.filter((one) => !one.under)) {
    for (const point of splitAtMonths(step, line.points)) {
      const key = stepKey(step, point.day, point.lastDay);
      const held = steps.get(key) ?? { first: point.day, last: point.day, sums: new Map<string, number>(), pers: new Map<string, number>() };
      if (point.day < held.first) held.first = point.day;
      const last = point.lastDay ?? point.day;
      if (last > held.last) held.last = last;
      held.sums.set(line.key, (held.sums.get(line.key) ?? 0) + point.value);
      steps.set(key, held);
    }
    for (const point of splitAtMonths(step, line.per ?? [])) {
      const held = steps.get(stepKey(step, point.day, point.lastDay));
      if (held) held.pers.set(line.key, (held.pers.get(line.key) ?? 0) + point.value);
    }
  }
  const underneath = lines.filter((one) => one.under).map((line) => ({ key: line.key, buckets: bucketsOf(line.points, step), pers: line.per ? bucketsOf(line.per, step) : null, scale: line.perScale }));
  return [...steps.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([key, held], at) => {
    const values: Record<string, unknown> = {};
    for (const line of lines) {
      if (line.under) continue;
      const sum = held.sums.get(line.key);
      if (line.per) {
        values[line.key] = perHundred(sum ?? 0, held.pers.get(line.key) ?? 0, line.perScale);
        // What the figure is per, added up for the step: the hover's `perColumn` says it (a week's visits beside how far down they read).
        values[perKey(line.key)] = held.pers.get(line.key) ?? 0;
      }
      else values[line.key] = sum === undefined && line.gaps ? null : Math.round(perStep(sum ?? 0, held.first, held.last, step) * 10) / 10;
    }
    for (const line of underneath) {
      const bucket = line.buckets[at]?.[1];
      const per = line.pers?.[at]?.[1];
      values[line.key] = !bucket || !monthsMatch(step, held, bucket) ? null : line.pers ? perHundred(bucket.sum, per?.sum ?? 0, line.scale) : shown(bucket, step);
    }
    if (coarserThanStep(held.first, held.last, step)) values.coarse = true;
    // A week's hover names its days, as Search Console's charts do: "1 Dec – 6 Dec", never its Monday alone.
    const readout = step === "week" && held.last !== held.first ? { readout: `${formatShortDay(held.first)} – ${formatShortDay(held.last)}` } : partMonth(step, key, held.first, held.last);
    return datedRow(
      { day: step === "month" ? `${key}-01` : held.first, lastDay: held.last, ...readout },
      values,
      step === "month" ? formatMonth(key) : formatShortDay(held.first),
    );
  });
}

export function DaysChart({ title, hint, exportName, csvDay, host, step, waiting, controls, nothingTicked = null, lines, figure, plain = false, anything, empty, height, format = formatNumber, perColumn = null, upright = false, updates }: {
  title: string;
  /** What the chart shows. Given as a function, told whether a step stands for more than the step drawn, for the words that say so. */
  hint: ReactNode | ((coarse: boolean) => ReactNode);
  exportName: string;
  /** The download's first heading. */
  csvDay: string;
  host: string;
  step: ExplorerStep;
  /** As `ChartExplorer`'s: undefined while the figures load, words in place of everything while they can't be drawn. */
  waiting: string | null | undefined;
  controls: readonly ExplorerControl[];
  /** Words in place of the chart when a tick box has nothing ticked. */
  nothingTicked?: string | null;
  lines: readonly DaysLine[];
  /** What the lines are, at the head of the hover's column. */
  figure: string;
  /** A plain hover column, for a chart whose lines aren't one figure set against itself: a step with none says 0. */
  plain?: boolean;
  /** Whether there's anything to draw, where having rows isn't enough. */
  anything?: (rows: ReadonlyArray<Record<string, unknown>>) => boolean;
  empty: string;
  height?: number;
  /** How the hover writes a figure: whole numbers, unless the lines are a figure for every 100 ("1.6"). */
  format?: (value: number) => string;
  /**
   * A second column in the hover: each `per` line's count for the step, under this name. Clarity's "How far down people
   * read, each week" shows each week's visits beside how far down they read (Anthony, 18 December 2026, "WAY 3").
   */
  perColumn?: string | null;
  /**
   * Upright bars side by side, a pair a step, in place of lines, with no key under them as the hover names each bar. For a
   * figure that breaks into gaps as a line: a page with a few visits a day (Anthony, 18 December 2026: "Empty lines are a
   * bad thing", then "WAY 3").
   */
  upright?: boolean;
  /** Its Google updates: where their totals come from, and its lines (`ChartUpdates.tsx`). */
  updates?: CardUpdates;
}) {
  const data = daysChartRows(step, lines);
  const series: SiteSeries[] = lines.map((line) => ({ key: line.key, name: line.name, colour: line.colour, ...(line.dashed ? { dashed: true } : {}) }));
  const coarse = data.some((row) => row.coarse === true);
  const readout = ({ row, heading }: { row: Record<string, unknown>; heading: ReactNode }): ChartReadoutTableProps => ({
    heading,
    columns: [{ key: "figure", label: figure, ...(plain ? {} : { tone: "band" as const, drawn: true }) }, ...(perColumn ? [{ key: "per", label: perColumn }] : [])],
    rows: lines.map((line) => {
      const value = row[line.key];
      const cell = plain
        ? { text: format(typeof value === "number" ? value : 0), quiet: !value }
        : typeof value === "number" ? { text: format(value) } : { text: "–", quiet: true };
      const count = row[perKey(line.key)];
      const cells: Record<string, ReadoutCell> = { figure: cell };
      if (perColumn && line.per) cells.per = { text: formatNumber(typeof count === "number" ? count : 0), quiet: !count };
      return { key: line.key, name: line.name, colour: line.colour, cells };
    }),
  });
  return (
    <ChartExplorer
      title={title}
      hint={typeof hint === "function" ? hint(coarse) : hint}
      exportName={exportName}
      csv={() => toCsv([csvDay, ...lines.map((line) => line.name)], data.map((row) => [String(row.day), ...lines.map((line) => (row[line.key] as number | null | undefined) ?? null)]))}
      host={host}
      from={null}
      to={null}
      step={step}
      waiting={waiting}
      controls={controls}
      nothingTicked={nothingTicked}
      data={data}
      series={series}
      readout={readout}
      anything={anything ? anything(data) : data.length > 0}
      empty={empty}
      height={height}
      updates={updates}

      {...(upright ? { bars: { upright: true, keyless: true, labels: () => null, formatScale: format } } : {})}
    />
  );
}
