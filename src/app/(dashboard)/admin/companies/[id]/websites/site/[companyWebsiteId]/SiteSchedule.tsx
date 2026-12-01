"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ArrowUpRight, MapPin } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LAST_COLLECTION_DAY, collectionDayOf, monthlyCollectionInterval } from "@/convex/utils/collectionDay";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { SettingRow, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDateTime } from "@/src/lib/dates";
import type { WebsiteSourcesData } from "./WebsiteSources";

/** The pairing choice's value for "not paired". A real id is never empty. */
const UNPAIRED = "";

/** The days a website can be collected on: the ones every month has. */
const DAYS = Array.from({ length: LAST_COLLECTION_DAY }, (_, index) => index + 1);

/** A link in the card's quiet style: the kit's link with its arrow. */
function CardLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex w-fit items-center gap-1.5 text-[12px] text-secondary hover:text-foreground">
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

/**
 * "When rankings and AI answers are collected": the one card on a website's
 * Schedules page. Once a month, on a day of the website's own
 * (docs/plans/active/monthly-collection-plan-2026-11-30.md; Anthony,
 * 2026-11-30: "only once a month a date we choose at the site level"), and
 * then when it is next collected. Only the day: the Planner runs once a day,
 * so a time did nothing. A competitor starts with what it is watched against:
 * paired, it is collected with that website, on its day; unpaired, it has a
 * day of its own. The company's switch is the master, so the card warns while
 * it is off. One Save.
 *
 * Until 2026-11-30 a website chose between its company's schedule and its
 * own, with daily, weekly and fortnightly besides monthly. A website with no
 * day saved yet shows its company's, and saving it makes it the website's.
 */
