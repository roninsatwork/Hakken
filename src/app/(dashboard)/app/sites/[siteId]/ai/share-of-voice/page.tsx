"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeSharePath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * Share of voice moved to Generative Search (docs/plans/active/generative-search-share-of-voice-plan-2026-11-24.md, S1;
 * Way 1 picked by Anthony on 24 November 2026): an old link or bookmark forwards there, its address kept whole.
 */
export default function SiteShareOfVoiceForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const query = useSearchParams().toString();
  useEffect(() => {
    router.replace(`${generativeSharePath(siteId)}${query ? `?${query}` : ""}`);
  }, [router, siteId, query]);
  return null;
}
