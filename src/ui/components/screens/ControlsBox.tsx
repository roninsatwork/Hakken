import type { ReactNode } from "react";
import { cn } from "@/src/ui/lib/utils";

/**
 * The box a list's search and filters sit in, on its own above the table, with a gap between them (Anthony,
 * 17 December 2026, on the SEO Reports canvas: "split the table out onto 2 boxes with the gap between them", then
 * "that's the new style - and every table should follow this style", then "make this a reusable component too").
 * Inside the table's box the search read as one more row ("this looks like one table with three rows").
 *
 * One thin line round it, 44px tall. The search fills it with no box of its own. Each drop-down after it is a cell,
 * split off by an upright line, its label in small capitals and then what it shows, with no line round it.
 * `DataTable` draws one above every table that has a search, filters or a view switch; use it alone for a list that
 * isn't a `DataTable`. docs/design-system/components/ControlsBox.
 *
 * The drop-downs keep their own parts (`Select`, `TickSelect`, `DatesMenu`, `TableFilterSelect`): the box finds
 * their faces by `data-part` and draws them as cells, so a drop-down looks the same wherever it's used and changes
 * here only. Anything else in it, such as a Download button, keeps its own look with room round it.
 */
const BOX = cn(
  "flex flex-wrap items-stretch border border-line",
  // The search: no line of its own, the whole height of the box.
  "[&_[data-part=search]]:h-[42px] [&_[data-part=search]]:border-0 [&_[data-part=search]]:p-0",
  // A drop-down's face, whether the face is the part itself or a button inside it.
  "[&_[data-part=filter]]:h-[42px] [&_[data-part=filter]]:border-0 [&_[data-part=filter]]:border-l [&_[data-part=filter]]:border-line [&_[data-part=filter]]:px-3.5",
  "[&_[data-part=filter]>button]:h-[42px] [&_[data-part=filter]>button]:border-0 [&_[data-part=filter]>button]:px-0",
  "[&_[data-part=dates-menu]]:h-[42px] [&_[data-part=dates-menu]]:border-0 [&_[data-part=dates-menu]]:border-l [&_[data-part=dates-menu]]:border-line [&_[data-part=dates-menu]]:px-3.5",
  // The label and what it shows sit side by side in a cell, with no line between them.
  "[&_[data-part=filter]_.w-px]:hidden [&_[data-part=dates-menu]_.w-px]:hidden",
);

/**
 * What follows the search: each drop-down a cell, anything else given room so it doesn't touch the cell before it.
 */
const AFTER_SEARCH = cn(
  "flex flex-wrap items-center",
  "[&>*:not([data-part=filter]):not([data-part=dates-menu]):not(:has([data-part=filter])):not(:has([data-part=dates-menu]))]:mx-2.5",
);

export function ControlsBox({
  search,
  views,
  children,
  className,
}: {
  /** The search, a `SearchBar` or a `TableSearchInput`. It fills the room the drop-downs leave. */
  search?: ReactNode;
  /** A view switch, kept only where one was built before switches were stopped (AGENTS.md, "No view switches"). */
  views?: ReactNode;
  /** The drop-downs, and anything else the list's controls need. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div data-part="table-controls" className={cn(BOX, className)}>
      {views ? <div className="flex items-center border-r border-line px-2.5">{views}</div> : null}
      {search ? <div className="min-w-[240px] flex-1">{search}</div> : null}
      {children ? <div className={AFTER_SEARCH}>{children}</div> : null}
    </div>
  );
}
