"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Figure } from "@/src/ui/components/screens/Figure";
import { Meter } from "@/src/ui/components/screens/Meter";
import { Select } from "@/src/ui/components/screens/Select";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import {
  CHART_SERIES_BLUE,
  CHART_SERIES_ORANGE,
  CHART_SERIES_SLATE,
  CHART_SERIES_VIOLET,
} from "@/src/ui/components/charts/chartPalette";
import { KindBars } from "../../_components/KindBars";
import { usePageKinds } from "../../_components/usePageKinds";
import { RecordLinkCell } from "../_components/SiteCells";
import { heldIcon } from "../_components/siteGroups";
import { MarkedHost } from "../_components/SiteMark";
import { HoverArea, useHoverReadout } from "../_components/HoverReadout";
import { SiteChartCard } from "../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteScatterChart, type SiteScatterGroup } from "@/src/ui/components/charts/SiteCharts";
import { formatDayInWords, formatNumber, toCsv } from "../_components/siteFormat";
import { useSiteListHref, useSiteRecordHref } from "../_components/siteRecordLinks";
import { useSite, useSiteId } from "../_components/useSite";
import { isPartHeld } from "../_components/SiteCoverage";

type Point = FunctionReturnType<typeof api.siteCharts.siteSeries>[number]["points"][number];
type Extras = FunctionReturnType<typeof api.siteOverview.overviewExtras>;

/**
 * The visits a panel's shares are of: the whole site's, as estimated across
 * everything it ranks for, when the list holds only part of it — the rest
 * then named, outside the searches held (sites-data-completeness-plan.md,
 * §4.D4) — else the visits held.
 */
function useVisitsOf(held: number): { of: number; outside: number | null } {
  const coverage = useSite()?.coverage;
  const whole = isPartHeld(coverage) && coverage?.visits.total ? Math.max(coverage.visits.total, held) : null;
  // The visits held can pass the site's own estimate, worked out apart: then nothing is left outside.
  return { of: whole ?? held, outside: whole !== null && whole > held ? whole - held : null };
}

/** A share as a whole percentage, or "under 1%" for a sliver that isn't nothing (the writing guide: round it). */
function percent(part: number, whole: number): string {
  if (whole <= 0 || part <= 0) return "0%";
  const share = (part / whole) * 100;
  return share < 1 ? "under 1%" : `${Math.round(share)}%`;
}

/**
 * The Overview's sections under its charts (drawn and agreed 2026-09-25, each on its own row "to allow more space to
 * read the information"; redrawn 28 November 2026, docs/plans/active/visibility-overview-way-1-plan-2026-11-28.md): the
 * ranking pages by classification or by the visits each brings, the searches by what they are for, and every website
 * the company tracks. Each from the newest check, so none follows the dates chosen; each opens the records behind it.
 */
export function OverviewSections({ latest, extras }: { latest: Point | null; extras: Extras | undefined }) {
  return (
    <>
      <RankingPages extras={extras} />
      <BrandedSearches latest={latest} />
      <TrackedWebsites extras={extras} />
    </>
  );
}

const VISIT_BANDS = ["none", "to100", "to1000", "to10000", "over10000"] as const;

/**
 * The ranking pages in one chart (Anthony, 28 November 2026: "pages by search and classification can we merge into one
 * chart with drop down selectors"): split by classification (or Hakken's page types, before the website has
 * classifications of its own; page-groups-plan.md, decision 2) or by the visits a month each page brings. Each row has
 * a bar for its share of the pages and one for its share of the visits, picked in a Show tick list, answers the
 * pointer with its numbers, and opens its pages (Anthony, 2026-09-25: the bars looked "weedy and thin", and "we need
 * hover states").
 */
