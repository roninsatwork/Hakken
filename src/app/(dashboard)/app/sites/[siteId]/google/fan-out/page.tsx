"use client";

import { generativeFanOutPath } from "@/convex/utils/generativeSearchPaths";
import { SiteForward } from "../../../_components/SiteForward";

/**
 * Tracked fan-out queries came off Visibility with the rest of Google results on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md): Generative Search's Fan-out queries shows where you rank
 * for each query and is where they are ticked. An old link or bookmark forwards there, its address kept whole.
 */
export default function SiteTrackedFanOutForward() {
  return <SiteForward to={generativeFanOutPath} />;
}
