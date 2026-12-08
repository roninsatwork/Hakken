"use client";

import type { HTMLAttributes } from "react";
import { cn } from "@/src/ui/lib/utils";

/** One part of a bar drawn in parts (`Meter`'s `parts`). */
export type MeterPart = {
  key: string;
  /** Its share of the whole bar, 0 to 1. */
  share: number;
  /** A chart palette colour (`chartPalette.ts`). None leaves the track showing: a part the bar's words don't name. */
  colour?: string;
};

/**
 * A share drawn as a thin bar: how much of the whole a row is, beside its
 * number — never instead of it (the number carries the meaning). One part
 * where Sites, Search Console and the websites admin drew six (2026-10-03
 * clean-up). `colour` is a chart palette colour (`chartPalette.ts`), the one
 * sanctioned source of chart colours; the track is the theme's own.
 *
 * With `parts`, the bar is a whole split into its parts, side by side, each in
 * its own colour with a hair between them: page one's top three beside the
 * rest of it (Position bands), or visits from branded, buying and researching
 * searches (Visibility's Overview). Both were drawn by hand until 2 December
 * 2026 (Anthony: "replace them"). `lit` is the part under the mouse, the rest
 * stepping back, and `bind` gives each part the handlers of the page's hover
 * readout (`useHoverReadout`). `size="lg"` is the tall bar a chart card shows
 * on its own.
 *
 * A bar in parts is a chart, so it always has its hover: `parts` comes with
 * `lit` and `bind`, never without (Anthony, 6 December 2026: "every chart
 * needs a hover"). Position bands' page-one bar was drawn without one until
 * then (`src/chart-hover-drift.test.ts`). A single share sits beside its own
 * number, which says it, and needs none.
 */
type MeterLook = {
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** One share, beside the number that says it. */
type MeterOneShare = MeterLook & {
  /** 0 to 1. */
  value?: number | null;
  /**
   * A second, lighter band after the first, 0 to 1: work under way but not yet
   * done — a collection's requests sent and waiting for their answers, beside
   * those back (Collection pipeline, docs/plans/active/collection-progress-plan.md).
   */
  then?: number | null;
  colour?: string;
  parts?: undefined;
  lit?: undefined;
  bind?: undefined;
};

/** A whole split into parts, each answering the mouse with the page's readout. */
type MeterInParts = MeterLook & {
  /** The whole split into parts, in order, in place of one share. */
  parts: readonly MeterPart[];
  /** The part under the mouse: the others step back. */
  lit: string | null;
  /** Each part's hover handlers, from the page's readout (`useHoverReadout`). */
  bind: (key: string) => HTMLAttributes<HTMLSpanElement>;
  value?: undefined;
  then?: undefined;
  colour?: undefined;
};

export function Meter({ value, then, colour, size = "sm", className, parts, lit, bind }: MeterOneShare | MeterInParts) {
  const track = cn(
    "flex overflow-hidden bg-hover",
    size === "sm" ? "h-1.5 w-40 rounded-full" : size === "md" ? "h-2.5 w-full rounded-full" : "h-7 w-full rounded-lg",
    parts ? "gap-[2px]" : "",
    className,
  );
  if (parts) {
    // Each part takes its share of what the hairs between them leave, so the parts fill the bar exactly.
    const hairs = Math.max(0, parts.length - 1) * HAIR_PX;
    return (
      <span aria-hidden="true" className={track}>
        {parts.map((part) => (
          <span
            key={part.key}
            data-share={part.key}
            {...(part.colour ? bind?.(part.key) : {})}
            className={cn("block h-full shrink-0 transition-opacity", lit && lit !== part.key ? "opacity-40" : "")}
            style={{ width: `calc((100% - ${hairs}px) * ${clamp(part.share)})`, ...(part.colour ? { background: part.colour } : {}) }}
          />
        ))}
      </span>
    );
  }
  const share = value === null || value === undefined ? 0 : clamp(value);
  const after = then === undefined || then === null ? 0 : Math.min(1 - share, Math.max(0, then));
  const fill = { className: cn("block h-full", colour ? "" : "bg-brand"), style: colour ? { background: colour } : {} };
  return (
    <span aria-hidden="true" className={track}>
      {value !== null && value !== undefined ? <span className={fill.className} style={{ width: `${share * 100}%`, ...fill.style }} /> : null}
      {after > 0 ? <span className={cn(fill.className, "opacity-40")} style={{ width: `${after * 100}%`, ...fill.style }} /> : null}
    </span>
  );
}

/** The hair between two parts: `gap-[2px]`. */
const HAIR_PX = 2;

const clamp = (share: number) => Math.min(1, Math.max(0, share));
