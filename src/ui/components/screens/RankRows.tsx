"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { MouseReadout } from "@/src/ui/components/charts/MouseReadout";
import { ChartReveal } from "./ChartReveal";

/**
 * Where each website ranks on Google, a row per keyword: a dot per website at its position, yours larger and in front
 * (docs/design-system/components/RankRows; Anthony, 18 December 2026, of the Insights page canvas's part 07, "Tracked
 * websites above you": "can we build this new component as a standard shared component please that we can reuse").
 * Position 1 is on the left. A website below `deepest` is drawn at the end, and the readout says its real position.
 *
 * Drawn in real pixels at its measured width, never stretched (`src/chart-size-drift.test.ts`). The dots take their
 * colours from the screen: yours `CHART_SERIES_ORANGE`, the tracked websites `RIVAL_COLOURS`, at full strength. Pointing at
 * a dot shows the website, its position and the page Google showed, in the app's readout. `hover` is required, never a
 * choice a screen can leave off (`src/chart-hover-drift.test.ts`). A row with an `href` opens its keyword's page, the
 * whole row a link that ends in an arrow, as a table's row does.
 */
export type RankDot = {
  key: string;
  /** The website, as its address: "example.co.uk". */
  name: string;
  /** Its place on Google, 1 the top. */
  position: number;
  /** A colour from `chartPalette.ts`. */
  colour: string;
  /** The page Google showed, as the page's address (`pageAddress`): "/ai-agency/", or another website's with its website. */
  page?: string;
  /** The client's own website: drawn larger, in front of the rest. */
  yours?: boolean;
  /** The day its position was checked, in words: "27 November 2026". Websites are checked on their own days. */
  day?: string;
};

export type RankRow = {
  key: string;
  label: string;
  href?: string;
  dots: readonly RankDot[];
  /** The row's figure in the `figure` column, as it's said: "2,400", or "–" when it isn't known. */
  figure?: string;
};

const TICKS = [1, 5, 10, 20, 30, 50, 100] as const;
const ROW_HEIGHT = 48;
/**
 * The dots' radii, bigger since 18 December 2026 so a dot is easy to point at (Anthony, of part 07: "i think we need to
 * make the bubbles bigger so the hover state is easier"). Each also has a wider ring nobody sees that takes the pointer
 * (`REACH`), so a near miss still shows its hover.
 */
const DOT = 7;
const YOURS = 9;
const REACH = 13;
/** Room at each end so a dot at the first or the last position isn't cut in half. */
const EDGE = YOURS + 2;
/**
 * How far the track reaches by itself: to the lowest dot, never less than 30 (page three of Google), never more than 100
 * (as deep as Visibility checks). A dot past 100 sits at the end, and the readout says its real position.
 */
export const RANK_TRACK_LEAST = 30;
export const RANK_TRACK_MOST = 100;

/** The lowest position a chart of these rows draws, so every dot sits at its own position up to 100. */
export function deepestOf(rows: readonly RankRow[]): number {
  const lowest = rows.flatMap((row) => row.dots.map((dot) => Math.min(dot.position, RANK_TRACK_MOST)));
  return Math.max(RANK_TRACK_LEAST, ...lowest);
}

/** Where a position sits across a track this wide: 1 at the left, `deepest` (or anything below it) at the right. */
export function rankX(position: number, width: number, deepest: number): number {
  const place = Math.min(Math.max(position, 1), deepest);
  return Number((EDGE + ((width - EDGE * 2) * (place - 1)) / Math.max(deepest - 1, 1)).toFixed(2));
}

/** The positions marked along the top: the usual steps up to `deepest`, and `deepest` itself. */
export function rankTicks(deepest: number): number[] {
  const marks: number[] = TICKS.filter((tick) => tick < deepest);
  return [...marks, deepest];
}

/**
 * Each dot's height in its row: websites at the same position stand one above the other rather than hide each other.
 * Yours comes last, so it's drawn in front.
 */
export function rankDots(dots: readonly RankDot[]): Array<RankDot & { y: number }> {
  const ordered = [...dots].sort((a, b) => Number(Boolean(a.yours)) - Number(Boolean(b.yours)));
  const shared = new Map<number, number>();
  for (const dot of ordered) shared.set(dot.position, (shared.get(dot.position) ?? 0) + 1);
  const seen = new Map<number, number>();
  return ordered.map((dot) => {
    const count = shared.get(dot.position) ?? 1;
    const index = seen.get(dot.position) ?? 0;
    seen.set(dot.position, index + 1);
    return { ...dot, y: ROW_HEIGHT / 2 + (index - (count - 1) / 2) * (DOT * 2 + 2) };
  });
}

