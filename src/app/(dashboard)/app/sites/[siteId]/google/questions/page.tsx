"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Questions people ask came off Visibility with the rest of Google results on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md): a search's own page lists Google's "People also ask"
 * questions and related searches. An old link or bookmark forwards to Keywords, its address kept whole.
 */
export default function SiteQuestionsForward() {
  return <SiteForward to="keywords" />;
}
