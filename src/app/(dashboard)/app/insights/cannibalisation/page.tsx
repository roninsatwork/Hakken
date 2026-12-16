"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { Split } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { cannibalisationHref } from "../_components/cannibalisation/cannibalisationHrefs";

/** Cannibalisation from the menu: the company's first website's, or a word on why there's none yet. */
export default function InsightsCannibalisationFront() {
  const t = useTranslations("insights.pages.front");
  const router = useRouter();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  const first = websites?.[0];
  useEffect(() => {
    if (first) router.replace(cannibalisationHref(first.siteId));
  }, [first, router]);
  if (websites === undefined || first) return null;
  return (
    <>
      <Header />
      <HakkenEmptyState icon={Split} title={t("noneTitle")} description={t("none")} />
    </>
  );
}
