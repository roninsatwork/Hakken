"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Wins and losses came off Visibility with the rest of Google results on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md): Organic search's New and lost lists the same moves, with
 * the monthly searches and each check. An old link or bookmark forwards there, its address kept whole.
 */
export default function SiteMovesForward() {
  return <SiteForward to="keywords/new-lost" />;
}
