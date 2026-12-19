"use client";

import { forOne } from "@/src/lib/inSentence";
import { useSeesPart } from "@/src/ui/components/screens/hakkenSeesStore";
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import {
  DefaultLegendContent,
  DefaultZIndexes,
  ZIndexLayer,
  useChartWidth,
  usePlotArea,
  useXAxisScale,
  type DefaultLegendContentProps,
  type LegendPayload,
} from "recharts";
import { api } from "@/convex/_generated/api";
import { daysIn, movedBy, updateSpans, type Days, type Moves, type UpdateChange } from "@/convex/utils/updateChanges";
import { LAYER } from "@/src/ui/lib/layers";
import { GoogleMark } from "./GoogleMark";
import { useActionRead } from "@/src/hooks/useActionRead";
import { figureOf, useCardUpdates, type ChartUpdates, type UpdateLine, type UpdatesSource } from "./ChartUpdates";
import { chartDates } from "@/src/app/(dashboard)/app/sites/_components/datedRows";
import { formatDay, formatNumber } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";

/**
 * Google's updates on every Sites chart that runs over dates (docs/plans/
 * active/knowledge-news-and-digest-plan.md, "Google updates on the Sites
 * charts", approved 2026-09-30): a dashed line on the day each started, the
 * Google "G" on the x-axis line at its foot, and the update's title, dates and
 * description on hover. The one part that draws them — the dated chart parts
 * each read the updates with `useGoogleUpdates` and draw this, so a new page
 * on a dated chart gets them without doing anything.
 *
 * With its card's Google updates drop-down on (`ChartUpdates.tsx`), it also shows how long each ran, in grey behind the
 * chart, and what the chart's figure did meanwhile, written above (google-update-lengths-plan-2026-12-19.md, drawn and
 * agreed on 19 December 2026). Off, everything here is as it was.
 */

export type GoogleUpdate = FunctionReturnType<typeof api.googleUpdates.listGoogleUpdatesBetween>[number];

/**
 * The approved look, in numbers. It is binding: change the plan's table first,
 * with a date, then these — the look test holds every one.
 */
export const GOOGLE_UPDATE_LOOK = {
  line: { width: 1, dash: "4 4", opacity: 0.55 },
  /** The "G" on its circle, the circle's centre on the x-axis line. */
  logo: 14,
  circle: 22,
  circleEdgeOpacity: 0.2,
  /** Logos closer than this push the later one right; lines stay at their dates. */
  apart: 24,
  card: { width: 300, radius: 12, paddingX: 14, paddingY: 12, gap: 8 },
  cardLogo: 16,
  keyLogo: 12,
  /** The axis's dates stand this far below the line when markers are on it, clear of the circles. */
  tickMargin: 14,
  axisHeight: 42,
  /** While on: the grey an update ran for, how faint, how strong while its card is open, and how narrow it may be drawn. */
  stretch: { opacity: 0.1, openOpacity: 0.24, least: 4 },
  /** Each change above the plot: its letters, its arrow and the gap after it, the height of a row of them, and how far apart two sit. */
  change: { size: 12, letter: 7.2, arrow: 13, row: 15, apart: 4, name: 14, nameLetter: 6.2 },
  /** The card while on, wider for its figures, and how far it stands from the grey it tells of. */
  lengthCard: { width: 360, beside: 14 },
} as const;

/** Above the chart's areas, lines and bars, its axes and the hover's dots. */
const MARKER_LAYER = DefaultZIndexes.activeDot + 100;

const time = (day: string) => Date.parse(`${day}T00:00:00Z`);

export type MarkerAnchor = { day: string; x: number };

/**
 * Where a day falls along the axis: between the two plotted points either
 * side of it, at its true place in time — 13 March on a monthly chart about
 * two-fifths of the way from March to April, never on a point. A day inside
 * the last point's week or month goes on from it at the same pace, never past
 * the plot's right edge. Null before the first point.
 */
export function dayX(day: string, anchors: readonly MarkerAnchor[], right: number): number | null {
  if (anchors.length === 0) return null;
  const at = time(day);
  if (at < time(anchors[0].day)) return null;
  for (let index = 0; index < anchors.length - 1; index += 1) {
    const from = anchors[index];
    const to = anchors[index + 1];
    if (at < time(to.day)) return from.x + ((to.x - from.x) * (at - time(from.day))) / (time(to.day) - time(from.day));
  }
  const last = anchors[anchors.length - 1];
  if (anchors.length === 1) return last.x;
  const before = anchors[anchors.length - 2];
  const along = (at - time(last.day)) / (time(last.day) - time(before.day));
  return Math.min(right, last.x + (last.x - before.x) * along);
}

/**
 * Each update's line at its start date and its logo at the line's foot —
 * the later of two logos closer than 24px moved right to 24px from the
 * earlier, so they never overlap, and drawn back in from the right edge when
 * that pushes them past it.
 */
