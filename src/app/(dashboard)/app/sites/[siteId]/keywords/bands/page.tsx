"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { Layers } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_TEAL } from "@/src/ui/components/charts/chartPalette";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { CUT_COLUMN, PositionCell, RecordLinkCell } from "../../../_components/SiteCells";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { YearBars } from "../../../_components/YearBars";
import { lastTwelveMonths } from "../../../_components/YearChart";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { useSiteRange } from "../../../_components/SiteDateRange";
import { ListDownload } from "../../../_components/SiteDownloads";
import { Figure, FigureNote, FigureRow } from "@/src/ui/components/screens/Figure";
import { FromToGrid } from "@/src/ui/components/screens/FromToGrid";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { Meter } from "@/src/ui/components/screens/Meter";
import { ChartTooltipRow, ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { HoverArea, useHoverReadout } from "../../../_components/HoverReadout";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { isPartHeld } from "../../../_components/SiteCoverage";
import { formatNumber, formatShortDay } from "../../../_components/siteFormat";
import { useSiteListHref, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { bandsSees } from "@/convex/utils/sees/eyeData/visibilityKeywords";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";

const BANDS = ["p01_03", "p04_10", "p11_20", "p21_50", "p51_up"] as const;
type Band = (typeof BANDS)[number];
type Bands = Record<Band, number>;
type From = Band | "none";

/** Held within this share of the newest check's searches, a check covered the whole keyword list. */
const WHOLE_SHARE = 0.9;

/** The grid's colours, from the chart palette: up, down and newly ranking, never red against green. */
const MOVE_COLOURS = { up: CHART_SERIES_TEAL, down: CHART_SERIES_AMBER, fresh: CHART_SERIES_BLUE } as const;

type MovedRow = FunctionReturnType<typeof api.siteBands.listBandMoves>["rows"][number];

/**
 * The columns that sort (docs/plans/active/sites-table-sorting-plan.md): the
 * search A to Z, where it was and is from the top, the band it landed in from
 * the top, and the most searched first, the order it opens on. The list of
 * searches closest to page one came off on 27 November 2026 (Anthony: "on the
 * position bands page remove this table"); Page two's box opens them all.
 */
const MOVED_SORTS: SiteSortColumns<MovedRow, "keyword" | "was" | "now" | "band" | "volume"> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  was: { value: (row) => row.was, first: "asc" },
  now: { value: (row) => row.now, first: "asc" },
  band: { value: (row) => BANDS.indexOf(row.to), first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
};
const keywordOf = (row: { keyword: string }) => row.keyword;

const pageOne = (bands: Bands) => bands.p01_03 + bands.p04_10;
const further = (bands: Bands) => bands.p21_50 + bands.p51_up;
const sum = (bands: Bands) => BANDS.reduce((total, band) => total + bands[band], 0);

/**
 * Position bands, as agreed with Anthony on 2026-09-27 ("B + C together"):
 * page one first — how many searches sit on it, the top three among them —
 * then page two and further down, and the five bands over the last 12 months
 * (Keywords' own chart since 30 November 2026); then what moved between the
 * bands at the newest check, the searches that did, and the searches just
 * off page one.
 *
 * The figures and the chart are the supplier's own bands across every search
 * the site ranks for, as the menu counts them — a list held in part cannot
 * give them (sites-data-completeness-plan.md, §4.E). What moved, and the
 * searches just off page one, are the keyword list's, and say how many
 * searches that is. With no bands of the supplier's yet, the figures take the
 * list's own, leaving out the checks before the whole list was first held,
 * which covered only the searches checked on every run.
 */
export default function SiteBandsPage() {
  const t = useTranslations("sites.bands");
  const tChange = useTranslations("ui.change");
  const tb = useTranslations("sites.overview.bands");
  const to = useTranslations("sites.overview");
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const router = useRouter();
  const listHref = useSiteListHref(siteId);
  const recordHref = useSiteRecordHref(siteId);
  // With the rivals' lines beside yours, for the eye alone (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10):
  // the chart draws only its own, the first line.
  const series = useQuery(api.siteCharts.siteSeries, { siteId, from: range.from, to: range.to, step: range.step, withRivals: true });
  // The chart's own 12 months, a point a month, whatever the dates say: Keywords' Organic positions, the bands filled in
  // (monthly-collection-plan-2026-11-30.md, part 2; Anthony, 30 November 2026, "Yes, build them"). The figures above
  // still follow the dates. DataForSEO's bands over everything the site ranks for where it has them; the list's own
  // only for a list that is the whole site.
  const today = ukDay();
  const months = useMemo(() => lastTwelveMonths(today), [today]);
  const year = useQuery(api.siteCharts.siteSeries, { siteId, from: `${months[0]}-01`, to: today, step: "month", withRivals: false });
  const yearByMonth = new Map((year?.[0]?.points ?? []).map((point) => [point.day.slice(0, 7), point]));
  const listWhole = site?.coverage?.whole ?? false;
  const moves = useQuery(api.siteBands.bandMoves, { siteId });
  const moved = useQuery(api.siteBands.listBandMoves, { siteId });
  const tn = useTranslations("sites.seesNames");
  // Page one's bar answers the mouse with both its parts, as every chart does (Anthony, 6 December 2026: "every chart needs a hover").
  const { hover: pageOneHover, bind: pageOneBind } = useHoverReadout<"p01_03" | "p04_10">();
  const sees = useMemo(() => bandsSees(series, moves, moved, { rivals: tn("rivals"), pageOne: t("pageOne"), pageTwo: t("pageTwo"), closestOthers: tn("closestOthers") }), [series, moves, moved, t, tn]);

  const points = series?.[0]?.points ?? [];
  const everySearch = points.flatMap((point) => (point.allBands ? [{ step: point.day, day: point.lastDay, bands: point.allBands }] : []));
  const checks = points.flatMap((point) =>
    point.bands && point.keywords !== undefined ? [{ step: point.day, day: point.lastDay, held: point.keywords, bands: point.bands }] : []);
  const newest = checks.at(-1);
  const wholes = everySearch.length > 0 ? everySearch : newest ? checks.filter((check) => check.held >= newest.held * WHOLE_SHARE) : [];
  const latest = wholes.at(-1) ?? null;
  const before = wholes.at(-2) ?? null;
  const total = latest ? sum(latest.bands) : 0;
  const coverage = site?.coverage;
  const partHeld = isPartHeld(coverage);
  const held = coverage?.searches.held ?? null;

  // Under the number, only the move; the check it's set against goes in the box's (i) (docs/design-system/components/Figure).
  const change = (now: number, was: number | undefined) => {
    if (!before || was === undefined) return <ChangeLine by={null} against={t("noBefore")} />;
    const against = t("againstCheck", { day: formatShortDay(before.day) });
    if (now === was) return <ChangeLine by={0} against={against}>{tChange("noChange")}</ChangeLine>;
    return <ChangeLine by={now - was} neutral against={against}>{tChange(now > was ? "up" : "down", { count: formatNumber(Math.abs(now - was)), change: formatNumber(Math.abs(now - was)) })}</ChangeLine>;
  };

  const { rows: movedSorted, tableSort: movedSort } = useSiteSortedList(moved?.rows, MOVED_SORTS, { opening: "volume", name: keywordOf });
  const movedPager = useSitePager(movedSorted, { isLoading: moved === undefined, cut: moved?.cut });
  // On a list held in part a search can be new to it and have ranked before, below the list's limit (§4.C).
  const bandName = (from: From) => (from === "none" ? t(partHeld ? "moves.newToList" : "moves.notRanking") : tb(from));
  // Where a search moved, band to band: "11–20 → 1–3", or "new → 51+".
  const bandMove = (row: MovedRow) => `${row.from === "none" ? t("moved.fresh") : tb(row.from)} → ${tb(row.to)}`;
  const host = site?.host ?? "site";

  return (
    <div className="flex flex-col gap-9">
      <PageHeader
        icon={<Layers className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        pills={latest ? (
          <span className="text-[12px] text-muted">
            {before
              ? t("asOfCompared", { day: formatShortDay(latest.day), count: formatNumber(total), before: formatShortDay(before.day) })
              : t("asOf", { day: formatShortDay(latest.day), count: formatNumber(total) })}
            {partHeld && held !== null ? ` · ${t("held", { count: formatNumber(held) })}` : null}
          </span>
        ) : null}
      />
      <SiteSees screen="keywordsBands" seen={moves?.seen} data={sees} />

      {latest ? (
        <FigureRow columns={3}>
          <Figure
            label={t("pageOne")}
            value={formatNumber(pageOne(latest.bands))}
            detail={(
              <>
                <FigureNote>{t("pageOneShare", { share: `${total ? Math.round((pageOne(latest.bands) / total) * 100) : 0}%`, total: formatNumber(total) })}</FigureNote>
                {change(pageOne(latest.bands), before ? pageOne(before.bands) : undefined)}
              </>
            )}
            foot={(
              <div className="flex flex-col gap-1">
                {/* The top three and the rest of page one, side by side in the kit's Meter, each opening its own searches below. */}
                <HoverArea
                  hover={pageOneHover}
                  readout={() => (
                    <ChartTooltipSurface heading={t("pageOne")}>
                      <ChartTooltipRow colour={CHART_SERIES_ORANGE} value={formatNumber(latest.bands.p01_03)} label={t("partTop3")} />
                      <ChartTooltipRow colour={CHART_SERIES_BLUE} value={formatNumber(latest.bands.p04_10)} label={t("partRest")} />
                    </ChartTooltipSurface>
                  )}
                >
                  <Meter
                    size="md"
                    parts={(() => {
                      const top = pageOne(latest.bands) ? latest.bands.p01_03 / pageOne(latest.bands) : 0;
                      return [{ key: "p01_03", share: top, colour: CHART_SERIES_ORANGE }, { key: "p04_10", share: pageOne(latest.bands) ? 1 - top : 0, colour: CHART_SERIES_BLUE }];
                    })()}
                    lit={pageOneHover?.key ?? null}
                    bind={(key) => pageOneBind(key as "p01_03" | "p04_10")}
                  />
                </HoverArea>
                <div className="flex justify-between gap-3 text-[12px]">
                  <Link href={listHref("keywords", { band: "p01_03" })} className="text-info hover:underline">{t("inTop3", { count: formatNumber(latest.bands.p01_03) })}</Link>
                  <Link href={listHref("keywords", { band: "p04_10" })} className="text-info hover:underline">{t("inRestOfPageOne", { count: formatNumber(latest.bands.p04_10) })}</Link>
                </div>
              </div>
            )}
          />
          <Figure
            label={t("pageTwo")}
            value={formatNumber(latest.bands.p11_20)}
            href={listHref("keywords", { band: "p11_20" })}
            detail={(
              <div className="flex flex-col gap-1">
                <FigureNote>{t("pageTwoMeaning")}</FigureNote>
                {change(latest.bands.p11_20, before?.bands.p11_20)}
              </div>
            )}
          />
          <Figure
            label={t("further")}
            value={formatNumber(further(latest.bands))}
            detail={(
              <div className="flex flex-col gap-1">
                <FigureNote>{t("furtherMeaning")}</FigureNote>
                {change(further(latest.bands), before ? further(before.bands) : undefined)}
              </div>
            )}
          />
        </FigureRow>
      ) : null}

      <YearBars
        areas
        title={to("positions")}
        hint={to("yearPositionsHint")}
        exportName={`${host}-position-bands`}
        months={months}
        pick={to("positionsPick")}
        parts={BANDS.map((band, index) => ({ key: band, name: tb(band), colour: SITE_SERIES_COLOURS[index] }))}
        value={(month, band) => {
          const point = yearByMonth.get(month);
          const bands = point?.allBands ?? (listWhole ? point?.bands : undefined);
          return bands ? bands[band as Band] ?? null : null;
        }}
      />

      {moves ? <BandGrid moves={moves} bandName={bandName} held={partHeld ? held : null} /> : null}

      <DataTable
        rows={movedPager.pageRows}
        rowKey={(row) => row.keyword}
        onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.keyword }))}
        cardHeader={<TableBar
          footer={movedPager.footer}
          noun="searches"
          title={t("moved.title")}
          actions={(
            <ListDownload
              fileName={`${host}-changed-band`}
              rows={movedSorted}
              columns={[
                { header: t("moved.columns.keyword"), value: (row) => row.keyword },
                { header: t("moved.columns.was"), value: (row) => row.was },
                { header: t("moved.columns.now"), value: (row) => row.now },
                { header: t("moved.columns.band"), value: bandMove },
                { header: t("moved.columns.volume"), value: (row) => row.volume },
              ]}
            />
          )}
        />}
        empty={{ icon: <Layers className="h-8 w-8 text-muted/30" />, label: t("moved.empty") }}
        footer={movedPager.footer}
        sort={movedSort}
        columns={[
          { key: "keyword", header: t("moved.columns.keyword"), sortable: true, className: CUT_COLUMN.first, cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.keyword })}>{row.keyword}</RecordLinkCell> },
          { key: "was", header: t("moved.columns.was"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{row.was ?? "–"}</span> },
          { key: "now", header: t("moved.columns.now"), align: "right", sortable: true, cell: (row) => <PositionCell position={row.now} /> },
          {
            key: "band",
            header: t("moved.columns.band"),
            sortable: true,
            cell: (row) => (
              <span className="whitespace-nowrap text-[12px] text-secondary">{bandMove(row)}</span>
            ),
          },
          { key: "volume", header: t("moved.columns.volume"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.volume)}</span> },
        ]}
      />

    </div>
  );
}

