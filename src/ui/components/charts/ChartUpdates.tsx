"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { FunctionArgs, FunctionReference } from "convex/server";
import { daysIn, type Days, type Moves, type Parts, type UpdateChange } from "@/convex/utils/updateChanges";
import { TABLE_PAGE_KEY, useSetSiteParams } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { Select } from "@/src/ui/components/screens/Select";

/**
 * How long each Google update ran and what the chart's own figures did while it did, on every chart over time
 * (docs/plans/active/google-update-lengths-plan-2026-12-19.md). A chart's card takes `updates`: with it, the card draws the
 * Google updates drop-down, and the chart inside draws the grey and the change while it's on
 * (`GoogleUpdateMarkers.tsx`). The drop-down opens on Off (Anthony, 19 December 2026: "we can default these to off") and is
 * kept in the page's address, one for each chart.
 */

/**
 * One line of a chart, and how its figure is worked out from its added-up parts and said: a count, or a count for every so
 * many of something (`per`), as a click-through rate is clicks for every 100 impressions.
 */
export type UpdateLine = {
  key: string;
  /** What the card calls it, as it's read in a sentence: "clicks", "Organic Search". */
  noun: string;
  moves: Moves;
  count: (parts: Parts) => number;
  per?: (parts: Parts) => number;
  /** What `per` counts for: 1 unless given. A rate is 100. */
  scale?: number;
  /** Said as an average a day, for a figure that can't be added up over days: how many keywords rank. */
  aDay?: boolean;
  say: (value: number) => string;
};

/** A line's figure over some days; null with nothing to set it per, or where its section holds none of it (not a number). */
export function figureOf(line: UpdateLine, parts: Parts, days: number): number | null {
  const count = line.count(parts);
  if (Number.isNaN(count)) return null;
  if (line.per) {
    const per = line.per(parts);
    return per > 0 ? ((line.scale ?? 1) * count) / per : null;
  }
  return line.aDay ? count / days : count;
}

/**
 * Lines of one figure added up, as the chart's one change: ticked channels' visits, ticked keywords' position weighed by
 * impressions. Only for lines that share nothing: lines that are each out of the same visits would count them once a line, so
 * such a chart gives its `together` itself (a page's Visitors chart by conversion, Brand and non-brand's share).
 */
export function together(lines: readonly UpdateLine[], noun: string): UpdateLine {
  const [first] = lines;
  const added = (of: (line: UpdateLine) => ((parts: Parts) => number) | undefined) => (parts: Parts) => lines.reduce((sum, line) => sum + (of(line)?.(parts) ?? 0), 0);
  return { ...first, key: "together", noun, count: added((line) => line.count), ...(first.per ? { per: added((line) => line.per) } : {}) };
}

type UpdatesQuery = FunctionReference<"query", "public", Record<string, unknown>, UpdateChange[]>;
type UpdatesAction = FunctionReference<"action", "public", Record<string, unknown>, UpdateChange[]>;

/** Where a chart's two totals for each update come from. The chart's own dates, `from` and `to`, are added to `args`. */
export type UpdatesSource =
  | { query: UpdatesQuery; args: Record<string, unknown> }
  /** Read a part at a time, or asked of Google as the chart's own lines are. */
  | { action: UpdatesAction; args: Record<string, unknown> }
  /** The page holds every day already: added up where it is. Null when a day asked for isn't held. */
  | { sum: (days: Days) => Parts | null; newest: string | null }
  /** The chart holds no figure for each day, only whole weeks or months: the grey and the dates show, and the card says why there's no change. */
  | "noDays";

/** A chart's updates: where its totals come from, and its lines. The change over the chart is the first line's, or all of them `together`. */
export type ChartUpdates = { source: UpdatesSource; lines: readonly UpdateLine[]; together?: UpdateLine };

/**
 * What a chart over time hands its card. "checks" is for a chart drawn from a check about once a month, which holds no
 * figure for each day and stays as it is (Anthony, 19 December 2026: "leave it off for thise charts").
 * `src/chart-updates-drift.test.ts` names each one.
 */
export type CardUpdates = ChartUpdates | "checks";

/**
 * A page that holds each day's figures itself: added up where they are. A day between its first and last with no row had
 * none; a day outside them isn't held.
 */
export function daysHere<Row>(rows: readonly Row[], dayOf: (row: Row) => string, partsOf: (row: Row) => Parts, { span, gaps = "none" }: { span?: Days; /** "missing" where a day with no row wasn't counted, rather than having none. */ gaps?: "none" | "missing" } = {}): UpdatesSource {
  const days = rows.map(dayOf).sort();
  const held = span ?? (days.length > 0 ? { from: days[0], to: days[days.length - 1] } : null);
  return {
    newest: held?.to ?? null,
    sum: ({ from, to }) => {
      if (!held || from < held.from || to > held.to) return null;
      const sum: Parts = {};
      const inside = rows.filter((row) => dayOf(row) >= from && dayOf(row) <= to);
      if (gaps === "missing" && inside.length < daysIn({ from, to })) return null;
      for (const row of inside) {
        for (const [name, value] of Object.entries(partsOf(row))) sum[name] = (sum[name] ?? 0) + value;
      }
      return sum;
    },
  };
}

