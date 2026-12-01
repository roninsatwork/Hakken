"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Who ranks above you came off Visibility with the rest of Google results on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md): a search's own page shows Google's whole results page,
 * and Competitor overview who competes across every keyword (Organic competitors, where it went first, came off on
 * 1 December 2026). An old link or bookmark forwards there, its address kept whole.
 */
export default function SiteAboveForward() {
  return <SiteForward to="competitors/map" />;
}
