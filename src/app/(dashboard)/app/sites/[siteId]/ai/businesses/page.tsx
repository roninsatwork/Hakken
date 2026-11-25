"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeBusinessesPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * Businesses recommended is part of Generative Search's Businesses since 25 November 2026
 * (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F6): its cards, ratings and map are there, from
 * Google AI Mode as well as ChatGPT. An old link or bookmark forwards there, its dates kept.
 */
export default function SiteBusinessesForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${generativeBusinessesPath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
