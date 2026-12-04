"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * A drafted fix's own page went with the Insights section that wrote the fixes, on 4 December 2026
 * (docs/plans/active/insights-removal-2026-12-04.md). An old link forwards to Google Business Profile, its address kept
 * whole.
 */
export default function DraftForward() {
  return <SiteForward to="local" />;
}
