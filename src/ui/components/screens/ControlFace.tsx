import type { ReactNode } from "react";
import { cn } from "@/src/ui/lib/utils";

/**
 * The face every drop-down wears in the new look (docs/design-system/components/Select, 17 December 2026): square,
 * 34px, in a thin line, its label in small spaced capitals, a line, then what it shows. "DATES | Last month".
 *
 * Shared by `Select`'s chip, `TickSelect` and `DatesMenu`, so the three always look alike and change together.
 * `active` is a faint wash, for a filter that narrows the list; a chart's toolbar passes false whatever it shows.
 */
export function controlFrame(active: boolean, className?: string) {
  return cn(
    "inline-flex h-[34px] items-center gap-2.5 whitespace-nowrap border border-line-control px-2.5 py-0 text-[13px] font-normal text-foreground transition-colors",
    active ? "bg-foreground/[0.06] hover:bg-foreground/[0.08]" : "bg-transparent hover:bg-foreground/[0.04]",
    className,
  );
}

/** The words inside the face: the label in small capitals, a line, then the value; the label alone when there's none. */
export function ControlWords({ label, value }: { label: string; value?: ReactNode }) {
  if (value === undefined || value === null || value === "") return <span className="min-w-0 truncate">{label}</span>;
  return (
    <>
      {/* Heard as "Dates: Last month", as the chip has always been named; the colon is for the ear, the line for the eye. */}
      <span className="shrink-0 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{label}<span className="sr-only">:</span></span>{" "}
      <span aria-hidden="true" className="w-px self-stretch bg-line" />
      <span className="min-w-0 truncate">{value}</span>
    </>
  );
}

/** An open menu's panel: square, on the menu's dark fill, a thin line round it and a shadow under it. */
export const MENU_PANEL =
  "border border-line-control bg-sidebar shadow-[0_12px_32px_rgba(0,0,0,0.45)]";
