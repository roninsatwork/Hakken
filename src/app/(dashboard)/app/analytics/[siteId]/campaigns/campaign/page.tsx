"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Megaphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { campaignPageEyeData } from "@/convex/utils/sees/eyeData/googleAnalyticsCampaignPage";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { BeforeLine } from "../../../_components/AnalyticsFigures";
import { AnalyticsGate } from "../../../_components/AnalyticsNotices";
import { AnalyticsSees } from "../../../_components/AnalyticsSees";
import { formatPercent } from "../../../_components/analyticsFormat";
import { CampaignDidCard } from "../../../_components/CampaignDidCard";
import { CampaignDaysCard, useCampaignNames } from "../../../_components/CampaignParts";
import { useBackTo } from "../../../_components/useBackTo";
import { useEyeNames } from "../../../_components/useEyeFigures";
import { useThingDone } from "../../../_components/useEventName";
import { useIsShop } from "../../../_components/useIsShop";
import { useAnalyticsArgs, useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, useDevice, useFromHere } from "../../../_components/useAnalytics";
import { spansOfList, useSpanInWords, useSpanWords } from "../../../_components/VisitsCharts";

/**
 * One campaign's own page (Anthony, 18 December 2026: "yes" to "a page for each campaign"), opened from Campaigns' table, its map and
 * its squares: its visits and how many left straight away, what was bought and its conversions, its visits each day, and what people
 * did after they arrived. Read from the saved list the table reads (`analyticsCampaignPage`), for the dates, device and country
 * chosen. Nothing is asked of Google.
 */
export default function AnalyticsCampaignPage() {
  const status = useAnalyticsStatus();
  const siteId = useAnalyticsSiteId();
  return status ? (
    <AnalyticsGate status={status} siteId={siteId}>
      <Campaign ready={Boolean(status.connection?.newestDay)} currency={status.connection?.currency ?? null} />
    </AnalyticsGate>
  ) : null;
}

