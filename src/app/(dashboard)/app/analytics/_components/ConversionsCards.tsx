"use client";

import { OTHER_KIND } from "@/convex/utils/sees/analyticsChannel";
import { analyticsLine, inSentence as lowered, partOf, useAnalyticsUpdates } from "./analyticsUpdates";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { api } from "@/convex/_generated/api";
import type { ConversionColumns } from "@/convex/googleAnalyticsConversionsMap";
import { ConversionsMap, type ConversionsCount, type ConversionsMapRow } from "@/src/ui/components/screens/ConversionsMap";
import { ConversionsByKindChart } from "@/src/ui/components/screens/ConversionsByKindChart";
import { ConversionsOverTimeChart, type ConversionsOverTimeShow } from "@/src/ui/components/screens/ConversionsOverTimeChart";
import { ConversionsByHourChart } from "@/src/ui/components/screens/ConversionsByHourChart";
import { countryName } from "../../search-console/_components/countries";
import { readerLanguage } from "../../search-console/_components/searchConsoleFormat";
import { formatDay } from "../../sites/_components/siteFormat";
import { useSiteParam } from "../../sites/_components/useSiteParam";
import { useFlowKindName } from "./ConversionParts";
import { COMPARES, COUNTS, Choice, useBeforeName, useMapWords, type Compare } from "./ConversionsMapChoices";
import { useEventName } from "./useEventName";
import { useSpanWords } from "./VisitsCharts";
import { periodWord, useAnalyticsArgs, useAnalyticsHref, useAnalyticsStatus, useFromHere, usePeriod, useStep } from "./useAnalytics";

/**
 * Conversions' three shared parts on the Conversions page
 * (docs/plans/active/conversion-charts-plan.md, agreed 2026-10-29): the map,
 * the lines by kind, and the line over time. Each card's choices live in the
 * address, so they travel with the menu and survive Back. The parts draw;
 * these read and choose.
 */

export const COLUMNS = ["kind", "channel", "device", "country"] as const;
// Page kind too since the landing pages by kind are kept a day at a time (DAY_ONLY_LISTS); nothing to draw until the first night after 2026-10-29.
const LINE_COLUMNS = ["kind", "channel", "device", "country"] as const;
const SHOWS = ["rate", "per"] as const;

/** The dates a chart draws, by name where they have one: "November", or "Last 3 months". Its hint opens with them. */
function useDrawnDates(points: ReadonlyArray<{ day: string; lastDay?: string }> | undefined): string {
  const last = points?.[points.length - 1];
  return useSpanWords(points?.[0] && last ? { from: points[0].day, to: last.lastDay ?? last.day } : null, null).now;
}

/** A column's name on screen: a page kind's, a channel's own, a device's word, a country's name (the main one for ""). */
export function useColumnName(columns: ConversionColumns, kinds: ReadonlyArray<{ kind: string; name: string | null }>, main: string | null) {
  const tf = useTranslations("googleAnalytics.filters");
  const kindName = useFlowKindName(kinds);
  const language = readerLanguage();
  return (key: string): string => {
    if (columns === "kind") return kindName(key);
    if (columns === "device") return tf(`devices.${key}`);
    if (columns === "country") return key === "" ? (main ? countryName(main, language) ?? main.toUpperCase() : "") : countryName(key, language) ?? key.toUpperCase();
    return key;
  };
}

