"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { reportsHref } from "../_components/reports/reportHrefs";

/** Reports from the menu: the company's first website with a report written, or a word on why there are none yet. */
export default function ReportsFront() {
  const t = useTranslations("insights.reports.front");
  const router = useRouter();
  const websites = useQuery(api.seoReportReads.reportWebsites, {});
  const first = websites?.[0];
  useEffect(() => {
    if (first) router.replace(reportsHref(first.siteId));
  }, [first, router]);
  if (websites === undefined || first) return null;
  return (
    <>
      <Header />
      <HakkenEmptyState icon={FileText} title={t("noneTitle")} description={t("none")} />
    </>
  );
}
