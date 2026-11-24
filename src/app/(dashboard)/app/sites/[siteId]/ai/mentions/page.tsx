"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeMentionsPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * Mentions moved to Generative Search (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G5; Anthony,
 * 24 November 2026: "we need to make a new main nav item Generative Search … on this new section will be this as one of
 * the secondary nav items"): an old link or bookmark forwards there, its address kept whole.
 */
export default function SiteMentionsForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${generativeMentionsPath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
