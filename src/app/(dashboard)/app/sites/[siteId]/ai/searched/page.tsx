"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeFanOutPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * Fan-out queries moved to Generative Search (docs/plans/active/generative-search-fan-out-plan-2026-11-24.md, F1; Way 3
 * picked by Anthony on 24 November 2026): an old link or bookmark forwards there, its address kept whole.
 */
export default function SiteSearchedForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${generativeFanOutPath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
