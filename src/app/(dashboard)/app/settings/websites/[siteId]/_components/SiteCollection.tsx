"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LAST_COLLECTION_DAY } from "@/convex/utils/collectionDay";
import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel, SettingsCard, Switch } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDate } from "@/src/lib/dates";

type Settings = NonNullable<FunctionReturnType<typeof api.websiteSettings.mySiteSettings>>;
type Source = Settings["sources"][number];
type Key = "RANKINGS" | Source["source"];
type Row = { key: Key; status: ReactNode; control: ReactNode };

/** Where the company connects each source: its own Connection page, in the source's section. */
const CONNECTION_PATHS: Record<Source["source"], string> = {
  SEARCH_CONSOLE: "search-console",
  GOOGLE_ANALYTICS: "analytics",
  BING: "bing-webmaster",
  CLARITY: "clarity",
};

const DAYS = Array.from({ length: LAST_COLLECTION_DAY }, (_, index) => index + 1);

/**
 * Which sections the day fills (Anthony, 5 December 2026: "why does this not say it's all about the Visibility section
 * and the others are collected daily"). The monthly DataForSEO run buys Visibility's figures and Generative Search's,
 * each only while its section is on for the company (`collectionParts.ts`); Search Console, Google Analytics, Bing
 * Webmaster and Microsoft Clarity come in every day on their own collectors, whatever the day.
 */
type DaySections = "both" | "visibility" | "generative" | "none";
function daySectionsOf(enabled: readonly string[] | undefined): DaySections {
  if (!enabled) return "both";
  const visibility = enabled.includes(MENU_FEATURES.visibility);
  const generative = enabled.includes(MENU_FEATURES.generativeSearch);
  // With both off, the monthly run leaves the company out (`listCollectingCompanies`), so no date is promised.
  return visibility ? (generative ? "both" : "visibility") : generative ? "generative" : "none";
}

/**
 * When a website is collected, in Settings (clients-mix-build-plan-2026-12-05.md; drawn as `look/mixSite-1440.png`):
 * the day of the month Visibility's and Generative Search's figures come in, saved with its own button, then each source
 * with its own switch, which acts at once, and a line saying those four come in every day. Off keeps every figure. A
 * source not connected offers its Connection page. The monthly figures have no switch here: switching them on or off
 * stays the super admin's.
 */
