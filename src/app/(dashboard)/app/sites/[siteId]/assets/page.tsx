"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSiteId } from "../../_components/useSite";

/**
 * Your assets came off Visibility on 30 November 2026 (docs/plans/active/your-assets-and-pages-removal-2026-11-30.md;
 * Anthony: "Remove both"): every figure on it was already on the page its asset belongs to, Local, Reviews, Generative
 * Search or Web mentions. An old link or bookmark forwards to the website's Overview, its address kept whole.
 */
export default function SiteAssetsForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`/app/sites/${siteId}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
