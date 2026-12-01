"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { generativeMentionsPath } from "@/convex/utils/generativeSearchPaths";
import { useSiteId } from "../../../_components/useSite";

/**
 * Full answers came off Visibility on 30 November 2026 (docs/plans/active/full-answers-removal-plan-2026-11-25.md, R2;
 * Anthony: "Yes, remove it"): a question's own page in Generative Search shows the same answers, with how each treated
 * the website and the pages it linked to. An old link or bookmark forwards there, its address kept whole, so the
 * question, the assistant and the dates carry over. With no question it opens Mentions, which lists them.
 */
export default function SiteAnswersForward() {
  const router = useRouter();
  const siteId = useSiteId();
  const params = useSearchParams();
  const query = params.toString();
  const question = params.get("question");
  useEffect(() => {
    const path = question ? `${generativeMentionsPath(siteId)}/question` : generativeMentionsPath(siteId);
    router.replace(`${path}${query ? `?${query}` : ""}`);
  }, [router, siteId, query, question]);
  return null;
}
