"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSiteId } from "../../_components/useSite";

/**
 * Your pages came off Visibility on 30 November 2026 (docs/plans/active/your-assets-and-pages-removal-2026-11-30.md;
 * Anthony: "Remove both"): Search Console's Indexing says which pages Google shows and why some aren't, with the
 * sitemap, and Pages lists the pages that rank. An old link or bookmark forwards to Pages, its address kept whole. The
 * page list itself (`yourPages.ts`) stays: Search Console and Google Analytics read it.
 */
export default function SiteYourPagesForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`/app/sites/${siteId}/keywords/pages${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
