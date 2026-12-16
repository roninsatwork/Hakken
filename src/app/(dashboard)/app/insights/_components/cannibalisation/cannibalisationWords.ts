"use client";

import { useTranslations } from "next-intl";
import { useSpanName } from "@/src/hooks/useSpanName";
import { unitOf, type CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { formatDayInWords } from "../../../sites/_components/siteFormat";
import { useSpanWords } from "../pages/PagesWords";

type Named = { a: { path: string }; b: { path: string } };

/** A pair's name for sorting: its first page's address, then its second's. */
export const pairName = (pair: Named) => `${pair.a.path} ${pair.b.path}`;

/** A pair's name on screen, as the wireframe says it: "/web-design-london/ and /custom-web-design-agency/". */
export function usePairName(): (pair: Named) => string {
  const t = useTranslations("insights.cannibalisation");
  return (pair) => t("pairName", { a: pair.a.path, b: pair.b.path });
}

/** An average position to one place, or a dash where none was held. */
export const positionWords = (position: number | null | undefined) => (position === null || position === undefined ? "–" : position.toFixed(1));

/**
 * The dates inside a sentence, each with the small word it takes, so no choice on the Dates menu reads wrong: "in
 * November 2026", "on 14 December", "between 15 September and 14 December" (Anthony, 16 December 2026: "we need always
 * to write text to our standard"). "In 15 September to 14 December" was the slip this replaced.
 */
export function useWhenWords(): (span: { from: string; to: string } | null) => string {
  const t = useTranslations("insights.cannibalisation.when");
  const spanWords = useSpanWords();
  const nameOf = useSpanName();
  return (span) => {
    if (!span) return t("these");
    if (nameOf(span)) return t("in", { month: spanWords(span, true) });
    if (span.from === span.to) return t("on", { day: spanWords(span) });
    return t("between", { from: spanWords({ from: span.from, to: span.from }), to: spanWords({ from: span.to, to: span.to }) });
  };
}

/**
 * The line for dates Google has sent none of yet, This week on a Monday, in Search Console's own words: its screens show
 * the same one (`PeriodDays` in its layout), so the two sections can't disagree.
 */
export function useWaitingWords(): (period: CalendarPeriod, newest: string | null) => string {
  const t = useTranslations("common.periods");
  const source = useTranslations("sidebar")("searchConsole");
  return (period, newest) => t("noDaysYet", { source, unit: unitOf(period), day: newest ? formatDayInWords(newest) : "–" });
}
