"use client";

import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { rateSaid, updatesAsked, updatesFrom, type UpdateLine, type UpdatesSource } from "@/src/ui/components/charts/ChartUpdates";
import { formatNumber } from "../../sites/_components/siteFormat";
import { formatPosition } from "./searchConsoleFormat";
import { countryArg, useResultKind, useSearchConsoleCountry, useSearchConsoleSiteId } from "./useSearchConsole";

/** Google's four figures, as a chart's Google updates count them (`convex/searchConsoleUpdateChanges.ts`). */
export type ConsoleMeasure = "clicks" | "impressions" | "ctr" | "position";

/**
 * A line of Google's figures for its card and its change: clicks and impressions added up, a click-through rate worked out
 * from both, and an average position weighed by impressions, as Google weighs it. `row` is the line's place among several
 * asked together; `name` is whose figure it is where the chart draws more than one.
 */
export function useConsoleLines(): (measure: ConsoleMeasure, of?: { row?: number; name?: string; key?: string }) => UpdateLine {
  const t = useTranslations("sites.googleUpdates.nouns");
  return (measure, { row, name, key } = {}) => {
    const at = (part: string) => (row === undefined ? part : `${row}:${part}`);
    const of = (part: string) => (parts: Record<string, number>) => parts[at(part)] ?? 0;
    const line = { key: key ?? `${row ?? ""}${measure}`, noun: name ?? t(measure) };
    if (measure === "ctr") return { ...line, moves: "rate", count: of("clicks"), per: of("impressions"), scale: 100, say: rateSaid };
    if (measure === "position") return { ...line, moves: "places", count: of("placed"), per: of("impressions"), say: (value) => formatPosition(value) };
    return { ...line, moves: "count", count: of(measure), say: formatNumber };
  };
}

/** What a chart's lines are: the whole website, or keywords, pages or countries by name, in the chart's own order. */
export type ConsoleRows = { dimension: "query" | "page" | "country"; rows: readonly string[]; keyword?: string };

/**
 * Where Google's figures for a chart's updates come from, in the country and kind of result on screen: the whole website's
 * from the days kept for good, a keyword's, a page's or a country's asked of Google, as its line is.
 */
export function useConsoleUpdates(): (of?: ConsoleRows) => UpdatesSource {
  const siteId = useSearchConsoleSiteId();
  const [searchType] = useResultKind();
  const [country] = useSearchConsoleCountry();
  const base = { siteId, searchType, ...countryArg(country) };
  return (of) => (of
    ? updatesAsked(api.searchConsoleUpdateChanges.searchConsoleAskedUpdates, { ...base, dimension: of.dimension, rows: [...of.rows], ...(of.keyword === undefined ? {} : { keyword: of.keyword }) })
    : updatesFrom(api.searchConsoleUpdateChanges.searchConsoleSiteUpdates, base));
}

/** The charts drawn from Search Console's own day rows: keywords by place, brand and volatility; and what was won and lost. */
export function useConsoleChartUpdates(chart: "chart" | "newLost"): UpdatesSource {
  const siteId = useSearchConsoleSiteId();
  const [searchType] = useResultKind();
  const [country] = useSearchConsoleCountry();
  const args = { siteId, searchType, ...countryArg(country) };
  return chart === "chart" ? updatesFrom(api.searchConsoleUpdateChanges.searchConsoleChartUpdates, args) : updatesFrom(api.searchConsoleUpdateChanges.searchConsoleNewLostUpdates, args);
}