export function ConversionsMapCard() {
  const t = useTranslations("googleAnalytics.conversionsMap");
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const nameOf = useEventName();
  const [count, setCount] = useSiteParam<ConversionsCount>("mapCount", "visits", COUNTS);
  const [columns, setColumns] = useSiteParam<ConversionColumns>("mapBy", "kind", COLUMNS);
  const [compare, setCompare] = useSiteParam<Compare>("mapCompare", "none", COMPARES);
  const map = useQuery(api.googleAnalyticsConversionsMap.analyticsConversionsMap, status?.connection?.newestDay ? { ...args, columns } : "skip");
  const choices = useQuery(api.searchConsoleCountries.searchConsoleCountryChoices, { siteId: args.siteId });
  const beforeName = useBeforeName();
  const words = useMapWords(count);
  // A square opens the pages behind it, which come back here as this screen stands.
  const hrefFor = useAnalyticsHref(args.siteId);
  const from = useFromHere();
  const columnName = useColumnName(columns, (map?.columns ?? []).map((column) => ({ kind: column.key, name: column.name })), choices?.main ?? null);
  const named = (map?.columns ?? []).map((column) => ({ ...column, name: columnName(column.key) }));
  const rows: ConversionsMapRow[] = (map?.rows ?? []).map((row) => ({ ...row, name: nameOf(row.eventName) }));
  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Choice label={t("count")} value={count} choices={COUNTS} word={(choice) => t(`counts.${choice}`)} onChange={setCount} />
      <Choice label={t("columns")} value={columns} choices={COLUMNS} word={(choice) => t(`columnsOf.${choice}`)} onChange={setColumns} />
      <Choice label={t("compare")} value={compare} choices={COMPARES} word={(choice) => (choice === "before" ? beforeName : t("compares.none"))} onChange={setCompare} />
    </div>
  );
  const csv = () => [
    ["event", ...named.map((column) => column.name)].join(","),
    ...rows.map((row) => [row.eventName, ...row.cells.map((cell) => (count === "events" ? cell.times : cell.visits))].join(",")),
  ].join("\n");
  return (
    <ConversionsMap
      title={t("title")}
      hint={t("hint")}
      controls={controls}
      columns={named}
      rows={rows}
      count={count}
      compare={compare === "before" && (map?.hasBefore ?? false)}
      words={words}
      hrefFor={(row, column) => hrefFor("conversions/pages", { event: row.eventName, by: columns, key: column.key, from })}
      newWord={t("new")}
      pickWord={t("conversion")}
      exportName="google-analytics-conversions-map"
      csv={csv}
      caption={status?.host}
      emptyText={map === undefined ? undefined : t("nothing")}
    />
  );
}

/**
 * `event`: on a conversion's own screen (board "Conversion", 2026-10-30) the
 * card is that conversion's and offers no Conversion menu; its title names
 * it and the lines: "Purchase a day, a line per channel".
 */
export function ConversionsByKindCard({ event, name }: { event?: string; /** How the title names the conversion, when not its own name ("Purchases"). */ name?: string; } = {}) {
  const t = useTranslations("googleAnalytics.conversionsMap");
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const tx = useTranslations("googleAnalytics.conversionExplorer");
  const nameOf = useEventName();
  const [step] = useStep();
  const events = (status?.connection?.events ?? []).filter((event) => event.counted).map((event) => event.eventName);
  const [eventName, setEventName] = useSiteParam<string>("linesEvent", events[0] ?? "", events.length > 0 ? events : [""]);
  const [count, setCount] = useSiteParam<ConversionsCount>("linesCount", "visits", COUNTS);
  const [columns, setColumns] = useSiteParam<(typeof LINE_COLUMNS)[number]>("linesBy", "channel", LINE_COLUMNS);
  const chosen = event ?? (eventName || events[0] || "");
  const lines = useQuery(api.googleAnalyticsConversionsMap.analyticsConversionsByKindChart, status?.connection?.newestDay && chosen ? { ...args, columns, eventName: chosen } : "skip");
  const dates = useDrawnDates(lines?.points);
  const choices = useQuery(api.searchConsoleCountries.searchConsoleCountryChoices, { siteId: args.siteId });
  const columnName = useColumnName(columns, [], choices?.main ?? null);
  const updatesOf = useAnalyticsUpdates();
  const controls = (
    <>
      {event ? null : <Choice label={t("conversion")} value={chosen} choices={events.length > 0 ? events : [chosen]} word={nameOf} onChange={setEventName} />}
      <Choice label={t("count")} value={count} choices={COUNTS} word={(choice) => t(`counts.${choice}`)} onChange={setCount} />
      <Choice label={t("columns")} value={columns} choices={LINE_COLUMNS} word={(choice) => t(`columnsOf.${choice}`)} onChange={setColumns} />
    </>
  );
  return (
    <ConversionsByKindChart
      title={event ? t("linesTitleFor", { step, event: name ?? nameOf(event), column: t(`columnsLower.${columns}`) }) : t("linesTitle")}
      hint={[
        event ? t("datesHint", { period: dates }) : null,
        lines?.heldFrom ? tx("heldFrom", { date: formatDay(lines.heldFrom) }) : null,
      ].filter(Boolean).join(" ") || undefined}
      controls={controls}
      pick={{ label: t(`linesMenu.${columns}`), every: t(`linesEvery.${columns}`), nothing: t(`linesNothing.${columns}`) }}
      columns={(lines?.columns ?? []).map((column) => ({ key: column.key, name: columnName(column.key) }))}
      points={lines?.points ?? []}
      count={count}
      step={step}
      words={{
        detail: (visits, did, times) => t("detail", { visits, did: count === "events" ? times : did, event: nameOf(chosen) }),
        csvHead: { day: t("csv.day"), visits: t("csv.visits"), did: t("csv.did"), times: t("csv.times"), rate: t("csv.rate") },
      }}
      exportName="google-analytics-conversions-by-kind"
      updatesFor={(shown) => {
        // "Other" is every kind the lines don't name; every other column is one channel, kind, device or country.
        const named = shown.filter((key) => key !== OTHER_KIND);
        const rest = columns === "kind" && named.length < shown.length;
        const asked = columns === "kind" ? { of: "kinds" as const, lines: (lines?.columns ?? []).map((column) => column.key).filter((key) => key !== OTHER_KIND), rest }
          : columns === "channel" ? { of: "channels" as const, lines: named, rest: false } : { of: columns === "device" ? "devices" as const : "countries" as const, lines: named };
        const line = (key: string) => {
          const at = key === OTHER_KIND ? asked.lines.length : asked.lines.indexOf(key);
          const did = partOf(at, count === "events" ? "e0t" : "e0v");
          return analyticsLine({ key, noun: columnName(key), count: did, ...(count === "rate" ? { per: partOf(at, "visits"), scale: 100, say: (value: number) => `${value.toFixed(1)}%` } : {}) });
        };
        return updatesOf({ lines: asked, events: [chosen], drawn: shown.map(line) });
      }}
      caption={status?.host}
      emptyText={lines === undefined ? undefined : t("noDays")}
    />
  );
}