export function SiteCollection({ siteId, host, collection, sources }: {
  siteId: Id<"companyWebsites">;
  host: string;
  collection: Settings["collection"];
  sources: Settings["sources"];
}) {
  const t = useTranslations("yourWebsites.site.collection");
  const tCommon = useTranslations("common");
  const workspace = useQuery(api.companies.getMyWorkspaceModules);
  const locale = useLocale();
  const daySections = daySectionsOf(workspace?.enabledModules);
  // A company with both sections off still sees the row, named for both and switched off.
  const sections = t(`sections.${daySections === "none" ? "both" : daySections}`);
  const monthly = collection.collecting && daySections !== "none";
  // The daily line names the sources listed here, as the list shows only those whose section is on.
  const daily = new Intl.ListFormat(locale === "en" ? "en-GB" : locale, { type: "conjunction" }).format(sources.map((source) => t(`names.${source.source}`)));
  const canWrite = useCanWriteHere();
  const setDay = useMutation(api.websiteSettings.setMyCollectionDay);
  const setSourceOn = useMutation(api.websiteSettings.setMySourceOn);
  const dayAction = useAdminAction({ scope: "settings-website-day" });
  const switchAction = useAdminAction({ scope: "settings-website-sources" });

  const [day, setDayChoice] = useState<string>("");
  const [seenDay, setSeenDay] = useState<number | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  // Adopted during render, keyed on the saved day, rather than in an effect.
  if (collection.day !== seenDay) {
    setSeenDay(collection.day);
    setDayChoice(collection.day === null ? "" : String(collection.day));
  }

  const handleSave = async () => {
    setError("");
    setIsSaved(false);
    const outcome = await dayAction.run(
      () => setDay({ siteId, day: Number(day) }),
      { suppressErrorToast: true, fallbackMessage: t("errors.saveFailed") },
    );
    if (outcome.ok) setIsSaved(true);
    else setError(outcome.message);
  };

  const flip = (source: Source["source"], on: boolean) => switchAction.run(
    () => setSourceOn({ siteId, source, on }),
    { suppressErrorToast: true, fallbackMessage: t("errors.switchFailed") },
  );

  const link = (source: Source["source"], words: string) => (
    <Link
      href={`/app/${CONNECTION_PATHS[source]}/${siteId}/connection`}
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-foreground hover:underline"
    >
      {words}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );

  const rows: Row[] = [
    {
      key: "RANKINGS",
      status: monthly
        ? <StatusLabel tone="success">{t("status.collecting")}</StatusLabel>
        : <StatusLabel tone="neutral">{t("status.off")}</StatusLabel>,
      control: <NoFigure />,
    },
    ...sources.map((source): Row => ({
      key: source.source,
      status: source.state === "NOT_CONNECTED"
        ? <StatusLabel tone="neutral">{t("status.notConnected")}</StatusLabel>
        : source.state === "SETTING_UP"
          ? <StatusLabel tone="info" icon="waiting">{t("status.settingUp")}</StatusLabel>
          : source.state === "CONNECT_AGAIN"
            ? <StatusLabel tone="warning">{t("status.connectAgain")}</StatusLabel>
            : source.on
              ? <StatusLabel tone="success">{t("status.collecting")}</StatusLabel>
              : <StatusLabel tone="neutral">{t("status.off")}</StatusLabel>,
      control: source.state === "CONNECTED"
        ? (canWrite
          ? <Switch label={t("switchTip", { source: t(`names.${source.source}`), host })} checked={source.on} disabled={switchAction.isBusy()} onChange={(next) => void flip(source.source, next)} />
          : null)
        : link(source.source, t(source.state === "NOT_CONNECTED" ? "connect" : source.state === "SETTING_UP" ? "finish" : "reconnect")),
    })),
  ];

  return (
    <SettingsCard title={t("title")}>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="settings-collection-day">{t("dayLabel")}</FieldLabel>
        <Select
          id="settings-collection-day"
          value={day}
          onChange={(next) => {
            setDayChoice(next);
            setIsSaved(false);
          }}
          disabled={!canWrite}
          className="w-full sm:w-[320px]"
        >
          {day === "" ? <option value="">{t("choose")}</option> : null}
          {DAYS.map((each) => <option key={each} value={String(each)}>{t("day", { day: each })}</option>)}
        </Select>
        <FieldHint>
          {collection.collecting && collection.nextRunAt !== null
            ? (daySections === "none"
              ? t("noSections")
              : t("next", { sections, date: formatDate(collection.nextRunAt, { options: { day: "numeric", month: "long", year: "numeric" } }) }))
            : daySections === "none" ? t("noSections") : t("notCollecting", { sections })}
        </FieldHint>
      </div>
      <CompactList
        rows={rows}
        rowKey={(row) => row.key}
        empty={null}
        columns={[
          { key: "source", cell: (row) => <span className="text-[13px] text-foreground">{row.key === "RANKINGS" ? sections : t(`names.${row.key}`)}</span> },
          { key: "status", cell: (row) => row.status },
          { key: "control", align: "right", className: "w-40", cell: (row) => row.control },
        ]}
      />
      <FieldHint>{sources.length > 0 ? `${t("daily", { sources: daily, count: sources.length })} ` : ""}{t("offNote")}</FieldHint>
      <SaveError>{error || switchAction.error}</SaveError>
      <div className="flex justify-end">
        <SaveAction
          onClick={handleSave}
          disabled={day === "" || Number(day) === collection.day}
          isSaving={dayAction.isBusy()}
          label={t("save")}
          savingLabel={tCommon("saving")}
          successLabel={t("saved")}
          showSuccess={isSaved}
        />
      </div>
    </SettingsCard>
  );
}
