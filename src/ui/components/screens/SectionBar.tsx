import { createContext, type ReactNode } from "react";
import { cn } from "@/src/ui/lib/utils";

/**
 * Set by a part that already has its own numbered bar over several charts (the Dashboard's sections), so a `ChartCard`
 * inside it draws its plain title rather than a second bar.
 */
export const InSection = createContext(false);

/**
 * The numbered bar that starts each part of a page (the new look, docs/design-system/components/SectionBar, 17 December
 * 2026: Anthony chose Way 4). 44px tall, a thin line above and below and nothing behind it: the part's number in the
 * numbers' face, split off by a line, then its icon in cream and its name in small spaced capitals. Numbers count down
 * the page from 01, so a person can say where they are.
 *
 * What the part holds starts 22px under the bar; parts are 36px apart, which is the page's to space.
 */
export function SectionBar({ number, icon, title, description, id, action, className }: {
  /**
   * Where the part sits on the page, counting from 1: drawn as "01". Left out, the page counts its bars itself, 01, 02
   * and on down the page, with the page column's counter (`FluidWorkspace`), so a chart needn't know its place (Anthony,
   * 17 December 2026: "these section headings need to go into the pages to make a visual separation between the rows").
   */
  number?: number;
  /** A lucide icon at 15px; it takes the cream itself. */
  icon?: ReactNode;
  title: ReactNode;
  /** One line under the bar about what the part shows. */
  description?: ReactNode;
  id?: string;
  /** A control on the bar's right, such as a link to the section. */
  action?: ReactNode;
  /** Layout only: a margin. Never a colour, a frame or a font. */
  className?: string;
}) {
  return (
    <div data-part="section-bar" className={cn(number === undefined && "[counter-increment:part]", className)}>
      <div className="flex h-11 items-stretch border-y border-line">
        <span className={cn("flex shrink-0 items-center border-r border-line pr-3.5 font-mono text-[11px] tabular-nums text-muted", number === undefined && "before:content-[counter(part,decimal-leading-zero)]")}>
          {number === undefined ? null : String(number).padStart(2, "0")}
        </span>
        <h2 id={id} data-part-title className="flex min-w-0 flex-1 items-center gap-2.5 pl-3.5 text-[11px] font-medium uppercase tracking-[0.08em] text-foreground">
          {icon ? <span aria-hidden="true" className="flex shrink-0 text-brand [&>svg]:h-[15px] [&>svg]:w-[15px]">{icon}</span> : null}
          <span className="truncate">{title}</span>
        </h2>
        {action ? <div className="flex shrink-0 items-center">{action}</div> : null}
      </div>
      {description ? <p className="mt-[22px] text-[13px] text-secondary">{description}</p> : null}
    </div>
  );
}
