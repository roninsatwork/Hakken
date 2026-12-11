"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { Map as MapIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { mapsHref } from "../_components/maps/mapHrefs";

/** Topical Maps from the menu: the company's first website, or a word on why there's none yet. */
export default function TopicalMapsFront() {
  const t = useTranslations("insights.topicalMaps.front");
  const router = useRouter();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  const first = websites?.[0];
  useEffect(() => {
    if (first) router.replace(mapsHref(first.siteId));
  }, [first, router]);
  if (websites === undefined || first) return null;
  return (
    <>
      <Header />
      <HakkenEmptyState icon={MapIcon} title={t("noneTitle")} description={t("none")} />
    </>
  );
}
