"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Inbox } from "lucide-react";
import { useTranslations } from "next-intl";
import { DataTable } from "./DataTable";

/**
 * A short list that lives inside somebody else's panel.
 *
 * `DataTable` is for a screen's records: a card, a search box, page controls, a
 * footer that always reports the count. Four places in the app need something
 * that is emphatically not that — a run of rows tucked inside a panel that has
 * already introduced itself:
 *
 * - the dashboard's ledger of recent events, which has no column headings at all
 * - a customer's line items, opened inside a collapsed month
 * - an agent's tool breakdown, a success bar per row
 * - the widget greeting's settings row
 *
 * Every one of them hand-wrote a `<table>`, and each was written off in an
 * earlier phase as "cannot use the kit". That was true and it was the kit's
 * fault: forcing the records table on them would have meant a card inside a
 * card, a thousand-pixel minimum inside a narrow column, and rows five times
 * taller than they are. Three exceptions stacked on one component is how drift
 * starts, so this is a second, smaller component instead.
 *
 * What it owns is the structure that drifted — the row rhythm, the divider, the
 * heading style, and the fact that it is a real `<table>` so the columns line up.
 * What it leaves alone is text size and colour: the dashboard ledger reads at
 * 15px and an inner line-item list at 13px, and that is a design decision about
 * prominence rather than an accident.
 */

export type CompactListColumn<Row> = {
  key: string;
  /**
   * Omit on every column for a list with no headings.
   *
   * The dashboard ledger has none — time, event, who, tag, read in order with
   * nothing above them. A heading row there would label the obvious.
   */
  header?: ReactNode;
  align?: "left" | "right";
  /** Width, wrapping, number alignment, text size — whatever this column needs. */
  className?: string;
  cell: (row: Row) => ReactNode;
};

type CompactListProps<Row> = {
  /** `undefined` draws the loading line rather than an empty list. */
  rows: Row[] | undefined;
  columns: CompactListColumn<Row>[];
  rowKey: (row: Row) => string;
  /** Shown in place of the rows when there are none, and while loading. */
  empty: ReactNode;
  loading?: ReactNode;
  /**
   * A rule between rows.
   *
   * `rule` for a list that reads as a ledger, `none` for a tight inner list
   * where lines would be louder than the content.
   */
  dividers?: "rule" | "none";
  /**
   * `tight` for a few rows beside a chart, flush with the panel's own title —
   * Search Console's "Where the clicks came from", drawn that way and signed
   * off (2026-10-03). `regular` everywhere else.
   */
  density?: "regular" | "tight";
  /** Only for a list wide enough to need scrolling — most of these are not. */
  minWidthClassName?: string;
  className?: string;
  /**
   * Each row one link that lights when the mouse is over it
   * (docs/plans/active/insights-helpful-content-plan.md, IH17): where it
   * goes, what a screen reader says for it, and whether it opens in a new tab
   * (someone's own page). A row whose `href` is null stays plain. Anything
   * clickable inside a cell needs `relative` and `LAYER.RAISED` to sit above the row's link.
   */
  rowLink?: { href: (row: Row) => string | null; label: (row: Row) => string; external?: boolean };
  /**
   * The list stands on its own in one thin line, its rows split by fainter ones, and a row that opens a page ends in an
   * arrow: Worth doing on the Admin Dashboard, which admin drew as rounded, filled cards
   * (docs/design-system/components/CompactList, agreed 17 December 2026). Without it the list sits inside a panel that
   * already has its own frame.
   */
  framed?: boolean;
  /**
   * A list with headings is a table, and draws as one (`DataTable`): its search box in a box of its own above it, its
   * outline, headings and footer (Anthony, 17 December 2026: "build lean tables and this is our standard going
   * forward"). These are the words the search box looks through, a row at a time. Left out, the table has no search.
   */
  searchText?: (row: Row) => string;
  /** What the search box says before anything's typed. */
  searchPlaceholder?: string;
};

/** A linked row: the whole row lights on hover, as Reading room's panels do. */
const LINKED_ROW = "relative transition-colors hover:bg-foreground/[0.02]";

const HEADER_ROW = "text-[11px] uppercase tracking-[0.08em] text-muted";
const HEADER_CELL = "font-medium px-4 py-1.5";
const CELL = "px-4 py-2.5";
// Flush with the panel at both ends, and half the row height.
const HEADER_CELL_TIGHT = "font-medium px-2 pb-2 first:pl-0 last:pr-0";
const CELL_TIGHT = "px-2 py-1.5 first:pl-0 last:pr-0";

export function CompactList<Row>({
  rows,
  columns,
  rowKey,
  empty,
  loading,
  dividers = "rule",
  density = "regular",
  minWidthClassName = "",
  className = "",
  rowLink,
  framed = false,
  searchText,
  searchPlaceholder,
}: CompactListProps<Row>) {
  // A client page's list with headings is a table, and says what its search looks through. Admin's lists keep their
  // own look until each is redone (docs/design-system/which-version-where.md).
  if (searchText && columns.some((column) => column.header !== undefined)) {
    return <ListTable rows={rows} columns={columns} rowKey={rowKey} empty={empty} rowLink={rowLink} searchText={searchText} searchPlaceholder={searchPlaceholder} className={className} />;
  }
  return <PlainList rows={rows} columns={columns} rowKey={rowKey} empty={empty} loading={loading} dividers={dividers} density={density} minWidthClassName={minWidthClassName} className={className} rowLink={rowLink} framed={framed} />;
}

