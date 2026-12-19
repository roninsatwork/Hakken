"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import { MouseReadout, type ReadoutPoint } from "@/src/ui/components/charts/MouseReadout";
import { ChartReveal } from "./ChartReveal";

/**
 * How many clicks away a page's other pages are: the page in the middle, with a ring for 1, 2 and 3 clicks and a dot on
 * them for each page (docs/design-system/components/ReachRings; Way 3 of the Harmonic Centrality canvas, Anthony, 19
 * December 2026: "way 3"). The pages 1 click away, the ones that link to it, are blue. The rest are grey.
 *
 * Drawn in real pixels, no wider than it needs to be and smaller where there's less room, never stretched
 * (`src/chart-size-drift.test.ts`). Each dot is a link to its page, and pointing at one, or reaching it with the
 * keyboard, shows the app's readout. `hover` is required, so no screen can leave it off.
 */
export type ReachDot = { key: string; name: string; ring: 1 | 2 | 3; href: string; /** The words it links with, for a page 1 click away. */ words?: string | null };

const RINGS = [1, 2, 3] as const;
const RADII = { 1: 130, 2: 225, 3: 300 } as const;
const SIZE = 680;
/** The gap left at the top of each ring for its name, in radians either side. */
const GAP = 0.2;
const DOT = 6;
const DOT_LEAST = 2.5;
const CENTRE = 11;
/** How far round a dot the pointer still finds it, where its neighbours leave room. */
const REACH = 13;

/** Each dot's place on its ring, spread evenly with room for the ring's name, and its size: smaller on a crowded ring. */
export function ringDots(dots: readonly ReachDot[], scale: number): Array<ReachDot & { x: number; y: number; r: number; reach: number }> {
  return RINGS.flatMap((ring) => {
    const here = dots.filter((dot) => dot.ring === ring);
    const apart = (RADII[ring] * scale * (Math.PI * 2 - GAP * 2)) / Math.max(here.length, 1);
    return here.map((dot, at) => {
      const angle = -Math.PI / 2 + GAP + ((at + 0.5) / here.length) * (Math.PI * 2 - GAP * 2);
      const round = (value: number) => Number(value.toFixed(2));
      return {
        ...dot,
        x: round(Math.cos(angle) * RADII[ring] * scale),
        y: round(Math.sin(angle) * RADII[ring] * scale),
        r: round(Math.min(DOT, Math.max(DOT_LEAST, apart * 0.42))),
        reach: round(Math.min(REACH, Math.max(DOT_LEAST, apart / 2))),
      };
    });
  });
}

export function ReachRings({ centre, dots, ringName, label, hover }: {
  /** The page in the middle, and what its hover says. */
  centre: { name: string; figures: ReadonlyArray<{ value: string; label: string }> };
  dots: readonly ReachDot[];
  /** A ring's name: "2 clicks". */
  ringName: (ring: 1 | 2 | 3) => string;
  /** Said to a screen reader, as what the chart shows. */
  label: string;
  /** What the hover calls a dot's clicks and the words it links with. */
  hover: { clicks: (ring: 1 | 2 | 3) => string; words: string };
}) {
  const [watch, width] = useElementWidth();
  const area = useRef<HTMLDivElement | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [at, setAt] = useState<ReadoutPoint | null>(null);
  const scale = Math.min(1, width / SIZE);
  const size = Math.round(SIZE * scale);
  const middle = size / 2;
  const drawn = width > 0 ? ringDots(dots, scale) : [];
  const lit = drawn.find((dot) => dot.key === pointed);
  const CENTRE_KEY = " centre";
  const focused = (key: string, x: number, y: number) => {
    setPointed(key);
    setAt({ x: (width - size) / 2 + x, y, width, height: size });
  };
  const left = () => { setPointed(null); setAt(null); };
  const colourOf = (ring: 1 | 2 | 3) => (ring === 1 ? CHART_SERIES_BLUE : CHART_SERIES_SLATE);

  return (
    <div ref={area} data-part="reach-rings" className="relative border border-line" onMouseLeave={left}>
      <div ref={watch} style={{ minHeight: size }}>
        {width > 0 ? (
          <ChartReveal replay={dots.map((dot) => dot.key).join("|")} motion="fade" figures="[data-reach-dot]">
            <svg role="group" aria-label={label} width={size} height={size} className="mx-auto block">
              {RINGS.map((ring) => (
                <g key={ring}>
                  <circle cx={middle} cy={middle} r={RADII[ring] * scale} fill="none" stroke="var(--color-line)" strokeWidth={1} />
                  <text x={middle} y={middle - RADII[ring] * scale - 8} textAnchor="middle" className="fill-secondary text-[11px] font-medium uppercase tracking-[0.08em]">{ringName(ring)}</text>
                </g>
              ))}
              {drawn.map((dot) => (
                <Link
                  key={dot.key}
                  href={dot.href}
                  aria-label={`${dot.name}, ${ringName(dot.ring)}`}
                  onMouseEnter={() => { setAt(null); setPointed(dot.key); }}
                  onFocus={() => focused(dot.key, middle + dot.x, middle + dot.y)}
                  onBlur={left}
                  className="outline-none"
                >
                  <circle cx={middle + dot.x} cy={middle + dot.y} r={dot.reach} fill="transparent" />
                  <circle
                    data-reach-dot=""
                    cx={middle + dot.x}
                    cy={middle + dot.y}
                    r={dot.r}
                    fill={colourOf(dot.ring)}
                    stroke={pointed === dot.key ? "var(--color-foreground)" : "none"}
                    strokeWidth={2}
                    opacity={pointed === null || pointed === dot.key ? 1 : 0.55}
                  />
                </Link>
              ))}
              <circle data-reach-dot="" cx={middle} cy={middle} r={CENTRE} fill={CHART_SERIES_ORANGE} stroke="var(--color-background)" strokeWidth={3} onMouseEnter={() => { setAt(null); setPointed(CENTRE_KEY); }} />
            </svg>
          </ChartReveal>
        ) : null}
      </div>
      <MouseReadout area={area} at={at}>
        {lit ? (
          <ChartTooltipSurface wide heading={lit.name}>
            <ChartTooltipRow colour={colourOf(lit.ring)} value={lit.ring} label={hover.clicks(lit.ring)} />
            {lit.words ? <ChartTooltipRow value={`“${lit.words}”`} label={hover.words} /> : null}
          </ChartTooltipSurface>
        ) : pointed === CENTRE_KEY ? (
          <ChartTooltipSurface wide heading={centre.name}>
            {centre.figures.map((figure, index) => <ChartTooltipRow key={figure.label} colour={index === 0 ? CHART_SERIES_ORANGE : undefined} value={figure.value} label={figure.label} />)}
          </ChartTooltipSurface>
        ) : null}
      </MouseReadout>
    </div>
  );
}
