import type { CSSProperties } from "react";
import { cn } from "@/src/ui/lib/utils";

/**
 * The grey block a part shows while its figures load: square, a faint wash that pulses, no box (the new look,
 * docs/design-system, 17 December 2026). Client pages wrote this by hand about seventy times, each a rounded grey box;
 * now one part, so the next change to how loading looks reaches every page at once ("anywhere they are used they are
 * updated immediately", Anthony, 17 December 2026).
 */
export function LoadingBlock({ className, style, label }: {
  /** Layout only: its height, and a width or a place in a grid. Never a colour, a frame or a corner. */
  className?: string;
  style?: CSSProperties;
  /** Said to a screen reader while it loads. */
  label?: string;
}) {
  // Not a `data-part`: a block that stands in while a part loads isn't one of the page's parts, so a screen's approved
  // look (src/test/lookOutline.ts) reads the same whether its figures have come in or not.
  return <div data-loading-block="" aria-busy="true" aria-label={label} className={cn("animate-pulse bg-foreground/[0.04]", className)} style={style} />;
}
