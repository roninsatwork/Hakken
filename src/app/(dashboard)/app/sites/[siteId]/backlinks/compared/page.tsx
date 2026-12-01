"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Backlinks was trimmed to Referring domains and Broken backlinks on 30 November 2026
 * (docs/plans/active/backlinks-trim-2026-11-30.md): Competitors › Side by side has each rival's linking websites. An
 * old link or bookmark forwards to Referring domains.
 */
export default function SiteBacklinksComparedForward() {
  return <SiteForward to="backlinks/domains" />;
}
