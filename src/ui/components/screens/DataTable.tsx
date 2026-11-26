"use client";

import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight } from "lucide-react";

import { LAYER } from "@/src/ui/lib/layers";
import { cn } from "@/src/ui/lib/utils";
import { Button } from "./Button";
import { tellTableDrawn } from "./tableRule";

import {
  CursorFooter,
  LoadMoreFooter,
  PaginationFooter,
  SearchBar,
  TableEmptyRow,
  TableHeaderCell,
  TableHeaderRow,
  TableLoadingRow,
  TableShell,
  type RowsChoice,
} from "./Table";

/**
 * One table, so there is nothing left to assemble differently.
 *
 * The kit already had every piece of this — shell, header row, header cell,
 * loading row, empty row, search box, both footers — and 64 screens each put
 * them together by hand. That is not sharing; it is sixty-four assemblies of the
 * same parts, and they drifted exactly as you would expect. Counted on
 * 2026-08-16: 66 hand-written header blocks for 64 tables, 86 footers, 61 search
 * boxes.
 *
 * The drift was invisible from the code. A screen could import every shared part
 * and still not match: one put its search box inside a second bordered box,
 * another only drew its footer when there was more to load, so a short list had
 * no footer at all. Both were faithful ports of what was there before, both
 * passed the build check that looks for hand-written markup, and both were spotted
 * in seconds by looking at the screen next to another one.
 *
 * So this owns the whole arrangement and a screen says only what is different
 * about it: its columns, its rows, what its empty state says, and which of the
 * two data modes it is in. There is no third way to arrange it, because there is
 * no arranging left to do.
 *
 * **It changes no behaviour.** A screen that pages keeps paging and a screen that
 * loads more keeps loading more — that is what `footer` selects. The three
 * footers stay three because they follow three behaviours; they are one bar,
 * always present, in one style.
 */

export type DataTableColumn<Row> = {
  /** Stable identity, and the React key for the header and body cells. */
  key: string;
  /**
   * Omit for a column that should not show a heading — a row's buttons, most
   * often. The column still gets a name for screen readers (`hiddenHeader`,
   * "Actions" unless said otherwise): a `<th>` with nothing in it names a
   * column of buttons nothing, which is the one axe finding every list screen
   * shared. Screens that spell the omission `""` or `" "` mean the same thing
   * and are treated the same way.
   */
  header?: ReactNode;
  /** What a screen reader calls a column whose heading is not shown. */
  hiddenHeader?: string;
  align?: "left" | "right";
  /** Width or wrapping the column needs, applied to header and body alike. */
  className?: string;
  /** Whether pressing the heading orders the list by this column — with the table's `sort`. */
  sortable?: boolean;
  cell: (row: Row) => ReactNode;
  /**
   * A body cell's own classes, when they depend on the row — Content gap's
   * position cell, tinted where the competitor ranks, as Ahrefs tints it.
   */
  cellClassName?: (row: Row) => string;
};

/**
 * A heading over several columns, in a row above the column headings: the
 * website each Position and Traffic pair of Content gap is for, as Ahrefs
 * names its competitors (Anthony, 2026-09-30). The spans cover every column,
 * in order; a group with no `label` heads its columns with nothing.
 */
export type DataTableHeaderGroup = {
  key: string;
  label?: ReactNode;
  span: number;
  /** Applied to the group's heading: a rule down its left edge, most often. */
  className?: string;
};

/**
 * The order a list is in, and what pressing a sortable heading asks for.
 *
 * The screen owns the order and the table only draws it: `onSort` is called
 * with the column's key, and the screen decides — this column's own direction
 * the first time, the other way when it is already the order (Anthony,
 * 2026-09-26, showing Ahrefs: "the table heading clickable so I can sort
 * them"). The order is the whole list's, on the server, never just the rows
 * on screen.
 */
export type DataTableSort = {
  /** The key of the column the list is ordered by. */
  key: string;
  direction: "asc" | "desc";
  onSort: (key: string) => void;
};

type LoadMoreFooterSpec = {
  mode: "loadMore";
  visibleCount: number;
  canLoadMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
  labels?: {
    empty?: string;
    showing?: (count: number) => string;
    loadMore?: string;
    loading?: string;
  };
};

/** Previous and Next over a list too big to count. See `CursorFooter`. */
type CursorFooterSpec = {
  mode: "cursor";
  page: number;
  visibleCount: number;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  onStep: (direction: "back" | "forward") => void;
  labels?: {
    empty?: string;
    showing?: (count: number, page: number) => string;
    previous?: string;
    next?: string;
  };
};

