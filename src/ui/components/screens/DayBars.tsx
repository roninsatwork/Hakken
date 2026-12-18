"use client";

import { useRef, useState } from "react";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { MouseReadout } from "@/src/ui/components/charts/MouseReadout";
import { ChartReveal } from "./ChartReveal";

/**
 * A figure's days as small upright bars under it, one a day across the dates chosen (the new look,
 * docs/design-system/components/DayBars, 17 December 2026: Anthony chose Way 4, whose figures carry these). Every small chart in a
 * box is bars since 18 December 2026, and the line part, `Sparkline`, is gone.
 *
 * Drawn in real pixels at its measured width, never stretched (`src/chart-size-drift.test.ts`), in the figure's own chart
 * colour at full strength (`src/chart-brightness-drift.test.ts`). A day of nought keeps a 1px stub, so the gap still reads
 * as a day rather than as a hole.
 *
 * Pointing at a bar shows that day and its figure in the app's readout. `hover` is required, never a choice a screen can
 * leave off (Anthony, 6 December 2026: "every chart needs a hover"; `src/chart-hover-drift.test.ts`).
 */
export function DayBars({ values, colour, height = 40, label, hover }: {
  values: readonly number[];
  /** A colour from `chartPalette.ts`. */
  colour: string;
  height?: number;
  /** Said to a screen reader, as the figure's days in words. */
  label: string;
  /** Each value's day in words, the figure written as the box writes it, and what it counts: the readout when pointed at. */
  hover: { days: readonly string[]; figure: (value: number) => string; name: string };
}) {
  const [watch, width] = useElementWidth();
  const area = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const bars = width > 0 && values.length > 0 ? dayBars(values, width, height) : null;
  const pointed = at !== null && at < values.length ? at : null;
  return (
    <div ref={area} className="relative w-full" onMouseLeave={() => setAt(null)}>
      <div ref={watch} data-part="day-bars" className="w-full" style={{ height }}>
        {bars ? (
          <ChartReveal replay={`${values.length}:${values[0]}:${values[values.length - 1]}`} motion="rise" figures="[data-day-bar]">
            <svg role="img" aria-label={label} width={width} height={height} className="block">
              {bars.map((bar, index) => (
                <rect
                  key={index}
                  data-day-bar=""
                  x={bar.x}
                  y={bar.y}
                  width={bar.width}
                  height={bar.height}
                  fill={colour}
                  opacity={pointed === null || pointed === index ? 1 : 0.55}
                />
              ))}
            </svg>
          </ChartReveal>
        ) : null}
      </div>
      {bars ? (
        <div className="absolute inset-0 flex" data-part="day-bars-hover">
          {values.map((_, index) => <div key={index} className="h-full flex-1" onMouseEnter={() => setAt(index)} />)}
        </div>
      ) : null}
      <MouseReadout area={area}>
        {pointed !== null ? (
          <ChartTooltipSurface heading={hover.days[pointed]}>
            <ChartTooltipRow colour={colour} value={hover.figure(values[pointed])} label={hover.name} />
          </ChartTooltipSurface>
        ) : null}
      </MouseReadout>
    </div>
  );
}

/**
 * Each day's bar at this size: the busiest day reaches the top, a day of nought keeps a 1px stub, and a gap of 2px
 * between bars (1px once there are too many days for 2) so the days read apart however many there are.
 */
export function dayBars(values: readonly number[], width: number, height: number) {
  const top = Math.max(...values, 0) || 1;
  const slot = width / values.length;
  const gap = slot >= 6 ? 2 : slot >= 2.5 ? 1 : 0;
  const barWidth = Math.max(slot - gap, 1);
  return values.map((value, index) => {
    const tall = Math.max(Math.round((height * Math.max(value, 0)) / top), 1);
    return { x: Number((index * slot).toFixed(2)), y: height - tall, width: Number(barWidth.toFixed(2)), height: tall };
  });
}
