"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSiteId } from "../../sites/_components/useSite";

/**
 * A website in Generative Search opens on Mentions, its first page
 * (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G1): the address is kept whole.
 */
export default function GenerativeSiteForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`/app/generative-search/${siteId}/mentions${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