export function placeMarkers<Update extends { startedOn: string }>(
  updates: readonly Update[],
  anchors: readonly MarkerAnchor[],
  bounds: { left: number; right: number },
  /** Where a day stands inside a bar that covers several, a week's or a month's. */
  inBar: (day: string) => number | null = () => null,
): Array<{ update: Update; lineX: number; logoX: number }> {
  const { apart } = GOOGLE_UPDATE_LOOK;
  const placed = updates
    .flatMap((update) => {
      const x = inBar(update.startedOn) ?? dayX(update.startedOn, anchors, bounds.right);
      return x === null ? [] : [{ update, lineX: x, logoX: x }];
    })
    .sort((one, other) => one.lineX - other.lineX);
  for (let index = 1; index < placed.length; index += 1) {
    placed[index].logoX = Math.max(placed[index].logoX, placed[index - 1].logoX + apart);
  }
  const last = placed.length - 1;
  if (last >= 0 && placed[last].logoX > bounds.right) {
    placed[last].logoX = bounds.right;
    for (let index = last - 1; index >= 0; index -= 1) {
      placed[index].logoX = Math.min(placed[index].logoX, placed[index + 1].logoX - apart);
    }
  }
  return placed;
}

/**
 * Where a day stands inside the bar that covers it: a month's bar runs from its 1st to its last day, so an update that
 * started on 18 August stands over August's bar, never between August and September (19 December 2026). Null for a line,
 * whose points have no width, and for a day no bar covers.
 */
export function daySpot(days: readonly string[], lasts: readonly string[], sideOf: (day: string, side: "start" | "end") => number | null): (day: string, side: "start" | "end") => number | null {
  return (day, side) => {
    const at = days.findLastIndex((one) => one <= day);
    if (at === -1 || day > lasts[at]) return null;
    const [start, end] = [sideOf(days[at], "start"), sideOf(days[at], "end")];
    if (start === null || end === null || start === end) return null;
    const whole = daysIn({ from: days[at], to: lasts[at] });
    return start + ((end - start) * (daysIn({ from: days[at], to: day }) - (side === "start" ? 1 : 0))) / whole;
  };
}

/**
 * The same on a line whose points are months: a month's point stands for the whole of it, so its days spread half a step
 * either side, as a month's bar has them. An update of 2 to 18 December was a sliver at the right edge otherwise, past the
 * last point, "December". Weeks and days keep their own places, as their points are named by a date. Null for those.
 */
export function monthSpot(days: readonly string[], lasts: readonly string[], middleOf: (day: string) => number | null, bounds: Stretch): (day: string, side: "start" | "end") => number | null {
  const months = days.map((day) => day.slice(0, 7));
  const byMonth = days.length > 1 && new Set(months).size === days.length && days.slice(1).every((day) => day.endsWith("-01")) && lasts.some((last, at) => daysIn({ from: days[at], to: last }) >= SHORTEST_MONTH);
  const middles = byMonth ? days.map(middleOf) : [];
  if (middles.length === 0 || middles.some((x) => x === null)) return () => null;
  const step = (middles.at(-1)! - middles[0]!) / (days.length - 1);
  return (day, side) => {
    const at = months.indexOf(day.slice(0, 7));
    if (at === -1) return null;
    const length = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();
    const along = (Number(day.slice(8, 10)) - (side === "start" ? 1 : 0)) / length;
    return Math.max(bounds.from, Math.min(bounds.to, middles[at]! + (along - 0.5) * step));
  };
}
const SHORTEST_MONTH = 28;

/** Where a day stands inside its bar, or round its month's point; null where the dates either side place it. */
function spotOf(days: readonly string[], lasts: readonly string[], xOf: (day: string, side: "start" | "middle" | "end") => number | null, { left, right }: { left: number; right: number }) {
  const [bar, month] = [daySpot(days, lasts, xOf), monthSpot(days, lasts, (day) => xOf(day, "middle"), { from: left, to: right })];
  return (day: string, side: "start" | "end") => bar(day, side) ?? month(day, side);
}

type Stretch = { from: number; to: number };
type OpenMarker = { update: GoogleUpdate; x: number; y: number; width: number; stretch?: Stretch };

/** What the chart's figures did during each update, by update. An update missing from it is still being read. */
type Changes = ReadonlyMap<string, UpdateChange>;

/** A chart whose page holds every day adds its spans up here, as the server would. */
function changesHeld(updates: readonly GoogleUpdate[], held: { sum: (days: Days) => UpdateChange["during"]; newest: string | null }): UpdateChange[] {
  if (held.newest === null) return [];
  return updates.flatMap((update) => {
    const spans = updateSpans(update, held.newest!);
    return spans ? [{ updateId: update._id, duringDays: spans.during, beforeDays: spans.before, soFar: spans.soFar, during: held.sum(spans.during), before: held.sum(spans.before) }] : [];
  });
}

/**
 * The Google updates inside a chart's dates, read once by the chart part that
 * draws it, and what that chart needs to show them: the x-axis on each row's
 * `day` (named on screen by its label), room under the axis for the logos,
 * the key, and which marker's card is open. A chart of named things, or one
 * whose rows are not dated, reads nothing and changes nothing.
 */
