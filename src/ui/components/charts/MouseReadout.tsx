"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { LAYER } from "@/src/ui/lib/layers";
import { cn } from "@/src/ui/lib/utils";
import { moveReadout } from "./placeReadout";

/** A point in the chart's own box, with the box's size: where the mouse is, or where a part with keyboard focus sits. */
export type ReadoutPoint = { x: number; y: number; width: number; height: number };

/**
 * A chart's hover panel beside the mouse, turned back at the chart's edges (Anthony, 2026-11-04, on the map of pages; used
 * by `SiteTreemap` and `PageFlowChart`). It keeps the mouse to itself, so the chart isn't drawn again each time it moves.
 * Put `area` on a `relative` box round the chart.
 *
 * `below` opens it under the mouse and never above, so it never covers the names over a chart's top row: `FromToGrid`'s
 * websites and bands (Anthony, 7 December 2026, Way 3 on the Topics canvas: "these hover states are terrible"). `at`
 * shows it at a part with keyboard focus, where no mouse is.
 *
 * It's placed by its own measured size inside the room the page gives it (`moveReadout`): never past the window, and
 * never under the side menu. A small chart near the menu turned its readout left by a guessed width, under the menu,
 * where half of it was hidden (the Dashboard's figures, Anthony, 17 December 2026: "we also need to ensure hoever stats
 * never go off screeen").
 */
export function MouseReadout({ area, children, below = false, at = null }: {
  area: RefObject<HTMLElement | null>;
  children: ReactNode;
  below?: boolean;
  at?: ReadoutPoint | null;
}) {
  const [mouse, setMouse] = useState<ReadoutPoint | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const moved = (event: MouseEvent) => {
      const box = element.getBoundingClientRect();
      setMouse({ x: event.clientX - box.left, y: event.clientY - box.top, width: box.width, height: box.height });
    };
    element.addEventListener("mousemove", moved);
    return () => element.removeEventListener("mousemove", moved);
  }, [area]);
  const point = at ?? mouse;
  // Placed by its own size, measured before it's painted, and set on the panel itself, as `HundredGrid` moves its
  // readout, so measuring it never draws the chart again.
  useLayoutEffect(() => {
    const element = panel.current;
    const box = area.current;
    if (!element || !box || !point) return;
    moveReadout(element, box, point, below);
  });
  if (!children || !point) return null;
  return (
    <div ref={panel} data-part="mouse-readout" className={cn("pointer-events-none absolute w-max", LAYER.RAISED)} style={{ left: point.x, top: point.y }}>
      {children}
    </div>
  );
}