/** The rows a page of a list holds to start, and the other choices, as every Sites table offers them. */
const LIST_ROWS = [25, 50, 75, 100] as const;

/** A list with headings, drawn as the app's one table. */
function ListTable<Row>({ rows, columns, rowKey, empty, rowLink, searchText, searchPlaceholder, className }: Pick<CompactListProps<Row>, "rows" | "columns" | "rowKey" | "empty" | "rowLink" | "searchText" | "searchPlaceholder" | "className">) {
  const t = useTranslations("ui.table");
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<number>(LIST_ROWS[0]);
  const found = useMemo(() => {
    const words = query.trim().toLowerCase();
    if (!rows || !searchText || !words) return rows;
    return rows.filter((row) => searchText(row).toLowerCase().includes(words));
  }, [rows, searchText, query]);
  const total = found?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const shown = Math.min(page, totalPages);
  const open = (row: Row) => {
    const href = rowLink?.href(row);
    if (!href) return;
    if (rowLink?.external) window.open(href, "_blank", "noopener,noreferrer");
    else router.push(href);
  };
  return (
    <DataTable<Row>
      rows={found?.slice((shown - 1) * size, shown * size)}
      columns={columns.map((column, index) => ({
        key: column.key,
        header: column.header,
        align: column.align,
        className: column.className,
        // The row is a link too, named for a screen reader, laid over the whole row as before.
        cell: index === 0 && rowLink ? (row: Row) => <>{rowOverlay(row, rowLink)}{column.cell(row)}</> : column.cell,
      }))}
      rowKey={rowKey}
      empty={{ icon: <Inbox className="h-5 w-5" aria-hidden="true" />, label: empty }}
      search={searchText ? { value: query, onChange: (next) => { setQuery(next); setPage(1); }, placeholder: searchPlaceholder ?? t("search") } : undefined}
      footer={{ mode: "paged", page: shown, totalPages, totalCount: total, pageSize: size, isLoading: rows === undefined, onPageChange: setPage, numbered: true, rowsChoice: { choices: LIST_ROWS, value: size, onChange: (next) => { setSize(next); setPage(1); } } }}
      onRowClick={rowLink ? open : undefined}
      rowClickable={rowLink ? (row) => Boolean(rowLink.href(row)) : undefined}
      rowClassName={rowLink ? () => "relative" : undefined}
      className={className}
    />
  );
}

/** A row's own link, over the whole row, for a list whose rows open a page. */
function rowOverlay<Row>(row: Row, rowLink: NonNullable<CompactListProps<Row>["rowLink"]>): ReactNode {
  const href = rowLink.href(row);
  if (!href) return null;
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return rowLink.external
    ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={rowLink.label(row)} onClick={stop} tabIndex={-1} className="absolute inset-0" />
    : <Link href={href} aria-label={rowLink.label(row)} onClick={stop} tabIndex={-1} className="absolute inset-0" />;
}

function PlainList<Row>({
  rows,
  columns,
  rowKey,
  empty,
  loading,
  dividers = "rule",
  density = "regular",
  minWidthClassName = "",
  className = "",
  rowLink,
  framed = false,
}: CompactListProps<Row>) {
  const hasHeadings = columns.some((column) => column.header !== undefined);
  const isLoading = rows === undefined;

  if (isLoading || rows.length === 0) {
    return (
      <div data-part="compact-list" className={`w-full ${className}`.trim()}>
        <p className="py-1 text-[12px] text-secondary">{isLoading ? (loading ?? empty) : empty}</p>
      </div>
    );
  }

  return (
    <div
      data-part="compact-list"
      data-part-variant={framed ? "framed" : undefined}
      className={`w-full ${framed ? "border border-line" : ""} ${minWidthClassName ? "overflow-x-auto" : ""} ${className}`.trim()}
    >
      <table className={`w-full text-left border-collapse ${minWidthClassName}`.trim()}>
        {hasHeadings && (
          <thead>
            <tr className={HEADER_ROW}>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={[density === "tight" ? HEADER_CELL_TIGHT : HEADER_CELL, column.align === "right" ? "text-right" : "", column.className ?? ""]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((row) => {
            const href = rowLink?.href(row) ?? null;
            return (
              <tr
                key={rowKey(row)}
                className={[dividers === "rule" || framed ? "border-b border-line-faint last:border-b-0" : "", href ? LINKED_ROW : ""].filter(Boolean).join(" ")}
              >
                {columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={[density === "tight" ? CELL_TIGHT : CELL, column.align === "right" ? "text-right" : "", column.className ?? ""]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {index === 0 && href && rowLink ? (
                      rowLink.external
                        ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={rowLink.label(row)} className="absolute inset-0" />
                        : <Link href={href} aria-label={rowLink.label(row)} className="absolute inset-0" />
                    ) : null}
                    {column.cell(row)}
                  </td>
                ))}
                {framed && rowLink ? (
                  <td className="w-10 pr-4 text-right align-middle">
                    {href ? <ArrowRight className="ml-auto h-3.5 w-3.5 text-muted" aria-hidden="true" /> : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