export function useGoogleUpdates(rows: ReadonlyArray<Record<string, unknown>>, { dated = true, xKey }: { dated?: boolean; /** What a hand-drawn chart's axis runs on, where it isn't the rows' `day` (`DatedChart`). */ xKey?: string } = {}) {
  const t = useTranslations("sites.googleUpdates");
  const language = useLocale();
  const dates = dated ? chartDates(rows) : null;
  const card = useCardUpdates();
  tellChart(dates !== null, card !== null, rows);
  const on = dates !== null && card !== null && card.on && card.updates !== "checks" ? card.updates : null;
  // On, an update already running when the chart starts is drawn from its left edge.
  const found = useQuery(api.googleUpdates.listGoogleUpdatesBetween, dates ? { from: dates.from, to: dates.to, language, ...(on ? { running: true } : {}) } : "skip");
  const source = on?.source ?? null;
  const read = useQuery(isQuery(source) ? source.query : noChanges(), isQuery(source) && dates ? { ...source.args, from: dates.from, to: dates.to } : "skip");
  const [asked, setAsked] = useState<readonly UpdateChange[] | "FAILED" | null>(null);
  const updates = dates ? found ?? [] : [];
  const [open, setOpen] = useState<OpenMarker | null>(null);
  const labels = new Map(rows.map((row) => [String(row.day), String(row.label ?? row.day)]));
  const labelOf = (day: unknown) => labels.get(String(day)) ?? String(day ?? "");
  const onAxis = new Map(xKey ? rows.map((row) => [String(row.day), String(row[xKey])]) : []);
  const readouts = new Map(rows.filter((row) => typeof row.readout === "string").map((row) => [String(row.day), String(row.readout)]));
  const shown = updates.length > 0;
  const totals = isQuery(source) ? read : isAction(source) ? (asked === "FAILED" ? [] : asked) : isHeld(source) ? changesHeld(updates, source) : [];
  const changes: Changes = new Map((totals ?? []).map((change) => [change.updateId, change]));
  // The eye and Ask Hakken are handed what the reader sees above the grey, from the same sum.
  const said = JSON.stringify(on && shown ? updates.flatMap((update) => {
    const change = changes.get(update._id);
    return change ? [{
      update: update.title, ran: change.duringDays, soFar: change.soFar, sameWeekdaysBefore: change.beforeDays,
      figures: (on.together && on.lines.length > 1 ? [on.together, ...on.lines] : on.lines).flatMap((line) => {
        const { during, before, moved } = lineChange(line, change);
        if (during === null || before === null) return [];
        return [{ figure: line.noun, whileItRan: line.say(during), before: line.say(before), change: moved === null ? null : moved === 0 ? t(during === before ? "noChange" : "aboutSame") : movedMark(moved, line.moves) }];
      }),
    }] : [];
  }) : null);
  useSeesPart(`googleUpdates ${card?.name ?? ""}`.trim(), useMemo(() => JSON.parse(said) as unknown, [said]));
  // How many rows of changes stand above the plot: the markers say, once they know where each falls.
  const [rowsAbove, setRowsAbove] = useState(1);
  return {
    /** The chart's updates while the drop-down is on; null while it's off. */
    on,
    /** What an action is asked, for the frame to ask it; null when the chart's totals don't come from one. */
    ask: isAction(source) && dates ? { action: source.action, args: { ...source.args, from: dates.from, to: dates.to }, onAnswer: setAsked } : null,
    changes,
    /** Its totals were asked for and didn't come. */
    failed: isAction(source) && asked === "FAILED",
    rowsAbove,
    setRowsAbove,
    /** The chart's top margin: its own, and room for the changes above the plot while they're on. */
    top: (own: number) => own + (on && shown ? rowsAbove * GOOGLE_UPDATE_LOOK.change.row : 0),
    dates,
    /** A drawn day as the chart's own axis has it. */
    axisValue: (day: string) => onAxis.get(day) ?? day,
    updates,
    shown,
    open: open && updates.some((update) => update._id === open.update._id) ? open : null,
    setOpen,
    keyLabel: t("legend"),
    markerLabel: (update: GoogleUpdate) => t("open", { title: update.title }),
    /**
     * The x-axis's own props: on a dated chart it runs over each row's `day`
     * — one place per row, where two months' "1 Mar" would share one — and
     * names it by the row's label.
     */
    axis: (xKey: string) => (dates
      ? {
        dataKey: "day",
        tickFormatter: labelOf,
        ...(shown ? { tickMargin: GOOGLE_UPDATE_LOOK.tickMargin, height: GOOGLE_UPDATE_LOOK.axisHeight } : {}),
      }
      : { dataKey: xKey }),
    /** Room under a hand-drawn chart's own axis for the logos, only while they're drawn on it (`DatedChart`). */
    axisRoom: on && shown ? { tickMargin: GOOGLE_UPDATE_LOOK.tickMargin, height: GOOGLE_UPDATE_LOOK.axisHeight } : {},
    /** The hover readout's heading: the row's own `readout` when it has one, else its label rather than its day. */
    readoutTitle: dates ? (label: string) => readouts.get(String(label)) ?? labelOf(label) : undefined,
  };
}

type Source = UpdatesSource | null;
const isQuery = (source: Source): source is Extract<UpdatesSource, { query: unknown }> => source !== null && source !== "noDays" && "query" in source;
const isAction = (source: Source): source is Extract<UpdatesSource, { action: unknown }> => source !== null && source !== "noDays" && "action" in source;
const isHeld = (source: Source): source is Extract<UpdatesSource, { sum: unknown }> => source !== null && source !== "noDays" && "sum" in source;

/** Skipped whenever no change is read: a hook needs a query to name. */
const noChanges = () => api.googleUpdates.listGoogleUpdatesBetween as unknown as Extract<UpdatesSource, { query: unknown }>["query"];