function RankingPages({ extras }: { extras: Extras | undefined }) {
  const t = useTranslations("sites.overview.rankingPages");
  const to = useTranslations("sites.overview");
  const tr = useTranslations("sites.overview.readout");
  const tc = useTranslations("sites.common");
  const siteId = useSiteId();
  const site = useSite();
  const listHref = useSiteListHref(siteId);
  const pageKinds = usePageKinds(siteId);
  const [split, setSplit] = useState<"classification" | "visits">("classification");
  const [shown, setShown] = useState<string[]>(["pages", "visits"]);
  const pages = extras?.pages;
  const visitsOf = useVisitsOf(pages?.visits ?? 0);
  const partHeld = isPartHeld(site?.coverage);
  // Each row: a page type or, once the website has classifications, a classification or Not sorted; else a visits band.
  const rows = split === "classification"
    ? (pages?.classified ?? (pages?.kinds ?? []).map((row) => ({ kind: row.pageType as string, pages: row.pages, visits: row.visits })))
      .map((row) => ({ key: row.kind, label: pageKinds.label(row.kind), href: listHref("keywords/pages", { type: row.kind }), pages: row.pages, visits: row.visits }))
    : VISIT_BANDS.map((band) => {
      const row = pages?.visitBands.find((entry) => entry.band === band) ?? { band, pages: 0, visits: 0 };
      return { key: band, label: t(`bands.${band}`), href: listHref("keywords/pages", { sort: "traffic" }), pages: row.pages, visits: row.visits };
    });
  const day = site?.latestDay ? formatDayInWords(site.latestDay) : "";

  return (
    <SiteChartCard
      dated={false}
      title={t("title")}
      hint={pages ? t(partHeld ? "hintHeld" : "hint", { count: formatNumber(pages.total), day }) : undefined}
      exportName={`${site?.host ?? "site"}-ranking-pages-by-${split}`}
      csv={() => toCsv(
        [split === "classification" ? tc("classification") : t("visitsGroup"), t("pages"), t("pagesShare"), t("visits"), t("visitsShare")],
        rows.map((row) => [row.label, row.pages, percent(row.pages, pages?.total ?? 0), Math.round(row.visits), percent(row.visits, visitsOf.of)]),
      )}
      enoughData={rows.length > 0 && (pages?.total ?? 0) > 0}
      controls={
        <div className="flex flex-wrap items-center gap-3">
          <Select chip={{ label: `${t("splitBy")}: ${t(`split.${split}`)}` }} aria-label={t("splitBy")} value={split} onChange={(next) => setSplit(next as "classification" | "visits")}>
            <option value="classification">{t("split.classification")}</option>
            <option value="visits">{t("split.visits")}</option>
          </Select>
          <TickSelect label={t("show")} everyWord="" changed={false} choices={[{ key: "pages", label: t("pages") }, { key: "visits", label: t("visits") }]} ticked={shown} onChange={setShown} />
        </div>
      }
    >
      <KindBars
        colours={[CHART_SERIES_BLUE, CHART_SERIES_ORANGE]}
        shown={[shown.includes("pages"), shown.includes("visits")]}
        rows={rows.map((row) => ({
          key: row.key,
          label: row.label,
          href: row.href,
          shares: [row.pages / Math.max(1, pages?.total ?? 1), row.visits / Math.max(1, visitsOf.of)],
          line: t("row", { count: row.pages, visitsShare: percent(row.visits, visitsOf.of) }),
          readout: [
            { value: formatNumber(row.pages), label: tr("pages", { count: row.pages, share: percent(row.pages, pages?.total ?? 0) }) },
            { value: formatNumber(Math.round(row.visits)), label: tr("visits", { share: percent(row.visits, visitsOf.of) }) },
          ],
        }))}
      >
        {pages?.capped ? <p className="px-2 text-[12px] text-muted">{t("capped", { count: formatNumber(pages.total) })}</p> : null}
        {visitsOf.outside !== null ? <p className="px-2 text-[12px] text-muted">{to("outsideHeld", { share: percent(visitsOf.outside, visitsOf.of) })}</p> : null}
      </KindBars>
    </SiteChartCard>
  );
}

