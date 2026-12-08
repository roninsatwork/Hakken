"use client";

import { useMutation, useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { IdCard } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { BrandNamesCard } from "@/src/app/(dashboard)/_features/website-settings/BrandNamesCard";
import { BusinessCard } from "@/src/app/(dashboard)/_features/website-settings/BusinessCard";
import { useAutoSetupWords } from "../../../../_components/useAutoSetupWords";

/**
 * Profile: what this company says about one of its websites
 * (docs/plans/active/company-level-website-facts-plan.md, CL7) — the names
 * AI answers are read for, and for its own websites what the business is,
 * which the AI judgments read. This company's own: no other company watching
 * the website sees them. Until 2026-09-28 both sat on the shared website
 * record, set once for everyone watching the host. The two cards are shared
 * with a company admin's own website page in Settings.
 */
export default function CompanySiteProfilePage() {
  const t = useTranslations("admin.siteView.profile");
  const params = useParams();
  const companyWebsiteId = params.companyWebsiteId as Id<"companyWebsites">;

  const profile = useQuery(api.holdProfiles.getHoldProfile, { companyWebsiteId });
  const setBrandNames = useMutation(api.holdProfiles.setHoldBrandNames);
  const setProfile = useMutation(api.holdProfiles.setHoldBusinessProfile);
  const autoSetup = useAutoSetupWords();

  if (profile === undefined) return null;
  if (profile === null) return <p className="text-[13px] text-destructive">{t("notFound")}</p>;

  // A box Auto Setup wrote says so until it is changed (auto-setup-plan.md, AS5, board 4).
  const hintFor = (box: "sector" | "marketLabel" | "businessDescription", now: string) => {
    const code = profile.written[box];
    return code && now === (profile[box] ?? "") ? autoSetup.wroteThis(code) ?? undefined : undefined;
  };
  const orNull = (value: string) => (value.trim().length > 0 ? value : null);

  return (
    <div className="flex w-full flex-col gap-6">
      <PageHeader
        icon={<IdCard className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={profile.owned ? t("subtitle") : t("subtitleCompetitor", { host: profile.host })}
      />

      <Notice>{t("ownNotice", { host: profile.host })}</Notice>

      <BrandNamesCard
        words="admin.siteView.profile.brands"
        scope="admin-hold-brands"
        saved={profile.brandNames}
        save={(names) => {
          // Returned: the card waits for it and says when it fails.
          return setBrandNames({ companyWebsiteId, names });
        }}
        writtenHint={autoSetup.wroteThese(profile.written.brandNames)}
      />

      {profile.owned ? (
        <BusinessCard
          words="admin.siteView.profile.business"
          scope="admin-hold-profile"
          saved={profile}
          save={(business) => {
            return setProfile({ companyWebsiteId, sector: orNull(business.sector), marketLabel: orNull(business.marketLabel), description: orNull(business.description) });
          }}
          hintFor={hintFor}
        />
      ) : null}
    </div>
  );
}