/** Asks for a chart's totals through its action, only while the drop-down is on. */
function AskChanges({ ask }: { ask: NonNullable<GoogleUpdates["ask"]> }) {
  const answer = useActionRead(ask.action, ask.args);
  const { onAnswer } = ask;
  useEffect(() => {
    onAnswer(answer ?? null);
  }, [answer, onAnswer]);
  return null;
}

declare global {
  // Set only by the tests' setup; nothing in the app sets it, so the app's charts never pay for it.
  var __hakkenChartDrawn: ((chart: { dated: boolean; told: boolean; labels: readonly unknown[] }) => void) | undefined;
}

/** Tells the tests' setup a chart was drawn, whether its rows carry their days and whether its card was told about its updates (`src/test/chartUpdatesRule.ts`). */
function tellChart(dated: boolean, told: boolean, rows: ReadonlyArray<Record<string, unknown>>): void {
  globalThis.__hakkenChartDrawn?.({ dated, told, labels: rows.map((row) => row.label) });
}

export type GoogleUpdates = ReturnType<typeof useGoogleUpdates>;

/**
 * The lines and logos, drawn inside a chart from its own scale. A chart part
 * places this among its chart's children.
 */
export function GoogleUpdateMarkers({ google }: { google: GoogleUpdates }) {
  return google.on ? <UpdateLengths google={google} on={google.on} /> : <UpdateStarts google={google} />;
}

/** Off: a line on the day each started, and its logo. */
function UpdateStarts({ google }: { google: GoogleUpdates }) {
  const xScale = useXAxisScale();
  const area = usePlotArea();
  const width = useChartWidth();
  if (!google.dates || !google.shown || !xScale || !area || !width) return null;
  const anchors = google.dates.days.flatMap((day) => {
    const x = xScale(google.axisValue(day), { position: "middle" });
    return x === undefined ? [] : [{ day, x }];
  });
  const { days, lasts } = google.dates;
  const xOf = (day: string, side: "start" | "middle" | "end") => xScale(google.axisValue(day), { position: side }) ?? null;
  const spot = spotOf(days, lasts, xOf, { left: area.x, right: area.x + area.width });
  // A bar a day keeps its line down its middle; a week's or a month's has it on the day.
  const marks = placeMarkers(google.updates, anchors, { left: area.x, right: area.x + area.width }, (day) => (days.includes(day) && lasts[days.indexOf(day)] === day ? null : spot(day, "start")));
  return (
    <ZIndexLayer zIndex={MARKER_LAYER}>
      <GoogleUpdateMarks
        marks={marks}
        top={area.y}
        axis={area.y + area.height}
        openId={google.open?.update._id ?? null}
        label={google.markerLabel}
        onOpen={(mark) => google.setOpen({ update: mark.update, x: mark.logoX, y: area.y + area.height, width })}
        onClose={() => google.setOpen(null)}
      />
    </ZIndexLayer>
  );
}

/** An update's grey: from the day it started to the day it finished, inside the plot. `early` when it was running already. */
export type Band = Stretch & { update: GoogleUpdate; logoX: number; early: boolean };

/**
 * Where each update's grey goes. One that started before the chart does runs from the plot's left edge, one still running
 * to the newest day drawn, and a short one is never narrower than `stretch.least`. Logos keep their distance, as
 * `placeMarkers` has it. `edge` gives a day's own sides where bars are drawn (`daySpot`).
 */
export function placeBands(
  updates: readonly GoogleUpdate[],
  anchors: readonly MarkerAnchor[],
  bounds: { left: number; right: number; newest: string },
  edge: (day: string, side: "start" | "end") => number | null = () => null,
): Band[] {
  const { least } = GOOGLE_UPDATE_LOOK.stretch;
  if (anchors.length === 0) return [];
  const bands = updates.flatMap((update) => {
    const early = update.startedOn < anchors[0].day;
    const starts = early ? bounds.left : edge(update.startedOn, "start") ?? dayX(update.startedOn, anchors, bounds.right);
    const last = update.finishedOn !== null && update.finishedOn < bounds.newest ? update.finishedOn : bounds.newest;
    const ends = edge(last, "end") ?? dayX(last, anchors, bounds.right);
    if (starts === null || ends === null) return [];
    const from = Math.min(starts, bounds.right - least);
    return [{ update, early, from, to: Math.min(bounds.right, Math.max(ends, from + least)), logoX: from }];
  }).sort((one, other) => one.from - other.from);
  const { apart } = GOOGLE_UPDATE_LOOK;
  for (let index = 1; index < bands.length; index += 1) bands[index].logoX = Math.max(bands[index].logoX, bands[index - 1].logoX + apart);
  for (let index = bands.length - 1, most = bounds.right; index >= 0; index -= 1) {
    bands[index].logoX = Math.min(bands[index].logoX, most);
    most = bands[index].logoX - apart;
  }
  return bands;
}

