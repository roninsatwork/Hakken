"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ListTree } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SiteSitemap } from "../_components/SiteSitemap";

/** Settings → Your websites → a website → Sitemap: the file that lists its pages, found or asked for. */
export default function YourWebsiteSitemapPage() {
  const t = useTranslations("yourWebsites.site.sitemap");
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const sitemap = useQuery(api.websiteSitemaps.mySitemap, { siteId });
  if (!sitemap) return null;

  return (
    <>
      <PageHeader icon={<ListTree className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSitemap key={siteId} siteId={siteId} sitemap={sitemap} />
    </>
  );
}
