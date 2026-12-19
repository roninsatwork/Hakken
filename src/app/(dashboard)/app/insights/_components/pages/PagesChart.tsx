"use client";

import { pagesUpdates } from "./pagesUpdates";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { PagesSections } from "@/convex/insightsPagesRead";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";
import { CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { DaysChart, type DaysLine, type DaysPoint } from "@/src/ui/components/screens/DaysChart";
import { formatDayInWords } from "../../../sites/_components/siteFormat";
import type { Against } from "./PagesWords";
import { Updating } from "./Updating";
import { useActionRead } from "@/src/hooks/useActionRead";

/**
 * What the chart can draw (insights-pages-plan-2026-12-15.md): Search Console's clicks and impressions, and Google
 * Analytics' visits and conversions while it's on, as its own page screen keeps them. No Volatility (Anthony, 15 December 2026: "leave out volatility for a
 * single page").
 */
const MEASURES = [
  { key: "clicks", colour: CHART_SERIES_ORANGE, analytics: false },
  { key: "impressions", colour: CHART_SERIES_VIOLET, analytics: false },
  { key: "visits", colour: CHART_SERIES_BLUE, analytics: true },
  { key: "conversions", colour: CHART_SERIES_TEAL, analytics: true },
] as const;
type MeasureKey = (typeof MEASURES)[number]["key"];
/** The chart opens on clicks and visits, as the drawing does. */
const OPENING_MEASURES: readonly MeasureKey[] = ["clicks", "visits"];

type Point = { day: string; lastDay?: string } & Record<MeasureKey, number | null>;

/** One measure's points, each on the day it's drawn at, leaving out the days nothing is kept for. */
function pointsOf(points: readonly Point[], measure: MeasureKey, days: readonly Point[]): DaysPoint[] {
  return points.flatMap((point, at) => {
    const value = point[measure];
    const drawnAt = days[at];
    if (value === null || !drawnAt) return [];
    return [{ day: drawnAt.day, ...(drawnAt.lastDay ? { lastDay: drawnAt.lastDay } : {}), value }];
  });
}

/**
 * The day-by-day chart both Insights → Pages screens show: the list's for the pages ticked in its table, added
 * together, and a page's for that page (Anthony, 15 December 2026: "Can we not use the same component but for multiple
 * pages"). The same Show and Compare with, the same lines and the same look on both. It steps as the sections' charts
 * do: by the day to Last month, by the week for 3 and 6 months, by the month for 12. The dates compared with are drawn
 * dashed, step under step. Its hint says where a line can't start or can't be drawn, and why.
 */
export function PagesChart({ siteId, period, keys, sections, host, names, against, onAgainst, lead, exportName, noPages, dimWhileLoading = false }: {
  siteId: Id<"companyWebsites">;
  period: CalendarPeriod;
  /** The pages drawn: the ticked ones, or the one page. */
  keys: readonly string[];
  /** Which sections are on; undefined while unknown. */
  sections: PagesSections | undefined;
  host: string;
  /** The dates chosen and the period before, by name. */
  names: Record<"now" | Exclude<Against, "nothing">, string>;
  against: Against;
  /**
   * Left out, the chart has no Compare with and draws the dates chosen alone: a page's own page, whose months set it
   * against last year (Anthony, 16 December 2026: "we should remove the compare figures off these charts").
   */
  onAgainst?: (next: Against) => void;
  /** A sentence before the hint's: what the lines add up. */
  lead?: string;
  exportName: string;
  /** Words in place of the chart while no page is ticked. */
  noPages?: string;
  /** Keep the last lines up, dimmed, while the next load, under the words they were drawn with (tried on one page's page). */
  dimWhileLoading?: boolean;
}) {
  const t = useTranslations("insights.pages.chart");
  const tp = useTranslations("common.periods");
  const tl = useTranslations("insights.pages");
  const locale = useLocale();
  const analytics = sections?.analytics === true;
  // Search Console switched off has no clicks or impressions to draw, so neither is offered or said (the audit, 15 December).
  const search = sections?.searchConsole !== false;
  const offered = MEASURES.filter((measure) => (measure.analytics ? analytics : search));
  const [shown, setShown] = useState<string[]>(() => [...OPENING_MEASURES]);
  const drawn = offered.filter((measure) => shown.includes(measure.key));
  const read = useActionRead(api.insightsPages.pagesDays, sections && keys.length > 0 ? { siteId, period, keys: [...keys], against } : null);
  const fresh = read === "FAILED" ? undefined : read;
  // The last answer, with the choice and dates it was drawn for, kept to show dimmed while the next loads.
  // Adjusted during render, as React recommends, once for each answer.
  const pages = keys.join(" ");
  const [last, setLast] = useState<{ answer: NonNullable<typeof fresh>; against: Against; names: typeof names; pages: string } | null>(null);
  if (dimWhileLoading && fresh && last?.answer !== fresh) setLast({ answer: fresh, against, names, pages });
  const stale = dimWhileLoading && read === undefined && last !== null && last.pages === pages ? last : null;
  const answer = fresh ?? stale?.answer;
  const drawnAgainst = stale ? stale.against : against;
  const drawnNames = stale ? stale.names : names;
  const step = answer?.grain ?? "day";

  const label = (key: MeasureKey) => t(key);
  const now = (answer?.points ?? []) as Point[];
  const then = (answer?.against ?? null) as Point[] | null;
  const lines: DaysLine[] = keys.length === 0 || !answer ? [] : drawn.flatMap((measure) => [
    { key: measure.key, name: t("line", { measure: label(measure.key), dates: drawnNames.now }), colour: measure.colour, gaps: true, points: pointsOf(now, measure.key, now) },
    // The dates compared with, laid under the dates chosen step by step: the first under the first.
    ...(drawnAgainst === "nothing" || !then ? [] : [{
      key: `${measure.key}-${drawnAgainst}`,
      name: t("line", { measure: label(measure.key), dates: drawnNames[drawnAgainst] }),
      colour: measure.colour,
      dashed: true,
      gaps: true,
      points: pointsOf(then, measure.key, now),
    }]),
  ]);
  // British English, as the other screens join a list: no comma before "and".
  const measures = new Intl.ListFormat(locale === "en" ? "en-GB" : locale, { type: "conjunction" })
    .format(drawn.map((measure, at) => (at === 0 ? label(measure.key) : label(measure.key).toLowerCase())));
  const title = drawn.length > 0 ? t("title", { measures, step }) : t("each", { step });
  // Where Search Console's lines start, and why a line a year back isn't drawn: under the chart's own words.
  const yearMissing = drawnAgainst === "year" && answer ? answer.yearMissing : null;
  const hint = [
    lead,
    search ? t("fromSearchConsole") : null,
    analytics ? t("fromAnalytics") : null,
    answer?.searchFrom ? t("searchFrom", { day: formatDayInWords(answer.searchFrom), count: keys.length }) : null,
    yearMissing ? t(yearMissing === "untracked" ? "yearUntracked" : yearMissing === "tooOld" ? "yearTooOld" : "yearNotIn", { dates: drawnNames.year }) : null,
    // Only while visits or conversions are drawn: it speaks of their lines.
    drawnAgainst === "year" && answer?.analyticsCoarse && drawn.some((measure) => measure.analytics) ? t("yearCoarse", { dates: drawnNames.year, step }) : null,
  ].filter(Boolean).join(" ");

  return (
    <Updating busy={stale !== null}>
      <DaysChart
        title={title}
        hint={hint}
        exportName={exportName}
        updates={pagesUpdates({ siteId, period, keys }, drawn.map((measure) => ({ key: measure.key, noun: label(measure.key) })))}
        csvDay={tp("stepColumn", { step })}
        host={host}
        step={step}
        waiting={keys.length === 0 || !sections ? null : read === "FAILED" ? tl("loadFailed") : read === undefined && !stale ? undefined : null}
        controls={[
          { kind: "ticks", key: "show", label: t("show"), everyWord: t("everything"), choices: offered.map((measure) => ({ key: measure.key, label: label(measure.key) })), ticked: shown, onChange: setShown },
          ...(onAgainst ? [{
            kind: "select" as const,
            key: "against",
            label: t("compare"),
            value: against,
            options: [
              { value: "nothing", label: t("noComparison") },
              { value: "before", label: names.before },
              { value: "year", label: names.year },
            ],
            onChange: (next: string) => onAgainst(next as Against),
          }] : []),
        ]}
        nothingTicked={keys.length === 0 ? (noPages ?? null) : drawn.length === 0 ? t("nothingTicked") : null}
        lines={lines}
        figure={t("inTheStep", { step })}
        plain
        anything={(rows) => rows.length > 0 && lines.some((line) => line.points.length > 0)}
        empty={t("empty")}
        height={300}
      />
    </Updating>
  );
}
