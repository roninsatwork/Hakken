"use client";

import { SiteForward } from "../../../_components/SiteForward";

/**
 * Rival activity joined Local competitors on 1 December 2026 (docs/plans/active/local-redo-plan-2026-12-01.md): its
 * chart counts each competitor's posts and profile changes month by month, and a competitor's own page lists them. An
 * old link or bookmark forwards there, its address kept whole.
 */
export default function LocalActivityForward() {
  return <SiteForward to="local/market" />;
}