export type PagedFooterSpec = {
  mode: "paged";
  page: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  labels?: {
    empty?: string;
    showing?: (start: number, end: number, total: number) => string;
    page?: (page: number, totalPages: number) => string;
    previous?: string;
    next?: string;
  };
  /** Numbered pages and the count on the right — the Sites tables. See `PaginationFooter`. */
  numbered?: boolean;
  /** How many rows a page shows, chosen in the footer. Only with `numbered`. */
  rowsChoice?: RowsChoice;
  /** A line on the left saying what a column means. Only with `numbered`; see `PaginationFooter`. */
  note?: ReactNode;
};

type DataTableProps<Row> = {
  /** `undefined` means the query has not answered yet, and draws the loading row. */
  rows: Row[] | undefined;
  columns: DataTableColumn<Row>[];
  rowKey: (row: Row) => string;

  /** Shown in place of the rows when there are none. */
  empty: { icon: ReactNode; label: ReactNode; action?: ReactNode };

  /** Omit for a table with no footer — rare, and worth a second thought. */
  footer?: LoadMoreFooterSpec | PagedFooterSpec | CursorFooterSpec;

  /** The house search box, above the table. Omit for a table nobody searches. */
  search?: { value: string; onChange: (next: string) => void; placeholder: string };
  /** Filter chips or dropdowns, beside the search box on the same row. */
  filters?: ReactNode;
  /**
   * A switch between the table's views (`SegmentedChoice size="compact"`),
   * first on the search row: a Visibility detail screen's one table, which
   * lists questions, pages or businesses as the switch says
   * (docs/plans/active/discovery-detail-and-hakken-sees-plan.md §2).
   */
  views?: ReactNode;

  onRowClick?: (row: Row) => void;
  /**
   * Whether this particular row can be clicked, when only some can.
   *
   * Several directories list pending invitations alongside people: the person
   * opens, the invitation does not. Without this the invitation row would take
   * the pointer cursor and the hover, and then do nothing when clicked — which
   * reads as a broken screen rather than a deliberate one.
   */
  rowClickable?: (row: Row) => boolean;
  /** Tinting for a row that is not an ordinary one — a pending invitation, say. */
  rowClassName?: (row: Row) => string;
  /**
   * More about a row, opened beneath it across the whole table — an AI
   * assistant's answer word for word under the assistant's row (Anthony,
   * 2026-10-05: "why are these two separate boxes when the drop down could be
   * in the first one"). An arrow before the first cell opens and closes it, as
   * does a click on the row, so it takes the row's click from `onRowClick`.
   * `label` names what opens, for the arrow; a row whose `content` is null has
   * nothing to open and no arrow. `openAtFirst` names the rows open when the table first draws: a question's page opens
   * its top answer, so its words show without a click (Anthony, 25 November 2026).
   */
  rowDetail?: { label: (row: Row) => string; content: (row: Row) => ReactNode | null; openAtFirst?: readonly string[] };

  variant?: "default" | "panel" | "bare";
  headerVariant?: "default" | "strip";
  minWidthClassName?: string;
  /** Layout the surrounding page needs from the whole block. */
  className?: string;
  /** A bar inside the card, above the header row — a title, usually. */
  cardHeader?: ReactNode;
  /** The list's order, which the `sortable` columns' headings show and change. */
  sort?: DataTableSort;
  /** Headings over groups of columns, above the column headings. */
  headerGroups?: DataTableHeaderGroup[];
  /**
   * Keep the first column in place while a table wider than the screen
   * scrolls sideways — the search a row is about stays beside its figures,
   * as Ahrefs keeps its keyword column. For a table that scrolls by design.
   */
  stickyFirstColumn?: boolean;
};

/**
 * The search row: the search box, the filters and the view switch, inside the
 * table's own box under its title and count, with a hairline under it (Anthony,
 * 2026-11-26: "why is this not in the table", then "yes im happy with this make
 * this a rule"). Above the box it floated between the table and the part over
 * it. A bare table has no box, so its row keeps only the space under it.
 */
const CONTROLS_ROW: Record<"default" | "panel" | "bare", string> = {
  default: "border-b border-border-dim/50 px-4 py-3",
  panel: "border-b border-border-dim/50 px-4 py-3",
  bare: "pb-3",
};

/**
 * A box with a search row lets a tick list's panel spill out of it while the
 * panel is open, as the box otherwise clips what goes past its rounded edge. Its
 * first and last parts take the box's rounding so nothing squares off meanwhile.
 */
const OPEN_MENU_SPILLS = "has-[[aria-expanded=true]]:overflow-visible [&>:first-child]:rounded-t-[inherit] [&>:last-child]:rounded-b-[inherit]";

/** Both reference screens agree on these, character for character. */
const ROW_CLASSES = "border-b border-border-dim/50 hover:bg-foreground/[0.02] transition-colors";
const CELL_CLASSES = "px-4 py-3";