/** An arrow and its number, "▼ 20%", or plain words. */
const splitMark = (words: string) => (/^[▲▼] /.test(words) ? { arrow: words[0], rest: words.slice(2) } : { arrow: null, rest: words });
/** About how wide a change is drawn. */
const changeWidth = (words: string, name = "") => {
  const { arrow, rest } = splitMark(words);
  return nameWidth(name) + (arrow ? GOOGLE_UPDATE_LOOK.change.arrow : 0) + rest.length * GOOGLE_UPDATE_LOOK.change.letter;
};
/** The line's name before its change, with a gap after it. */
const nameWidth = (name: string) => (name ? name.length * GOOGLE_UPDATE_LOOK.change.nameLetter + GOOGLE_UPDATE_LOOK.change.letter : 0);
/** "Gained" beside its change: a long name is cut, as the card has it whole. */
const shortName = (noun: string) => {
  const name = noun.charAt(0).toLocaleUpperCase() + noun.slice(1);
  return name.length > GOOGLE_UPDATE_LOOK.change.name ? `${name.slice(0, GOOGLE_UPDATE_LOOK.change.name - 1).trimEnd()}…` : name;
};

/** Each change over the middle of its grey, a later one that would touch the one before it a row higher. */
export function placeChanges<Label extends { words: string; middle: number; name?: string }>(labels: readonly Label[], bounds: { left: number; right: number }): Array<Label & { x: number; row: number }> {
  const { apart } = GOOGLE_UPDATE_LOOK.change;
  const ends: number[] = [];
  return labels.map((label) => {
    const half = changeWidth(label.words, label.name) / 2;
    const x = Math.max(bounds.left + half, Math.min(label.middle, bounds.right - half));
    const free = ends.findIndex((end) => x - half >= end + apart);
    const row = free === -1 ? ends.length : free;
    ends[row] = x + half;
    return { ...label, x, row };
  });
}

/** A line's two figures during an update and before it, and how far it moved. */
export function lineChange(line: UpdateLine, change: UpdateChange): { during: number | null; before: number | null; moved: number | null } {
  const during = change.during && figureOf(line, change.during, daysIn(change.duringDays));
  const before = change.before && figureOf(line, change.before, daysIn(change.beforeDays));
  return { during, before, moved: movedBy(during, before, line.moves) };
}

/** "▼ 20%", or for an average position how many places: "▲ 1.2". Up is always the better way. */
export const movedMark = (moved: number, moves: Moves) => `${moved > 0 ? "▲" : "▼"} ${moves === "places" ? Math.abs(moved).toFixed(1) : `${formatNumber(Math.abs(moved))}%`}`;

/** On: each update's length, from the chart's own scale. */
function UpdateLengths({ google, on }: { google: GoogleUpdates; on: ChartUpdates }) {
  const xScale = useXAxisScale();
  const area = usePlotArea();
  const width = useChartWidth();
  if (!google.dates || !google.shown || !xScale || !area || !width) return null;
  return (
    <LengthsDrawing
      google={google}
      on={on}
      xOf={(day, side) => xScale(google.axisValue(day), { position: side }) ?? null}
      plot={{ left: area.x, right: area.x + area.width, top: area.y, axis: area.y + area.height }}
      width={width}
      layer={(zIndex, children) => <ZIndexLayer zIndex={zIndex}>{children}</ZIndexLayer>}
    />
  );
}

/**
 * The same over a chart drawn by hand in equal columns, a day each (`MirrorBars`): laid over it in its own pixels, the grey
 * faint enough to read through. Drawn only while the drop-down is on.
 */
export function ColumnUpdates({ google, plot, width, height }: { google: GoogleUpdates; plot: Plot; width: number; height: number }) {
  if (!google.on || !google.dates || !google.shown || width === 0) return null;
  const { days } = google.dates;
  const column = (plot.right - plot.left) / days.length;
  const share = { start: 0, middle: 0.5, end: 1 } as const;
  return (
    <svg className={`pointer-events-none absolute inset-0 ${LAYER.RAISED} overflow-visible`} width={width} height={height}>
      <g pointerEvents="auto">
        <LengthsDrawing
          google={google}
          on={google.on}
          xOf={(day, side) => (days.includes(day) ? plot.left + (days.indexOf(day) + share[side]) * column : null)}
          plot={plot}
          width={width}
          layer={(_zIndex, children) => children}
        />
      </g>
    </svg>
  );
}

/** Where a chart's plot sits, in its own pixels: `axis` is the line the logos stand on. */
export type Plot = { left: number; right: number; top: number; axis: number };

