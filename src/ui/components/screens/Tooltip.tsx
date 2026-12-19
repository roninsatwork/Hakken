"use client";

import { cloneElement, useId, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { readoutRoom } from "@/src/ui/components/charts/placeReadout";
import { LAYER } from "@/src/ui/lib/layers";

/**
 * A tooltip the app draws itself: what a control is, shown above it while
 * the mouse rests on it or it has keyboard focus, and named to a screen
 * reader through `aria-describedby`. Chosen for the eye in the header on
 * 2026-10-29 (sees-header-and-rolling-dates-plan.md, part one; Anthony: "we
 * need a hover state for the what it is"); until then the app's icon buttons
 * used the browser's own `title`, which looks different in every browser.
 *
 * Wrap one control: `<Tooltip label="…"><Button … /></Tooltip>`. The child
 * keeps its own `aria-label`; the tooltip adds the description. Escape hides
 * it while the control keeps focus.
 *
 * It stays on screen (Anthony, 2026-10-29, a square at the map's right edge:
 * "it goes off the screen which is not a good UX for the clients"): centred
 * over its control, then moved in from either edge of the window as far as
 * it needs, and a long label wraps at 14rem, deeper rather than wider
 * (Anthony: "make the hover deeper not wider"); a label's own line breaks
 * are kept.
 */
const EDGE = 8;
export function Tooltip({ label, children, shown: shownAtFirst = false, className = "relative inline-flex", align = "centre", side = "above" }: {
  label: string;
  children: ReactElement<{ "aria-describedby"?: string }>;
  /** Shown from the start: the drawing kit's example. */
  shown?: boolean;
  /** The wrapper's layout classes, for a wrapped part that must shrink or fill: never a colour. */
  className?: string;
  /**
   * Where the tip sits over its control: centred, or ending at its right edge. A row's buttons sit at the table's right
   * end, inside a box that scrolls sideways rather than spill, so a centred tip there was cut off and made the table
   * scroll (5 December 2026). Ending at the button's edge keeps it inside the table.
   */
  align?: "centre" | "end";
  /**
   * Below its control rather than above: a table's heading, whose box hides a tip above it (the Topics canvas,
   * 6 December 2026: "descriptive hover states over the table titles"). Below, it's kept inside the box that clips it, and
   * goes above when that box has no room under the control: a table's last row cut the tip off and scrolled (19 December 2026).
   */
  side?: "above" | "below";
}) {
  const id = useId();
  const [shown, setShown] = useState(shownAtFirst);
  const bubble = useRef<HTMLSpanElement | null>(null);
  const [shift, setShift] = useState(0);
  const [noRoomBelow, setNoRoomBelow] = useState(false);
  const below = side === "below" && !noRoomBelow;
  useLayoutEffect(() => {
    if (!shown || !bubble.current) return;
    const rect = bubble.current.getBoundingClientRect();
    const width = typeof window === "undefined" ? 0 : window.innerWidth;
    if (!width || rect.width === 0) return;
    // Below a heading, the tip keeps inside the nearest box that clips it, as the table's own box does. Else inside the
    // window, never under the side menu (Anthony, 17 December 2026: "hoever stats never go off screeen"; `readoutRoom`).
    let box: HTMLElement | null = side === "below" ? bubble.current.parentElement : null;
    while (box && getComputedStyle(box).overflowX === "visible") box = box.parentElement;
    const room = readoutRoom(bubble.current);
    const edge = box ? box.getBoundingClientRect() : { left: room.left ?? 0, right: room.width };
    // The box is measured where it would sit unshifted: measured as shifted, every render asked for a new shift.
    const over = Math.max(0, rect.right - shift - (edge.right - EDGE));
    const under = Math.max(0, edge.left + EDGE - (rect.left - shift));
    const next = Math.round(under - over);
    if (next !== shift) setShift(next);
    // Worked out from the control and the tip's height, never from where the tip is now, so it settles at once.
    const control = bubble.current.parentElement?.getBoundingClientRect();
    const held = box?.getBoundingClientRect();
    if (control && held) setNoRoomBelow(control.bottom + EDGE + rect.height > held.bottom && control.top - EDGE - rect.height >= held.top);
  }, [shown, label, shift, side]);
  return (
    <span
      className={className}
      onMouseEnter={() => setShown(true)}
      onMouseLeave={() => setShown(false)}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setShown(false);
      }}
    >
      {cloneElement(children, { "aria-describedby": shown ? id : undefined })}
      {shown ? (
        <span
          ref={bubble}
          role="tooltip"
          id={id}
          data-part="tooltip"
          className={`pointer-events-none absolute ${align === "end" ? "right-0" : "left-1/2"} ${below ? "top-full mt-2 normal-case" : "-top-2"} w-max max-w-[14rem] whitespace-pre-line border border-border-dim bg-card px-3 py-2 text-center text-[12px] font-normal tracking-normal text-foreground shadow-lg ${LAYER.RAISED}`}
          style={{ transform: `translate(${align === "end" ? `${shift}px` : `calc(-50% + ${shift}px)`}, ${below ? "0" : "-100%"})` }}
        >
          {label}
        </span>
      ) : null}
    </span>
  );
}