/**
 * `opening`: what the card shows before anyone touches its menus. The
 * Conversions page (board "Main", 2026-10-30) opens on the visits it took for
 * one purchase — the shop's purchase, or the first conversion — so the
 * title names the conversion and the figure: "Visits it took for one
 * purchase, day by day".
 */
export function ConversionsOverTimeCard({ opening }: { opening?: { event?: string | null; show?: ConversionsOverTimeShow; /** The screen's own title, when it has one (a conversion's own screen). */ title?: string; /** A shop's purchase, so its hint says bought. */ bought?: boolean; /** On a conversion's own screen the card is that conversion's: no Conversion menu (board "Conversion"). */ pinned?: boolean } } = {}) {
  const t = useTranslations("googleAnalytics.conversionsMap");
  const tf = useTranslations("googleAnalytics.filters");
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const nameOf = useEventName();
  const [period] = usePeriod();
  const [step] = useStep();
  const events = (status?.connection?.events ?? []).filter((event) => event.counted).map((event) => event.eventName);
  const first = opening?.event && events.includes(opening.event) ? opening.event : events[0] ?? "";
  const [eventName, setEventName] = useSiteParam<string>("timeEvent", first, events.length > 0 ? events : [""]);
  const [show, setShow] = useSiteParam<ConversionsOverTimeShow>("timeShow", opening?.show ?? "rate", SHOWS);
  const [compare, setCompare] = useSiteParam<Compare>("timeCompare", "none", COMPARES);
  const chosen = eventName || first;
  const chart = useQuery(api.googleAnalyticsChartReads.analyticsChart, status?.connection?.newestDay ? args : "skip");
  const before = useQuery(api.googleAnalyticsChartReads.analyticsPeriodBeforeChart, status?.connection?.newestDay && compare === "before" ? args : "skip");
  const dates = useDrawnDates(chart?.points);
  const beforeName = useBeforeName();
  const updatesOf = useAnalyticsUpdates();
  const at = (chart?.events ?? []).indexOf(chosen);
  const atBefore = (before?.events ?? []).indexOf(chosen);
  const points = (chart?.points ?? []).map((point) => ({ day: point.day, lastDay: point.lastDay, visits: point.visits, did: at >= 0 ? (point.eventVisits ?? point.events)[at] ?? 0 : 0 }));
  const beforePoints = compare === "before" && before?.held
    ? before.points.map((point) => ({ day: point.day, visits: point.visits, did: atBefore >= 0 ? (point.eventVisits ?? point.events)[atBefore] ?? 0 : 0 }))
    : null;
  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {opening?.pinned ? null : <Choice label={t("conversion")} value={chosen} choices={events.length > 0 ? events : [chosen]} word={nameOf} onChange={setEventName} />}
      <Choice label={t("show")} value={show} choices={SHOWS} word={(choice) => t(`shows.${choice}`)} onChange={setShow} />
      <Choice label={t("compare")} value={compare} choices={COMPARES} word={(choice) => (choice === "before" ? beforeName : t("compares.none"))} onChange={setCompare} />
    </div>
  );
  const from = chart?.points[0]?.day ?? null;
  const to = chart?.points[chart.points.length - 1]?.day ?? null;
  // The conversion's name in the middle of a sentence: "one purchase", "one contact form sent".
  const name = nameOf(chosen);
  const inSentence = name.charAt(0).toLocaleLowerCase() + name.slice(1);
  return (
    <ConversionsOverTimeChart
      title={opening?.title ?? (chosen ? (show === "per" ? t("timeTitlePer", { step, event: inSentence }) : t("timeTitleRate", { step, event: name })) : t("timeTitle", { step }))}
      hint={chosen ? t(show === "per" ? "timeHintPer" : !opening?.title ? "datesHint" : opening.bought ? "timeHintRateBought" : "timeHintRate", { period: dates }) : undefined}
      controls={controls}
      points={points}
      before={beforePoints}
      show={show}
      step={step}
      words={{
        now: tf(`periods.${periodWord(period)}`),
        beforeName,
        detail: (visits, did) => t("detail", { visits, did, event: nameOf(chosen) }),
        csvHead: { day: t("csv.day"), visits: t("csv.visits"), did: t("csv.did"), figure: t(`shows.${show}`) },
      }}
      exportName="google-analytics-conversions-over-time"
      updates={updatesOf({
        lines: { of: "site" }, events: [chosen],
        drawn: [analyticsLine(show === "rate"
          ? { key: "rate", noun: lowered(t("shows.rate")), count: partOf(0, "e0v"), per: partOf(0, "visits"), scale: 100, say: (value: number) => `${value.toFixed(1)}%` }
          : { key: "per", noun: lowered(t("shows.per")), count: partOf(0, "visits"), per: partOf(0, "e0v") })],
      })}
      caption={[status?.host, from && to ? `${formatDay(from)} – ${formatDay(to)}` : null].filter(Boolean).join(" · ")}
      emptyText={chart === undefined ? undefined : t("noDays")}
    />
  );
}


