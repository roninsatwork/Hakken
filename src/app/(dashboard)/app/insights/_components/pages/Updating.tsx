"use client";

import type { ReactNode } from "react";
import { cn } from "@/src/ui/lib/utils";

/**
 * The last figures, dimmed while the next ones load, so a change of the dates or Compare with doesn't blank the part
 * or leave old figures looking current. Tried on one page's page first (Anthony, 15 December 2026: "can we try it on
 * this page please to see what it's like ahead of a possible rollout"). It dims only after a moment, so a quick
 * answer doesn't flicker.
 */
export function Updating({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div data-updating aria-busy={busy || undefined} className={cn("transition-opacity duration-200", busy ? "opacity-40 delay-150" : "opacity-100")}>
      {children}
    </div>
  );
}
