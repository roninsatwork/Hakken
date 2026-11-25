"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeBusinessesPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../sites/_components/useSite";

/**
 * Share of voice is part of Businesses since 25 November 2026 (generative-search-four-pages-plan-2026-11-25.md, F1):
 * its boxes, chart and shares are Businesses' own. An old link or bookmark forwards there, its dates kept.
 */
export default function GenerativeShareForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${generativeBusinessesPath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
