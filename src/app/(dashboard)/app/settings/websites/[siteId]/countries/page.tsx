"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Earth } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SiteCountries } from "../_components/SiteCountries";

/** Settings → Your websites → a website → Countries: its countries, and adding one beside the main one. */
export default function YourWebsiteCountriesPage() {
  const t = useTranslations("yourWebsites.site");
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const settings = useQuery(api.websiteSettings.mySiteSettings, { siteId });
  if (!settings) return null;

  return (
    <>
      <PageHeader icon={<Earth className="h-5 w-5 text-brand" />} title={t("menu.countries")} />
      <SiteCountries siteId={siteId} saved={settings.countries} limit={settings.countryLimit} />
    </>
  );
}
