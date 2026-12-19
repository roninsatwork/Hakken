"use client";

import { useQuery } from "convex/react";
import { usePathname } from "next/navigation";
import type { FunctionReturnType } from "convex/server";
import { HandCoins } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { eventEyeData } from "@/convex/utils/sees/eyeData/googleAnalyticsConversions";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { formatNumber } from "../../sites/_components/siteFormat";
import { AnalyticsSees } from "./AnalyticsSees";
import { BeforeLine } from "./AnalyticsFigures";
import { ConversionsByHourCard, ConversionsByKindCard, ConversionsOverTimeCard } from "./ConversionsCards";
import { conversionAsk } from "./seesAskFacts";
import { formatPercent, shareMoved } from "./analyticsFormat";
import { useEventName } from "./useEventName";
import { periodWord, useAnalyticsArgs, useAnalyticsHref, usePeriod, useStep, type AnalyticsStatus } from "./useAnalytics";
import { Notice } from "@/src/ui/components/screens/Notice";
import { useEventNoteFor } from "./useEventNote";

type EventAnswer = NonNullable<FunctionReturnType<typeof api.googleAnalyticsEventReads.analyticsEvent>>;

/**
 * A conversion's own screen, opened from a row of What counts as a conversion
 * (the canvas "Conversions page, three ways", board "Conversion", approved
 * 2026-10-30; conversions-and-agents-build-plan-2026-10-30.md, phase 3): the
 * way back and the conversion's name, with Google's own name under it; three
 * figures against the month before — how many, as the Conversions page counts
 * them; every time it happened, or the visits that did it where every time
 * counts; its rate in every hundred visits, never its money
 * (Anthony, 2026-11-03: "Take money off"); its times day by day; a line per channel; and when people
 * convert, by hour and day of the week. An event that does not count keeps
 * the event screen (`EventBody`).
 */
export function ConversionScreen({ status, event, answer }: { status: AnalyticsStatus; event: string; answer: EventAnswer }) {
  const t = useTranslations("googleAnalytics.eventScreen");
  const tChange = useTranslations("ui.change");
  const tc = useTranslations("googleAnalytics.conversions");
  const tf = useTranslations("googleAnalytics.filters");
  const args = useAnalyticsArgs();
  const [period] = usePeriod();
  const [step] = useStep();
  const hrefFor = useAnalyticsHref(args.siteId);
  const nameOf = useEventName();
  // The conversions' own read: whether the website sells, and its dates.
  const conversions = useQuery(api.googleAnalyticsReads.analyticsConversions, args);
  const currency = status.connection?.currency ?? null;
  const note = useEventNoteFor(status, event);
  const name = nameOf(event);
  // A shop's purchase reads as its sales do on the board ("Purchases", "Visits that bought"); every other conversion by its name.
  const isPurchase = event === "purchase" && (conversions?.shop?.purchases ?? 0) > 0;
  const label = isPurchase ? tc("purchases") : name;
  const figures = answer.figures;
  const periodName = tf(`periods.${periodWord(period)}`);
  const before = tf(`before.${periodWord(period)}`);
  // Counted as the Conversions page counts it (18 December 2026): once a visit, or every time it happens where Google
  // Analytics is set so. A shop's purchases are its orders, as they are there.
  const everyTime = isPurchase || figures.everyTime;
  const done = isPurchase ? figures.times : figures.conversions ?? 0;
  const doneBefore = isPurchase ? figures.timesBefore : figures.conversionsBefore;
  // The share of visits that did it. A conversion counted every time can happen more often than there are visits: adding
  // to a basket was "43.9%" of a shop's visits where 12.4% of them did it (18 December 2026).
  const did = isPurchase ? done : figures.visits;
  const didBefore = isPurchase ? doneBefore : figures.visitsBefore;
  const rate = figures.siteVisits > 0 ? did / figures.siteVisits : null;
  const rateBefore = figures.siteVisitsBefore && didBefore !== null ? didBefore / figures.siteVisitsBefore : null;
  const rateChange = shareMoved(rate, rateBefore);
  // What the eye hands the Insights team (sees-conversion-specialist-plan-2026-10-30.md): this conversion's figures and links.
  const path = usePathname() ?? "";
  const tw = useTranslations("googleAnalytics.seesAsk");
  const tm = useTranslations("googleAnalytics.menu");
  const ask = conversionAsk(
    { siteId: args.siteId, path, period: args.period, from: conversions?.from ?? null, to: conversions?.to ?? null, country: args.country ?? "", device: args.device, periodName: periodName.toLowerCase(), beforeName: before },
    (key, values) => tw(key, values),
    { funnel: tm("landingPages"), trackingHealth: tm("trackingHealth"), channels: tm("channels"), conversions: tm("conversions") },
    {
      eventName: event, name, times: figures.times, timesBefore: figures.timesBefore, visits: figures.visits, visitsBefore: figures.visitsBefore,
      siteVisits: figures.siteVisits, siteVisitsBefore: figures.siteVisitsBefore, rate, rateBefore,
      everyTime, sells: (conversions?.shop?.purchases ?? 0) > 0, hrefFor,
    },
  );

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={{ label: t("back"), href: hrefFor("conversions") }}
        icon={<HandCoins className="h-5 w-5 text-brand" />}
        title={name}
        description={t("countedDescription", { google: event })}
      />
      <AnalyticsSees screen="event" seen={answer.seen} currency={currency} ask={ask} data={eventEyeData(answer)} />
      {/* What's worth knowing about the event, from Connection's table (Seven tables made lean, 17 December 2026). */}
      {note ? <Notice>{note}</Notice> : null}

      <FigureRow columns={3}>
        {/* The Conversions page's own figure under the same name: this one said 45 where that said 39. */}
        <Figure label={label} nameFromData about={everyTime ? undefined : tc("columns.onceAVisit")} value={formatNumber(done)} detail={<BeforeLine now={done} before={doneBefore} />} />
        {everyTime
          ? <Figure label={t(isPurchase ? "boughtShort" : "didIt")} about={isPurchase ? t("bought") : undefined} value={formatNumber(figures.visits)} detail={<BeforeLine now={figures.visits} before={figures.visitsBefore} />} />
          : <Figure label={t("times")} about={t("timesAbout")} value={formatNumber(figures.times)} detail={<BeforeLine now={figures.times} before={figures.timesBefore} />} />}
        <Figure
          label={t("rate")}
          value={formatPercent(rate)}
          detail={
            rateBefore !== null && rateChange !== null ? (
              <ChangeLine by={rateChange} against={tChange("against", { before: before })}>
                  {rateChange === 0 ? tChange("noChange") : tChange(rateChange > 0 ? "upFrom" : "downFrom", { figure: formatPercent(rateBefore) })}
                </ChangeLine>
            ) : (
              <span className="text-[12px] text-secondary">{t("ofSiteVisits", { visits: formatNumber(figures.siteVisits) })}</span>
            )
          }
        />
      </FigureRow>

      {/* As drawn (board "Conversion"): the share of each day's visits that did it, with Show and Compare; then a line per channel. */}
      <ConversionsOverTimeCard opening={{ event, show: "rate", pinned: true, title: t(`dayByDay.${step}`, { event: label }), bought: isPurchase }} />
      <ConversionsByKindCard event={event} name={label} />
      <ConversionsByHourCard event={event} />
    </div>
  );
}
