"use client";

import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { useSpanName } from "@/src/hooks/useSpanName";
import { formatDay, formatNumber } from "../../sites/_components/siteFormat";
import { LiveProblem, partHeldSaid, type LiveProblemKind } from "./SearchConsoleNotices";
import { formatPosition, formatRate } from "./searchConsoleFormat";
import { useLiveAsk } from "./searchConsoleRecords";
import type { CalendarPeriod } from "@/convex/utils/calendarPeriods";
import {
  countryArg,
  useResultKind,
  useSearchConsoleCountry,
  useSearchConsolePeriodWords,
  periodArg, useSearchConsoleRange,
  useSearchConsoleSiteId,
  useSearchConsoleStatus,
  type ResultKind,
} from "./useSearchConsole";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

type Figures = { clicks: number; impressions: number; ctr: number; position: number };
type Day = Figures & { day: string };

/** A website's figures for some dates: each day, the totals, the same days before (null when not held), and the clicks Google names (null when not known). */
export type SiteFigures = { days: Day[]; totals: Figures | null; previous: Figures | null; named: number | null; daysBefore?: Day[] };

const NO_FIGURES: SiteFigures = { days: [], totals: null, previous: null, named: null };

/**
 * A website's figures for some dates in the country chosen
 * (search-console-plan.md §16): read from what is kept — all countries', or
 * a country the website keeps ready — or, for any other country, asked of
 * Google (`searchConsoleLiveDays`), which names no clicks. Undefined while
 * loading; `problem` when Google could not answer, and `retry` to ask again.
 */
export function useSiteFiguresFor(ask: { siteId: Id<"companyWebsites">; searchType: ResultKind; from: string; to: string; period?: CalendarPeriod } | null): {
  figures: SiteFigures | undefined;
  problem: LiveProblemKind | null;
  retry: () => void;
} {
  const [country] = useSearchConsoleCountry();
  const kept = useQuery(api.searchConsoleReads.searchConsolePerformance, ask ? { ...ask, ...countryArg(country) } : "skip");
  const live = useLiveAsk(api.searchConsoleReads.searchConsoleLiveDays, ask && country && kept?.live ? { ...ask, country } : null);
  if (!kept?.live) return { figures: kept, problem: null, retry: live.retry };
  if (live.answer === undefined) return { figures: undefined, problem: null, retry: live.retry };
  if (!live.answer.ok) return { figures: NO_FIGURES, problem: live.answer.problem, retry: live.retry };
  return { figures: live.answer, problem: null, retry: live.retry };
}

/**
 * What the dates chosen are set against, for the middle of a sentence, as the redone boxes say it (Classifications,
 * Tracked pages): a whole month by its name, "October", else the period's own words, "the 3 months before".
 */
function useInBefore(): string {
  const status = useSearchConsoleStatus();
  const range = useSearchConsoleRange(status?.connection?.newestDay);
  const { before } = useSearchConsolePeriodWords(range.period);
  return useSpanName()(range.before) ?? before;
}

/**
 * A figure against the dates before, in the redone boxes' words (`searchConsole.services.boxes`, as Classifications and
 * Tracked pages say it): 5% more than October, 0.1 points lower than October, no change since October, or that those
 * days are not held yet. They had said "on the month before", the month unnamed (data audit, 16 December 2026). The
 * sentence starts with its arrow; its colour is the kit's one rule (`ChangeLine`).
 *
 * `by` is now − before, or null when the days before are not held; `write` writes the size of the move (a count, a per
 * cent, a number of points); a move smaller than `still` reads as no move. `points` for a rate's move, said higher or
 * lower; `neutral` for a figure whose rise is not good news; `isNew` for one Google did not show at all in the days
 * before, a rise from nothing.
 */
export function DaysBeforeChange({ by, write, neutral = false, still = 0, isNew = false, points = false }: {
  by: number | null;
  /** The days shown, as callers still pass them: the line now says what the date menu's period is set against instead (calendar-periods-plan.md). */
  days?: number;
  write: (change: number) => string;
  neutral?: boolean;
  still?: number;
  isNew?: boolean;
  points?: boolean;
}) {
  const t = useTranslations("searchConsole.figures");
  const status = useSearchConsoleStatus();
  const range = useSearchConsoleRange(status?.connection?.newestDay);
  const before = useInBefore();
  // What the period is set against, older than Google keeps, says so, not that Hakken hasn't collected it (phase 9).
  const beforeFrom = range.before.from;
  // Days before the first Google holds for the website, once its 16 months are in (never while they're still coming), name
  // that day: morehandles.co.uk's Last 6 months said "The days before aren't held yet" against December 2025 to June 2026,
  // and Google holds its figures from 23 April 2026 (Anthony, 17 December 2026: "yes agree"). Where the notice over the
  // page names it already, the boxes say only that there's nothing to compare with, so it isn't said four times.
  const siteId = useSearchConsoleSiteId();
  const firstHeld = useQuery(
    api.searchConsoleSpans.searchConsoleFirstDayHeld,
    by === null && status?.connection?.historyDone && status.connection.historyWhole && range.days > 0 && !range.waiting ? { siteId, from: beforeFrom, to: range.to } : "skip",
  );
  const tc = useTranslations("ui.change");
  // Under the number, only the move; what it's set against goes in the box's (i) (docs/design-system/components/Figure).
  const against = tc("against", { before });
  if (isNew) return <ChangeLine by={1} against={t("new")}>{tc("new")}</ChangeLine>;
  if (by === null) {
    if (status && beforeFrom < status.historyFrom) return <ChangeLine by={null} against={t("beforeTooOld")} />;
    if (firstHeld && firstHeld.day > beforeFrom) {
      if (partHeldSaid(range.from, firstHeld.day)) return <ChangeLine by={null} against={t("nothingBefore", { before })} />;
      return <ChangeLine by={null} against={t("heldFrom", { day: formatDay(firstHeld.day), before })} />;
    }
    return <ChangeLine by={null} against={t("noBefore")} />;
  }
  if (by === 0 || Math.abs(by) < still) return <ChangeLine by={0} against={against}>{tc("noChange")}</ChangeLine>;
  const size = Math.abs(by);
  const words = points ? (by > 0 ? "higher" : "lower") : by > 0 ? "more" : "fewer";
  return <ChangeLine by={by} neutral={neutral} against={against}>{tc(words, { change: write(size), count: size })}</ChangeLine>;
}