/** The same for rows that each stand for a day, or for a week or month (`lastDay` past `day`), which can't be cut to an update's days. */
export function datedHere<Row extends { day?: string; lastDay?: string }>(rows: readonly Row[], partsOf: (row: Row) => Parts): UpdatesSource {
  return rows.every((row) => row.day !== undefined && (row.lastDay ?? row.day) === row.day) ? daysHere(rows, (row) => row.day!, partsOf) : "noDays";
}

/** A rate out of 100 with two decimals under 1%: 0.09% and 0.05% both said "0.1%" beside a fall of 42%. */
export const rateSaid = (value: number) => `${value.toFixed(value < 1 ? 2 : 1)}%`;

/** One line's figure from its parts ("0:visits"), by the line's place in what was asked. */
export const partOf = (line: number | string, name: string) => (parts: Parts): number => parts[`${line}:${name}`] ?? 0;

/** A plain count of one part, by its name. */
export const countLine = (key: string, noun: string, say: (value: number) => string, how: Partial<UpdateLine> = {}): UpdateLine => ({ key, noun, moves: "count", count: (parts) => parts[key] ?? 0, say, ...how });

/** A section's read of its updates' totals: each returns the same rows, from arguments of its own. */
export function updatesFrom<Query extends FunctionReference<"query", "public">>(query: Query, args: Omit<FunctionArgs<Query>, "from" | "to">): UpdatesSource {
  return { query: query as unknown as UpdatesQuery, args };
}

/** The same, through an action. */
export function updatesAsked<Action extends FunctionReference<"action", "public">>(action: Action, args: Omit<FunctionArgs<Action>, "from" | "to">): UpdatesSource {
  return { action: action as unknown as UpdatesAction, args };
}

type CardState = { on: boolean; updates: CardUpdates; menu: ReactNode; /** The chart's own name, so two on a page each hand the eye theirs. */ name?: string };
const ChartUpdatesContext = createContext<CardState | null>(null);

/** What the card around a chart says of its updates; null outside a card, or in one whose chart isn't over time. */
export const useCardUpdates = () => useContext(ChartUpdatesContext);

/** The drop-down, for the card's row of controls: nothing where the chart has none. */
export function ChartUpdatesMenu() {
  return useContext(ChartUpdatesContext)?.menu ?? null;
}

const ON = "on";

/**
 * Round a card whose chart runs over time: holds whether its updates are on, and the drop-down that says so. `name` keeps it
 * in the page's address; without one it lasts as long as the chart is on screen, as a chart in a chat answer isn't the page's.
 */
export function ChartUpdatesProvider({ updates, name, children }: { updates: CardUpdates; name?: string; children: ReactNode }) {
  if (updates === "checks") return <ChartUpdatesContext value={CHECKS}>{children}</ChartUpdatesContext>;
  return name === undefined ? <PassingUpdates updates={updates}>{children}</PassingUpdates> : <KeptUpdates updates={updates} name={name}>{children}</KeptUpdates>;
}
const CHECKS: CardState = { on: false, updates: "checks", menu: null };

function PassingUpdates({ updates, children }: { updates: ChartUpdates; children: ReactNode }) {
  const [on, setOn] = useState(false);
  return <SwitchedUpdates updates={updates} on={on} onChange={setOn}>{children}</SwitchedUpdates>;
}

function KeptUpdates({ updates, name, children }: { updates: ChartUpdates; name: string; children: ReactNode }) {
  const params = useSearchParams();
  const set = useSetSiteParams();
  const key = updatesKey(name);
  const page = params?.get(TABLE_PAGE_KEY) ?? null;
  // The table beside the chart stays on its page: this changes the chart alone.
  const change = useCallback((next: boolean) => set({ [key]: next ? ON : null, [TABLE_PAGE_KEY]: page }), [set, key, page]);
  return <SwitchedUpdates updates={updates} on={params?.get(key) === ON} onChange={change} name={key.slice("updates.".length)}>{children}</SwitchedUpdates>;
}

function SwitchedUpdates({ updates, on, onChange, name, children }: { updates: ChartUpdates; on: boolean; onChange: (on: boolean) => void; name?: string; children: ReactNode }) {
  const t = useTranslations("sites.googleUpdates");
  const state = useMemo<CardState>(() => ({
    on,
    updates,
    name,
    menu: (
      <Select
        aria-label={t("menu")}
        value={on ? ON : "off"}
        onChange={(next) => onChange(next === ON)}
        chip={{ label: t("menu"), choice: t(on ? "on" : "off"), changed: false }}
      >
        <option value="off">{t("off")}</option>
        <option value={ON}>{t("on")}</option>
      </Select>
    ),
  }), [on, updates, name, t, onChange]);
  return <ChartUpdatesContext value={state}>{children}</ChartUpdatesContext>;
}

/**
 * The address key of one chart's drop-down: each chart on a page keeps its own. A download's name can carry its dates, which
 * come off, or choosing other dates would switch the updates off.
 */
export const updatesKey = (name: string) => `updates.${name.toLowerCase().replace(/-?\d{4}-\d{2}-\d{2}(-to)?/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;
