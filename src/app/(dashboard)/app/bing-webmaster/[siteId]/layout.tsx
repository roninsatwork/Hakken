"use client";

import { SeesStandIn } from "@/src/ui/components/screens/SeesStandIn";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarClock, Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import Header from "@/src/ui/components/layout/Header";
import { DetailHeader, PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TitleSwitch } from "@/src/ui/components/screens/TitleSwitch";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { WebsiteNotFound, useWebsiteWasOpen } from "../../_components/WebsiteNotFound";
import { formatDateTime } from "@/src/lib/dates";
import { useEffect } from "react";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { BingPeriodArg } from "@/convex/bingWebmasterSchema";
import { openingPeriod, periodSpan, ukDay, unitOf } from "@/convex/utils/calendarPeriods";
import { formatDay } from "../../sites/_components/siteFormat";
import { SiteMark } from "../../sites/_components/SiteMark";
import { BingMenu } from "../_components/BingMenu";
import { BingConnectionBanner } from "../_components/BingNotices";
import { DatesMenu, type DateChoice } from "@/src/ui/components/screens/DatesMenu";
import { OpeningPeriodContext } from "../../sites/_components/useCalendarPeriod";
import { useSetSiteParams } from "../../sites/_components/useSiteParam";
import { STEPS, STEP_KEY, bingQuery, pageForPath, useBingDates, useStep, useBingSiteId, useBingStatus, type BingPageId } from "../_components/useBing";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * One website in the Bing Webmaster section (docs/plans/active/bing-webmaster-plan.md
 * §5, as drawn on 12 Oct): its header with the way back, the switch between
 * the company's own websites, the dates and step every page reads, the menu,
 * and the page. Read through the caller's own hold: another company's website
 * answers exactly as a missing one does.
 */
