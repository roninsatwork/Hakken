"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Admin → Insights went with the Insights section on 4 December 2026 (docs/plans/active/insights-removal-2026-12-04.md).
 * An old link to its runs or patterns forwards to Admin → Agents, where the Insights team's agents still are: their
 * specialists write the words of What Hakken sees.
 */
export default function AdminInsightsForward() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/agents");
  }, [router]);
  return null;
}
