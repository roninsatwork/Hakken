"use client";

import { useState, type ReactNode } from "react";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { CHART_ENGAGEMENT_RAMP } from "@/src/ui/components/charts/chartPalette";
import { ChartCard } from "./ChartCard";
import { ChannelMap, type ChannelMapRow } from "./ChannelMap";
import { Select } from "./Select";
import { Tooltip } from "./Tooltip";

/**
 * The Conversions map (docs/plans/active/conversion-charts-plan.md, agreed
 * 2026-10-29): each conversion down the side, a kind across — page kind,
 * channel, device or country — and a square for each, in visits that did it,
 * as a rate of the column's visits, or in times it happened. Brighter is a
 * bigger share of the row, or a higher rate. With Compare on, each square
 * carries its change against the span before. The card is its heading, the
 * dropdowns, the grid and the key: nothing else (Anthony: "stop adding text
 * to the graphs"). Shared: Conversions, and any page that shows conversions
 * by a kind.
 *
 * The part draws; the screen reads and chooses. `controls` is the row of
 * dropdowns (Count, Columns, Compare), kept in the address by the screen.
 *
 * Narrow, where a square would be under `NARROW_SQUARE` px (Anthony,
 * 2026-10-29, at a 450px card: "this is still very unreadable"), the map
 * becomes a list for one conversion at a time, chosen from a dropdown: each
 * kind's full name, a bar in the row's shade, and its figure.
 */
const NARROW_SQUARE = 60;

/** A share of the row as the ramp's shade, brighter for more: the map's own rule, for the narrow bars. */
function shadeOf(share: number): string {
  if (share >= 0.5) return CHART_ENGAGEMENT_RAMP[4];
  if (share >= 0.3) return CHART_ENGAGEMENT_RAMP[3];
  if (share >= 0.15) return CHART_ENGAGEMENT_RAMP[2];
  if (share >= 0.05) return CHART_ENGAGEMENT_RAMP[1];
  return CHART_ENGAGEMENT_RAMP[0];
}

export type ConversionsCount = "visits" | "rate" | "events";
export type ConversionsMapColumn = {
  key: string;
  name: string;
  visits: number;
  visitsBefore: number | null;
  /** A heading's hover where it says more than its name: Channels' Other groups names what's in it. */
  hover?: string;
};
export type ConversionsMapCell = { visits: number; times: number; visitsBefore: number | null; timesBefore: number | null };
export type ConversionsMapRow = { eventName: string; name: string; counted: boolean; cells: readonly ConversionsMapCell[] };

export type ConversionsMapWords = {
  /** The line under a row's name: its total in the unit shown. */
  rowTotal: (row: ConversionsMapRow, total: { visits: number; times: number; rate: number }) => string;
  /** A square's hover words: the conversion, the kind, the value shown, and the square's own figures behind it. */
  hover: (row: ConversionsMapRow, column: ConversionsMapColumn, value: string, cell: ConversionsMapCell) => string;
  /** Added to the hover with Compare on: the span before's value and the change, "the month before 102 (▲ 8.8%)". */
  hoverBefore: (before: string, change: string | null) => string;
  /** The key: what a square's figures are, what the shades mean, and an empty square. */
  figures?: string;
  shades: string;
  empty: string;
};

/** A square as a page writes it: its figure, the line under it, and how bright it is from 0 to 1. Campaigns' squares. */
export type ConversionsMapSquare = { text: string; note?: string; share: number };

const fmt = (value: number) => value.toLocaleString("en-GB");
const pct = (share: number) => `${(100 * share).toFixed(1)}%`;

/** A square's figure in the unit shown, and the span before's. */
export function cellValue(count: ConversionsCount, cell: ConversionsMapCell, column: ConversionsMapColumn): { now: number; before: number | null } {
  if (count === "events") return { now: cell.times, before: cell.timesBefore };
  if (count === "visits") return { now: cell.visits, before: cell.visitsBefore };
  const now = column.visits > 0 ? cell.visits / column.visits : 0;
  const before = cell.visitsBefore === null || column.visitsBefore === null ? null : column.visitsBefore > 0 ? cell.visitsBefore / column.visitsBefore : 0;
  return { now, before };
}

