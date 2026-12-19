"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ResponsiveContainer, Treemap } from "recharts";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { MouseReadout } from "@/src/ui/components/charts/MouseReadout";
import { ChartReveal, revealKey } from "@/src/ui/components/screens/ChartReveal";
import { CHART_SERIES_BLUE, CHART_STRENGTH } from "@/src/ui/components/charts/chartPalette";

/**
 * Parts of a whole as boxes sized by their share — Site structure's folders,
 * sized by visits, searches or pages (the design agreed with Anthony on
 * 2026-09-27, "B + A together"). One colour throughout, stronger where a box
 * does better by the page's own measure, so no box leans on red against
 * green. A box opens its own screen on a click, where its page gives it one;
 * the table under the map lists every box, the ones too small to name among
 * them. The box under the mouse lights up with an outline and the rest step
 * back, and its figures follow the mouse (Anthony, 2026-11-04: "a bit more
 * interactive with rollover states"). `PageMap` is this map for a list of pages
 * that went up or down, each box with a colour of its own.
 */

export type SiteTreemapItem = {
  /** What a click opens: the box's own. Not `key`, which React would take for itself. */
  id: string;
  name: string;
  /** What sizes the box. */
  value: number;
  /** How dark it is drawn, from 0 to 1. */
  shade: number;
  /** Under the name, when the box is big enough: its figure and share. */
  caption: string;
  /** Said instead, on a box too narrow for the whole caption: its move alone, without its views. */
  shortCaption?: string;
  /** The box's own colour; the map's blue without one. */
  colour?: string;
  /** On hover: the box's figures. */
  readout: Array<{ value: string; label: string }>;
};

/** Too small a box for words: it is read on hover, and in the table. */
const LABEL_MIN_WIDTH = 70;
const LABEL_MIN_HEIGHT = 34;
/** Roughly how wide one character of a 12px name is — enough to cut it short, not to typeset it. */
const CHAR_WIDTH = 7;

/**
 * From pale to strong, the app's own (`CHART_STRENGTH`). The palest box was 22%, and most boxes sit near it, which drew
 * Site structure's map dark navy beside the bright charts in Search Console and Google Analytics (Anthony, 2 December 2026).
 */
const SHADE_FLOOR = CHART_STRENGTH.palestBox;
const SHADE_SPAN = CHART_STRENGTH.strongestBox - CHART_STRENGTH.palestBox;
/** The box under the mouse, this much stronger; the others this share of their own strength. */
const LIT_LIFT = 0.12;
const DIMMED = 0.55;

type Node = SiteTreemapItem & { x: number; y: number; width: number; height: number; depth: number };

function cut(name: string, width: number): string {
  const room = Math.max(3, Math.floor((width - 16) / CHAR_WIDTH));
  return name.length > room ? `${name.slice(0, room)}…` : name;
}

/** How strong a box is drawn: by its shade, lit under the mouse, stepped back while another is. */
export function boxOpacity(shade: number, hovered: string | null | undefined, id: string | undefined): number {
  const own = SHADE_FLOOR + SHADE_SPAN * Math.min(1, Math.max(0, shade));
  if (!hovered) return own;
  return hovered === id ? Math.min(1, own + LIT_LIFT) : own * DIMMED;
}

/** The caption that fits a box: the whole of it, or its short form, or the whole of it cut. */
export function captionFor(caption: string, shortCaption: string | undefined, width: number): string {
  const room = Math.max(3, Math.floor((width - 16) / CHAR_WIDTH));
  return caption.length > room && shortCaption ? shortCaption : cut(caption, width);
}

function Box(props: Partial<Node> & { hovered?: string | null; onHover?: (id: string | null) => void; opens?: boolean; onNamed?: (id: string, named: boolean) => void }) {
  const { x = 0, y = 0, width = 0, height = 0, depth, id, name = "", caption = "", shortCaption, colour, shade = 0, hovered, onHover, opens = false, onNamed } = props;
  const labelled = width > LABEL_MIN_WIDTH && height > LABEL_MIN_HEIGHT;
  useEffect(() => {
    if (depth === 1 && id) onNamed?.(id, labelled);
  }, [depth, id, labelled, onNamed]);
  // The whole map is a box of its own, underneath the rest: only the parts are drawn.
  if (depth !== 1) return null;
  return (
    <g className={opens ? "cursor-pointer" : undefined} onMouseEnter={() => onHover?.(id ?? null)} onMouseLeave={() => onHover?.(null)}>
      <rect
        x={x + 1}
        y={y + 1}
        width={Math.max(0, width - 2)}
        height={Math.max(0, height - 2)}
        rx={6}
        fill={colour ?? CHART_SERIES_BLUE}
        fillOpacity={boxOpacity(shade, hovered, id)}
        className="text-foreground"
        stroke="currentColor"
        strokeOpacity={hovered && hovered === id ? 0.9 : 0}
        strokeWidth={1.5}
        style={{ transition: "fill-opacity 120ms ease-out, stroke-opacity 120ms ease-out" }}
      />
      {labelled ? (
        <g className="text-foreground" pointerEvents="none">
          <text x={x + 10} y={y + 20} fontSize={12} fill="currentColor">{cut(name, width)}</text>
          <text x={x + 10} y={y + 36} fontSize={11} fill="currentColor" fillOpacity={0.8}>{captionFor(caption, shortCaption, width)}</text>
        </g>
      ) : null}
    </g>
  );
}

export function SiteTreemap({ items, onOpen, onUnnamed, height = 320 }: {
  items: SiteTreemapItem[];
  /** A box clicked: open its screen. Left out, a box is read on hover and shows no pointer, as a click does nothing. */
  onOpen?: (id: string) => void;
  /** Told which boxes are too small for their name once they're drawn, so a line under the map can name exactly those. */
  onUnnamed?: (ids: readonly string[]) => void;
  height?: number;
}) {
  const named = useRef(new Map<string, boolean>());
  const onNamed = useCallback((id: string, fits: boolean) => {
    if (named.current.get(id) === fits) return;
    named.current.set(id, fits);
    onUnnamed?.([...named.current].filter(([, fitted]) => !fitted).map(([one]) => one));
  }, [onUnnamed]);
  const [hovered, setHovered] = useState<string | null>(null);
  const map = useRef<HTMLDivElement>(null);
  // A box with nothing to size it by still gets a sliver, so every part can be found.
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const floor = total > 0 ? total / 5_000 : 1;
  const data = items.map((item) => ({ ...item, size: Math.max(item.value, floor) }));
  const shownItem = items.find((item) => item.id === hovered);
  return (
    <div ref={map} className="relative" onMouseLeave={() => setHovered(null)}>
      {/* The boxes run along nothing, so they fade in. */}
      <ChartReveal replay={revealKey(data, "name")} motion="fade">
        <ResponsiveContainer width="100%" height={height} debounce={50}>
          <Treemap
            data={data}
            dataKey="size"
            nameKey="name"
            aspectRatio={4 / 3}
            isAnimationActive={false}
            content={<Box hovered={hovered} onHover={setHovered} opens={Boolean(onOpen)} {...(onUnnamed ? { onNamed } : {})} />}
            onClick={(node) => {
              if (typeof node.id === "string") onOpen?.(node.id);
            }}
          />
        </ResponsiveContainer>
      </ChartReveal>
      <MouseReadout area={map}>
        {shownItem?.readout ? (
          <ChartTooltipSurface heading={shownItem.name}>
            {shownItem.readout.map((line) => <ChartTooltipRow key={line.label} value={line.value} label={line.label} />)}
          </ChartTooltipSurface>
        ) : null}
      </MouseReadout>
    </div>
  );
}
