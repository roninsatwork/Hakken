"use client";

import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { Figure, FigureNote } from "@/src/ui/components/screens/Figure";
import { Ring } from "@/src/ui/components/screens/Ring";
import { DayBars } from "@/src/ui/components/screens/DayBars";
import { CHART_SERIES_BLUE, CHART_SERIES_ROSE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { formatMonth, formatMonthInWords, formatNumber } from "../_components/siteFormat";
import { useSiteListHref, useSiteRecordHref } from "../_components/siteRecordLinks";
import { useSite, useSiteId } from "../_components/useSite";

type Point = FunctionReturnType<typeof api.siteCharts.siteSeries>[number]["points"][number];
type Extras = FunctionReturnType<typeof api.siteOverview.overviewExtras>;

/** A month inside a sentence: "September", or "November 2025" when it isn't this year. */
function monthWords(day: string): string {
  return day.startsWith(String(new Date().getUTCFullYear())) ? formatMonthInWords(day.slice(0, 7)) : formatMonth(day.slice(0, 7));
}

/** Every AI answer naming the website at a check, and every answer asked: the assistants' own counts added up. */
export function aiNamed(point: Point | null | undefined): { named: number; asked: number } | null {
  if (!point || point.ai.length === 0) return null;
  return point.ai.reduce((sum, engine) => ({ named: sum.named + engine.named, asked: sum.asked + engine.asked }), { named: 0, asked: 0 });
}

/**
 * A figure's change since the check before the dates: ▲ 5 more, with "Compared with September." in the box's (i). The kit's `ChangeLine` keeps the one rule for its colour, and the arrow carries the
 * meaning, so it never rests on the colour alone.
 */
function Versus({ now, then, thenDay }: { now: number | null | undefined; then: number | null | undefined; thenDay: string | null }) {
  const t = useTranslations("sites.overview.change");
  const tc = useTranslations("ui.change");
  if (now === null || now === undefined) return null;
  if (then === null || then === undefined || thenDay === null) return <ChangeLine by={null} against={t("nothing")} />;
  const by = Math.round(now - then);
  // Under the number, only the move; the month it's set against goes in the box's (i) (docs/design-system/components/Figure).
  return (
    <ChangeLine by={by} against={tc("against", { before: monthWords(thenDay) })}>
      {by === 0 ? tc("noChange") : tc(by > 0 ? "more" : "fewer", { change: formatNumber(Math.abs(by)) })}
    </ChangeLine>
  );
}

type YearValue = { month: string; value: number };

/** A figure in a card: its number, its change, a second figure under that, and its last 12 months as small upright bars (`DayBars`, since 18 December 2026). */
function YearFigure({ label, about, href, value, shown, then, thenDay, extra, year, colour }: {
  label: string;
  /** The whole name when `label` is its short form, said in the (i). */
  about?: string;
  href?: string;
  value: number | null | undefined;
  /** How the number reads, when not a plain count: "109 searches". */
  shown?: (value: number) => string;
  then: number | null | undefined;
  thenDay: string | null;
  extra?: string | null;
  year: YearValue[];
  colour: string;
}) {
  const t = useTranslations("sites.overview.cards");
  const write = shown ?? formatNumber;
  return (
    <Figure
      framed={false}
      label={label}
      about={about}
      href={href}
      value={value === null || value === undefined ? "–" : write(value)}
      detail={
        <span className="flex flex-col gap-0.5">
          <Versus now={value} then={then} thenDay={thenDay} />
          <FigureNote>{extra}</FigureNote>
        </span>
      }
      foot={year.length > 1 ? (
        <DayBars
          values={year.map((entry) => entry.value)}
          colour={colour}
          label={t("eachMonth", { name: label })}
          hover={{ days: year.map((entry) => formatMonth(entry.month)), figure: write, name: label }}
        />
      ) : undefined}
    />
  );
}

/** A strength out of 1,000, its ring at the figure's foot where the other figures have their bars. */
function StrengthFigure({ label, about, href, value, then, thenDay, colour }: {
  label: string;
  /** The whole name when `label` is its short form, said in the (i). */
  about?: string;
  href?: string;
  value: number | null;
  then?: number | null;
  thenDay?: string | null;
  colour: string;
}) {
  const t = useTranslations("sites.overview.cards");
  return (
    <Figure
      framed={false}
      label={label}
      about={about}
      href={href}
      value={value === null ? "–" : formatNumber(value)}
      detail={
        <span className="flex flex-col gap-0.5">
          {then !== undefined ? <Versus now={value} then={then} thenDay={thenDay ?? null} /> : null}
          <FigureNote>{t("ofThousand")}</FigureNote>
        </span>
      }
      foot={(
        <Ring
          value={value === null ? null : value / 1000}
          colour={colour}
          label={`${label}: ${value ?? "–"} ${t("ofThousand")}`}
          readout={{
            heading: label,
            rows: [
              { value: value === null ? "–" : formatNumber(value), label: t("ofThousand") },
              ...(then !== undefined && then !== null && thenDay ? [{ value: formatNumber(then), label: t("inMonth", { month: monthWords(thenDay) }) }] : []),
            ],
          }}
        />
      )}
    />
  );
}

/**
 * The Overview's top (docs/plans/active/visibility-overview-way-1-plan-2026-11-28.md, drawn and approved 28 November
 * 2026): two full-width cards, Search and AI answers, and Backlink profile. Each figure is the newest in the dates
 * chosen, beside the check before them, with its last 12 months as small bars under it (Anthony: "wanted what we had
 * but better laid out with more charts and graphs"). Paid searches, paid visits and each assistant's list left the top
 * at his word; Paid search's own pages came off on 30 November 2026 (paid-search-removal-2026-11-30.md).
 */
export function OverviewPanels({ latest, before, beforeAi = null, extras, year }: {
  latest: Point | null;
  before: Point | null;
  /** The check before the dates read on its own day, which carries its AI answers. */
  beforeAi?: Point | null;
  extras: Extras | undefined;
  /** The website's last 12 months, a point a month, for the small bars. */
  year: readonly Point[];
}) {
  const t = useTranslations("sites.overview.cards");
  const siteId = useSiteId();
  const site = useSite();
  const listHref = useSiteListHref(siteId);
  const recordHref = useSiteRecordHref(siteId);
  const thenDay = before?.day ?? null;
  const yearOf = (read: (point: Point) => number | null | undefined): YearValue[] => year.flatMap((point) => {
    const value = read(point);
    return value === null || value === undefined ? [] : [{ month: point.day.slice(0, 7), value }];
  });
  const keywordsOf = (point: Point | null | undefined) => point?.rankedKeywordsTotal ?? point?.keywords ?? null;
  const top3 = (latest?.allBands ?? latest?.bands)?.p01_03 ?? null;
  const named = aiNamed(latest);
  const namedBefore = aiNamed(beforeAi) ?? aiNamed(before);
  const aiPages = extras ? `${formatNumber(extras.aiOverviewPages)}${extras.aiOverviewCapped ? "+" : ""}` : null;

  return (
    <div className="flex flex-col gap-6">
      <ChartCard title={t("search.title")}>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <YearFigure
            label={t("search.keywords")}
            href={listHref("keywords")}
            value={keywordsOf(latest)}
            then={keywordsOf(before)}
            thenDay={thenDay}
            extra={top3 !== null ? t("search.top3", { count: formatNumber(top3) }) : null}
            year={yearOf(keywordsOf)}
            colour={SITE_SERIES_COLOURS[1]}
          />
          <YearFigure
            label={t("search.visitsShort")}
            about={t("search.visits")}
            // Never what the visits would be worth as adverts: a guess, not money anyone measured (decision 4 of
            // ask-hakken-every-chart-page-plan-2026-11-03.md; Anthony, 2026-11-03: "Yes, all of it").
            href={listHref("keywords/pages", { sort: "traffic" })}
            value={latest?.estimatedTraffic}
            then={before?.estimatedTraffic}
            thenDay={thenDay}
            year={yearOf((point) => point.estimatedTraffic)}
            colour={SITE_SERIES_COLOURS[0]}
          />
          <YearFigure
            label={t("search.overviewsShort")}
            about={t("search.overviews")}
            href={recordHref({ kind: "feature", feature: "ai_overview_reference" })}
            value={latest?.aiOverviewRefs}
            shown={(value) => t("search.searches", { count: formatNumber(value) })}
            then={before?.aiOverviewRefs}
            thenDay={thenDay}
            extra={aiPages !== null ? t("search.pagesLinked", { count: aiPages }) : null}
            year={yearOf((point) => point.aiOverviewRefs)}
            colour={CHART_SERIES_BLUE}
          />
          <YearFigure
            label={t("search.named")}
            href={listHref("ai/mentions")}
            value={named?.named}
            then={namedBefore?.named}
            thenDay={thenDay}
            // A website that asks nothing, a competitor, is named in answers to the owned site's questions: a count,
            // never "1 of 0" (4.8).
            extra={named ? (named.asked > 0 ? t("search.outOf", { count: formatNumber(named.asked) }) : null) : (site && !site.counts.questionsSetUp ? t("search.addQuestions") : null)}
            year={yearOf((point) => aiNamed(point)?.named)}
            colour={CHART_SERIES_ROSE}
          />
        </div>
      </ChartCard>

      <ChartCard title={t("links.title")}>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <StrengthFigure label={t("links.websiteStrengthShort")} about={t("links.websiteStrength")} href={listHref("backlinks/domains")} value={latest?.domainRank ?? null} then={before?.domainRank} thenDay={thenDay} colour={CHART_SERIES_VIOLET} />
          <StrengthFigure label={t("links.homeStrengthShort")} about={t("links.homeStrength")} href={recordHref({ kind: "page", page: "/" })} value={extras?.homePageRank ?? null} colour={CHART_SERIES_TEAL} />
          <YearFigure
            label={t("links.links")}
            // All backlinks came off with the Backlinks trim (backlinks-trim-2026-11-30.md): the links open the websites
            // they come from, as Website strength does.
            href={listHref("backlinks/domains")}
            value={latest?.backlinks}
            then={before?.backlinks}
            thenDay={thenDay}
            extra={latest?.brokenBacklinks !== undefined ? t("links.broken", { count: formatNumber(latest.brokenBacklinks) }) : null}
            year={yearOf((point) => point.backlinks)}
            colour={SITE_SERIES_COLOURS[4]}
          />
          <YearFigure
            label={t("links.linkingWebsitesShort")}
            about={t("links.linkingWebsites")}
            href={listHref("backlinks/domains")}
            value={latest?.referringDomains}
            then={before?.referringDomains}
            thenDay={thenDay}
            extra={latest?.linkingDomains !== undefined && latest.linkingDomains !== latest.referringDomains ? t("links.withSubdomains", { count: formatNumber(latest.linkingDomains) }) : null}
            year={yearOf((point) => point.referringDomains)}
            colour={SITE_SERIES_COLOURS[3]}
          />
        </div>
      </ChartCard>
    </div>
  );
}