/** The grey each update ran for, behind the chart, its change above, and its logo at the foot of its first day. */
function LengthsDrawing({ google, on, xOf, plot, width, layer }: {
  google: GoogleUpdates;
  on: ChartUpdates;
  /** Where a drawn day stands along the axis. */
  xOf: (day: string, side: "start" | "middle" | "end") => number | null;
  plot: Plot;
  width: number;
  layer: (zIndex: number, children: ReactNode) => ReactNode;
}) {
  const told = on.together ?? on.lines[0];
  // Lines that can't be added up, such as clicks and visits: the change says which one it's for.
  const named = !on.together && on.lines.length > 1 ? shortName(told.noun) : "";
  const t = useTranslations("sites.googleUpdates");
  const { stretch, change: look, line: start } = GOOGLE_UPDATE_LOOK;
  const { left, right, top, axis } = plot;
  const { days, lasts, to: newest } = google.dates!;
  const anchors = days.flatMap((day) => {
    const x = xOf(day, "middle");
    return x === null ? [] : [{ day, x }];
  });
  const bands = placeBands(google.updates, anchors, { left, right, newest }, spotOf(days, lasts, xOf, { left, right }));
  const labels = placeChanges(bands.flatMap((band) => {
    const change = google.changes.get(band.update._id);
    const { during, before, moved } = change && told ? lineChange(told, change) : { during: null, before: null, moved: null };
    return moved === null ? [] : [{ id: band.update._id, words: moved === 0 ? t(during === before ? "noChange" : "aboutSame") : movedMark(moved, told.moves), name: named, middle: (band.from + band.to) / 2 }];
  }), { left, right });
  const rowsAbove = Math.max(1, ...labels.map((label) => label.row + 1));
  const { rowsAbove: roomFor, setRowsAbove } = google;
  // The plot moves down when a second row of changes is needed; where each falls along it stays the same.
  useLayoutEffect(() => {
    if (rowsAbove !== roomFor) setRowsAbove(rowsAbove);
  }, [rowsAbove, roomFor, setRowsAbove]);
  const openId = google.open?.update._id ?? null;
  return (
    <>
      {layer(DefaultZIndexes.grid + 1, (
        <g className="text-foreground" pointerEvents="none">
          {bands.map((band) => (
            <rect
              key={band.update._id}
              data-google-update-length=""
              x={band.from}
              y={top}
              width={band.to - band.from}
              height={axis - top}
              fill="currentColor"
              fillOpacity={openId === band.update._id ? stretch.openOpacity : stretch.opacity}
            />
          ))}
        </g>
      ))}
      {layer(MARKER_LAYER, (
        <>
        <GoogleUpdateMarks
          marks={bands.map((band) => ({ update: band.update, lineX: band.early ? null : band.from, logoX: band.logoX, stretch: { from: band.from, to: band.to } }))}
          top={top}
          axis={axis}
          openId={openId}
          label={google.markerLabel}
          onOpen={(mark) => google.setOpen({ update: mark.update, x: mark.logoX, y: axis, width, stretch: mark.stretch })}
          onClose={() => google.setOpen(null)}
        />
        <g className="text-foreground" pointerEvents="none">
          {/* A change a row up is joined to its grey, so it isn't read as its neighbour's. The lines go first, under every change. */}
          {labels.map((label) => (label.row > 0 ? (
            <line key={label.id} x1={label.middle} x2={label.middle} y1={top - label.row * look.row} y2={top} stroke="currentColor" strokeWidth={start.width} strokeOpacity={0.35} />
          ) : null))}
          {labels.map((label) => <ChangeText key={label.id} name={label.name} words={label.words} x={label.x} y={top - 4 - label.row * look.row} />)}
        </g>
        </>
      ))}
    </>
  );
}

/** A change above the plot: its arrow in the app's font, as JetBrains Mono's stands away from the number, and its number in JetBrains Mono. */
function ChangeText({ name, words, x, y }: { name: string; words: string; x: number; y: number }) {
  const { arrow, rest } = splitMark(words);
  const { size, arrow: room } = GOOGLE_UPDATE_LOOK.change;
  const start = x - changeWidth(words, name) / 2;
  const left = start + nameWidth(name);
  return (
    <text data-google-update-change="" y={y} fontSize={size} fill="currentColor" className="stroke-background" strokeWidth={4} paintOrder="stroke">
      {name ? <tspan x={start} className="font-sans">{name}</tspan> : null}
      {arrow ? <tspan x={left} className="font-sans">{arrow}</tspan> : null}
      <tspan x={left + (arrow ? room : 0)} className={arrow ? "font-mono" : "font-sans"}>{rest}</tspan>
    </text>
  );
}

type Mark = { update: GoogleUpdate; /** Null when it started before the chart does. */ lineX: number | null; logoX: number; stretch?: Stretch };

/**
 * The marks themselves, given where they go: each line from the plot's top to
 * the x-axis line, then each logo on its circle, centred on that line. The
 * card opens on hover, on focus and on a tap, and closes when the pointer or
 * focus leaves, or on Escape.
 */
export function GoogleUpdateMarks({ marks, top, axis, openId, label, onOpen, onClose }: {
  marks: Mark[];
  top: number;
  axis: number;
  openId: string | null;
  label: (update: GoogleUpdate) => string;
  onOpen: (mark: Mark) => void;
  onClose: () => void;
}) {
  const { line, logo, circle, circleEdgeOpacity } = GOOGLE_UPDATE_LOOK;
  const byMouse = (event: { pointerType: string }) => event.pointerType === "mouse";
  return (
    <g className="google-update-markers">
      <g className="text-foreground" pointerEvents="none">
        {marks.map((mark) => (mark.lineX === null ? null : (
          <line
            key={mark.update._id}
            data-google-update-line=""
            x1={mark.lineX}
            x2={mark.lineX}
            y1={top}
            y2={axis}
            stroke="currentColor"
            strokeWidth={line.width}
            strokeDasharray={line.dash}
            strokeOpacity={line.opacity}
          />
        )))}
      </g>
      {marks.map((mark) => (
        <g
          key={mark.update._id}
          role="button"
          tabIndex={0}
          aria-label={label(mark.update)}
          aria-expanded={openId === mark.update._id}
          className="cursor-pointer outline-none"
          onPointerEnter={(event) => (byMouse(event) ? onOpen(mark) : undefined)}
          onPointerLeave={(event) => (byMouse(event) ? onClose() : undefined)}
          onFocus={() => onOpen(mark)}
          onBlur={onClose}
          onClick={() => onOpen(mark)}
          onKeyDown={(event) => (event.key === "Escape" ? onClose() : undefined)}
        >
          <circle
            data-google-update-logo=""
            cx={mark.logoX}
            cy={axis}
            r={circle / 2}
            fill="var(--color-card)"
            stroke="currentColor"
            strokeWidth={1}
            strokeOpacity={circleEdgeOpacity}
            className="text-foreground"
          />
          <GoogleMark size={logo} x={mark.logoX - logo / 2} y={axis - logo / 2} />
        </g>
      ))}
    </g>
  );
}

