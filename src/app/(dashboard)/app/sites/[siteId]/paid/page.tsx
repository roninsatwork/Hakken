"use client";

import { SiteForward } from "../../_components/SiteForward";

/**
 * Paid search came off Visibility on 30 November 2026 (docs/plans/active/paid-search-removal-2026-11-30.md; Anthony:
 * "lets remove this section next and whatever it buys"). An old link or bookmark forwards to the website's Overview,
 * its address kept whole.
 */
export default function SitePaidForward() {
  return <SiteForward to="" />;
}
