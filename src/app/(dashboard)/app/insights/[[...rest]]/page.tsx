"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * The Insights section was taken out on 4 December 2026, to be started again (docs/plans/active/
 * insights-removal-2026-12-04.md). An old link, bookmark or email to any of its pages forwards to the Dashboard.
 */
export default function InsightsForward() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/app");
  }, [router]);
  return null;
}
