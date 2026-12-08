"use client";

import { useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { inkOn } from "@/src/ui/components/charts/chartPalette";
import { MouseReadout, type ReadoutPoint } from "@/src/ui/components/charts/MouseReadout";
import { cn } from "@/src/ui/lib/utils";

/** One square of the grid: how many went from its row to its column. */
export type FromToCell = {
  count: number;
  /** The count as the page writes its numbers: "1,204". */
  text: string;
  /** Said to a screen reader: "5 searches from 1–3 to 4–10". The readout under the mouse is the grid's `readout`. */
  label: string;
  /**
   * A move's colour from `chartPalette.ts`, the square painted in it at full strength. None for a count that is read,
   * not pressed: what stayed where it was, a plain number with no square.
   */
  colour?: string;
  /** Where the count's own records open. */
  href?: string;
};

/** A name down the side or along the top, opening its own page when it has one (`href`). */
type Heading = { key: string; label: string; href?: string };
type Lit = { row: string; column: string; at: ReadoutPoint | null };

/** How a square answers the mouse: the rest step back while one is lit. */
const STEP_BACK = "transition-opacity duration-150 ease-out";

/**
 * How many things went from one place to another, as a grid: where they were down the side, where they went along the
 * top, each count in a square painted in its move's colour, opening its own records. Position bands' "What moved
 * between bands" is drawn with it (Visibility, searches moving between Google's positions), and a topic's "Who covers
 * each subtopic" (Insights, a subtopic's keywords each website is on page one for). It was drawn by hand there, its
 * squares a fifth of their colour, until 2 December 2026 (Anthony: "replace them", and "the brightness needs to be
 * similar"): the squares are painted at full strength, their numbers in whichever ink reads on them (`inkOn`).
 *
 * Pointing at a count lights it (Anthony, 7 December 2026, Way 3 on the Topics canvas: "these hover states are
 * terrible - all other charts hovers a more elegant", then "Build Way 3"). The count gets an outline, every other square
 * steps back, its row's and column's names light up, and the grid's `readout` opens below the mouse on the panel every
 * chart's hover uses, so it never covers the names along the top. Until then each count said a sentence in the app's
 * `Tooltip`, which sat over the names. A count with keyboard focus lights the same way. The key under it names each
 * colour in words, so the colour never carries the meaning alone.
 */
export function FromToGrid({ rows, columns, cell, readout, legend }: {
  /** Where things came from, down the side. */
  rows: readonly Heading[];
  /** Where they went, along the top. */
  columns: readonly Heading[];
  /** The square for a row and a column, or null for none at all. */
  cell: (row: string, column: string) => FromToCell | null;
  /** What the hover says for the count in a row and a column: a `ChartReadoutTable`, as the chart above it uses. */
  readout: (row: string, column: string) => ReactNode;
  /** The key under the grid: each move's colour and its words, then any words with no colour. */
  legend: ReadonlyArray<{ key: string; label: string; colour?: string }>;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState<Lit | null>(null);
  const grid = { "--from-to-columns": columns.length } as CSSProperties;
  const light = (row: string, column: string): Bind => ({
    onMouseEnter: () => setLit({ row, column, at: null }),
    // Focus from the keyboard opens the readout at the count; a click's focus keeps it at the mouse.
    onFocus: (event) => {
      const box = area.current?.getBoundingClientRect();
      const square = event.currentTarget.getBoundingClientRect();
      if (!box) return;
      const at = { x: square.left - box.left + square.width / 2, y: square.top - box.top + square.height / 2, width: box.width, height: box.height };
      setLit((now) => (now?.row === row && now.column === column ? now : { row, column, at }));
    },
    onBlur: () => setLit(null),
    onKeyDown: (event) => {
      if (event.key === "Escape") setLit(null);
    },
  });
  // A dot or a name lets go; the gaps between squares don't, so the readout never flickers crossing them.
  const unlit = { onMouseEnter: () => setLit(null) };
  const name = (on: boolean) => cn("transition-colors", on ? "font-medium text-foreground" : "text-secondary");
  const named = (heading: Heading) => (heading.href ? <Link href={heading.href} className="hover:text-foreground hover:underline">{heading.label}</Link> : heading.label);
  return (
    <div data-part="from-to-grid">
      <div ref={area} className="relative" onMouseLeave={() => setLit(null)}>
        <div
          style={grid}
          className="grid grid-cols-[84px_repeat(var(--from-to-columns),minmax(0,1fr))] gap-1 text-[12px] sm:grid-cols-[120px_repeat(var(--from-to-columns),minmax(0,1fr))]"
        >
          <span />
          {columns.map((column) => (
            <span key={column.key} {...unlit} className={cn("text-center text-[11px]", name(lit?.column === column.key))}>{named(column)}</span>
          ))}
          {rows.map((row) => (
            <div key={row.key} className="contents">
              <span {...unlit} className={cn("flex items-center text-[11px]", name(lit?.row === row.key))}>{named(row)}</span>
              {columns.map((column) => {
                const on = lit?.row === row.key && lit.column === column.key;
                return <Square key={column.key} square={cell(row.key, column.key)} on={on} back={lit !== null && !on} bind={light(row.key, column.key)} unlit={unlit} />;
              })}
            </div>
          ))}
        </div>
        <MouseReadout area={area} below at={lit?.at ?? null}>{lit ? readout(lit.row, lit.column) : null}</MouseReadout>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-secondary">
        {legend.map((entry) => (
          <span key={entry.key} className="inline-flex items-center gap-1.5">
            {entry.colour ? <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: entry.colour }} /> : null}
            {entry.label}
          </span>
        ))}
      </div>
    </div>
  );
}

type Bind = {
  onMouseEnter: () => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

function Square({ square, on, back, bind, unlit }: { square: FromToCell | null; on: boolean; back: boolean; bind: Bind; unlit: { onMouseEnter: () => void } }) {
  // A move nothing made is a quiet dot; a count that stayed is said even at nought.
  if (!square || (square.colour && square.count === 0)) {
    return <span {...unlit} className={cn("flex h-9 items-center justify-center font-mono text-muted/60", STEP_BACK, back && "opacity-35")}>·</span>;
  }
  const state = cn(STEP_BACK, on && "outline-2 outline-offset-2 outline-foreground", back && "opacity-35");
  // What stayed is read, not pressed, and needs no square.
  if (!square.colour) {
    return <span {...bind} tabIndex={0} aria-label={square.label} className={cn("flex h-9 w-full items-center justify-center rounded-md font-mono text-muted", state)}>{square.text}</span>;
  }
  const look = cn("flex h-9 w-full items-center justify-center rounded-md font-mono", state);
  const paint = { backgroundColor: square.colour, color: inkOn(square.colour) };
  if (!square.href) return <span {...bind} tabIndex={0} aria-label={square.label} className={look} style={paint}>{square.text}</span>;
  return (
    <Link {...bind} href={square.href} aria-label={square.label} className={cn(look, "focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand")} style={paint}>
      {square.text}
    </Link>
  );
}
