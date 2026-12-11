import type { ReactNode } from "react";

/**
 * Lines opened under a table's row, each lined up with the table's own columns (Topical Maps, Anthony, 11 December 2026:
 * "can we make the third level an accordain", then "go with way 2"). A key topic's pages that sell are the table's rows, and
 * each opens to show its guides and case studies beneath it, through `DataTable`'s `rowDetail`, with no second table.
 *
 * A column that a fold lines up with has a fixed width: its cell wraps what it shows in `ColumnWidth`, and the fold's line
 * gives the same column the same width. The name takes what's left, as the table's name column does.
 */

/** A table cell's padding, both sides: `DataTable`'s `px-4`. */
export const CELL_PAD = 32;

/** A column's contents at its fixed width, inside its table cell, so a fold's lines sit under it. */
export function ColumnWidth({ width, right = false, children }: { width: number; right?: boolean; children: ReactNode }) {
  return <div className={right ? "ml-auto text-right" : ""} style={{ width: width - CELL_PAD }}>{children}</div>;
}

export type FoldColumn<Row> = {
  key: string;
  /** The column's width across its cell's padding, as its `ColumnWidth` in the table. */
  width: number;
  align?: "right";
  cell: (row: Row) => ReactNode;
};

/** The lines under a row: each a name, then a cell under each fixed column of the table. */
export function FoldLines<Row>({ rows, rowKey, name, columns }: {
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  name: (row: Row) => ReactNode;
  columns: ReadonlyArray<FoldColumn<Row>>;
}) {
  return (
    <div className="flex flex-col" data-part="fold-lines">
      {rows.map((row) => (
        <div key={rowKey(row)} className="flex items-center border-t border-border-dim/50 py-2.5 first:border-t-0">
          <div className="min-w-0 flex-1">{name(row)}</div>
          {columns.map((column, at) => (
            <div
              key={column.key}
              className={`shrink-0 px-4 ${column.align === "right" ? "text-right" : ""}`}
              // The last column sits against the table's own edge, as its cell does.
              style={{ width: column.width, ...(at === columns.length - 1 ? { marginRight: -16 } : {}) }}
            >
              {column.cell(row)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
