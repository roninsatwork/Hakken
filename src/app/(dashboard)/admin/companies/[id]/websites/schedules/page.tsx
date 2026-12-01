"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarClock } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { collectionDayOf } from "@/convex/utils/collectionDay";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SettingRow, SettingSwitch, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDate } from "@/src/lib/dates";
import { siteBase } from "../site/[companyWebsiteId]/siteView";
import { CollectionCost } from "./CollectionCost";
import { InsightsSchedule } from "./InsightsSchedule";

/** A day in the reader's own format, short: "Wed 2 Dec". */
const shortDay = (at: number) => formatDate(at, { options: { weekday: "short", day: "numeric", month: "short" } });

/**
 * When this company's SEO data gets collected: the company's Schedules page,
 * with what collecting it has cost.
 *
 * **Once a month, website by website** (docs/plans/active/monthly-collection-plan-2026-11-30.md;
 * Anthony, 2026-11-30: "only once a month a date we choose at the site
 * level"). The company keeps only its switch; each website's day is set on
 * the website's own Schedules page, and this page lists them, each competitor
 * with the website it is collected with. Collect now, and the choice of
 * daily, weekly or fortnightly, went with that. How much is collected is its Limits page
 * since 2026-09-28 (docs/plans/active/platform-limits-plan.md; Anthony: "This
 * should be two screens / Schedules / Limits").
 *
 * **A setting the DataForSEO Planner reads, not an alarm.** The row behind it
 * is a `schedules` row in the platform's own format — the same `intervalStr`,
 * the same helpers — but it names no agent and wakes nothing. The Planner and
 * the Collector each run on their own agent schedule; on each of its runs the
 * Planner reads every company's row here and queues what has come due, and the
 * Collector sends it on its next run. Two agents, two agent schedules (Anthony,
 * 2026-09-25).
 *
 * It began as a cadence enum, an active flag and a next-run calculation of its
 * own, none of which any dispatcher read — a settings form that nothing acted
 * on. Anthony, 2026-09-21: *"why does this not work like the agent schedules —
 * I did say re-use, don't build new."* Then, until 2026-09-25, each company's
 * row named the Collector and the dispatcher woke it per company, which sent a
 * queue nothing had filled.
 */
export default function CompanyDataCollectionPage() {
  const t = useTranslations("admin.companyDataCollection");
  const tSection = useTranslations("admin.websitesSection");
  const tCommon = useTranslations("common");
  const params = useParams();
  const companyId = params.id as Id<"companies">;

  const company = useQuery(api.companies.getCompanyById, { id: companyId });
  const schedule = useQuery(api.scheduler.getCompanySchedule, { companyId });
  const websites = useQuery(api.websites.listCompanyWebsiteRows, { companyId });
  const saveCompanySchedule = useMutation(api.scheduler.saveCompanySchedule);
  const action = useAdminAction({ scope: "admin-company-data" });

  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Adopt the server's answer during render rather than in an effect, keyed on
  // the values themselves — the effect version painted a frame of the stale
  // schedule first.
  const scheduleKey = schedule === undefined
    ? null
    : `${schedule?._id ?? "none"}|${schedule?.isActive ?? ""}`;
  const [seenKey, setSeenKey] = useState<string | null>(null);
  if (scheduleKey !== null && scheduleKey !== seenKey) {
    setSeenKey(scheduleKey);
    setIsActive(schedule?.isActive ?? false);
  }

  const handleSave = async () => {
    setError("");
    setSaved(false);
    const outcome = await action.run(
      async () => {
        // Only the switch: each website keeps its own day.
        await saveCompanySchedule({
          companyId,
          name: t("scheduleName", { company: company?.name ?? "" }),
          isActive,
        });
      },
      { suppressErrorToast: true, fallbackMessage: t("errors.saveFailed") },
    );

    if (outcome.ok) setSaved(true);
    else setError(outcome.message);
  };

  return (
    <div className="flex w-full flex-col gap-6 pb-12">
      <PageHeader
        icon={<CalendarClock className="h-6 w-6 text-brand" />}
        title={tSection("pages.schedules")}
        description={t("subtitle")}
      />

      <SettingsCard title={t("settingsTitle")}>
        <SettingSwitch
          label={t("collectionLabel")}
          description={t("collectionDescription")}
          checked={isActive}
          onChange={setIsActive}
        />

        {/* Each website on its own day, each competitor with the website it is collected with. */}
        <div className="flex flex-col divide-y divide-border-dim border-t border-border-dim">
          {(websites?.rows ?? []).map((website) => {
            const day = collectionDayOf(website.refreshIntervalStr ?? schedule?.intervalStr);
            const how = website.againstHost
              ? t("withWebsite", { host: website.againstHost })
              : !website.collecting
                ? t("switchedOff")
                : day !== null ? t("monthlyOnDay", { day }) : null;
            return (
              <SettingRow
                key={website._id}
                label={(
                  <Link href={`${siteBase(companyId, website._id)}/schedules`} className="hover:underline">
                    {website.displayHost}
                  </Link>
                )}
                description={how}
              >
                <span className="block font-mono text-[12px] tabular-nums text-foreground sm:text-right">
                  {isActive && website.collecting && website.nextRunAt ? shortDay(website.nextRunAt) : <NoFigure />}
                </span>
              </SettingRow>
            );
          })}
        </div>

        <p className="border-t border-border-dim pt-4 text-[12px] text-muted">
          {isActive ? t("websitesNote") : t("notCollecting")}
        </p>

        <SaveError>{error}</SaveError>

        <div className="flex justify-end border-t border-border-dim pt-4">
          <SaveAction
            onClick={handleSave}
            isSaving={action.isBusy()}
            label={t("save")}
            savingLabel={tCommon("saving")}
            successLabel={t("saved")}
            showSuccess={saved}
          />
        </div>
      </SettingsCard>

      <InsightsSchedule companyId={companyId} />


      <CollectionCost companyId={companyId} />
    </div>
  );
}