function Campaign({ ready, currency }: { ready: boolean; currency: string | null }) {
  const t = useTranslations("googleAnalytics.campaignPage");
  const tc = useTranslations("googleAnalytics.campaigns");
  const tt = useTranslations("googleAnalytics.table");
  const tf = useTranslations("googleAnalytics.filters");
  const tm = useTranslations("googleAnalytics.menu");
  const { platformName } = useSystemSettings();
  const key = useSearchParams().get("key") ?? "";
  const args = useAnalyticsArgs();
  const [device] = useDevice();
  const hrefFor = useAnalyticsHref(args.siteId);
  const from = useFromHere();
  const backTo = useBackTo(args.siteId, { label: tc("title"), href: hrefFor("campaigns") });
  const { name: nameOf, place: placeOf } = useCampaignNames();
  const thing = useThingDone();
  const eyeNames = useEyeNames();
  // The one rule for whether a website sells; any other website's page speaks of events, as Campaigns does.
  const sells = useIsShop();
  const answer = useQuery(api.googleAnalyticsCampaignReads.analyticsCampaignPage, ready && key ? { ...args, campaign: key } : "skip");
  const figures = answer?.figures ?? null;
  const name = answer ? nameOf(answer) : key.split("\u001f")[0] || "…";
  const place = answer ? placeOf(answer.cameFrom) : "";
  const dates = spansOfList(answer ?? undefined);
  const spans = useSpanWords(...dates);
  const inWords = useSpanInWords(...dates);
  const data = useMemo(
    () => campaignPageEyeData(answer, sells, { name, place, names: { left: t("left"), bought: t("bought"), conversions: t(sells ? "conversions" : "events"), allCampaigns: eyeNames.tagged }, thing }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `thing` is new each draw; the answer decides.
    [answer, sells, name, place, eyeNames, t],
  );
  // Where the eye's steps may send the reader.
  const links = useMemo(() => [
    { label: tm("campaigns"), href: hrefFor("campaigns") },
    { label: tm("trackingHealth"), href: hrefFor("tracking-health") },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hrefFor is new each draw; the dates, device and country decide.
  ], [tm, args.period, args.device, args.country]);
  const share = (part: number, whole: number | null) => (whole ? formatPercent(part / whole) : "–");
  const leftBefore = figures?.visits.before && figures.engaged.before !== null ? share(figures.visits.before - figures.engaged.before, figures.visits.before) : null;
  const boxes = sells ? ["visits", "leftShort", "bought", "conversions"] as const : ["visits", "leftShort", "events", "per100"] as const;
  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={backTo}
        icon={<Megaphone className="h-6 w-6 text-brand" />}
        title={name}
        description={t("description")}
        pills={answer && answer.cameFrom !== "notKnown" ? <TagLabel>{place}</TagLabel> : undefined}
      />
      <AnalyticsSees screen="campaign" seen={null} keep={false} currency={currency} data={data} links={links} writes={figures ? figures.visits.now > 0 : undefined} />
      {answer?.live ? (
        <Notice>
          <span className="block font-medium text-foreground">{tt("collectingTitle", { device: tf(`devices.${device}`).toLowerCase() })}</span>
          <span className="block">{tt("collectingBodyCampaigns", { device: tf(`devices.${device}`).toLowerCase(), platformName })}</span>
        </Notice>
      ) : null}
      {answer?.preparing ? <Notice>{tc("daily.collecting")}</Notice> : answer === null || (answer && !figures) ? <Notice>{t("none")}</Notice> : null}
      {answer === undefined ? (
        // Loading: the four boxes, empty, so the page doesn't jump when the figures come.
        <FigureRow columns={4}>{boxes.map((box) => <Figure key={box} label={t(box)} value="–" />)}</FigureRow>
      ) : null}
      {answer && figures ? (
        <>
          <FigureRow columns={4}>
            <Figure
              label={t("visits")}
              value={formatNumber(figures.visits.now)}
              about={answer.allVisits > 0 ? t("visitsAbout", { share: share(figures.visits.now, answer.allVisits) }) : undefined}
              href={hrefFor("campaigns", { q: answer.label })}
              detail={<BeforeLine now={figures.visits.now} before={figures.visits.before} named={spans.beforeNamed} />}
            />
            <Figure
              label={t("leftShort")}
              about={t("leftAbout")}
              value={share(figures.visits.now - figures.engaged.now, figures.visits.now)}
              detail={leftBefore ? <span className="text-secondary">{tc("boxes.was", { figure: leftBefore, before: inWords.before })}</span> : undefined}
            />
            {sells ? (
              <Figure
                label={t("bought")}
                about={t("boughtAbout")}
                value={formatNumber(figures.bought.now)}
                href={hrefFor("events/event", { key: "purchase", from })}
                detail={<BeforeLine now={figures.bought.now} before={figures.bought.before} named={spans.beforeNamed} />}
              />
            ) : null}
            <Figure
              label={t(sells ? "conversions" : "events")}
              about={t(sells ? "conversionsAbout" : "eventsAbout")}
              value={formatNumber(figures.conversions.now)}
              href={hrefFor("conversions")}
              detail={<BeforeLine now={figures.conversions.now} before={figures.conversions.before} named={spans.beforeNamed} />}
            />
            {sells ? null : (
              <Figure
                label={t("per100")}
                about={t("per100About")}
                value={figures.visits.now > 0 ? ((100 * figures.conversions.now) / figures.visits.now).toFixed(1) : "–"}
                detail={figures.visits.before && figures.conversions.before !== null ? <span className="text-secondary">{tc("boxes.was", { figure: ((100 * figures.conversions.before) / figures.visits.before).toFixed(1), before: inWords.before })}</span> : undefined}
              />
            )}
          </FigureRow>
          <CampaignDaysCard campaign={key} sells={sells} dates={dates} />
          <CampaignDidCard did={answer.did} visits={figures.visits} dates={dates} sells={sells} />
        </>
      ) : null}
    </div>
  );
}
