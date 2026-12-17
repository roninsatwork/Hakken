"use client";

import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { CHART_SERIES_ORANGE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import { DaysChart } from "@/src/ui/components/screens/DaysChart";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

type ScrollDay = { day: string; page: number | null; website: number | null };

/**
 * How far down people scrolled a page each day, beside the whole website: Clarity's page screen's own chart
 * (clarity-picks-build-plan-2026-11-23.md, Way 1), shared since 15 December 2026 so Insights → Pages → a page shows
 * the same chart from the same read (Anthony: "can we add page depth to the microsoft cliaty secotn too", "as in how
 * far the scroll down").
 */
export function ClarityScrollDaysChart({ byDay, host, when }: { byDay: readonly ScrollDay[]; host: string; when: string }) {
  const t = useTranslations("clarity.page");
  const tc = useTranslations("clarity.common");
  return (
    <DaysChart
      title={tc("readEachDay")}
      hint={t("chart.hintBeside", { when })}
      exportName={`${host || "site"}-clarity-page-read`}
      csvDay={tc("day")}
      host={host}
      step="day"
      waiting={null}
      controls={[]}
      lines={[
        { key: "page", name: t("beside.thisPage"), colour: CHART_SERIES_ORANGE, gaps: true, points: byDay.filter((day) => day.page !== null).map((day) => ({ day: day.day, value: day.page ?? 0 })) },
        { key: "website", name: tc("wholeWebsite"), colour: CHART_SERIES_SLATE, dashed: true, gaps: true, points: byDay.filter((day) => day.website !== null).map((day) => ({ day: day.day, value: day.website ?? 0 })) },
      ]}
      figure={tc("read")}
      format={(value) => `${Math.round(value)}%`}
      anything={() => byDay.some((day) => day.page !== null)}
      empty={t("chart.empty")}
      height={280}
    />
  );
}

/** The same chart for a page named as Clarity names it, read as Clarity's page screen reads it (`clarityPage`). */
export function ClarityScrollDaysCard({ siteId, period, page, host, when }: { siteId: string; period: CalendarPeriod; page: string; host: string; when: string }) {
  const data = useQuery(api.clarityScreens.clarityPage, { siteId: siteId as Id<"companyWebsites">, period, page });
  if (data === undefined) return <LoadingBlock className="h-40" />;
  return <ClarityScrollDaysChart byDay={data.byDay} host={host} when={when} />;
}