const GROUPS = [
  { key: "branded", intent: "BRANDED", colour: CHART_SERIES_ORANGE },
  { key: "buying", intent: "BUYING", colour: CHART_SERIES_BLUE },
  { key: "researching", intent: "RESEARCHING", colour: CHART_SERIES_VIOLET },
  { key: "other", intent: null, colour: CHART_SERIES_SLATE },
] as const;

/** The visits by what the searches bringing them are for: naming the brand, ready to buy, researching, the rest. */
function BrandedSearches({ latest }: { latest: Point | null }) {
  const day = latest?.day ? formatDayInWords(latest.day) : "";
  const t = useTranslations("sites.overview.branded");
  const tr = useTranslations("sites.overview.readout");
  const { hover, bind } = useHoverReadout<(typeof GROUPS)[number]["key"]>();
  const siteId = useSiteId();
  const site = useSite();
  const listHref = useSiteListHref(siteId);
  const to = useTranslations("sites.overview");
  const split = latest?.intentSplit ?? null;
  const held = split ? GROUPS.reduce((sum, group) => sum + split[group.key].visits, 0) : 0;
  // Of the whole site's visits, the rest named, for a list held in part (§4.D4).
  const { of: total, outside } = useVisitsOf(held);

  return (
    <SiteChartCard
      dated={false}
      title={t("title")}
      hint={split ? t(outside !== null ? "hintHeld" : "hint", { visits: formatNumber(total), day }) : undefined}
      exportName={`${site?.host ?? "site"}-branded-and-other-searches`}
      csv={() => toCsv(
        [t("group"), t("searches"), t("visits"), t("share")],
        split
          ? [
            ...GROUPS.map((group) => [t(`groups.${group.key}`), split[group.key].searches, Math.round(split[group.key].visits), percent(split[group.key].visits, total)]),
            ...(outside !== null ? [[to("outsideGroup"), null, Math.round(outside), percent(outside, total)]] : []),
          ]
          : [],
      )}
      enoughData={split !== null && total > 0}
    >
      {split ? (
        <div className="flex flex-col gap-5">
          <HoverArea
            hover={hover}
            readout={(key) => {
              const group = GROUPS.find((entry) => entry.key === key);
              if (!group) return null;
              return (
                <ChartTooltipSurface heading={t(`groups.${group.key}`)}>
                  <ChartTooltipRow colour={group.colour} value={formatNumber(Math.round(split[group.key].visits))} label={tr("visits", { share: percent(split[group.key].visits, total) })} />
                  <ChartTooltipRow colour={group.colour} value={formatNumber(split[group.key].searches)} label={tr("searches", { count: split[group.key].searches })} />
                </ChartTooltipSurface>
              );
            }}
          >
            {/* The kit's Meter in parts, each group its share of the visits; the rest of the site's, outside the list, left as the track. */}
            <Meter
              size="lg"
              parts={[
                ...GROUPS.map((group) => ({ key: group.key, share: split[group.key].visits / total, colour: group.colour })),
                ...(outside !== null ? [{ key: "outside", share: outside / total }] : []),
              ]}
              lit={hover?.key ?? null}
              bind={(key) => bind(key as (typeof GROUPS)[number]["key"])}
            />
          </HoverArea>
          <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
            {GROUPS.map((group) => (
              // The kit's figure, inside the card; the dot beside the share is the bar's key above.
              <Figure
                key={group.key}
                framed={false}
                label={t(`groups.${group.key}`)}
                href={group.intent ? listHref("keywords", { intent: group.intent }) : undefined}
                value={(
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2" style={{ background: group.colour }} aria-hidden="true" />
                    {percent(split[group.key].visits, total)}
                  </span>
                )}
                detail={(
                  <span className="text-secondary">
                    {t("row", { visits: formatNumber(split[group.key].visits), searches: formatNumber(split[group.key].searches) })}
                  </span>
                )}
              />
            ))}
          </div>
          {outside !== null ? <p className="text-[12px] text-muted">{to("outsideHeld", { share: percent(outside, total) })}</p> : null}
        </div>
      ) : null}
    </SiteChartCard>
  );
}

