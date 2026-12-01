"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Your searches came off Visibility with the rest of Google results on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md; Anthony: "Delete the whole section. We don't need it"). A
 * search's own page still shows its position over time and Google's whole results page. An old link or bookmark
 * forwards to Keywords, its address kept whole.
 */
export default function SiteSearchesForward() {
  return <SiteForward to="keywords" />;
}
