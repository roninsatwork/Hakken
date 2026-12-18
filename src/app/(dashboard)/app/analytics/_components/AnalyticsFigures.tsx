"use client";

import { useTranslations } from "next-intl";
import { Figure, FigureNote, FigureRow } from "@/src/ui/components/screens/Figure";
import { Change, ChangeLine } from "@/src/ui/components/screens/Change";
import { formatNumber } from "../../sites/_components/siteFormat";
import { changeOf, formatPercent, formatPerVisit, formatTime } from "./analyticsFormat";
import { usePeriod, periodWord } from "./useAnalytics";

type Figures = {
  visits: number;
  engaged: number;
  views: number;
  people: number;
  newPeople: number;
  /** Seconds the visits lasted, all told. */
  length: number;
  conversions: number;
};

/**
 * The change on the span before, as a box says it under its number: "▲ 8.4% more", or nothing under it when there's
 * nothing to compare. What it's set against, "Compared with September.", goes in the box's (i)
 * (docs/design-system/components/Figure). `lowerIsBetter` for a count where fewer is the good news — Products' products
 * added and never bought (products-screen-4-plan-2026-11-02.md) — so its colour says so; the words stay the same.
 * `named` is the span before by its own name where it has one ("September"), else the period's own words ("the month
 * before").
 */
export function BeforeLine({ now, before, lowerIsBetter = false, named }: { now: number; before: number | null | undefined; lowerIsBetter?: boolean; named?: string }) {
  const t = useTranslations("googleAnalytics.figures");
  const tc = useTranslations("ui.change");
  const against = useAgainst(named);
  const change = changeOf(now, before);
  if (change === null) return <ChangeLine by={null} against={t("nothingBefore")} />;
  const words = change === 0 ? tc("noChange") : tc(change > 0 ? "more" : "fewer", { change: formatPercent(Math.abs(change)) });
  return <ChangeLine by={lowerIsBetter ? -change : change} against={against}>{words}</ChangeLine>;
}

/** "Compared with September.": the span before, by its own name where it has one, for a box's (i). */
function useAgainst(named: string | undefined): string {
  const tc = useTranslations("ui.change");
  const tf = useTranslations("googleAnalytics.filters");
  const [period] = usePeriod();
  return tc("against", { before: named ?? tf(`before.${periodWord(period)}`) });
}

/** A figure a visit — pages, seconds — on the span before, as its own move ("▲ 0.1"); a rate in points. Visitors' visits a person too. */
export function PerVisitLine({ now, before, format, points = false, lowerIsBetter = false, named }: {
  now: number | null;
  before: number | null;
  format: (value: number) => string;
  points?: boolean;
  lowerIsBetter?: boolean;
  /** The span before by its own name ("September"), for the (i). */
  named?: string;
}) {
  const t = useTranslations("googleAnalytics.figures");
  const tc = useTranslations("ui.change");
  const against = useAgainst(named);
  if (now === null || before === null) return <ChangeLine by={null} against={t("nothingBefore")} />;
  const by = Math.round((now - before) * (points ? 1000 : 10)) / (points ? 1000 : 10);
  const size = Math.abs(by);
  const words = by === 0
    ? tc("noChange")
    : points ? tc(by > 0 ? "higher" : "lower", { change: format(size), count: size }) : tc(by > 0 ? "up" : "down", { change: format(size) });
  return <ChangeLine by={lowerIsBetter ? -by : by} against={against}>{words}</ChangeLine>;
}

const perVisit = (total: number, visits: number) => (visits > 0 ? total / visits : null);

/**
 * Overview's figures (§5; §18.2 board 13): page views before money (GA26) —
 * visits, page views, people and engaged visits; then visit length, pages a
 * visit and bounce rate (GA25); and conversions, leading to the Conversions
 * page — never their money (Anthony, 2026-11-03: "Take money off"). Each
 * against the span before.
 */
export function AnalyticsFigures({ now, before, conversionsHref, counting }: {
  now: Figures;
  before: Figures | null;
  conversionsHref: string;
  /** Whether anything counts as a conversion: without, conversions say so. */
  counting: boolean;
}) {
  const t = useTranslations("googleAnalytics.figures");
  const engagedRate = now.visits > 0 ? now.engaged / now.visits : null;
  const engagedChange = changeOf(now.engaged, before?.engaged);
  const viewsChange = changeOf(now.views, before?.views);
  const peopleChange = changeOf(now.people, before?.people);
  const bounce = (figures: Figures | null) => (figures && figures.visits > 0 ? 1 - figures.engaged / figures.visits : null);
  const share = (by: number | null) => (by !== null ? <Change by={Math.round(by * 1000) / 10} format={(value) => `${value.toFixed(1)}%`} /> : null);
  return (
    <FigureRow>
      <Figure label={t("visits")} value={formatNumber(now.visits)} detail={<BeforeLine now={now.visits} before={before?.visits} />} />
      <Figure
        label={t("views")}
        value={formatNumber(now.views)}
        detail={<><FigureNote>{t("viewsLine")}</FigureNote>{share(viewsChange)}</>}
      />
      <Figure
        label={t("people")}
        value={formatNumber(now.people)}
        detail={<><FigureNote>{t("newShare", { rate: formatPercent(now.people > 0 ? now.newPeople / now.people : null) })}</FigureNote>{share(peopleChange)}</>}
      />
      <Figure
        label={t("engaged")}
        value={formatNumber(now.engaged)}
        detail={<><FigureNote>{t("ofVisits", { rate: formatPercent(engagedRate) })}</FigureNote>{share(engagedChange)}</>}
      />
      <Figure
        label={t("length")}
        value={formatTime(perVisit(now.length, now.visits))}
        detail={<PerVisitLine now={perVisit(now.length, now.visits)} before={before ? perVisit(before.length, before.visits) : null} format={formatTime} />}
      />
      <Figure
        label={t("pagesPerVisit")}
        value={formatPerVisit(perVisit(now.views, now.visits))}
        detail={<PerVisitLine now={perVisit(now.views, now.visits)} before={before ? perVisit(before.views, before.visits) : null} format={(value) => value.toFixed(1)} />}
      />
      <Figure
        label={t("bounce")}
        value={formatPercent(bounce(now))}
        detail={(
          <>
            <FigureNote>{t("bounceLine")}</FigureNote>
            <PerVisitLine now={bounce(now)} before={bounce(before)} format={(value) => (value * 100).toFixed(1)} points lowerIsBetter />
          </>
        )}
      />
      <Figure
        label={t("conversions")}
        href={conversionsHref}
        value={counting ? formatNumber(now.conversions) : "–"}
        detail={counting ? <BeforeLine now={now.conversions} before={before?.conversions} /> : <span className="text-[12px] text-muted">{t("nothingCounted")}</span>}
      />
    </FigureRow>
  );
}
