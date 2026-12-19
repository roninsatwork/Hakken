"use client";

import { NO_PAGE_KIND, OTHER_KIND } from "@/convex/utils/sees/analyticsChannel";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { isUnknownValue } from "@/convex/utils/analyticsUnknown";
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { GROUP_LOOKUP, groupVisitsBefore, visitorGroupEyeData } from "@/convex/utils/sees/eyeData/googleAnalyticsVisits";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { AnalyticsGate } from "../../../_components/AnalyticsNotices";
import { AnalyticsSees } from "../../../_components/AnalyticsSees";
import { BeforeLine } from "../../../_components/AnalyticsFigures";
import { landsMostName, type VisitorList } from "../../../_components/AnalyticsListScreen";
import { useFlowKindName } from "../../../_components/ConversionParts";
import { useVisitorName } from "../../../_components/useVisitorName";
import { spansOfList, useSpanWords } from "../../../_components/VisitsCharts";
import { formatPer100 } from "../../../_components/AnalyticsCells";
import { formatPercent } from "../../../_components/analyticsFormat";
import { useBackTo } from "../../../_components/useBackTo";
import { useAnalyticsArgs, useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, useDevice } from "../../../_components/useAnalytics";

/** The lists a group can come from, as Visits' Show menu offers them. */
const LISTS: readonly VisitorList[] = ["visitorType", "browser", "system", "age", "gender", "interest"];
/** Under this share of a group's visits with a first page, Lands most on says how many it's a share of. */
const LANDS_KNOWN = 0.95;

/**
 * One group of visitors' own page (Seven tables made lean, 17 December 2026: board "A group's own page"). Visits' table
 * keeps a group's visits, engagement, conversions and change; this page holds those beside the people behind the visits
 * and the Classification they start on most, which came off the table. Read from the same saved list the table reads
 * (`analyticsListPage`), narrowed to the group, for the dates, device and country chosen. Nothing is asked of Google.
 */
export default function AnalyticsVisitorGroupPage() {
  const status = useAnalyticsStatus();
  const siteId = useAnalyticsSiteId();
  return status ? (
    <AnalyticsGate status={status} siteId={siteId}>
      <VisitorGroup newestDay={status.connection?.newestDay ?? null} currency={status.connection?.currency ?? null} />
    </AnalyticsGate>
  ) : null;
}

