"use client";

import { analyticsLine, inSentence, partOf, useAnalyticsUpdates } from "./analyticsUpdates";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { pageChannelsSeen } from "@/convex/utils/sees/eyeData/googleAnalyticsPage";
import { ChartExplorer } from "@/src/ui/components/screens/ChartExplorer";
import { spanWords } from "@/src/ui/components/screens/DatesMenu";
import { useSpanName } from "@/src/hooks/useSpanName";
import { whole } from "@/src/ui/components/screens/chartExplorerRule";
import { CHART_SERIES_AMBER, CHART_SERIES_EMERALD, CHART_SERIES_MORE, CHART_SERIES_ROSE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import type { SiteSeries } from "@/src/ui/components/charts/SiteCharts";
import { datedRow } from "../../sites/_components/datedRows";
import { formatDay, formatMonth, formatNumber, formatShortDay, toCsv } from "../../sites/_components/siteFormat";
import { CHANNEL_COLOURS } from "./AnalyticsChart";
import { daysSpanned } from "./stepScale";
import { useEventName } from "./useEventName";
import { useAnalyticsArgs, useAnalyticsStatus, useStep } from "./useAnalytics";
import { bucketsOf, linesOf, rowsOf, sumsOf, type Against, type Bucket, type Line, type LinesBy, type Measure } from "./explorerRule";
import { useExplorerReadout } from "./ExplorerReadout";
import { eventList } from "./AnalyticsSees";
import { useSeesPart } from "@/src/ui/components/screens/hakkenSeesStore";

/** Channels drawn at first: the busiest four, the rest a tick away. */
const FIRST_CHANNELS = 4;
const MEASURES: readonly Measure[] = ["perOne", "conversions", "visits", "rate"];
const LINES: readonly LinesBy[] = ["channel", "kind", "one"];
const AGAINST: readonly Against[] = ["none", "before", "year"];
/**
 * Each line's colour, kept with its channel or kind whatever else is ticked: Channels' colours by how busy the
 * channel is, then more for a line past the fourth (Anthony, 2026-10-20: colours jumped as boxes were ticked).
 */
export const LINE_COLOURS = [...CHANNEL_COLOURS, CHART_SERIES_SLATE, CHART_SERIES_ROSE, CHART_SERIES_AMBER, CHART_SERIES_EMERALD, ...CHART_SERIES_MORE];

type Sums = { visits: number; conversions: number };

/**
 * A page's "Visits needed for one conversion, by channel" (docs/plans/active/page-conversion-explorer-plan.md; drawn
 * and approved 2026-10-20, Anthony: "go with channels, I want it as per the design"), drawn by the kit's
 * `ChartExplorer` — the configurable chart's style, locked in from this one ("let's lock this in as a component
 * style"). Its Google Analytics figures — the visits that started on the page and the conversions they went on to
 * make — by channel (AI assistants by their source) and by kind of conversion: Show picks the measure, Conversions
 * and Channels what counts, Lines what each line is, Against what to set it beside. Its title says what Show and
 * Lines set ("is the component name correct"; "fix it").
 */
export function ConversionExplorerCard({ page, opening = "conversions", noCompare = false }: {
  page: string;
  opening?: Measure;
  /**
   * No Compare with: Insights → Pages → a page, whose months set the page against last year (Anthony, 16 December 2026:
   * "we should remove the compare figures off these charts"). Left out, the card has its own, as on Google Analytics'
   * page screen.
   */
  noCompare?: boolean;
}) {
  const t = useTranslations("googleAnalytics.conversionExplorer");
  const tp = useTranslations("searchConsole.chart");
  const tg = useTranslations("sites.googleUpdates");
  const locale = useLocale();
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const eventName = useEventName();
  const tableOf = useExplorerReadout();
  const updatesOf = useAnalyticsUpdates();
  const nameOf = useSpanName();
  const answer = useQuery(api.googleAnalyticsPageChannels.analyticsPageChannelExplorer, status?.connection?.newestDay && page ? { ...args, page } : "skip");
  // A whole line first: visits for one has no figure on a day with no conversion (Anthony, 2026-10-20: "can we default
  // this to conversions so we always show a full graph"); a page's own screen opens on Visits (2026-11-03: "can we
  // default this to visits please").
  const [measure, setMeasure] = useState<Measure>(opening);
  const [kinds, setKinds] = useState<string[] | null>(null);
  const [channels, setChannels] = useState<string[] | null>(null);
  const [lines, setLines] = useState<LinesBy>("channel");
  const [chosenAgainst, setAgainst] = useState<Against>("none");

  const events = answer?.events ?? [];
  const every = answer?.channels ?? [];
  // Until a box is ticked: every kind of conversion, and the busiest channels.
  const pickedKinds = (kinds ?? events).filter((kind) => events.includes(kind));
  const pickedChannels = (channels ?? every.slice(0, FIRST_CHANNELS)).filter((channel) => every.includes(channel));
  // The page's step: the period's own unless the step menu changed it, which the explorer follows too (calendar-periods-plan.md).
  const [step] = useStep();
  // The same dates last year on every period (Anthony, 15 December 2026: "if a chart has a comparison it needs the same
  // period last year"), drawn when Google Analytics keeps them at the chart's step: for every page on Last 12 months,
  // and on the rest for the pages tracked in Search Console once their year is in.
  const against: Against = noCompare ? "none" : chosenAgainst;
  const now = bucketsOf(answer?.now ?? [], step, events.length);
  const before = bucketsOf(answer?.before ?? [], step, events.length);
  const year = bucketsOf(answer?.year ?? [], step, events.length);
  const drawn = linesOf({ measure, kinds: pickedKinds, channels: pickedChannels, lines });
  // What the eye reads of the chart (page-screen-redo-plan-2026-11-03.md, step 2): each channel's visits that started
  // here over the dates, and the span before's, whatever is ticked. Built by the same function a chat app's question
  // builds it with (chatAppEyes/googleAnalytics.ts).
  const seen = useMemo(() => pageChannelsSeen(answer), [answer]);
  useSeesPart("visitorsByChannel", seen);
  const yearHeld = answer?.yearHeld === true;
  const compared = against === "before" ? before : against === "year" && yearHeld ? year : null;
  // Each span by its name or its days, so Compare with and the dashed lines say which dates: "October", "17–30 Nov".
  const spanOf = (points: ReadonlyArray<{ day: string; lastDay: string }> | undefined) => {
    const first = points?.[0];
    const last = points?.[points.length - 1];
    return first && last ? nameOf({ from: first.day, to: last.lastDay }) ?? spanWords(first.day, last.lastDay, locale) : null;
  };
  const beforeWords = spanOf(answer?.before);
  // Last year by its own dates, its year said: "November 2025", "1–14 Dec 2025".
  const yearWords = answer?.yearFrom && answer.yearTo ? nameOf({ from: answer.yearFrom, to: answer.yearTo }) ?? spanWords(answer.yearFrom, answer.yearTo, locale, true) : null;
  // Whether any visit from the channels ticked started here: without one, every Show has nothing for that reason.
  const visited = (answer?.now ?? []).some((point) => point.rows.some((row) => pickedChannels.includes(row.channel) && row.visits > 0));
  const nowWords = answer?.from && answer.to ? nameOf({ from: answer.from, to: answer.to }) ?? spanWords(answer.from, answer.to, locale) : null;
  const rows = rowsOf(now, compared, drawn, measure, events);

  const lineName = (line: Line) => (line.key === "all" ? t("lineAll") : line.key.startsWith("k:") ? eventName(line.kinds[0]) : line.channels[0]);
  const colourOf = (line: Line) => {
    const at = line.key.startsWith("c:") ? every.indexOf(line.channels[0]) : line.key.startsWith("k:") ? events.indexOf(line.kinds[0]) : 0;
    return LINE_COLOURS[Math.max(0, at) % LINE_COLOURS.length];
  };
  const series: SiteSeries[] = drawn.flatMap((line) => {
    const colour = colourOf(line);
    return [
      { key: line.key, name: lineName(line), colour },
      ...(compared ? [{ key: `${line.key}~`, name: t("compared", { name: lineName(line), dates: (against === "before" ? beforeWords : yearWords) ?? t(`againstChoice.${against}`) }), colour, dashed: true }] : []),
    ];
  });
  // A step's dates as the readout heads them: a day, a week's first and last days, a month.
  const datesOf = (bucket: Bucket) => (step === "month" && whole(bucket, step) ? formatMonth(bucket.key)
    : bucket.first === bucket.last ? formatShortDay(bucket.first) : `${formatShortDay(bucket.first)} – ${formatShortDay(bucket.last)}`);
  const everything: Line = { key: "all", channels: pickedChannels, kinds: pickedKinds };
  // A week or month the dates cut is marked as part of one, its hover naming its days, as Search Console's chart; a
  // week's hover names its days.
  const data = rows.map((row) => {
    const part = step !== "day" && !whole(row.bucket, step);
    return datedRow(
      {
        day: step === "month" ? `${row.bucket.key}-01` : row.bucket.key,
        lastDay: row.bucket.last,
        ...(part ? { part, readout: tp("partDays", { dates: datesOf(row.bucket), days: daysSpanned(row.bucket.first, row.bucket.last) }) }
          : step === "week" ? { readout: datesOf(row.bucket) } : {}),
      },
      {
        ...row.values,
        // For the readout: each line's figures, everything ticked together, and the step set against — under names
        // no line's key can take ("all" is the one line's own, and drew nothing when these were named after it).
        readoutSums: row.sums,
        readoutAll: sumsOf(everything, [row.bucket], events),
        readoutAllThen: row.twin ? sumsOf(everything, [row.twin], events) : null,
        readoutAgainst: row.twin ? datesOf(row.twin) : null,
      },
      step === "month" ? formatMonth(row.bucket.key) : formatShortDay(row.bucket.key),
    );
  });
  const narrowed = pickedKinds.length < events.length;
  const readout = ({ row, heading }: { row: Record<string, unknown>; heading: ReactNode }) => {
    const sums = (row.readoutSums ?? {}) as Record<string, Sums | null>;
    const all = row.readoutAll as Sums;
    const allThen = (row.readoutAllThen as Sums | null) ?? null;
    const figure = (chunks: ReactNode) => <span className="font-mono text-foreground">{chunks}</span>;
    const note = lines === "kind"
      ? t.rich("readoutVisitsNote", { visits: formatNumber(Math.round(all.visits)), figure })
      : lines === "one" ? t("readoutOneNote", { channels: pickedChannels.length, kinds: pickedKinds.length })
        : narrowed ? t("readoutCounting", { kinds: eventList(pickedKinds.join(","), eventName, locale) }) : null;
    return tableOf({
      heading,
      against: compared ? (row.readoutAgainst as string | null) ?? null : null,
      measure,
      linesBy: lines,
      lines: drawn.map((line) => ({
        key: line.key,
        name: line.key === "all" ? t("readoutEverything") : lineName(line),
        colour: colourOf(line),
        now: sums[line.key] ?? { visits: 0, conversions: 0 },
        then: compared ? sums[`${line.key}~`] ?? null : null,
      })),
      total: { now: all, then: compared ? allThen : null },
      note,
    });
  };
  // Each line's visits and conversions during an update, from the channels and the kinds of conversion it counts.
  const updateLineOf = (line: Line, noun: string) => {
    const sum = (name: (event: number) => string, over: readonly number[]) => (parts: Record<string, number>) => line.channels.reduce((all, channel) => all + over.reduce((one, event) => one + partOf(`0.${pickedChannels.indexOf(channel)}`, name(event))(parts), 0), 0);
    const visits = sum(() => "visits", [0]);
    const did = sum((event) => `e${event}c`, line.kinds.map((kind) => events.indexOf(kind)));
    const figure = measure === "visits" ? { count: visits } : measure === "conversions" ? { count: did } : measure === "rate" ? { count: did, per: visits, scale: 100 } : { count: visits, per: did };
    return analyticsLine({ key: line.key, noun, ...figure });
  };
  const updateLines = drawn.map((line) => updateLineOf(line, drawn.length === 1 ? inSentence(t(`measures.${measure}`)) : lineName(line)));
  const unticked = pickedChannels.length === 0 ? "channel" : pickedKinds.length === 0 ? "kind" : null;

  const heldLate = answer?.heldFrom && answer.from && answer.heldFrom > answer.from;
  const hint = [
    t("hint", { lines }),
    measure === "perOne" ? t("fewerBetter") : null,
    answer?.everyDevice ? t("everyDevice") : null,
    heldLate ? t("heldFrom", { date: formatDay(answer.heldFrom) }) : null,
    // Last year chosen and not kept at this step for this page: why.
    against === "year" && answer && !yearHeld && answer.yearMissing && yearWords
      ? answer.yearMissing === "coarse" ? t("yearCoarse", { dates: yearWords, step }) : t(answer.yearMissing === "untracked" ? "yearUntracked" : "yearNotIn", { dates: yearWords })
      : null,
  ].filter(Boolean).join(" ");
  const csv = () => toCsv(["day", ...series.map((entry) => entry.name)], data.map((row) => [String(row.day), ...series.map((entry) => (row as Record<string, unknown>)[entry.key] as number | null)]));

  return (
    <ChartExplorer
      title={t("title", { measure, step })}
      hint={hint}
      exportName="google-analytics-page-conversion-explorer"
      updates={updatesOf({ lines: { of: "pageChannels", lines: [answer && "refs" in answer ? answer.refs : [page]], channels: pickedChannels }, events, drawn: updateLines,
        // Added up from the channels and conversions ticked, never from the lines: each conversion's line counts the same visits.
        together: updateLineOf(everything, tg("together")) })}
      csv={csv}
      host={status?.host ?? ""}
      from={answer?.from ?? null}
      to={answer?.to ?? null}
      step={step}
      waiting={answer === undefined ? undefined : answer.heldFrom === null ? t("collecting") : null}
      controls={[
        { kind: "select", key: "show", label: t("show"), value: measure, options: MEASURES.map((one) => ({ value: one, label: t(`measures.${one}`) })), onChange: (value) => setMeasure(value as Measure) },
        { kind: "ticks", key: "conversions", label: t("conversions"), everyWord: t("everyConversion"), choices: events.map((kind) => ({ key: kind, label: eventName(kind) })), ticked: pickedKinds, onChange: setKinds },
        { kind: "ticks", key: "channels", label: t("channels"), everyWord: t("everyChannel"), choices: every.map((channel) => ({ key: channel, label: channel })), ticked: pickedChannels, onChange: setChannels },
        { kind: "select", key: "lines", label: t("lines"), value: lines, options: LINES.map((one) => ({ value: one, label: t(`linesBy.${one}`) })), onChange: (value) => setLines(value as LinesBy) },
        ...(noCompare ? [] : [{ kind: "select" as const, key: "against", label: t("against"), value: against, options: AGAINST.map((one) => ({ value: one, label: (one === "before" ? beforeWords : one === "year" ? yearWords : null) ?? t(`againstChoice.${one}`) })), onChange: (value: string) => setAgainst(value as Against) }]),
      ]}
      nothingTicked={unticked ? t("nothingTicked", { what: unticked }) : null}
      data={data}
      series={series}
      readout={readout}
      anything={rows.some((row) => Object.values(row.values).some((value) => value !== null && value !== 0))}
      empty={t(visited && measure !== "visits" ? "noConversions" : "noVisits", { dates: nowWords ?? t("theseDates") })}
    />
  );
}
