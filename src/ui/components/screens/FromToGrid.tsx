"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { inkOn } from "@/src/ui/components/charts/chartPalette";

/** One square of the grid: how many went from its row to its column. */
export type FromToCell = {
  count: number;
  /** The count as the page writes its numbers: "1,204". */
  text: string;
  /** Said on hover and to a screen reader: "5 searches from 1–3 to 4–10". */
  label: string;
  /**
   * A move's colour from `chartPalette.ts`, the square painted in it at full strength. None for a count that is read,
   * not pressed: what stayed where it was, a plain number with no square.
   */
  colour?: string;
  /** Where the count's own records open. */
  href?: string;
};

type Heading = { key: string; label: string };

/**
 * How many things went from one place to another, as a grid: where they were down the side, where they went along the
 * top, each count in a square painted in its move's colour, opening its own records. Position bands' "What moved
 * between bands" is drawn with it (Visibility, searches moving between Google's positions). It was drawn by hand there,
 * its squares a fifth of their colour, until 2 December 2026 (Anthony: "replace them", and "the brightness needs to be
 * similar"): the squares are painted at full strength, their numbers in whichever ink reads on them (`inkOn`).
 *
 * The key under it names each colour in words, so the colour never carries the meaning alone.
 */
export function FromToGrid({ rows, columns, cell, legend }: {
  /** Where things came from, down the side. */
  rows: readonly Heading[];
  /** Where they went, along the top. */
  columns: readonly Heading[];
  /** The square for a row and a column, or null for none at all. */
  cell: (row: string, column: string) => FromToCell | null;
  /** The key under the grid: each move's colour and its words, then any words with no colour. */
  legend: ReadonlyArray<{ key: string; label: string; colour?: string }>;
}) {
  const grid = { "--from-to-columns": columns.length } as CSSProperties;
  return (
    <div data-part="from-to-grid">
      <div
        style={grid}
        className="grid grid-cols-[84px_repeat(var(--from-to-columns),minmax(0,1fr))] gap-1 text-[12px] sm:grid-cols-[120px_repeat(var(--from-to-columns),minmax(0,1fr))]"
      >
        <span />
        {columns.map((column) => <span key={column.key} className="text-center text-[11px] text-secondary">{column.label}</span>)}
        {rows.map((row) => (
          <div key={row.key} className="contents">
            <span className="flex items-center text-[11px] text-secondary">{row.label}</span>
            {columns.map((column) => <Square key={column.key} square={cell(row.key, column.key)} />)}
          </div>
        ))}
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

function Square({ square }: { square: FromToCell | null }) {
  // A move nothing made is a quiet dot; a count that stayed is said even at nought.
  if (!square || (square.colour && square.count === 0)) return <span className="flex h-9 items-center justify-center font-mono text-muted/60">·</span>;
  // What stayed is read, not pressed, and needs no square.
  if (!square.colour) {
    return <span title={square.label} className="flex h-9 items-center justify-center font-mono text-muted">{square.text}</span>;
  }
  const look = "flex h-9 items-center justify-center rounded-md font-mono";
  const paint = { backgroundColor: square.colour, color: inkOn(square.colour) };
  if (!square.href) return <span title={square.label} aria-label={square.label} className={look} style={paint}>{square.text}</span>;
  return (
    <Link
      href={square.href}
      aria-label={square.label}
      title={square.label}
      className={`${look} transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand`}
      style={paint}
    >
      {square.text}
    </Link>
  );
}
