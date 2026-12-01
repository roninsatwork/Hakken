"use client";

import { SiteForward } from "../../_components/SiteForward";

/**
 * Backlinks was trimmed to Referring domains and Broken backlinks on 30 November 2026
 * (docs/plans/active/backlinks-trim-2026-11-30.md; Anthony: "Yes I agree with you"). The Overview's Backlink profile
 * shows the same figures, each with its 12 months. An old link or bookmark forwards to Referring domains.
 */
export default function SiteBacklinksSummaryForward() {
  return <SiteForward to="backlinks/domains" />;
}
