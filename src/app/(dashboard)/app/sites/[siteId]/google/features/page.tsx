"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Search features came off Visibility with the rest of Google results on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md): a search's own page lists what Google shows beside its
 * results. An old link or bookmark forwards to the website's Overview, its address kept whole. A feature's own
 * searches (`feature`), which the Overview's AI Overviews figure opens, stay.
 */
export default function SiteFeaturesForward() {
  return <SiteForward to="" />;
}
