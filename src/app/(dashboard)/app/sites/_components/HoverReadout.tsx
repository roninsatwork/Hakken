"use client";

import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { LAYER } from "@/src/ui/lib/layers";

/** How far the readout sits from the pointer, and the least room it keeps from the window's edges. */
const GAP = 14;
const EDGE = 8;

type Hover<Key> = { key: Key; x: number; y: number };

/**
 * Where a readout's top left corner goes, in the window's own measure, so the whole of it is always on screen (Anthony,
 * 11 December 2026, with a picture of Topics' map, where Software's figures ran past the right edge of the window: "the
 * hover state should not go off the screen"). It used to turn left only when the pointer came within 260 pixels of the
 * area's right edge, however wide the readout was, and it never moved up.
 *
 * Below and to the right of the pointer while it fits inside the area and the window. To the pointer's left when it
 * would pass either right edge, and to the right again when it fits neither side but the window has room. When it fits
 * no side, it slides in from the window's edge. It moves above the pointer when it would pass the window's bottom, and
 * slides up from the bottom when it fits neither way.
 */
export function placeReadout(
  pointer: { x: number; y: number },
  size: { width: number; height: number },
  areaRight: number,
  screen: { width: number; height: number },
): { x: number; y: number } {
  const right = pointer.x + GAP;
  const left = pointer.x - GAP - size.width;
  const screenRight = screen.width - EDGE;
  const x = right + size.width <= Math.min(areaRight, screenRight) ? right
    : left >= EDGE ? left
    : right + size.width <= screenRight ? right
    : Math.max(EDGE, screenRight - size.width);
  const below = pointer.y + GAP;
  const above = pointer.y - GAP - size.height;
  const screenBottom = screen.height - EDGE;
  const y = below + size.height <= screenBottom ? below
    : above >= EDGE ? above
    : Math.max(EDGE, screenBottom - size.height);
  return { x, y };
}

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
  // it never draws the area's children again. The window's width leaves out a scroll bar where there is one.
  useLayoutEffect(() => {
    const element = box.current;
    const bounds = area.current?.getBoundingClientRect();
    if (!hover || !element || !bounds) return;
    const size = element.getBoundingClientRect();
    const screen = {
      width: document.documentElement.clientWidth || window.innerWidth,
      height: document.documentElement.clientHeight || window.innerHeight,
    };
    const at = placeReadout({ x: bounds.left + hover.x, y: bounds.top + hover.y }, size, bounds.right, screen);
    element.style.left = `${at.x - bounds.left}px`;
    element.style.top = `${at.y - bounds.top}px`;
  });
  return (
    <div ref={area} data-hover-area className={`relative ${className}`}>
      {children}
      {hover ? (
        <div
          ref={box}
          data-part="hover-readout"
          className={`pointer-events-none absolute w-max ${LAYER.RAISED}`}
          style={{ left: hover.x + GAP, top: hover.y + GAP }}
        >
          {readout(hover.key)}
        </div>
      ) : null}
    </div>
  );
}
