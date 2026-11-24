"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSiteId } from "../../../_components/useSite";

/**
 * AI demand is gone (Anthony, 24 November 2026: "lets leave this page out, take it out"). Its figure was a supplier's
 * estimate built from Google's "People also ask", and a page called AI demand made it read as real counts from ChatGPT
 * and the other assistants. An old link or bookmark opens the website's Overview instead, its dates kept.
 */
export default function SiteAiDemandGone() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`/app/sites/${siteId}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