/** Google counts Sunday as 0; a British week reads Monday first. */
const WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
const HOUR_COUNTS = ["conversions", "visits"] as const;

/**
 * When people convert, on a conversion's own screen (board "Conversion",
 * 2026-10-30): the conversion's times — or the visits that did it, the
 * Count menu — at each hour of each day of the week over the dates shown,
 * from the `eventHour` list each collection keeps; the Compare menu sets
 * the span before beside each hour in the readout. Until the first
 * collection since the list was added, the card says so.
 */
export function ConversionsByHourCard({ event }: { event: string }) {
  const t = useTranslations("googleAnalytics.eventScreen.when");
  const te = useTranslations("googleAnalytics.eventScreen");
  const { platformName } = useSystemSettings();
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const [count, setCount] = useSiteParam<(typeof HOUR_COUNTS)[number]>("hourCount", "conversions", HOUR_COUNTS);
  const [compare, setCompare] = useSiteParam<Compare>("hourCompare", "none", COMPARES);
  const grid = useQuery(api.googleAnalyticsEventReads.analyticsEventHours, status?.connection?.newestDay && event ? { ...args, event } : "skip");
  const beforeName = useBeforeName();
  const cells = count === "visits" ? grid?.visitCells : grid?.cells;
  const cellsBefore = count === "visits" ? grid?.visitsBefore : grid?.before;
  const comparing = compare === "before" && (cellsBefore ?? null) !== null;
  const days = WEEK.map((day) => ({
    key: String(day),
    name: t(`days.${day}`),
    hours: cells?.[day] ?? [],
    before: comparing ? cellsBefore?.[day] ?? null : null,
  }));
  const controls = (
    <>
      <Choice label={t("count")} value={count} choices={HOUR_COUNTS} word={(choice) => t(`counts.${choice}`)} onChange={setCount} />
      <Choice label={t("compare")} value={compare} choices={COMPARES} word={(choice) => (choice === "before" ? beforeName : t("nothing"))} onChange={setCompare} />
    </>
  );
  return (
    <ConversionsByHourChart
      title={t("title")}
      hint={t("hint")}
      controls={controls}
      pick={{ label: t("daysMenu"), every: t("everyDay"), nothing: t("nothingTicked") }}
      days={days}
      compare={comparing}
      words={{ hours: (from, to) => t("hours", { from, to }), conversions: t(`counts.${count}`), csvHour: t("csvHour") }}
      exportName={`google-analytics-${event}-by-hour`}
      caption={status?.host}
      emptyText={grid === undefined ? undefined : grid === null || !grid.held || grid.live || (count === "visits" && grid.visitCells === null) ? t("collecting", { platformName }) : te("empty")}
    />
  );
}
