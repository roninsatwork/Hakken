"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { brandRadarGapsPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * AI Overview gaps moved to Generative Search with the rest of Brand radar (docs/plans/active/brand-radar-generative-search-plan-
 * 2026-11-26.md; Anthony, 26 November 2026: "i think we move all 3 but its not a straight move"): an old link or
 * bookmark forwards there, its address kept whole.
 */
export default function RadarGapsForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${brandRadarGapsPath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
