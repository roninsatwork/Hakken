"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { REPORTS_FRONT } from "./_components/reports/reportHrefs";

/** Insights opens on its first page, Reports (insights-seo-report-plan-2026-12-07.md, R9). */
export default function InsightsFront() {
  const router = useRouter();
  useEffect(() => {
    router.replace(REPORTS_FRONT);
  }, [router]);
  return null;
}
