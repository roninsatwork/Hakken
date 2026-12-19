"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { freshnessHref } from "../_components/freshness/freshnessHrefs";

/** Freshness from the menu: the company's first website's, or a word on why there's none yet. */
export default function InsightsFreshnessFront() {
  const t = useTranslations("insights.pages.front");
  const router = useRouter();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  const first = websites?.[0];
  useEffect(() => {
    if (first) router.replace(freshnessHref(first.siteId));
  }, [first, router]);
  if (websites === undefined || first) return null;
  return (
    <>
      <Header />
      <HakkenEmptyState icon={History} title={t("noneTitle")} description={t("none")} />
    </>
  );
}