export default function BingSiteLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("bingWebmaster.site");
  const ts = useTranslations("bingWebmaster.status");
  const tf = useTranslations("bingWebmaster.filters");
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useBingSiteId();
  const status = useBingStatus();
  const wasOpen = useWebsiteWasOpen(siteId, Boolean(status));
  const setParams = useSetSiteParams();
  // This month once Bing has sent a day of it, else Last month (Anthony, 17 December 2026; `openingPeriod`).
  const opening = openingPeriod(status?.connection?.newestDay, status?.connection?.oldestDay, ukDay());
  const { period, choice, setChoice } = useBingDates(opening);
  const [step, setStep] = useStep(period);
  // A new period draws in its own step (rule 8): a step chosen for the last one is dropped.
  const chooseDates = (next: DateChoice) => {
    setChoice(next);
    setParams({ [STEP_KEY]: null });
  };
  // Custom dates' lists are built from the weeks held when first asked for (bingWebmasterCollect.ts, prepareBingCustom): once a day.
  const prepare = useAction(api.bingWebmasterCollect.prepareBingCustom);
  const custom = choice.period === "custom" ? choice : null;
  useEffect(() => {
    if (custom) prepare({ siteId, from: custom.from, to: custom.to }).catch(() => undefined);
  }, [prepare, siteId, custom?.from, custom?.to]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === undefined) {
    return (
      <>
        <Header />
        <LoadingBlock className="h-24" />
      </>
    );
  }
  if (status === null) {
    return (
      <>
        <Header />
        <WebsiteNotFound siteId={siteId} wasOpen={wasOpen} icon={Globe} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </>
    );
  }
  if (!status.owned) {
    return (
      <>
        <Header />
        <HakkenEmptyState icon={Globe} title={t("notOwnedTitle")} description={t("notOwnedDescription")} />
      </>
    );
  }

  const connection = status.connection;
  const state = !connection || connection.status === "CONNECTING" ? "NOT_CONNECTED" : connection.status;
  const firstComing = state === "CONNECTED" && !connection?.newestDay;

  return (
    <OpeningPeriodContext.Provider value={opening}>
      <Header />
      <div className="flex flex-col gap-9 pb-8">
        {/* The standard website header (2026-10-30): the name is the switch, on its own row; "Updated …" and the filters under it. */}
        <DetailHeader
          layout="compact"
          back={{ label: t("back"), href: `/app/bing-webmaster${bingQuery(params)}` }}
          icon={<SiteMark host={status.host} iconUrl={status.iconUrl} owned />}
          title={
            status.ownSites.length > 1 ? (
              <TitleSwitch
                label={status.host}
                aria-label={t("switch")}
                value={siteId}
                onChange={(next) => router.push(`/app/bing-webmaster/${next}${bingQuery(params)}`)}
              >
                {status.ownSites.map((site) => <option key={site.siteId} value={site.siteId}>{site.host}</option>)}
              </TitleSwitch>
            ) : status.host
          }
          pills={
            state === "CONNECTED" && connection?.lastCollectedAt && !firstComing ? (
              <StatusLabel tone="success">{t("updated", { when: formatDateTime(connection.lastCollectedAt) })}</StatusLabel>
            ) : firstComing ? (
              <StatusLabel tone="neutral">{t("collectingFirst")}</StatusLabel>
            ) : (
              <StatusLabel tone={state === "NEEDS_RECONNECT" ? "warning" : state === "CONNECTED" ? "success" : "neutral"}>{ts(state)}</StatusLabel>
            )
          }
          action={
            <div className="flex flex-wrap items-end gap-3">
              <DatesMenu value={choice} newest={connection?.newestDay ?? null} onChange={chooseDates} />
              <Select aria-label={tf("step")} value={step} onChange={(next) => setStep(next as typeof step)} className="w-[140px]">
                {STEPS.map((entry) => <option key={entry} value={entry}>{tf(`steps.${entry}`)}</option>)}
              </Select>
            </div>
          }
        />

        <BingConnectionBanner status={status} siteId={siteId} />
        {connection?.clearing ? <Notice>{t("clearing")}</Notice> : null}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:self-start">
            <BingMenu siteId={siteId} />
          </aside>
          <section className="flex min-w-0 flex-col gap-3">
            <SeesStandIn section="bing" siteId={siteId} off={state === "NOT_CONNECTED"} />
            <PeriodDays siteId={siteId} period={period} newestDay={connection?.newestDay ?? null} newestWeek={connection?.newestWeek ?? null}>{children}</PeriodDays>
          </section>
        </div>
      </div>
    </OpeningPeriodContext.Provider>
  );
}

/** The pages whose lists come a Bing week at a time: their days are Bing's newest week's, not its newest day's (rule 2). */
const WEEKLY: ReadonlySet<BingPageId> = new Set(["keywords", "pages", "versus"]);

/**
 * A page reading the date menu, or — while Bing has sent none of a period still going, This week on a Monday — its
 * title and one plain line in place of an empty page (calendar-periods-plan.md, rule 9). Keywords and pages come a
 * Bing week at a time, so they wait for a week ending inside the period; the rest for a day.
 */
function PeriodDays({ siteId, period, newestDay, newestWeek, children }: { siteId: string; period: BingPeriodArg; newestDay: string | null; newestWeek: string | null; children: React.ReactNode }) {
  const tm = useTranslations("bingWebmaster.menu");
  const tp = useTranslations("common.periods");
  const source = useTranslations("sidebar")("bingWebmaster");
  const page = pageForPath(usePathname(), siteId);
  const newest = WEEKLY.has(page) ? newestWeek : newestDay;
  // Custom dates always have their days; a period Bing has sent none of yet says so (rule 9).
  if (page === "connection" || !newest || typeof period !== "string" || periodSpan(period, ukDay(), newest)) return <>{children}</>;
  return (
    <>
      <PageHeader icon={<CalendarClock className="h-5 w-5 text-brand" />} title={tm(page)} />
      <Notice>{tp("noDaysYet", { source, unit: unitOf(period), day: formatDay(newest) })}</Notice>
    </>
  );
}