/** A move too small to be one, after the sums of rates. */
const ROUNDING = 1e-9;

/**
 * A click-through rate's move under this many points reads as the same, as Classifications' box does: written to one
 * place, a smaller one showed a fall of 0.0 points (Ronins' November against October, data audit 16 December 2026).
 */
const CTR_STILL = 0.05;

/**
 * The four headline figures of a website, a search or a page — clicks,
 * impressions, click-through rate and Google's average position — each
 * against the same number of days before when those days are held, the
 * arrow carrying the meaning and colour only repeating it.
 */
export function SearchConsoleFigures({ totals, previous, days, isNew = false }: {
  totals: Figures | null;
  previous: Figures | null;
  days: number;
  /** A search or page Google did not show at all in the days before. */
  isNew?: boolean;
}) {
  const t = useTranslations("searchConsole.figures");
  const before = useInBefore();
  const growth = (before: number) => (change: number) => (before > 0 ? formatRate(change / before) : formatNumber(change));
  const against = (now: number, before: number | undefined) => (before === undefined ? null : now - before);
  const tc = useTranslations("ui.change");
  const positionChange = () => {
    if (isNew) return <ChangeLine by={1} against={t("new")}>{tc("new")}</ChangeLine>;
    if (!previous || !totals) return <DaysBeforeChange by={null} write={formatPosition} />;
    // Lower is better: the change is how many places it rose.
    const change = previous.position - totals.position;
    const against = tc("against", { before });
    if (Math.abs(change) < 0.05) return <ChangeLine by={0} against={against}>{tc("noChange")}</ChangeLine>;
    const size = Math.abs(change);
    return <ChangeLine by={change} against={against}>{tc(change > 0 ? "better" : "worse", { change: formatPosition(size), count: size })}</ChangeLine>;
  };
  return (
    <FigureRow>
      <Figure
        label={t("clicks")}
        value={formatNumber(totals?.clicks ?? 0)}
        detail={<DaysBeforeChange isNew={isNew} by={against(totals?.clicks ?? 0, previous?.clicks)} days={days} still={ROUNDING} write={growth(previous?.clicks ?? 0)} />}
      />
      <Figure
        label={t("impressions")}
        value={formatNumber(totals?.impressions ?? 0)}
        detail={<DaysBeforeChange isNew={isNew} by={against(totals?.impressions ?? 0, previous?.impressions)} days={days} still={ROUNDING} write={growth(previous?.impressions ?? 0)} />}
      />
      <Figure
        label={t("ctrShort")} about={t("ctr")}
        value={formatRate(totals?.ctr ?? null)}
        detail={
          <DaysBeforeChange
            isNew={isNew}
            by={against((totals?.ctr ?? 0) * 100, previous ? previous.ctr * 100 : undefined)}
            days={days}
            still={CTR_STILL}
            points
            write={formatPosition}
          />
        }
      />
      <Figure label={t("position")} value={formatPosition(totals?.position ?? null)} about={t("positionNote")} detail={positionChange()} />
    </FigureRow>
  );
}

/**
 * The website's four headline figures for the dates chosen, against the days
 * before: the hero boxes above the Keywords and Pages lists (§13.1). Read
 * from the website's day totals — the rare searches Google hides included —
 * in the country chosen.
 */
export function SearchConsoleSiteFigures() {
  return <SiteFiguresBoxes read={useSearchConsoleSiteFigures()} />;
}

/** The website's figures for the dates, kind of result and country chosen: the boxes' read, for a page that draws more from it (Keywords' chart). */
export function useSearchConsoleSiteFigures() {
  const siteId = useSearchConsoleSiteId();
  const status = useSearchConsoleStatus();
  const [kind] = useResultKind();
  const range = useSearchConsoleRange(status?.connection?.newestDay);
  return useSiteFiguresFor(status?.connection?.newestDay ? { siteId, searchType: kind, from: range.from, to: range.to, ...periodArg(range) } : null);
}

/** The four boxes from a read the page already holds (`useSearchConsoleSiteFigures`). */
export function SiteFiguresBoxes({ read }: { read: ReturnType<typeof useSiteFiguresFor> }) {
  const status = useSearchConsoleStatus();
  const range = useSearchConsoleRange(status?.connection?.newestDay);
  const { figures, problem, retry } = read;
  if (problem) return <LiveProblem problem={problem} retry={retry} />;
  if (figures === undefined) return <LoadingBlock className="h-[104px]" />;
  return <SearchConsoleFigures totals={figures.totals} previous={figures.previous} days={range.days} />;
}
