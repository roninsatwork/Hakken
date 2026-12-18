"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { searchConsoleDates, type NowBefore, type SeoReportBody } from "@/convex/utils/seoReportShape";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { formatDay, formatMonthInWords, formatNumber, formatShortDay } from "../../../sites/_components/siteFormat";

/**
 * What every part of an SEO Report reads: the report as it was saved, its website, and its dates in words. A report
 * draws only what it saved, so an old report never changes (insights-seo-report-plan-2026-12-07.md, R5).
 */
export type ReportView = {
  reportId: Id<"reports">;
  siteId: Id<"companyWebsites">;
  host: string;
  runDay: string;
  body: SeoReportBody;
  spans: ReportSpans;
};

/** The report's dates in words: its 30 days and the 30 before, and Search Console's own, which end on Google's newest day. */
export type ReportSpans = { span: string; before: string; scSpan: string; scBefore: string };

const ReportContext = createContext<ReportView | null>(null);

export function ReportProvider({ value, children }: { value: ReportView; children: ReactNode }) {
  return <ReportContext.Provider value={value}>{children}</ReportContext.Provider>;
}

export function useReport(): ReportView {
  const report = useContext(ReportContext);
  if (!report) throw new Error("A report part is drawn inside its report.");
  return report;
}

/** "4 Nov to 3 Dec 2026" and "5 Oct to 3 Nov", as the board writes them, for the report's and Search Console's days. */
export function useReportSpans(body: SeoReportBody | null | undefined): ReportSpans | null {
  const t = useTranslations("insights.reports");
  if (!body) return null;
  const words = (from: string, to: string, year: boolean) => t("span", { from: formatShortDay(from), to: year ? formatDay(to) : formatShortDay(to) });
  const { from, to, beforeFrom, beforeTo } = body.dates;
  // Search Console runs two or three days behind, so its parts end on its newest day (`SEARCH_CONSOLE_ENDS_ON_NEWEST`).
  const sc = searchConsoleDates(body.dates);
  return {
    span: words(from, to, true),
    before: words(beforeFrom, beforeTo, false),
    scSpan: words(sc.from, sc.to, true),
    scBefore: words(sc.beforeFrom, sc.beforeTo, false),
  };
}

/** A day's month in words: "October", for "the October check". */
export const monthOf = (day: string) => formatMonthInWords(day.slice(0, 7));

/** When Ask Hakken wrote the report, in London: "4th December 2026 at 06:12". */
export function useWrittenWhen() {
  const t = useTranslations("insights.reports");
  const locale = useLocale();
  return (time: number) => {
    const at = new Date(time);
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(at);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((one) => one.type === type)?.value ?? "";
    const month = new Intl.DateTimeFormat(locale, { timeZone: "Europe/London", month: "long" }).format(at);
    // The year as words, so it reads "2026", never "2,026".
    return t("when", { day: Number(part("day")), month, year: part("year"), time: `${part("hour")}:${part("minute")}` });
  };
}

/**
 * A figure's change line against the 30 days before: "▲ 120 more", with "Compared with 5 Oct to 3 Nov." in the box's (i). `points` for a share, as
 * Clarity's "How far down people read" says it; `fewerIsBetter` colours a drop as good, as Clarity's broken visits.
 */
export function ThanBefore({ figure, before, none, format = formatNumber, points = false, fewerIsBetter = false }: {
  figure: NowBefore | { now: number | null; before: number | null } | null;
  before: string;
  /** What to say when there's no earlier figure, where naming `before` would name a check or audit that never ran. */
  none?: string;
  format?: (value: number) => string;
  points?: boolean;
  fewerIsBetter?: boolean;
}) {
  const t = useTranslations("insights.reports.change");
  const tc = useTranslations("ui.change");
  if (!figure || figure.now === null) return null;
  // Under the number, only the move; what it's set against goes in the box's (i) (docs/design-system/components/Figure).
  if (figure.before === null) return <ChangeLine by={null} against={none ?? t("noBefore", { before })} />;
  const by = Math.round((figure.now - figure.before) * 10) / 10;
  const against = tc("against", { before });
  if (by === 0) return <ChangeLine by={0} against={against}>{tc("noChange")}</ChangeLine>;
  const change = format(Math.abs(by));
  // `count` picks "1 point" or "2 points": the report had said "1 points" (8 December 2026).
  const words = points ? tc(by > 0 ? "higher" : "lower", { change, count: Math.abs(by) }) : tc(by > 0 ? "more" : "fewer", { change });
  return <ChangeLine by={fewerIsBetter ? -by : by} against={against}>{words}</ChangeLine>;
}

/** What a part says when its source wasn't connected when the report was written, in the source's own words. */
export function useNotConnectedWords() {
  const analytics = useTranslations("googleAnalytics.status");
  const searchConsole = useTranslations("searchConsole.status");
  const clarity = useTranslations("clarity.overview");
  const sites = useTranslations("sites.setup.questions");
  return {
    analytics: analytics("NOT_CONNECTED"),
    searchConsole: searchConsole("NOT_CONNECTED"),
    clarity: clarity("notConnectedTitle"),
    aiSearches: sites("title"),
  };
}

/** A part whose source wasn't connected: its words, in place of its figures and chart. */
export function NotConnected({ words }: { words: string }) {
  return (
    <p data-part="not-connected">
      <StatusLabel tone="neutral" size="md">{words}</StatusLabel>
    </p>
  );
}