/** The change against the span before, as a square says it: an arrow and the percentage, "new" from nothing, nothing from nothing to nothing. */
export function changeWords(now: number, before: number | null, newWord: string): string | null {
  if (before === null) return null;
  if (before === 0) return now > 0 ? newWord : null;
  const by = (now - before) / before;
  if (Math.abs(by) < 0.0005) return "–";
  return `${by > 0 ? "▲" : "▼"} ${(100 * Math.abs(by)).toFixed(1)}%`;
}

export function ConversionsMap({ title, hint, controls, columns, rows, count, compare, words, newWord, hrefFor, rowHref, exportName, csv, caption, emptyText, pickWord, narrow: narrowGiven, squareOf }: {
  /** The line under the title: what a square is, in plain words (the Conversions canvas, 2026-10-30). */
  hint?: ReactNode;
  title: string;
  controls: ReactNode;
  columns: readonly ConversionsMapColumn[];
  rows: readonly ConversionsMapRow[];
  count: ConversionsCount;
  compare: boolean;
  words: ConversionsMapWords;
  /** What a square says when the span before had none: "new". */
  newWord: string;
  /** Where a square's click goes: the pages behind it. */
  hrefFor?: (row: ConversionsMapRow, column: ConversionsMapColumn) => string | undefined;
  /** Where a row's name goes: on Channels, that channel's own page. */
  rowHref?: (row: ConversionsMapRow) => string | undefined;
  exportName: string;
  csv: () => string;
  caption?: string;
  /** What the card says with nothing to draw. */
  emptyText?: string;
  /** The narrow form's dropdown label: "Conversion". */
  pickWord?: string;
  /** The narrow form, forced: the drawing kit's example and tests; left out, the part measures itself. */
  narrow?: boolean;
  /**
   * A square's figures and brightness, where the page's rows aren't conversions: Campaigns' are campaigns, its columns the things
   * people did, and a square is brighter against the other campaigns, column by column (campaigns-new-page-plan-2026-11-05.md, step 5).
   */
  squareOf?: (row: ConversionsMapRow, column: ConversionsMapColumn, cell: ConversionsMapCell, columnAt: number) => ConversionsMapSquare;
}) {
  const [box, width] = useElementWidth();
  const narrow = narrowGiven ?? (width > 0 && width / (columns.length + 1) < NARROW_SQUARE);
  const [picked, setPicked] = useState<string | null>(null);
  const pickedRow = rows.find((row) => row.eventName === picked) ?? rows[0];
  const allVisits = columns.reduce((sum, column) => sum + column.visits, 0);
  const mapRows: ChannelMapRow[] = rows.map((row) => {
    const values = row.cells.map((cell, at) => cellValue(count, cell, columns[at]));
    const top = Math.max(0, ...values.map((value) => value.now));
    const sum = values.reduce((total, value) => total + value.now, 0);
    const visits = row.cells.reduce((total, cell) => total + cell.visits, 0);
    const times = row.cells.reduce((total, cell) => total + cell.times, 0);
    return {
      key: row.eventName,
      label: row.name,
      total: words.rowTotal(row, { visits, times, rate: allVisits > 0 ? visits / allVisits : 0 }),
      href: rowHref?.(row),
      cells: row.cells.map((cell, at) => {
        const column = columns[at];
        const value = values[at];
        const own = squareOf?.(row, column, cell, at);
        const text = own?.text ?? (count === "rate" ? pct(value.now) : fmt(value.now));
        const note = own?.note ?? (compare ? changeWords(value.now, value.before, newWord) : null);
        const beforeText = compare && value.before !== null ? words.hoverBefore(count === "rate" ? pct(value.before) : fmt(value.before), note) : "";
        return {
          // Empty where nothing happened, whatever the unit: the rate of nothing is nothing.
          visits: value.now > 0 ? Math.max(1, Math.round(value.now)) : 0,
          conversions: 0,
          hover: words.hover(row, column, text, cell) + beforeText,
          text,
          ...(note ? { note } : {}),
          // A rate shades against the row's highest; a count against the row's total.
          share: own?.share ?? (count === "rate" ? (top > 0 ? value.now / top : 0) : sum > 0 ? value.now / sum : 0),
          href: hrefFor?.(row, column),
        };
      }),
    };
  });
  const list = pickedRow ? (() => {
    const values = pickedRow.cells.map((cell, at) => cellValue(count, cell, columns[at]));
    const top = Math.max(0, ...values.map((value) => value.now));
    const sum = values.reduce((total, value) => total + value.now, 0);
    return (
      <div className="flex flex-col gap-3">
        {rows.length > 1 ? (
          <Select chip={{ label: pickWord ?? "", choice: pickedRow.name, changed: false }} value={pickedRow.eventName} onChange={setPicked} aria-label={pickWord ?? pickedRow.name}>
            {rows.map((row) => <option key={row.eventName} value={row.eventName}>{row.name}</option>)}
          </Select>
        ) : null}
        <ul className="flex flex-col gap-2">
          {columns.map((column, at) => {
            const value = values[at];
            const own = squareOf?.(pickedRow, column, pickedRow.cells[at], at);
            const text = own?.text ?? (count === "rate" ? pct(value.now) : fmt(value.now));
            const note = own?.note ?? (compare ? changeWords(value.now, value.before, newWord) : null);
            const share = own?.share ?? (count === "rate" ? (top > 0 ? value.now / top : 0) : sum > 0 ? value.now / sum : 0);
            const href = hrefFor?.(pickedRow, column);
            const beforeText = compare && value.before !== null ? words.hoverBefore(count === "rate" ? pct(value.before) : fmt(value.before), note) : "";
            const figure = <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-foreground">{value.now > 0 ? text : "–"}{note ? <span className="ml-2 text-[11px] font-normal text-secondary">{note}</span> : null}</span>;
            // The row's sentence in the app's tooltip, the words its square says in the wide layout: never the browser's
            // grey label (Anthony, 6 December 2026: "every chart needs a hover").
            const said = words.hover(pickedRow, column, text, pickedRow.cells[at]) + beforeText;
            return (
              <li key={column.key}>
                <Tooltip label={said} className="relative flex w-full flex-col">
                  <div data-conversions-bar="" className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-3 text-[12px]">
                      {href && value.now > 0 ? <a href={href} className="min-w-0 truncate text-foreground hover:underline">{column.name}</a> : <span className="min-w-0 truncate text-foreground">{column.name}</span>}
                      {figure}
                    </div>
                    <div className="h-2 w-full rounded-[3px] bg-foreground/10">
                      {value.now > 0 ? <div className="h-2 rounded-[3px]" style={{ width: `${Math.max(2, Math.round(100 * (top > 0 ? value.now / top : 0)))}%`, backgroundColor: shadeOf(share) }} /> : null}
                    </div>
                  </div>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      </div>
    );
  })() : null;
  return (
    <ChartCard title={title} hint={hint} controls={controls} exportName={exportName} csv={csv} caption={caption} enoughData={rows.length > 0} emptyText={emptyText}>
      <div data-part="conversions-map" ref={box}>
        {narrow ? list : <ChannelMap
          columns={columns.map((column) => column.name)}
          rows={mapRows}
          rowVisits={() => 1}
          conversionsWord={() => ""}
          legend={{ ...(words.figures ? { visits: words.figures } : {}), shades: words.shades, empty: words.empty }}
          headingTooltips
          columnHovers={columns.map((column) => column.hover)}
        />}
      </div>
    </ChartCard>
  );
}
