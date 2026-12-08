"use client";

import { useRef, useState } from "react";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { MouseReadout } from "@/src/ui/components/charts/MouseReadout";
import { ChartReveal } from "./ChartReveal";

/**
 * A share of a whole as a ring, filled clockwise from the top in a chart palette colour (`chartPalette.ts`) on the
 * theme's own track. Under a figure that says the number: Visibility's Overview draws Website strength and Home page
 * strength, each out of 1,000, this way. Both rings were drawn by hand in the Overview until 2 December 2026 (Anthony:
 * "replace them"), so any screen with a score out of a whole takes this one.
 *
 * Drawn in real pixels at its own size, never stretched (`src/chart-size-drift.test.ts`), and named to a screen reader
 * by `label`, since the ring alone says nothing.
 *
 * Pointing at it shows its `readout` in the app's readout, as every chart does (Anthony, 6 December 2026: "every chart
 * needs a hover"; `src/chart-hover-drift.test.ts`): the figure first, in the ring's colour.
 */
export function Ring({ value, colour, label, readout, size = 60, thickness = 8 }: {
  /** 0 to 1, or null for a figure there is none of: the track alone. */
  value: number | null;
  /** A colour from `chartPalette.ts`. */
  colour: string;
  /** What the ring shows, in words: "Website strength: 300 out of 1,000". */
  label: string;
  /** What pointing at the ring shows: its name over its figures, each on its own line. */
  readout: { heading: string; rows: ReadonlyArray<{ value: string; label: string }> };
  /** The ring's width and height, in pixels. */
  size?: number;
  /** How thick the ring is, in pixels. */
  thickness?: number;
}) {
  const middle = size / 2;
  // A two-pixel margin inside the box, so the stroke's edge is never cut: the Overview's rings as they were built.
  const radius = middle - thickness / 2 - 2;
  const around = 2 * Math.PI * radius;
  const filled = value === null ? 0 : Math.min(1, Math.max(0, value)) * around;
  const area = useRef<HTMLDivElement | null>(null);
  const [pointed, setPointed] = useState(false);
  return (
    <div ref={area} className="relative w-fit" onMouseEnter={() => setPointed(true)} onMouseLeave={() => setPointed(false)}>
    <ChartReveal replay={String(value)} motion="fade" figures="[data-ring]">
      <svg width={size} height={size} role="img" aria-label={label} data-part="ring" className="block">
        <circle cx={middle} cy={middle} r={radius} fill="none" strokeWidth={thickness} stroke="currentColor" className="text-border-dim" />
        {filled > 0 ? (
          <circle
            data-ring=""
            cx={middle}
            cy={middle}
            r={radius}
            fill="none"
            strokeWidth={thickness}
            stroke={colour}
            strokeDasharray={`${filled.toFixed(1)} ${around.toFixed(1)}`}
            transform={`rotate(-90 ${middle} ${middle})`}
          />
        ) : null}
      </svg>
    </ChartReveal>
      <MouseReadout area={area}>
        {pointed ? (
          <ChartTooltipSurface heading={readout.heading}>
            {readout.rows.map((row, at) => <ChartTooltipRow key={row.label} colour={at === 0 ? colour : undefined} value={row.value} label={row.label} />)}
          </ChartTooltipSurface>
        ) : null}
      </MouseReadout>
    </div>
  );
}