/**
 * What moved between the bands at the newest check: a line saying it, then a
 * grid of from-this-band to-that-band (the kit's `FromToGrid`), each square opening the searches that
 * made the move. A count that held level can hide two searches leaving the
 * top three and two arriving; the grid shows both. Pointing at a count lists
 * where every search in its row went, band by band (Way 3 on the Topics canvas,
 * 7 December 2026, built into the shared grid).
 */
function BandGrid({ moves, bandName, held }: {
  moves: FunctionReturnType<typeof api.siteBands.bandMoves>;
  bandName: (from: From) => string;
  /** The searches held, for a list held in part: the moves are among those. */
  held: number | null;
}) {
  const t = useTranslations("sites.bands.moves");
  const recordHref = useSiteRecordHref(useSiteId());
  const count = (from: From, to: Band) => moves.moves.find((move) => move.from === from && move.to === to)?.count ?? 0;
  const movedInto = (to: Band) => moves.moves.filter((move) => move.to === to).reduce((total, move) => total + move.count, 0);
  const movedOut = (from: Band) => moves.moves.filter((move) => move.from === from).reduce((total, move) => total + move.count, 0);
  const moved = moves.moves.reduce((total, move) => total + move.count, 0);
  const day = moves.rankingDay ? formatShortDay(moves.rankingDay) : "";
  const before = moves.previousDay ? formatShortDay(moves.previousDay) : "";
  const start = moves.start ?? (moves.previousDay ? null : "FIRST");

  const into = movedInto("p01_03");
  const out = movedOut("p01_03");
  // On a list held in part a search new to it did not move into a band, and
  // the top 3 "before" is not known: it says what changed among those held (§4.C).
  const fresh = moves.moves.filter((move) => move.from === "none").reduce((total, move) => total + move.count, 0);
  const summary = start === "FIRST" ? t("first")
    : start === "FIRST_LIST" ? t("firstList", { day })
      : moved === 0 ? t("none", { before, day })
        : held !== null
          ? t("someHeld", { before, day, count: moved, fresh: formatNumber(fresh), now: formatNumber(moves.bands.p01_03) })
        : into === out
          ? t("someSame", { before, day, count: moved, into: formatNumber(into), out: formatNumber(out), now: formatNumber(moves.bands.p01_03) })
          : t("someChanged", {
            before, day, count: moved, into: formatNumber(into), out: formatNumber(out),
            now: formatNumber(moves.bands.p01_03), was: formatNumber(moves.bands.p01_03 - into + out),
          });
  const rows: From[] = ["none", ...BANDS];
  const colourOf = (from: From, to: Band) => (from === "none" ? MOVE_COLOURS.fresh : BANDS.indexOf(from) > BANDS.indexOf(to) ? MOVE_COLOURS.up : MOVE_COLOURS.down);
  const stayedIn = (band: Band) => moves.bands[band] - movedInto(band);

  return (
    <ChartCard title={t("title")}>
      <p className="text-[13px] text-foreground">{summary}</p>
      {held !== null ? <p className="mt-1 text-[12px] text-secondary">{t("amongHeld", { count: formatNumber(held) })}</p> : null}
      {start || !moves.rankingDay ? null : (
        <>
          <div className="mt-4">
            <FromToGrid
              rows={rows.map((from) => ({ key: from, label: t("from", { band: bandName(from) }) }))}
              columns={BANDS.map((band) => ({ key: band, label: t("to", { band: bandName(band) }) }))}
              cell={(row, column) => {
                const from = row as From;
                const to = column as Band;
                if (from === to) {
                  const stayed = stayedIn(to);
                  return { count: stayed, text: formatNumber(stayed), label: t("stayed", { count: stayed, band: bandName(to) }) };
                }
                const n = count(from, to);
                return { count: n, text: formatNumber(n), colour: colourOf(from, to), label: t("cell", { count: n, from: bandName(from), to: bandName(to) }), href: recordHref({ kind: "bandMove", move: `${from}.${to}` }) };
              }}
              readout={(row) => {
                const from = row as From;
                return (
                  <ChartReadoutTable
                    heading={from === "none" ? t(held !== null ? "legendNewToList" : "legendNew") : t("readoutFrom", { band: bandName(from) })}
                    columns={[{ key: "searches", label: t("readoutSearches"), tone: "band" }]}
                    rows={BANDS.map((to) => {
                      const n = from === to ? stayedIn(to) : count(from, to);
                      return {
                        key: to,
                        name: from === to ? t("readoutStayed", { band: bandName(to) }) : t("readoutTo", { band: bandName(to) }),
                        colour: from === to ? undefined : colourOf(from, to),
                        cells: { searches: { text: formatNumber(n), quiet: n === 0 } },
                      };
                    })}
                  />
                );
              }}
              legend={[
                { key: "up", label: t("legendUp"), colour: MOVE_COLOURS.up },
                { key: "down", label: t("legendDown"), colour: MOVE_COLOURS.down },
                { key: "fresh", label: t(held !== null ? "legendNewToList" : "legendNew"), colour: MOVE_COLOURS.fresh },
                // The counts that stayed are plain numbers on the diagonal, so their key is the word alone, no swatch.
                { key: "stayed", label: t("legendStayed") },
              ]}
            />
          </div>
        </>
      )}
    </ChartCard>
  );
}
