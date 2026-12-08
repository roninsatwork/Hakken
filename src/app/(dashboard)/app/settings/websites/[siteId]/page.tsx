"use client";

import { useParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Tag } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { BrandNamesCard } from "@/src/app/(dashboard)/_features/website-settings/BrandNamesCard";
import { BusinessCard } from "@/src/app/(dashboard)/_features/website-settings/BusinessCard";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";

/**
 * Settings → Your websites → a website → Names and business, the first page of its side menu
 * (docs/plans/active/clients-mix-build-plan-2026-12-05.md). The names and the business are the same cards as Admin's.
 * The layout draws the website's header and menu, and says when the website isn't the company's own.
 */
export default function YourWebsiteNamesPage() {
  const t = useTranslations("yourWebsites.site");
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const settings = useQuery(api.websiteSettings.mySiteSettings, { siteId });
  const setNames = useMutation(api.websiteSettings.setMyNames);
  const setBusiness = useMutation(api.websiteSettings.setMyBusiness);
  if (!settings) return null;

  return (
    <>
      <PageHeader icon={<Tag className="h-5 w-5 text-brand" />} title={t("menu.names")} />
      <BrandNamesCard
        words="yourWebsites.site.names"
        scope="settings-website-names"
        saved={settings.names}
        save={(names) => {
          // Returned: the card waits for it and says when it fails.
          return setNames({ siteId, names });
        }}
      />
      <BusinessCard
        words="yourWebsites.site.business"
        scope="settings-website-business"
        saved={settings}
        save={(business) => {
          return setBusiness({ siteId, ...business });
        }}
      />
    </>
  );
}