export function RankRows({ rows, heading, label, deepest: asked, hover, figure }: {
  rows: readonly RankRow[];
  /** The heading over the names: "Keyword". */
  heading: string;
  /** Said to a screen reader, as what the chart shows. */
  label: string;
  /** The lowest position drawn; below it, a dot sits at the end. By itself, the lowest dot's (`deepestOf`). */
  deepest?: number;
  /** What the readout calls a dot's position, its page and the day it was checked: "Position", "Page", "Checked". */
  hover: { position: string; page: string; day?: string };
  /**
   * A column between the names and the dots, for one figure a row: a keyword's searches a month (Anthony, 18 December
   * 2026, of part 07: "do we have search volume available for these keywords", then "Add volume"). Its heading is the
   * industry's short name, with the whole name on hover and to a screen reader.
   */
  figure?: { heading: string; about: string };
}) {
  const [watch, width] = useElementWidth();
  const area = useRef<HTMLDivElement | null>(null);
  const [pointed, setPointed] = useState<{ row: string; dot: string } | null>(null);
  const deepest = asked ?? deepestOf(rows);
  const ticks = rankTicks(deepest);
  const lit = pointed ? rows.find((row) => row.key === pointed.row)?.dots.find((dot) => dot.key === pointed.dot) ?? null : null;
  const grid = figure
    ? "grid grid-cols-[minmax(120px,220px)_64px_minmax(0,1fr)_13px] items-center gap-x-6 px-5"
    : "grid grid-cols-[minmax(120px,220px)_minmax(0,1fr)_13px] items-center gap-x-6 px-5";

  return (
    <div ref={area} data-part="rank-rows" className="relative border border-line" onMouseLeave={() => setPointed(null)}>
      <div className={`${grid} h-10`}>
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{heading}</span>
        {figure ? (
          <span data-part="rank-figure-heading" title={figure.about} className="whitespace-nowrap text-right text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">
            <span aria-hidden="true">{figure.heading}</span>
            <span className="sr-only">{figure.about}</span>
          </span>
        ) : null}
        <div ref={watch} className="relative h-full" aria-hidden>
          {width > 0 ? ticks.map((tick) => (
            <span key={tick} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 font-mono text-[11px] tabular-nums text-muted" style={{ left: rankX(tick, width, deepest) }}>{tick}</span>
          )) : null}
        </div>
        <span />
      </div>
      <ChartReveal replay={rows.map((row) => row.key).join("|")} motion="rise" figures="[data-rank-dot]">
        {rows.map((row) => {
          const dots = rankDots(row.dots);
          const said = `${row.label}: ${dots.map((dot) => `${dot.name} ${dot.position}`).join(", ")}`;
          const track = (
            <div className="relative" style={{ height: ROW_HEIGHT }}>
              {width > 0 ? (
                <svg role="img" aria-label={said} width={width} height={ROW_HEIGHT} className="block">
                  {ticks.map((tick) => {
                    const x = Math.round(rankX(tick, width, deepest)) + 0.5;
                    return <line key={tick} x1={x} x2={x} y1={0} y2={ROW_HEIGHT} stroke="var(--color-line-faint)" strokeWidth={1} />;
                  })}
                  {dots.map((dot) => (
                    <g key={dot.key} onMouseEnter={() => setPointed({ row: row.key, dot: dot.key })}>
                      <circle data-rank-reach="" cx={rankX(dot.position, width, deepest)} cy={dot.y} r={REACH} fill="transparent" />
                      <circle
                        data-rank-dot=""
                        cx={rankX(dot.position, width, deepest)}
                        cy={dot.y}
                        r={dot.yours ? YOURS : DOT}
                        fill={dot.colour}
                        stroke={dot.yours ? "var(--color-background)" : "none"}
                        strokeWidth={dot.yours ? 2 : 0}
                        opacity={pointed === null || (pointed.row === row.key && pointed.dot === dot.key) ? 1 : 0.55}
                      />
                    </g>
                  ))}
                </svg>
              ) : null}
            </div>
          );
          const name = (
            <>
              <span className="block truncate text-[13px] text-foreground" title={row.label}>{row.label}</span>
              {figure ? <span data-part="rank-figure" className="text-right font-mono text-[13px] tabular-nums text-foreground">{row.figure ?? "–"}</span> : null}
            </>
          );
          return row.href ? (
            <Link key={row.key} href={row.href} data-part="rank-row" className={`${grid} border-t border-line-faint transition-colors hover:bg-foreground/[0.02] focus-visible:outline-2 focus-visible:outline-brand`}>
              {name}
              {track}
              <ArrowRight aria-hidden className="h-[13px] w-[13px] text-muted" />
            </Link>
          ) : (
            <div key={row.key} data-part="rank-row" className={`${grid} border-t border-line-faint`}>
              {name}
              {track}
              <span />
            </div>
          );
        })}
      </ChartReveal>
      <span className="sr-only">{label}</span>
      <MouseReadout area={area}>
        {lit ? (
          <ChartTooltipSurface heading={lit.name}>
            <ChartTooltipRow colour={lit.colour} value={lit.position} label={hover.position} />
            {lit.page ? <ChartTooltipRow value={lit.page} label={hover.page} /> : null}
            {lit.day && hover.day ? <ChartTooltipRow value={lit.day} label={hover.day} /> : null}
          </ChartTooltipSurface>
        ) : null}
      </MouseReadout>
    </div>
  );
}