/**
 * The kept first column. It needs a solid ground, or the columns scrolling
 * under it would show through: the table's own, the sidebar tint over the
 * page, mixed from the theme's colours, with the row's hover laid over it.
 */
const STICKY_CELL = cn(
  "sticky left-0",
  LAYER.RAISED,
  "bg-[color-mix(in_srgb,var(--color-sidebar)_20%,var(--color-background))]",
  "group-hover:bg-[color-mix(in_srgb,var(--color-foreground)_2%,color-mix(in_srgb,var(--color-sidebar)_20%,var(--color-background)))]",
  "shadow-[1px_0_0_var(--color-border-dim)]",
);

export function DataTable<Row>({
  rows,
  columns,
  rowKey,
  empty,
  footer,
  search,
  filters,
  views,
  onRowClick,
  rowClickable,
  rowClassName,
  rowDetail,
  variant = "default",
  headerVariant = "default",
  minWidthClassName,
  className = "",
  cardHeader,
  sort,
  headerGroups,
  stickyFirstColumn = false,
}: DataTableProps<Row>) {
  // The table rule: the name and five more columns at most (`tableRule.ts`). Only the tests listen.
  tellTableDrawn(columns);
  const t = useTranslations("ui.table");
  const isLoading = rows === undefined;
  const hasControls = Boolean(search || filters || views);
  const box = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(rowDetail?.openAtFirst ?? []));
  const toggle = (key: string) => setOpened((was) => {
    const next = new Set(was);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  // While a new sort, filter or search loads, the table keeps the height it
  // had, so the page does not shrink under the reader and throw them back to
  // its top (Anthony's audit, 2026-10-04). Set on the element before the
  // browser lays it out; the new rows take their own height.
  useLayoutEffect(() => {
    const table = box.current;
    if (!table) return;
    if (isLoading) {
      if (height.current > 0) table.style.minHeight = `${height.current}px`;
      return;
    }
    table.style.minHeight = "";
    height.current = table.offsetHeight;
  });

  return (
    <div ref={box} className={`flex flex-col w-full ${className}`.trim()}>
      <TableShell
        variant={variant}
        className={hasControls ? OPEN_MENU_SPILLS : ""}
        header={
          hasControls ? (
            <>
              {cardHeader}
              <div data-part="table-controls" className={cn("flex items-center gap-3 flex-wrap", CONTROLS_ROW[variant])}>
                {views}
                {search && (
                  <div className="flex-1 min-w-[240px]">
                    <SearchBar
                      value={search.value}
                      onChange={search.onChange}
                      placeholder={search.placeholder}
                    />
                  </div>
                )}
                {filters}
              </div>
            </>
          ) : cardHeader
        }
        footer={footer ? renderFooter(footer) : undefined}
        {...(minWidthClassName === undefined ? {} : { minWidthClassName })}
      >
        <thead>
          {headerGroups ? (
            <tr className="border-b border-border-dim/50">
              {headerGroups.map((group, index) => {
                // Kept in place with the first column only when it heads that column alone.
                const kept = stickyFirstColumn && index === 0 && group.span === 1 ? STICKY_CELL : "";
                return group.label ? (
                  <th key={group.key} colSpan={group.span} scope="colgroup" className={cn("px-4 pt-3 pb-2 text-left text-[13px] font-medium text-foreground", kept, group.className)}>
                    {group.label}
                  </th>
                ) : (
                  <td key={group.key} colSpan={group.span} className={cn(kept, group.className)} />
                );
              })}
            </tr>
          ) : null}
          <TableHeaderRow variant={headerVariant}>
            {columns.map((column, index) => {
              const heading = visibleHeader(column);
              const sortable = Boolean(sort && column.sortable && heading !== null);
              const active = sortable && sort?.key === column.key;
              return (
                <TableHeaderCell
                  key={column.key}
                  align={column.align}
                  className={cn(column.className, stickyFirstColumn && index === 0 && STICKY_CELL)}
                  ariaSort={sortable ? (active ? (sort?.direction === "asc" ? "ascending" : "descending") : "none") : undefined}
                >
                  {sortable && sort ? (
                    <SortHeading
                      active={active}
                      direction={sort.direction}
                      onSort={() => sort.onSort(column.key)}
                    >
                      {heading}
                    </SortHeading>
                  ) : heading ?? (
                    <span className="sr-only">{column.hiddenHeader ?? t("actionsColumn")}</span>
                  )}
                </TableHeaderCell>
              );
            })}
          </TableHeaderRow>
        </thead>
        <tbody>
          {isLoading ? (
            <TableLoadingRow colSpan={columns.length} />
          ) : rows.length === 0 ? (
            <TableEmptyRow
              colSpan={columns.length}
              icon={empty.icon}
              label={empty.label}
              action={empty.action}
            />
          ) : (
            rows.map((row) => {
              const key = rowKey(row);
              const detail = rowDetail ? rowDetail.content(row) : null;
              const isOpen = detail !== null && opened.has(key);
              const detailId = `row-detail-${key}`;
              const clickable = detail !== null || (Boolean(onRowClick) && rowClickable?.(row) !== false);
              const onClick = detail !== null ? () => toggle(key) : clickable && onRowClick ? () => onRowClick(row) : undefined;
              // The arrow, or its room on a row with nothing to open, so the first column's words line up.
              const arrow = rowDetail ? (
                detail !== null ? (
                  <Button
                    variant="ghost"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? detailId : undefined}
                    aria-label={rowDetail.label(row)}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggle(key);
                    }}
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm p-0 text-muted hover:bg-transparent hover:text-foreground"
                  >
                    {isOpen ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
                  </Button>
                ) : <span aria-hidden="true" className="h-5 w-5 shrink-0" />
              ) : null;

              return (
              <Fragment key={key}>
              <tr
                onClick={onClick}
                // An open row's line moves below what opens under it.
                className={cn(ROW_CLASSES, "group", clickable && "cursor-pointer", isOpen && "border-b-0", rowClassName?.(row))}
              >
                {columns.map((column, index) => (
                  <td
                    key={column.key}
                    className={[
                      CELL_CLASSES,
                      column.align === "right" ? "text-right" : "",
                      column.className ?? "",
                      column.cellClassName?.(row) ?? "",
                      stickyFirstColumn && index === 0 ? STICKY_CELL : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {arrow && index === 0 ? (
                      <span className="flex items-center gap-2">
                        {arrow}
                        {column.cell(row)}
                      </span>
                    ) : column.cell(row)}
                  </td>
                ))}
              </tr>
              {isOpen ? (
                <tr id={detailId} className="border-b border-border-dim/50">
                  {/* Under the first column's words, past the arrow. */}
                  <td colSpan={columns.length} className="px-4 pb-4 pl-11 pt-0">
                    {detail}
                  </td>
                </tr>
              ) : null}
              </Fragment>
              );
            })
          )}
        </tbody>
      </TableShell>
    </div>
  );
}

/**
 * A heading that orders the list: the heading's own words and an arrow — up
 * or down on the column the list is ordered by, a quiet two-way arrow on the
 * others — so which column leads, and which way, can be seen at a glance.
 * The cell's alignment places it; a right-aligned column's heading sits right.
 */
function SortHeading({
  active,
  direction,
  onSort,
  children,
}: {
  active: boolean;
  direction: "asc" | "desc";
  onSort: () => void;
  children: ReactNode;
}) {
  const Arrow = !active ? ArrowUpDown : direction === "asc" ? ArrowUp : ArrowDown;
  return (
    <Button
      variant="ghost"
      onClick={onSort}
      // The heading's own size, colour and capitals rather than a button's:
      // the variant sets the first two, and a button resets the third.
      className={cn(
        "inline-flex items-center gap-1 rounded-sm p-0 text-[length:inherit] [text-transform:inherit] hover:bg-transparent",
        active ? "text-foreground" : "text-inherit",
      )}
    >
      {children}
      <Arrow aria-hidden="true" className={`h-3 w-3 shrink-0 ${active ? "" : "opacity-40"}`} />
    </Button>
  );
}

/** The heading as written, or null where it is missing or only spacing. */
function visibleHeader<Row>(column: DataTableColumn<Row>) {
  const { header } = column;
  if (header === undefined || header === null) return null;
  if (typeof header === "string" && header.replace(/\u00a0/g, " ").trim() === "") return null;
  return header;
}

function renderFooter(footer: LoadMoreFooterSpec | PagedFooterSpec | CursorFooterSpec) {
  if (footer.mode === "loadMore") {
    return (
      <LoadMoreFooter
        visibleCount={footer.visibleCount}
        canLoadMore={footer.canLoadMore}
        isLoading={footer.isLoading}
        onLoadMore={footer.onLoadMore}
        labels={footer.labels}
      />
    );
  }

  if (footer.mode === "cursor") {
    return (
      <CursorFooter
        page={footer.page}
        visibleCount={footer.visibleCount}
        canGoBack={footer.canGoBack}
        canGoForward={footer.canGoForward}
        isLoading={footer.isLoading}
        onStep={footer.onStep}
        labels={footer.labels}
      />
    );
  }

  return (
    <PaginationFooter
      page={footer.page}
      totalPages={footer.totalPages}
      totalCount={footer.totalCount}
      pageSize={footer.pageSize}
      isLoading={footer.isLoading}
      onPageChange={footer.onPageChange}
      labels={footer.labels}
      numbered={footer.numbered}
      rowsChoice={footer.rowsChoice}
      note={footer.note}
    />
  );
}
