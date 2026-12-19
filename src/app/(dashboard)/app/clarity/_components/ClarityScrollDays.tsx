"use client";

import { updatesFrom, type UpdateLine } from "@/src/ui/components/charts/ChartUpdates";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { CHART_SERIES_ORANGE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import { DaysChart, type DaysLine } from "@/src/ui/components/screens/DaysChart";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/** How far down people read, during a Google update and before it: each visit counted once, as the chart weighs them. */
export const readLine = (line: string, noun: string): UpdateLine => ({
  key: line, noun, moves: "rate", count: (parts) => parts[`${line}:read`] ?? 0, per: (parts) => parts[`${line}:visits`] ?? 0, say: (value) => `${Math.round(value)}%`,
});

export type ScrollDay = { day: string; page: number | null; website: number | null; visits: number; websiteVisits: number };

/** Past half a year of days, a bar a week is too thin to point at: the bars go month by month, as Last 12 months' charts do. */
const WEEKS_UP_TO_DAYS = 186;

/** A bar a week, or a bar a month once the dates Clarity holds run past half a year. */
export const scrollStep = (byDay: readonly ScrollDay[]): "week" | "month" => (byDay.length > WEEKS_UP_TO_DAYS ? "month" : "week");

/**
 * The chart's two series: how far down the page and the whole website were read, each step weighted by its own visits,
 * so a week reads as all its visits together rather than an average of its days. Plain code, so its tests share the sum.
 */
export function scrollLines(byDay: readonly ScrollDay[], pageName: string, websiteName: string): DaysLine[] {
  const read = byDay.filter((day) => day.page !== null && day.visits > 0);
  const websiteRead = byDay.filter((day) => day.website !== null && day.websiteVisits > 0);
  return [
    {
      key: "page", name: pageName, colour: CHART_SERIES_ORANGE, gaps: true, perScale: 1,
      points: read.map((day) => ({ day: day.day, value: (day.page ?? 0) * day.visits })),
      per: read.map((day) => ({ day: day.day, value: day.visits })),
    },
    {
      key: "website", name: websiteName, colour: CHART_SERIES_SLATE, gaps: true, perScale: 1,
      points: websiteRead.map((day) => ({ day: day.day, value: (day.website ?? 0) * day.websiteVisits })),
      per: websiteRead.map((day) => ({ day: day.day, value: day.websiteVisits })),
    },
  ];
}

/**
 * How far down people scrolled a page, week by week, beside the whole website: Clarity's page screen's own chart
 * (clarity-picks-build-plan-2026-11-23.md, Way 1), shared since 15 December 2026 so Insights → Pages → a page shows
 * the same chart from the same read (Anthony: "can we add page depth to the microsoft cliaty secotn too", "as in how
 * far the scroll down").
 *
 * Upright bars a week since 18 December 2026, in place of a line a day (Anthony: "Empty lines are a bad thing", then
 * "WAY 3"). A page with a few visits a day had a line full of gaps, and a day with one visit swung from 4% to 100%.
 * Each week is its days weighted by their visits, the page's by its own and the website's by the website's, so a busy
 * day counts for more. The hover says each one's visits.
 */
export function ClarityScrollDaysChart({ byDay, host, when, about }: {
  byDay: readonly ScrollDay[];
  host: string;
  when: string;
  /** The page it's about, for its Google updates, on the device chosen. */
  about: { siteId: Id<"companyWebsites">; page: string; device?: string };
}) {
  const t = useTranslations("clarity.page");
  const tc = useTranslations("clarity.common");
  const step = scrollStep(byDay);
  const read = byDay.filter((day) => day.page !== null && day.visits > 0);
  return (
    <DaysChart
      title={step === "month" ? tc("readEachMonth") : tc("readEachWeek")}
      hint={t("chart.hintBeside", { when })}
      exportName={`${host || "site"}-clarity-page-read`}
      updates={{
        source: updatesFrom(api.clarityUpdateChanges.clarityUpdates, { siteId: about.siteId, pages: [about.page], ...(about.device ? { device: about.device } : {}) }),
        lines: [readLine("0", t("beside.thisPage")), readLine("website", tc("wholeWebsite"))],
      }}
      csvDay={tc("day")}
      host={host}
      step={step}
      waiting={null}
      controls={[]}
      lines={scrollLines(byDay, t("beside.thisPage"), tc("wholeWebsite"))}
      figure={tc("read")}
      perColumn={tc("visits")}
      format={(value) => `${Math.round(value)}%`}
      anything={() => read.length > 0}
      empty={t("chart.empty")}
      height={280}
      upright
    />
  );
}

/** The same chart for a page named as Clarity names it, read as Clarity's page screen reads it (`clarityPage`). */
export function ClarityScrollDaysCard({ siteId, period, page, host, when }: { siteId: string; period: CalendarPeriod; page: string; host: string; when: string }) {
  const data = useQuery(api.clarityScreens.clarityPage, { siteId: siteId as Id<"companyWebsites">, period, page });
  if (data === undefined) return <LoadingBlock className="h-40" />;
  return <ClarityScrollDaysChart byDay={data.byDay} host={host} when={when} about={{ siteId: siteId as Id<"companyWebsites">, page }} />;
}
