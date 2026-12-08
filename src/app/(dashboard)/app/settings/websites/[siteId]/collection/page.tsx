"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { CalendarClock } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SiteCollection } from "../_components/SiteCollection";

/** Settings → Your websites → a website → Collection: the day it's collected, and each source on or off. */
export default function YourWebsiteCollectionPage() {
  const t = useTranslations("yourWebsites.site");
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const settings = useQuery(api.websiteSettings.mySiteSettings, { siteId });
  if (!settings) return null;

  return (
    <>
      <PageHeader icon={<CalendarClock className="h-5 w-5 text-brand" />} title={t("menu.collection")} />
      <SiteCollection siteId={siteId} host={settings.host} collection={settings.collection} sources={settings.sources} />
    </>
  );
}
