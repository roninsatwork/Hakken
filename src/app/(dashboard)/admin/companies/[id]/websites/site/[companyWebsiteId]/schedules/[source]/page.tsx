"use client";

import { useQuery } from "convex/react";
import { notFound, useParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { SettingRow, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { formatDate } from "@/src/lib/dates";
import { SOURCE_SLUGS, SourceIcon, useWebsiteSources, type WebsiteSourcesData } from "../../WebsiteSources";
import { siteBase } from "../../siteView";

/** A day in full: "Wednesday 2 December". */
const fullDay = (at: number) => formatDate(at, { options: { weekday: "long", day: "numeric", month: "long" } });

/**
 * One source of a website's data, opened from its row on the website's
 * Schedules (docs/plans/active/monthly-collection-plan-2026-11-30.md). The
 * Sources table went lean on 2026-11-30 (Anthony: "Make it lean now"), and
 * what came off it is here: what the source gives and what it costs, with
 * the rest of its row and its switch.
 */
export default function SiteSourcePage() {
  const params = useParams();
  const companyId = params.id as Id<"companies">;
  const companyWebsiteId = params.companyWebsiteId as Id<"companyWebsites">;
  const slug = params.source as string;
  const data = useQuery(api.websiteSources.getWebsiteSources, { companyWebsiteId });
  if (!data) return null;
  return <SourcePage data={data} companyId={companyId} companyWebsiteId={companyWebsiteId} slug={slug} />;
}

function SourcePage({ data, companyId, companyWebsiteId, slug }: {
  data: WebsiteSourcesData;
  companyId: Id<"companies">;
  companyWebsiteId: Id<"companyWebsites">;
  slug: string;
}) {
  const t = useTranslations("admin.siteView.schedulesPage.sources");
  const sources = useWebsiteSources(data, companyWebsiteId);
  const row = sources.rows.find((each) => SOURCE_SLUGS[each.key] === slug);
  // A competitor has no Search Console, Analytics, Bing or Clarity of its own.
  if (!row) notFound();

  return (
    <div className="flex w-full flex-col gap-6 pb-12">
      <DetailHeader
        back={{ label: t("back"), href: `${siteBase(companyId, companyWebsiteId)}/schedules` }}
        icon={<SourceIcon source={row.key} className="h-6 w-6 text-brand" />}
        title={t(`names.${row.key}`)}
        description={t(`gives.${row.key}`)}
      />
      <SettingsCard title={t("pageTitle")}>
        <div className="flex flex-col divide-y divide-border-dim">
          <SettingRow label={t("columns.status")}>{row.status}</SettingRow>
          <SettingRow label={t("columns.howOften")}>
            {row.how ? <span className="text-[13px] text-secondary">{row.how}</span> : <NoFigure />}
          </SettingRow>
          <SettingRow label={t("columns.next")}>
            {row.next ? <span className="text-[13px] text-foreground">{fullDay(row.next)}</span> : <NoFigure />}
          </SettingRow>
          <SettingRow label={t("columns.lastFull")}>
            {row.last ? <span className="text-[13px] text-secondary">{fullDay(row.last)}</span> : <NoFigure />}
          </SettingRow>
          <SettingRow label={t("columns.cost")} description={t(row.paid ? "costPaid" : "costFree")}>
            <span className="text-[13px] text-secondary">{t(row.paid ? "cost.paid" : "cost.free")}</span>
          </SettingRow>
          <SettingRow label={t("columns.on")}>{row.control}</SettingRow>
        </div>
      </SettingsCard>
      <SaveError>{sources.error}</SaveError>
    </div>
  );
}