function VisitorGroup({ newestDay, currency }: { newestDay: string | null; currency: string | null }) {
  const t = useTranslations("googleAnalytics.visitorGroup");
  const tv = useTranslations("googleAnalytics.visitors");
  const tt = useTranslations("googleAnalytics.table");
  const tf = useTranslations("googleAnalytics.filters");
  const { platformName } = useSystemSettings();
  const [device] = useDevice();
  const params = useSearchParams();
  const asked = params.get("view") as VisitorList | null;
  const list: VisitorList = asked && LISTS.includes(asked) ? asked : "visitorType";
  const key = params.get("key") ?? "";
  const args = useAnalyticsArgs();
  const hrefFor = useAnalyticsHref(args.siteId);
  // Back to Visits as it was, its table page, sort and search (17 December 2026); else Visits on this list.
  const backTo = useBackTo(args.siteId, { label: tv("title"), href: hrefFor("visits", { view: list }) });
  const nameOf = useVisitorName();
  const kindName = useFlowKindName([]);
  const asks = newestDay && key ? { ...args, list, q: key, ...GROUP_LOOKUP } : null;
  const chosen = useQuery(api.googleAnalyticsReads.analyticsListPage, asks ?? "skip");
  // A device's list the next collection builds: every device's is shown meanwhile, with the notice Visits shows.
  const live = chosen?.live === true;
  const everyDevice = useQuery(api.googleAnalyticsReads.analyticsListPage, asks && live ? { ...asks, device: "" } : "skip");
  const answer = live ? everyDevice : chosen;
  const row = answer?.rows.find((one) => one.label === key) ?? null;
  const spans = useSpanWords(...spansOfList(answer));
  const name = key ? nameOf(key) : "";
  // The visits the dates before held, as the row saved them.
  const before = row ? groupVisitsBefore(row) : null;
  const lands = row?.landsMost ? landsMostName(row.landsMost, kindName) : null;
  const words = useMemo(() => ({ visits: t("visits"), engaged: t("engaged"), conversions: t("conversions"), landsMost: t("landsMost") }), [t]);
  // A group with no visits in these dates still has its eye: it's handed the group with nothing in it, never no page.
  const loaded = answer !== undefined && !answer?.preparing;
  const eyeRow = useMemo(() => row ?? (loaded ? { label: key, visits: 0, people: 0, engagementRate: null, conversions: 0, conversionRate: null, change: null, visitsBefore: null, landsMost: null } : undefined), [row, loaded, key]);
  const data = useMemo(() => visitorGroupEyeData(eyeRow, { list: tv(`views.${list}`), group: name, landsMost: lands, before: spans.before }, words), [eyeRow, list, name, lands, spans.before, tv, words]);
  // Google gives no first page for most visits once it splits them by age, gender or interest: 446 of 1,839 visits by people
  // aged 25 to 34 (18 December 2026). The share is of those it gave one for, and the (i) says so when some are missing.
  const landsAbout = (visits: number, most: { share: number; visits?: number }, kind: string) => {
    const counted = most.visits !== undefined && most.share > 0 ? Math.round(most.visits / most.share) : visits;
    const share = formatPercent(most.share);
    return counted < visits * LANDS_KNOWN ? t("landsMostAboutPart", { counted: formatNumber(counted), visits: formatNumber(visits), name: kind, share }) : t("landsMostAbout", { name: kind, share });
  };
  // Each box opens its detail (nothing hidden): the group in Visits' table, the Conversions page, and the Classification
  // its visits start on, on All pages. A visit with no page, or the kinds folded together, has no page of its own.
  const landsKind = row?.landsMost?.kind ?? null;
  const landsHref = landsKind && landsKind !== NO_PAGE_KIND && landsKind !== OTHER_KIND ? hrefFor("all-pages", { classification: landsKind }) : undefined;
  const tm = useTranslations("googleAnalytics.menu");
  // Where the eye's steps may send the reader: the pages its boxes open.
  const links = useMemo(() => [
    { label: tv("title"), href: hrefFor("visits", { view: list }) },
    { label: tm("allPages"), href: hrefFor("all-pages") },
    { label: tm("conversions"), href: hrefFor("conversions") },
  ], [hrefFor, list, tm, tv]);
  const lower = key.trim().toLowerCase();
  // A group Google couldn't name gets its own line, never "Visits made in Unknown."
  // Google's "(other)" is its small groups put together, not a group it couldn't name.
  const about = lower === "(other)" ? t("aboutOther") : isUnknownValue(key) ? t(`aboutUnknown.${list}`)
    : list === "visitorType" && (lower === "new" || lower === "returning") ? t(`about.${lower}`) : t(`about.${list}`, { name });

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={backTo}
        icon={<Users className="h-6 w-6 text-brand" />}
        title={name}
        description={about}
      />
      <AnalyticsSees screen="visitorGroup" seen={null} keep={false} currency={currency} data={data} links={links} writes={row ? row.visits > 0 : undefined} />
      {live ? (
        <Notice>
          <span className="block font-medium text-foreground">{tt("collectingTitle", { device: tf(`devices.${device}`).toLowerCase() })}</span>
          <span className="block">{tt("collectingBody", { device: tf(`devices.${device}`).toLowerCase(), platformName })}</span>
        </Notice>
      ) : null}
      {answer?.preparing ? <Notice>{tv("preparing")}</Notice> : answer && !row ? <Notice>{t("none")}</Notice> : null}
      {answer === undefined ? (
        // Loading: the four boxes, empty, so the page doesn't jump when the figures come.
        <FigureRow columns={4}>
          {[t("visits"), t("engaged"), t("conversions"), t("landsMost")].map((label) => <Figure key={label} label={label} value="–" />)}
        </FigureRow>
      ) : null}
      {row ? (
        <FigureRow columns={4}>
          <Figure
            label={t("visits")}
            value={formatNumber(row.visits)}
            href={hrefFor("visits", { view: list, q: key })}
            about={t("visitsAbout", { people: row.people })}
            detail={<BeforeLine now={row.visits} before={before} named={spans.beforeNamed} />}
          />
          <Figure label={t("engaged")} value={formatPercent(row.engagementRate)} about={t("engagedAbout")} />
          <Figure
            label={t("conversions")}
            value={row.conversionsHidden ? "–" : formatNumber(row.conversions)}
            href={hrefFor("conversions")}
            about={row.conversionsHidden ? t("conversionsAboutHidden") : !row.conversionRate ? t("conversionsAboutNone") : t("conversionsAbout", { rate: formatPer100(row.conversionRate) })}
          />
          <Figure
            label={t("landsMost")}
            value={lands ?? "–"}
            named
            href={landsHref}
            about={row.landsMost && lands ? landsAbout(row.visits, row.landsMost, lands) : t("landsMostNone")}
          />
        </FigureRow>
      ) : null}
    </div>
  );
}