export function SiteSchedule({
  data,
  companyWebsiteId,
  marketHref,
  companySchedulesHref,
  siteSchedulesHref,
}: {
  data: WebsiteSourcesData;
  companyWebsiteId: Id<"companyWebsites">;
  /** The website's Market page, where it is watched from is set. */
  marketHref: string;
  /** The company's own Schedules page, where its switch is. */
  companySchedulesHref: string;
  /** Another website's Schedules page in this section: its pair's. */
  siteSchedulesHref: (siteId: Id<"companyWebsites">) => string;
}) {
  const t = useTranslations("admin.siteView.schedulesPage.card");
  const tCommon = useTranslations("common");
  const setSchedule = useMutation(api.websites.setCompanyWebsiteSchedule);
  const setPairing = useMutation(api.websiteAttachments.setTrackedPairing);
  const ownSites = useQuery(api.websiteAttachments.listCompanyOwnedWebsites, data.owned ? "skip" : { companyId: data.companyId });
  const action = useAdminAction({ scope: "admin-site-settings" });

  const company = data.companyName;
  const host = data.host;
  const rankings = data.rankings;
  const storedPair = rankings.pairedWith?.companyWebsiteId ?? UNPAIRED;
  const storedDay = collectionDayOf(rankings.ownIntervalStr ?? data.companyIntervalStr) ?? 1;

  // Adopted once per saved state, so an edit in progress survives the query
  // refreshing underneath it.
  const adoptKey = `${companyWebsiteId}:${storedDay}:${storedPair}`;
  const [adopted, setAdopted] = useState<string | null>(null);
  const [day, setDay] = useState(storedDay);
  const [pair, setPair] = useState<string>(UNPAIRED);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  if (adoptKey !== adopted) {
    setAdopted(adoptKey);
    setDay(storedDay);
    setPair(storedPair);
    setError("");
  }

  const touched = <Value,>(set: (value: Value) => void) => (value: Value) => {
    set(value);
    setSaved(false);
  };

  const paired = !data.owned && pair !== UNPAIRED;

  const handleSave = async () => {
    setError("");
    setSaved(false);
    const outcome = await action.run(
      async () => {
        if (!data.owned && pair !== storedPair) {
          await setPairing({ id: companyWebsiteId, againstCompanyWebsiteId: pair === UNPAIRED ? null : (pair as Id<"companyWebsites">) });
        }
        // Paired, its day is its pair's: there is no day of its own to save.
        if (!paired) await setSchedule({ id: companyWebsiteId, refreshIntervalStr: monthlyCollectionInterval(day) });
      },
      { suppressErrorToast: true, fallbackMessage: t("errors.saveFailed") },
    );
    if (outcome.ok) setSaved(true);
    else if (outcome.message) setError(outcome.message);
  };

  if (!rankings.on) {
    return (
      <SettingsCard title={t("title")}>
        <p className="text-[13px] text-secondary">{t("off", { host })}</p>
      </SettingsCard>
    );
  }

  const dayChoice = (
    <SettingRow label={t("onceAMonth")} description={t("onceAMonthDescription")}>
      <Select value={String(day)} onChange={(next) => touched(setDay)(Number(next))} aria-label={t("dayLabel")}>
        {DAYS.map((each) => <option key={each} value={each}>{t("day", { day: each })}</option>)}
      </Select>
    </SettingRow>
  );

  const pairHost = (ownSites ?? []).find((site) => site.companyWebsiteId === pair)?.displayHost ?? rankings.pairedWith?.displayHost ?? "";
  const pairDay = collectionDayOf(rankings.intervalStr);
  const next = !data.companyOn
    ? t("nothingWhileOff", { host, company })
    : rankings.nextRunAt
      ? t("next", { when: formatDateTime(rankings.nextRunAt, { options: { weekday: "long", day: "numeric", month: "long" } }) })
      : t("notScheduled", { host });

  return (
    <SettingsCard title={t("title")}>
      <div className="flex flex-col">
        {data.companyOn ? null : (
          <div className="flex flex-col gap-2 pb-2">
            <Notice tone="warning">{t("companyOff", { company })}</Notice>
            <CardLink href={companySchedulesHref}>{t("openCompany", { company })}</CardLink>
          </div>
        )}

        {data.owned ? dayChoice : (
          <>
            <SettingRow label={t("pairLabel")} description={t("pairDescription")}>
              <Select
                value={pair}
                onChange={touched(setPair)}
                disabled={ownSites === undefined}
                aria-label={t("pairLabel")}
              >
                {(ownSites ?? []).map((site) => (
                  <option key={site.companyWebsiteId} value={site.companyWebsiteId}>{site.displayHost}</option>
                ))}
                <option value={UNPAIRED}>{t("notPaired")}</option>
              </Select>
            </SettingRow>
            {paired ? (
              <div className="flex flex-col gap-3 border-t border-border-dim pt-5">
                <p className="text-[13px] text-foreground">
                  {pair === storedPair && pairDay !== null
                    ? t("collectedWith", { host: pairHost, day: pairDay })
                    : t("collectedWithOnSave", { host: pairHost })}
                </p>
                <CardLink href={siteSchedulesHref(pair as Id<"companyWebsites">)}>{t("changePair", { host: pairHost })}</CardLink>
              </div>
            ) : <div className="border-t border-border-dim">{dayChoice}</div>}
          </>
        )}

        <div className="mt-2 flex flex-col gap-2 border-t border-border-dim pt-4">
          <p className="text-[13px] text-foreground">{next}</p>
          {data.owned ? <p className="text-[12px] text-muted">{t("competitorsFollow")}</p> : null}
          <Link
            href={marketHref}
            className="flex w-fit items-center gap-1.5 text-[12px] text-secondary transition-colors hover:text-foreground"
          >
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            {t("placeOnMarket")}
          </Link>
        </div>

        <SaveError>{error}</SaveError>

        <div className="mt-2 flex justify-end border-t border-border-dim pt-4">
          <SaveAction
            onClick={handleSave}
            isSaving={action.isBusy()}
            label={tCommon("save")}
            savingLabel={tCommon("saving")}
            successLabel={t("saved")}
            showSuccess={saved}
          />
        </div>
      </div>
    </SettingsCard>
  );
}
