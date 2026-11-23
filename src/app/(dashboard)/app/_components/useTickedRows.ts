"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { TableTicks } from "@/src/ui/components/screens/TableTicks";
import { TABLE_PAGE_KEY, useSetSiteParams } from "../sites/_components/useSiteParam";

/**
 * Rows ticked in a table to be drawn on its chart, kept in the address: Search Console's Keywords, Pages, Tracked and
 * Countries and devices, and Clarity's Pages (clarity-picks-build-plan-2026-11-23.md). Moved here from Search Console's
 * `TickedDays.tsx` on 23 November 2026, so a section borrows nothing of another section to tick its rows (Anthony: "each
 * new component needs to be built as a shared component").
 */

/** Rows on the chart at once, as All pages' pages. */
export const MOST_TICKED = 5;
/** The ticked rows, in the address, so Back from a row's own screen draws them again. */
const PLOT_KEY = "plot";
/** Held in the address when every tick was cleared on a page that opens with some ticked, so it stays cleared. */
const NONE_TICKED = "\n";

/**
 * The rows ticked to draw, in the order ticked, and the tick that changes them; the table stays on its page. A page
 * that opens with rows ticked (`opening`, Pages' three busiest) writes them into the address once, so sorting the table
 * afterwards never changes what the chart draws.
 */
export function useTickedRows(limit: string, opening?: readonly string[] | null): TableTicks {
  const params = useSearchParams();
  const set = useSetSiteParams();
  const held = params.get(PLOT_KEY);
  const keys = (held ?? "").split("\n").filter(Boolean).slice(0, MOST_TICKED);
  const page = params.get(TABLE_PAGE_KEY);
  const first = opening && opening.length > 0 ? opening.slice(0, MOST_TICKED).join("\n") : null;
  useEffect(() => {
    if (held === null && first) set({ [PLOT_KEY]: first, [TABLE_PAGE_KEY]: page });
  }, [held, first, page, set]);
  return {
    keys: held === null && first ? first.split("\n") : keys,
    // A keyword or an address can hold a comma, so they're kept a line each.
    set: (now) => set({ [PLOT_KEY]: now.length > 0 ? now.slice(0, MOST_TICKED).join("\n") : (opening ? NONE_TICKED : null), [TABLE_PAGE_KEY]: page }),
    most: MOST_TICKED,
    limit,
  };
}