/**
 * The open marker's card: the "G" and the title, when it started and
 * finished (or that it is still rolling out), and the description entered in
 * Admin — nothing else. Above the logo, kept inside the chart's edges.
 */
export function GoogleUpdateCard({ update, x, y, width: chartWidth }: OpenMarker) {
  const t = useTranslations("sites.googleUpdates");
  const { card, circle, cardLogo } = GOOGLE_UPDATE_LOOK;
  const width = Math.min(card.width, chartWidth);
  const left = Math.max(0, Math.min(x - width / 2, chartWidth - width));
  const dates = [
    t("started", { date: formatDay(update.startedOn) }),
    update.finishedOn ? t("finished", { date: formatDay(update.finishedOn) }) : t("rollingOut"),
  ].join(" · ");
  return (
    <div
      role="tooltip"
      data-google-update-card=""
      className={`pointer-events-none absolute ${LAYER.RAISED} -translate-y-full border border-border-dim bg-card shadow-lg`}
      style={{ left, top: y - circle / 2 - card.gap, width, padding: `${card.paddingY}px ${card.paddingX}px` }}
    >
      <div className="flex items-center gap-2">
        <GoogleMark size={cardLogo} />
        <span className="text-[13px] font-medium text-foreground">{update.title}</span>
      </div>
      <p className="mt-1 text-[12px] text-secondary">{dates}</p>
      <p className="mt-2 text-[12px] text-foreground">{update.description}</p>
    </div>
  );
}

