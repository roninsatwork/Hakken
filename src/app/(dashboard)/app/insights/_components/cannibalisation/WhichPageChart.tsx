"use client";

import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { useSiteParam } from "../../../sites/_components/useSiteParam";
import type { api } from "@/convex/_generated/api";
import { CHART_SERIES_BLUE, CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { DaysChart, type DaysLine } from "@/src/ui/components/screens/DaysChart";
import { formatDayInWords, formatNumber } from "../../../sites/_components/siteFormat";
import type { ActionRead } from "../pages/useActionRead";

export type PairDaysRead = ActionRead<FunctionReturnType<typeof api.insightsCannibalisation.pairDays>>;
/** What the chart draws, kept in the address (`show`) so a figure box can open it on its own figure. */
const SHOWS = ["impressions", "clicks", "position"] as const;
type Show = (typeof SHOWS)[number];

/** The longest a day-by-day line is drawn a day at a time: past it, a week at a time. */
const DAY_STEP_MOST = 45;

/**
 * Which of a pair's two pages Google showed each day, a line a page, as Search Console's Keyword cannibalisation draws
 * one keyword's (`CannibalisationParts.tsx`): each page's impressions, or its average position, for every keyword the
 * two share or the ones `lead` says. When the lines cross, Google swapped one page for the other. It reads the days
 * Search Console keeps a day at a time, the last 90, and says so when the dates reach further back.
 */
export function WhichPageChart({ title, lead, read, a, b, host, exportName }: {
  title: string;
  lead: string;
  read: PairDaysRead;
  /** Each page's address, as the lines are named. */
  a: string;
  b: string;
  host: string;
  exportName: string;
}) {
  const t = useTranslations("insights.cannibalisation.chart");
  const tc = useTranslations("searchConsole.competing.chart");
  const [show, setShow] = useSiteParam<Show>("show", "impressions", SHOWS);
  const tColumns = useTranslations("insights.cannibalisation.columns");
  const days = read === undefined || read === "FAILED" ? [] : read.days;
  const line = (key: "a" | "b", name: string, colour: string): DaysLine => {
    const impressions = days.map((day) => ({ day: day.day, value: day[key].impressions }));
    if (show === "impressions") return { key, name, colour, points: impressions };
    if (show === "clicks") return { key, name, colour, points: days.map((day) => ({ day: day.day, value: day[key].clicks })) };
    return { key, name, colour, points: days.map((day) => ({ day: day.day, value: day[key].positionSum })), per: impressions, perScale: 1 };
  };
  const cutFrom = read === undefined || read === "FAILED" ? null : read.cutFrom;
  const drawn = read === undefined || read === "FAILED" ? null : read.span;
  const hint = [
    lead,
    // One count of URL changes on the page, the boxes' and the table's: the chart says what a crossing means, not how
    // many (the page audit, 16 December 2026: "198" in the box and "That happened on 5 days" under it).
    ...(show === "impressions" ? [t("cross")] : []),
    ...(cutFrom ? [t("cut", { day: formatDayInWords(cutFrom) })] : []),
    ...(show === "position" ? [tc("positionHint")] : []),
  ].filter(Boolean).join(" ");
  return (
    <DaysChart
      title={title}
      hint={hint}
      exportName={exportName}
      csvDay={tc("day")}
      host={host}
      step={days.length > DAY_STEP_MOST ? "week" : "day"}
      waiting={read === undefined ? undefined : read === "FAILED" ? t("failed") : null}
      controls={[
        { kind: "select", key: "show", label: tc("show"), value: show, options: [{ value: "impressions", label: tc("impressions") }, { value: "clicks", label: tColumns("clicks") }, { value: "position", label: tc("position") }], onChange: (next) => setShow(next as Show) },
      ]}
      lines={[line("a", a, CHART_SERIES_ORANGE), line("b", b, CHART_SERIES_BLUE)]}
      figure={show === "impressions" ? tc("impressions") : show === "clicks" ? tColumns("clicks") : tc("position")}
      plain={show !== "position"}
      format={show !== "position" ? formatNumber : (value) => value.toLocaleString("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
      anything={(rows) => rows.length > 0 && days.some((day) => day.a.impressions + day.b.impressions > 0)}
      empty={drawn ? t("empty", { from: formatDayInWords(drawn.from), to: formatDayInWords(drawn.to) }) : t("emptyNoDays")}
      height={300}
    />
  );
}
