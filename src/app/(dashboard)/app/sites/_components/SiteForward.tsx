"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSiteId } from "./useSite";

/**
 * A page that left Visibility, sending an old link or bookmark on to where its content lives now, the address kept
 * whole so the dates and filters carry over. `to` is a path under the website (`keywords/new-lost`, or "" for its
 * Overview), or a whole address built from the site, for a page outside Visibility (Generative Search's Fan-out
 * queries). Shared by the pages Google results held (google-results-removal-2026-11-30.md).
 */
export function SiteForward({ to }: { to: string | ((siteId: string) => string) }) {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    const path = typeof to === "function" ? to(siteId) : `/app/sites/${siteId}${to ? `/${to}` : ""}`;
    router.replace(`${path}${query ? `?${query}` : ""}`);
  }, [router, siteId, query, to]);
  return null;
}
