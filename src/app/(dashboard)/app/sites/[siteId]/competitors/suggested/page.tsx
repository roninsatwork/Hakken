"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Suggested competitors came off Visibility on 1 December 2026 (docs/plans/active/organic-suggested-removal-2026-12-01.md; Anthony:
 * "when you're finished we can remove suggested competitors", then "and organic competitors"). Competitor overview
 * lists every website found ranking for your keywords, and each opens its own page. An old link or bookmark forwards
 * there, its address kept whole.
 */
export default function SiteSuggestedCompetitorsForward() {
  return <SiteForward to="competitors/map" />;
}
