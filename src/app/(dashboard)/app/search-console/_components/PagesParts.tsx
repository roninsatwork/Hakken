"use client";

import { useCallback } from "react";
import { DemandBoxes } from "./DemandParts";
import { LiveProblem } from "./SearchConsoleNotices";
import type { useSiteFiguresFor } from "./SearchConsoleFigures";
import { shortPageName } from "./searchConsoleRecords";

/**
 * Search Console's Pages, as Anthony chose it on the canvas (17 November 2026: "Way 1", then "yes please build it";
 * docs/plans/active/search-console-pages-way-1-plan-2026-11-17.md): the four boxes and the chart's short names for the
 * pages ticked. The chart itself is the part Keywords shares (`TickedDays.tsx`).
 */

/**
 * The four boxes: the website's figures for the country chosen, Performance's read, as Demand by Classification's boxes
 * show them, each against the dates before by their name ("7% fewer than September"). Since 18 November 2026 Pages
 * follows the country menu (Anthony: "the pages screen is showing numbers not consistent with the other pages"): the
 * table shares out only the clicks Google ties to a page, and no sentence on the page says how it's counted. Until then
 * the boxes added up every country's pages: 8,714 clicks for More Handles in October, where every other screen said the
 * United Kingdom's 7,124.
 */
export function PagesBoxes({ read }: { read: ReturnType<typeof useSiteFiguresFor> }) {
  if (read.problem) return <LiveProblem problem={read.problem} retry={read.retry} />;
  return <DemandBoxes figures={read.figures} />;
}

/**
 * Each ticked page's short name on the chart (`shortPageName`): its address, as the table beside it writes it, since 16
 * December 2026 (every screen names a page by its address). The eye reads the same names.
 */
export function usePageChartNames(host: string): (key: string) => string {
  return useCallback((key: string) => shortPageName(key, host), [host]);
}