/**
 * Every website the company tracks for this one, all of them (Anthony, 2026-09-25: "why all the competitors korda tackle
 * has are not listed here"): where each sits beside it, then the list. Called Your tracked websites, as Visibility
 * names them (Anthony, 2026-11-27: "a rival is just a tracked website"). The websites only found ranking for the same
 * searches are one click on, in Organic competitors.
 *
 * Two counts of the same websites in a Count menu, once a switch (Anthony, 2026-09-26: "a toggler to show traffic too",
 * and 28 November 2026, menus not switches). **Searches**: how many searches each ranks for and shares with the site,
 * most shared first. **Visits**: the visits each gets, and the site's own visits from the searches both rank for, most
 * visits first. The chart draws every website at its totals either way.
 */
type CompetitorView = "searches" | "visits";

function TrackedWebsites({ extras }: { extras: Extras | undefined }) {
  const t = useTranslations("sites.overview.tracked");
  const siteId = useSiteId();
  const site = useSite();
  const listHref = useSiteListHref(siteId);
  const recordHref = useSiteRecordHref(siteId);
  const [view, setView] = useState<CompetitorView>("searches");
  const visitsView = view === "visits";
  const competitors = extras?.competitors;
  const bySearches = competitors?.rivals ?? [];
  // Visits: the most visits in all first, as a market's leaders are read.
  const rivals = visitsView
    ? [...bySearches].sort((left, right) => (right.visits ?? -1) - (left.visits ?? -1) || (right.keywords ?? -1) - (left.keywords ?? -1))
    : bySearches;
  const yourKeywords = competitors?.you.keywords ?? 0;
  const yourVisits = competitors?.you.visits ?? 0;
  const you = t("you", { host: site?.host ?? "" });
  // Every site at its totals, the site among them, whichever the count: across, every search it ranks for; up, its
  // visits a month (Anthony, 2026-09-27: "it should be total traffic vs total keywords").
  const groups: SiteScatterGroup[] = [
    { key: "you", name: you, colour: SITE_SERIES_COLOURS[0], labelled: true, points: [{ x: yourKeywords, y: Math.round(yourVisits), label: you }] },
    {
      key: "tracked",
      name: t("title"),
      colour: CHART_SERIES_BLUE,
      labelled: true,
      // Whole visits, as the table shows them: the supplier's estimates carry decimals, and "126.513" reads as
      // thousands in Italian.
      // A tracked website not checked yet has no totals: left off the chart, not drawn at nothing, and named in the hint.
      points: rivals.filter((row) => !site?.rivalsNotChecked.includes(row.host)).map((row) => ({ x: row.keywords ?? 0, y: Math.round(row.visits ?? 0), label: row.host })),
    },
  ];
  const share = (part: number | null, whole: number) => (part === null ? "–" : percent(part, whole));
  // Visits: how much of the site's own visits come from searches the tracked website ranks for too.
  const overlap = (row: (typeof rivals)[number]) => (visitsView
    ? (row.sharedVisits === null ? null : row.sharedVisits / Math.max(1, yourVisits))
    : (row.shared === null ? null : row.shared / Math.max(1, yourKeywords)));
  const visits = (value: number | null) => (value === null ? null : Math.round(value));
  const numberCell = (value: number | null, strong = false) => (
    <span className={`font-mono text-[12px] ${strong ? "text-foreground" : "text-secondary"}`}>{formatNumber(value)}</span>
  );
  /** A heading cut to a word or two, with the whole term on hover (the table rule). */
  const head = (key: string) => <span title={t(`hover.${visitsView ? "visits" : "searches"}.${key}`)}>{t(`columns.${key}`)}</span>;
  type Row = (typeof rivals)[number];

  return (
    <SiteChartCard
      dated={false}
      title={t("title")}
      hint={t("hint", { count: rivals.length, day: site?.latestDay ? formatDayInWords(site.latestDay) : "" })}
      tracked
      controls={(
        <div className="flex flex-wrap items-center gap-3">
          <Select chip={{ label: `${t("count")}: ${t(`views.${view}`)}` }} aria-label={t("count")} value={view} onChange={(next) => setView(next as CompetitorView)}>
            <option value="searches">{t("views.searches")}</option>
            <option value="visits">{t("views.visits")}</option>
          </Select>
        </div>
      )}
      exportName={`${site?.host ?? "site"}-tracked-websites-${view}`}
      csv={() => (visitsView
        ? toCsv(
          [t("columns.website"), t("hover.visits.visits"), t("hover.visits.searches"), t("hover.visits.shared"), t("hover.visits.ofYours")],
          rivals.map((row) => [row.host, visits(row.visits), row.keywords, visits(row.sharedVisits), row.sharedVisits === null ? null : share(row.sharedVisits, yourVisits)]),
        )
        : toCsv(
          [t("columns.website"), t("hover.searches.shared"), t("hover.searches.ofYours"), t("hover.searches.searches"), t("hover.searches.visits")],
          rivals.map((row) => [row.host, row.shared, row.shared === null ? null : share(row.shared, yourKeywords), row.keywords, visits(row.visits)]),
        ))}
      enoughData={rivals.length > 0}
    >
      <div className="flex flex-col gap-5">
        <SiteScatterChart
          groups={groups}
          xLabel={t("xAxis")}
          yLabel={t("yAxis")}
          readout={{ x: t("readout.searches"), y: t("readout.visits") }}
          height={360}
        />
        <CompactList
          rows={rivals}
          rowKey={(row) => row.siteId}
          searchText={(row) => row.host}
          empty="–"
          columns={[
            {
              key: "website",
              header: t("columns.website"),
              className: "whitespace-nowrap",
              cell: (row: Row) => (
                <MarkedHost host={row.host} iconUrl={heldIcon(site?.holds, { siteId: row.siteId })} owned={false}>
                  <RecordLinkCell href={recordHref({ kind: "rival", rivalId: row.siteId })}>{row.host}</RecordLinkCell>
                </MarkedHost>
              ),
            },
            {
              key: "overlap",
              header: head("overlap"),
              // Up to the kit's 160px, narrower when the table needs the room (design-drift-plan D4).
              cell: (row: Row) => <Meter value={overlap(row)} colour={CHART_SERIES_BLUE} className="w-full max-w-40" />,
            },
            ...(visitsView
              ? [
                { key: "visits", header: head("visits"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => numberCell(row.visits, true) },
                { key: "searches", header: head("searches"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => numberCell(row.keywords) },
                { key: "shared", header: head("shared"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => numberCell(visits(row.sharedVisits)) },
                { key: "ofYours", header: head("ofYours"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => <span className="font-mono text-[12px] text-secondary">{share(row.sharedVisits, yourVisits)}</span> },
              ]
              : [
                { key: "shared", header: head("shared"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => numberCell(row.shared, true) },
                { key: "ofYours", header: head("ofYours"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => <span className="font-mono text-[12px] text-secondary">{share(row.shared, yourKeywords)}</span> },
                { key: "searches", header: head("searches"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => numberCell(row.keywords) },
                { key: "visits", header: head("visits"), align: "right" as const, className: "whitespace-nowrap", cell: (row: Row) => numberCell(visits(row.visits)) },
              ]),
          ]}
        />
        {rivals.some((row) => (visitsView ? row.sharedVisits : row.shared) === null) ? <p className="text-[12px] text-muted">{t("unknown")}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className="text-secondary">{t("found", { count: competitors?.found ?? 0, figure: formatNumber(competitors?.found ?? 0) })}</span>
          <RecordLinkCell href={listHref("competitors/map")} className="text-[12px] text-info">{t("seeAll")}</RecordLinkCell>
        </div>
      </div>
    </SiteChartCard>
  );
}
