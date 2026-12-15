"use client";

import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { periodSpan, sameDatesYearBefore, spanBefore, ukDay, type CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { useSpanName } from "@/src/hooks/useSpanName";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useSiteParam } from "../../../sites/_components/useSiteParam";

/**
 * The words and choices both Insights → Pages screens share (insights-pages-plan-2026-12-15.md): what the chart and a
 * page's boxes compare with, the dates each is named by, and the website's name.
 */

/**
 * What the chart and a page's figure boxes compare with: nothing, the period before or the same dates last year
 * (Anthony, 15 December 2026: "if a chart has a comparison it needs the same period last year"). Last year is kept for
 * the pages tracked in Search Console (`sameDatesYearBefore` says which dates).
 */
export type Against = "nothing" | "before" | "year";
const AGAINST: readonly Against[] = ["nothing", "before", "year"];

/**
 * Compare with, kept in the address as every section keeps it (`compare`, one of the keys a link carries), so the list
 * and a page's own page compare with the same dates.
 */
export function useAgainst(): [Against, (next: Against) => void] {
  return useSiteParam<Against>("compare", "nothing", AGAINST);
}

/** The website's name, from the list Insights' screens already read. Empty while it loads. */
export function useInsightsHost(siteId: string): string {
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  return websites?.find((website) => website.siteId === siteId)?.host ?? "";
}

type Span = { from: string; to: string };

/** The dates of the period chosen, the period before and the same dates last year, by calendar. */
export function comparedSpans(period: CalendarPeriod, span: Span | null): { now: Span; before: Span; year: Span } {
  const today = ukDay();
  const now = periodSpan(period, today, span?.to ?? today) ?? { from: span?.from ?? today, to: span?.to ?? today, whole: false };
  const shown = span ?? now;
  const before = spanBefore(period, now);
  const year = sameDatesYearBefore(period, now);
  return {
    now: shown,
    before: { from: before.from, to: before.to },
    year: { from: year.from, to: year.to },
  };
}

/**
 * A span as the app names it: a whole month by its name, with its year when it isn't this year's ("November 2025");
 * otherwise its days ("9 to 15 November", "3 to 30 November 2025"). `year` names a whole month with its year whatever
 * the year, as the approved drawing names the dates chosen ("Clicks, November 2026"; "In November 2026").
 */
export function useSpanWords(): (span: Span, year?: boolean) => string {
  const t = useTranslations("insights.pages");
  const nameOf = useSpanName();
  const locale = useLocale();
  return (span, year = false) => {
    const tag = locale.startsWith("en") ? "en-GB" : locale;
    const named = nameOf(span);
    if (named && year) return new Date(`${span.from}T12:00:00Z`).toLocaleDateString(tag, { month: "long", year: "numeric", timeZone: "UTC" });
    if (named) return named;
    const thisYear = ukDay().slice(0, 4);
    const sameYear = span.from.slice(0, 4) === span.to.slice(0, 4);
    const day = (iso: string, month: boolean, year: boolean) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(tag, {
      day: "numeric", ...(month ? { month: "long" as const } : {}), ...(year ? { year: "numeric" as const } : {}), timeZone: "UTC",
    });
    const toYear = !sameYear || span.to.slice(0, 4) !== thisYear;
    if (span.from === span.to) return day(span.to, true, toYear);
    return t("dates", { from: day(span.from, !sameYear || span.from.slice(0, 7) !== span.to.slice(0, 7), !sameYear), to: day(span.to, true, toYear) });
  };
}

/** The names of the dates chosen, the period before and the same dates last year, for the chart's lines and the boxes. */
export function useComparedNames(period: CalendarPeriod, span: Span | null): Record<"now" | Exclude<Against, "nothing">, string> {
  const words = useSpanWords();
  const spans = comparedSpans(period, span);
  return { now: words(spans.now, true), before: words(spans.before), year: words(spans.year, true) };
}

/** A day with its year, as the drawing says when a page was checked with Google: "14 December 2026". */
export function useDayWithYear(): (day: string) => string {
  const locale = useLocale();
  const tag = locale.startsWith("en") ? "en-GB" : locale;
  return (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * A figure box's line when the page compares (Anthony, 15 December 2026): the move on the dates compared with, as
 * Google Analytics' boxes say it (up 8% on November 2025), in points for a share. "Nothing to compare with yet" where
 * nothing is kept for those dates.
 */
export function AgainstLine({ now, then, named, points = false, everyCountry = false }: {
  now: number | null;
  then: number | null;
  named: string;
  points?: boolean;
  /**
   * The move is every country's, where the box shows the home country's: Search Console's clicks last year are kept
   * only for every country (Anthony, 15 December 2026), so the line says so rather than set two counts side by side.
   */
  everyCountry?: boolean;
}) {
  const tf = useTranslations("googleAnalytics.figures");
  const t = useTranslations("insights.pages.page");
  if (now === null || then === null || (!points && then === 0 && now !== 0)) return <span className="text-[12px] text-muted">{tf("nothingBefore")}</span>;
  const by = points ? Math.round(now - then) : then === 0 ? 0 : Math.round(((now - then) / then) * 100);
  const change = `${formatNumber(Math.abs(by))}%`;
  if (everyCountry) return <ChangeLine by={by}>{t(by === 0 ? "everyCountrySame" : by > 0 ? "everyCountryUp" : "everyCountryDown", { change, then: named })}</ChangeLine>;
  if (by === 0) return <ChangeLine by={0}>{tf("onBeforeSame", { before: named })}</ChangeLine>;
  if (points) return <ChangeLine by={by}>{t(by > 0 ? "pointsUp" : "pointsDown", { count: Math.abs(by), then: named })}</ChangeLine>;
  return <ChangeLine by={by}>{tf(by > 0 ? "onBeforeUp" : "onBeforeDown", { change, before: named })}</ChangeLine>;
}

/** A share of visits, to one place: "46.3%". */
export const share = (value: number | null | undefined) => (value === null || value === undefined ? "–" : `${value.toFixed(1)}%`);
/** How far down a page was scrolled, on average, as the list and the boxes show it: "46%". */
export const scrolledWords = (value: number | null | undefined) => (value === null || value === undefined ? "–" : `${Math.round(value)}%`);
