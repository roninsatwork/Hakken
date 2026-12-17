"use client";

import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { LAYER } from "@/src/ui/lib/layers";
import { moveReadout } from "@/src/ui/components/charts/placeReadout";

/** Where a readout goes, shared with every chart's hover (`src/ui/components/charts/placeReadout.ts`). */
export { placeReadout } from "@/src/ui/components/charts/placeReadout";

type Hover<Key> = { key: Key; x: number; y: number };

/**
 * A hover readout for bars drawn by hand rather than by the chart library —
 * the Overview's pages by kind and its branded searches — following the
 * pointer as a chart's does, so every bar shows its numbers where the eye
 * already is (Anthony, 2026-09-25: "we need hover states on the graphs and
 * bars as you cant make out the numbers").
 *
 * Spread `bind(key)` on each bar, put them all inside `HoverArea`, and give it
 * the readout for a key — drawn on `ChartTooltipSurface`, the panel every
 * chart's hover uses.
 */
export function useHoverReadout<Key extends string>() {
  const [hover, setHover] = useState<Hover<Key> | null>(null);
  const bind = (key: Key) => ({
    onMouseMove: (event: MouseEvent<HTMLElement>) => {
      const area = event.currentTarget.closest("[data-hover-area]")?.getBoundingClientRect();
      if (!area) return;
      setHover({ key, x: event.clientX - area.left, y: event.clientY - area.top });
    },
    onMouseLeave: () => setHover(null),
  });
  return { hover, bind };
}

export function HoverArea<Key extends string>({ hover, readout, children, className = "" }: {
  hover: Hover<Key> | null;
  readout: (key: Key) => ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const area = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // Placed by its own measured size before it's painted, set on the readout itself as `MouseReadout` does, so measuring
  // it never draws the area's children again: inside the window, and never under the side menu (`moveReadout`).
  useLayoutEffect(() => {
    const element = box.current;
    if (!hover || !element || !area.current) return;
    moveReadout(element, area.current, hover);
  });
  return (
    <div ref={area} data-hover-area className={`relative ${className}`}>
      {children}
      {hover ? (
        <div
          ref={box}
          data-part="hover-readout"
          className={`pointer-events-none absolute w-max ${LAYER.RAISED}`}
          style={{ left: hover.x, top: hover.y }}
        >
          {readout(hover.key)}
        </div>
      ) : null}
    </div>
  );
}
