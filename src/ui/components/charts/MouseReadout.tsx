"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { LAYER } from "@/src/ui/lib/layers";
import { cn } from "@/src/ui/lib/utils";

/** How far the hover sits from the mouse, and how much room it wants before it turns back on itself. */
const READOUT_GAP = 14;
const READOUT_ROOM = { width: 270, height: 170 };

/** A point in the chart's own box, with the box's size: where the mouse is, or where a part with keyboard focus sits. */
export type ReadoutPoint = { x: number; y: number; width: number; height: number };

/**
 * A chart's hover panel beside the mouse, turned back at the chart's edges (Anthony, 2026-11-04, on the map of pages; used
 * by `SiteTreemap` and `PageFlowChart`). It keeps the mouse to itself, so the chart isn't drawn again each time it moves.
 * Put `area` on a `relative` box round the chart.
 *
 * `below` opens it under the mouse and never above, so it never covers the names over a chart's top row: `FromToGrid`'s
 * websites and bands (Anthony, 7 December 2026, Way 3 on the Topics canvas: "these hover states are terrible"). It
 * turns left by its own measured width when it won't fit to the right, and slides in from the edge when it fits neither
 * side, as a long page address can. `at` shows it at a part with keyboard focus, where no mouse is.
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
  // Below the mouse, the panel is placed by its own width, measured before it is painted: set on the panel itself, as
  // `HundredGrid` moves its readout, so measuring it never draws the chart again.
  useLayoutEffect(() => {
    const element = panel.current;
    if (!below || !element || !point) return;
    const width = element.getBoundingClientRect().width;
    const right = point.x + READOUT_GAP;
    const leftOf = point.x - READOUT_GAP - width;
    element.style.left = `${right + width <= point.width ? right : leftOf >= 0 ? leftOf : Math.max(0, point.width - width)}px`;
  });
  if (!children || !point) return null;
  if (below) {
    return (
      <div ref={panel} data-part="mouse-readout" className={cn("pointer-events-none absolute", LAYER.RAISED)} style={{ top: point.y + READOUT_GAP }}>
        {children}
      </div>
    );
  }
  const left = point.x + READOUT_GAP + READOUT_ROOM.width > point.width;
  const above = point.y + READOUT_GAP + READOUT_ROOM.height > point.height;
  return (
    <div
      data-part="mouse-readout"
      className={cn("pointer-events-none absolute", LAYER.RAISED)}
      style={{
        left: point.x + (left ? -READOUT_GAP : READOUT_GAP),
        top: point.y + (above ? -READOUT_GAP : READOUT_GAP),
        transform: `translate(${left ? "-100%" : "0"}, ${above ? "-100%" : "0"})`,
      }}
    >
      {children}
    </div>
  );
}
