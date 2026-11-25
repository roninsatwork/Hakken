"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeYourPagesPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * Sources cited is part of Generative Search's Your pages since 25 November 2026
 * (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F6): an old link or bookmark forwards there, its
 * dates kept.
 */
export default function SiteSourcesForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${generativeYourPagesPath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
