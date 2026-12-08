"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { topicsHref } from "../_components/topicHrefs";

/** Topical Authority from the menu: the company's first website with topics, or a word on why there are none yet. */
export default function TopicsFront() {
  const t = useTranslations("insights.topics.front");
  const router = useRouter();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  const first = websites?.[0];
  useEffect(() => {
    if (first) router.replace(topicsHref(first.siteId));
  }, [first, router]);
  if (websites === undefined || first) return null;
  return (
    <>
      <Header />
      <HakkenEmptyState icon={Network} title={t("noneTitle")} description={t("none")} />
    </>
  );
}