/** Two dates as the card says them: "10 to 24 November", "20 October to 3 November", with the year where asked. */
function useSpanWords(): (from: string, to: string, withYear?: boolean) => string {
  const t = useTranslations("sites.googleUpdates");
  const locale = useLocale();
  return (from, to, withYear = false) => {
    const said = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "it" ? "it-IT" : "en-GB", { ...options, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    const last = said(to, { day: "numeric", month: "long", ...(withYear || !sameYear ? { year: "numeric" } : {}) });
    if (from === to) return last;
    const first = from.slice(0, 7) === to.slice(0, 7) ? said(from, { day: "numeric" }) : said(from, { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
    return t("span", { from: first, to: last });
  };
}

/**
 * The open marker's card while the drop-down is on: the update, its dates and how long it took, then what the chart's figure
 * was while it ran and on the days it's set against, and the change. Google's own words last. A chart of several figures has a
 * row for each. Beside the grey it tells of, never over it, where there's room on either side.
 */
export function UpdateLengthCard({ update, x, y, width: chartWidth, stretch, on, change, failed = false }: OpenMarker & { on: ChartUpdates; change: UpdateChange | null; failed?: boolean }) {
  const t = useTranslations("sites.googleUpdates");
  const locale = useLocale();
  const datesOf = useSpanWords();
  const { card, circle, cardLogo, lengthCard } = GOOGLE_UPDATE_LOOK;
  const width = Math.min(lengthCard.width, chartWidth);
  const after = stretch ? stretch.to + lengthCard.beside : 0;
  const ahead = stretch ? stretch.from - lengthCard.beside - width : 0;
  const left = stretch && after + width <= chartWidth ? after : stretch && ahead >= 0 ? ahead : Math.max(0, Math.min(x - width / 2, chartWidth - width));
  // A 1-day update is one that finished the day after it started, or the same day.
  const took = update.finishedOn ? Math.max(1, daysIn({ from: update.startedOn, to: update.finishedOn }) - 1) : null;
  // All of them together first, as it's the change over the chart.
  const lines = on.together && on.lines.length > 1 ? [on.together, ...on.lines] : on.lines;
  const read = change ? lines.map((line) => ({ line, ...lineChange(line, change) })) : [];
  // Both figures held. One with none before has no percentage, and both its figures still show.
  const known = read.filter((entry) => entry.during !== null && entry.before !== null);
  const everyADay = known.every(({ line }) => line.aDay);
  // "1 click", and "70 readers a day" for an average.
  const nounOf = (line: UpdateLine, value: number) => {
    const noun = line.say(value) === "1" ? forOne(line.noun, locale) : line.noun;
    return line.aDay ? t("aDay", { noun }) : noun;
  };
  return (
    <div
      role="tooltip"
      data-google-update-card=""
      className={`pointer-events-none absolute ${LAYER.RAISED} -translate-y-full border border-border-dim bg-card shadow-lg`}
      style={{ left, top: y - circle / 2 - card.gap, width, padding: `${card.paddingY}px ${card.paddingX}px` }}
    >
      <div className="flex items-center gap-2">
        <GoogleMark size={cardLogo} />
        <span className="text-[13px] font-medium text-foreground">{update.title}</span>
      </div>
      <p className="mt-1 text-[13px] text-secondary">
        {took === null ? t("stillRunning", { date: formatDay(update.startedOn) }) : t("took", { dates: datesOf(update.startedOn, update.finishedOn!, true), days: took })}
      </p>
      {on.source === "noDays" ? <p className="mt-2.5 border-t border-line pt-2.5 text-[13px] text-secondary">{t("noDays")}</p> : null}
      {failed ? <p className="mt-2.5 border-t border-line pt-2.5 text-[13px] text-secondary">{t("failed")}</p> : null}
      {change ? (
        <div className="mt-2.5 flex flex-col gap-1 border-t border-line pt-2.5 text-[13px]">
          {known.length === 0 ? <p className="text-secondary">{t("notHeld")}</p> : lines.length === 1 ? (
            <>
              {([["during", change.duringDays], ["before", change.beforeDays]] as const).map(([span, days]) => (
                <p key={span} className="flex items-baseline gap-2">
                  <span className="font-mono font-medium tabular-nums text-foreground">{lines[0].say(known[0][span]!)}</span>
                  <span className="text-secondary">{t(span === "during" && change.soFar ? "figureSoFar" : "figure", { noun: nounOf(lines[0], known[0][span]!), dates: datesOf(days.from, days.to) })}</span>
                </p>
              ))}
              {known[0].moved === null ? null : <p className="font-medium text-foreground">{movedWords(known[0], lines[0].moves)}</p>}
            </>
          ) : (
            <>
              <p className="text-secondary">{t(change.soFar ? "againstSoFar" : "against", { dates: datesOf(change.duringDays.from, change.duringDays.to), before: datesOf(change.beforeDays.from, change.beforeDays.to) })}</p>
              {known.map(({ line, during, before, moved }) => (
                <p key={line.key} className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 break-words text-secondary">{line.aDay && !everyADay ? t("aDay", { noun: line.noun }) : line.noun}</span>
                  <span className="font-mono tabular-nums text-foreground">{t("fromTo", { before: line.say(before!), during: line.say(during!) })}</span>
                  <span className="w-16 text-right font-mono tabular-nums text-foreground">{moved === null ? "–" : moved === 0 ? (line.moves === "places" ? "0.0" : "0%") : movedMark(moved, line.moves)}</span>
                </p>
              ))}
              {everyADay ? <p className="text-secondary">{t("eachADay")}</p> : null}
            </>
          )}
        </div>
      ) : null}
      <p className="mt-2.5 text-[12px] text-secondary">{update.description}</p>
    </div>
  );

  /** "▼ 20% fewer", "▲ 10% higher", "▲ 1.2 places higher". */
  function movedWords({ during, before, moved }: { during: number | null; before: number | null; moved: number | null }, moves: Moves): string {
    if (!moved) return t(during === before ? "noChange" : "aboutSame");
    const way = moves === "places" ? (moved > 0 ? "placesHigher" : "placesLower") : moves === "rate" ? (moved > 0 ? "higher" : "lower") : moved > 0 ? "more" : "fewer";
    return t(way, { change: movedMark(moved, moves) });
  }
}

/**
 * Where a dated chart sits: its drawing, and over it the open marker's card.
 * Each dated chart part wraps its chart in this.
 */
export function GoogleUpdateFrame({ google, children }: { google: GoogleUpdates; children: ReactNode }) {
  return (
    <div className="relative">
      {children}
      {google.ask ? <AskChanges ask={google.ask} /> : null}
      {google.open ? (google.on
        ? <UpdateLengthCard {...google.open} on={google.on} change={google.changes.get(google.open.update._id) ?? null} failed={google.failed} />
        : <GoogleUpdateCard {...google.open} />) : null}
    </div>
  );
}

/** The key's "G": 12px, inside the legend's own 14px swatch drawn on a 32-unit grid. */
function KeyMark() {
  const { keyLogo } = GOOGLE_UPDATE_LOOK;
  const size = (32 * keyLogo) / 14;
  return <GoogleMark size={size} x={(32 - size) / 2} y={(32 - size) / 2} />;
}

/** The key's entry, after the chart's own series. */
export function googleKeyEntry(label: string): LegendPayload {
  return { value: label, color: "var(--color-secondary)", dataKey: "google-update", legendIcon: <KeyMark /> as unknown as LegendPayload["legendIcon"] };
}

function GoogleUpdateLegend({ keyLabel, seriesShown, ...props }: DefaultLegendContentProps & { keyLabel: string; seriesShown: boolean }) {
  return <DefaultLegendContent {...props} payload={[...(seriesShown ? props.payload ?? [] : []), googleKeyEntry(keyLabel)]} />;
}

/**
 * The chart's legend with "Google update" at its end when a marker is on the
 * chart; without the chart's own series when it shows no legend of its own.
 */
export function googleLegend(google: GoogleUpdates, { seriesShown = true }: { seriesShown?: boolean } = {}) {
  return google.shown ? <GoogleUpdateLegend keyLabel={google.keyLabel} seriesShown={seriesShown} /> : undefined;
}

/** The key's entry drawn as the gains chart draws its own key, outside the chart. */
export function GoogleUpdateKey({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <GoogleMark size={GOOGLE_UPDATE_LOOK.keyLogo} />
      {label}
    </span>
  );
}
