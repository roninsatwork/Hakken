"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Swords } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { generativeYourPagePath } from "@/convex/utils/generativeSearchPaths";
import { ukDay } from "@/convex/utils/calendarPeriods";
import type { AiEngine } from "@/convex/seoAiEngines";
import { Change } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { CUT_COLUMN, PageLinkCell, RecordLinkCell } from "../../../_components/SiteCells";
import { formatDay, formatNumber } from "../../../_components/siteFormat";
import { heldIcon } from "../../../_components/siteGroups";
import { SiteMark } from "../../../_components/SiteMark";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { rivalSeen } from "@/convex/utils/sees/eyeData/visibility";
import { sharedSiteQuery, useSiteParam, useSiteSearch, useSiteTicks } from "../../../_components/useSiteParam";
import { useSiteListPage } from "../../../_components/useSitePagedTable";
import { useSiteSort } from "../../../_components/useSiteSort";
import { SiteViewSwitch } from "../../../_components/SiteViewSwitch";
import { useCitedPagesTable } from "../../../_components/useCitedPagesTable";
import { YearChart } from "../../../_components/YearChart";
import { useYearSeries, type YearSeriesPoint } from "../../../_components/useYearSeries";

/** The table's views: the keywords it ranks above you on, you above it, every one you share, and its pages AI cites. */
const VIEWS = ["THEM", "YOU", "ALL", "PAGES"] as const;
type View = (typeof VIEWS)[number];

type Measure = "estimatedTraffic" | "rankedKeywordsTotal" | "referringDomains" | "domainRank";
const MEASURES: Measure[] = ["estimatedTraffic", "rankedKeywordsTotal", "referringDomains", "domainRank"];
const read = (measure: string) => (point: YearSeriesPoint) => point[measure as Measure] as number | null | undefined;

/**
 * The columns that sort, over every shared keyword (docs/plans/active/sites-table-sorting-plan.md): the keyword A to
 * Z, both positions from the top, and the most places between you, most searched and the competitor's most traffic
 * first, the order it opens on.
 */
const SORTS = { keyword: "asc", theirs: "asc", yours: "asc", gap: "desc", volume: "desc", theirVisits: "desc" } as const;

const VERDICT_TONES: Record<string, StatusTone> = {
  AHEAD: "warning",
  LEVEL: "info",
  BEHIND: "success",
  GONE_QUIET: "neutral",
  TOO_NEW: "neutral",
  NOT_CHECKED: "neutral",
};

/**
 * One competitor's own page (Competitors › Competitor comparison › a competitor), redone on 1 December 2026
 * (docs/plans/active/competitor-comparison-plan-2026-12-01.md; Anthony, of a drawing with two tables: "i absolutely
 * hate two tables on a page like this", then of the one-table drawing "this one"). Its figures beside yours, its last
 * 12 months against yours, what it did last month, and one table: the keywords you both rank for, by who is ahead,
 * or its pages AI answers cite. No dates menu: the chart is the last 12 months and the moves last month.
 *
 * Only a competitor the company holds has its rankings collected, so only those open here; the rest of the market is
 * on Competitor overview. Opened from a row, never as a modal (Anthony, 2026-09-24).
 */
export default function SiteRivalPage() {
  const t = useTranslations("sites.rivalRecord");
  const ts = useTranslations("sites.sideBySide");
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const site = useSite();
  const back = useRecordBack("rival");
  const recordHref = useSiteRecordHref(siteId);
  const asked = useRecordKey("rival");
  const [view, setView] = useSiteParam<View>("lead", "THEM", VIEWS);
  const engineLabel = useEngineLabel();

  // Only a website beside this one (its group) has a comparison; any other, even one the company holds, is not found
  // here rather than an error.
  const hold = site?.rivals.find((entry) => entry.siteId === asked) ?? null;
  const rivalId = hold ? (hold.siteId as Id<"companyWebsites">) : null;
  const figures = useQuery(api.siteCharts.siteAndRivals, rivalId ? { siteId } : "skip");
  const rivals = useQuery(api.siteCompetitors.listRivals, rivalId ? { siteId } : "skip");
  const moves = useQuery(api.siteRivalMoves.rivalMoves, rivalId ? { siteId, period: "lastMonth" } : "skip");
  // Keywords shared across everything both rank for: the list below is the part in both kept lists (§4.D3).
  const sharedInAll = useQuery(api.siteDiscovery.sharedWithRival, rivalId ? { siteId, rivalId } : "skip");
  const [search, setSearch, term] = useSiteSearch();
  const order = useSiteSort(SORTS, "theirVisits");
  const lead = view === "PAGES" ? "THEM" : view;
  const table = useSiteListPage(
    api.siteRecords.sharedSearches,
    rivalId ? { siteId, rivalId, ...(lead === "ALL" ? {} : { lead }), ...(term ? { search: term } : {}), sort: order.key, direction: order.direction } : "skip",
    rivalId ? [{ siteId, list: "keywords" }, { siteId, list: "keywords", rivalId }] : [],
  );

  // Its last 12 months against yours, opening on both lines (competitor-comparison-plan-2026-12-01.md).
  const year = useYearSeries(siteId, "tracked", rivalId);
  const lines = useQuery(api.siteCharts.siteSeries, rivalId ? { siteId, from: `${year.months[0]}-01`, to: ukDay(), step: "month", withRivals: true, rival: rivalId } : "skip");
  const pair = year.websites.filter((website) => website.isYou || website.name === hold?.host);

  // Its pages AI answers cite, narrowed to the platforms ticked.
  const citedRows = useQuery(api.siteRivalCited.rivalCitedPages, rivalId ? { siteId, rivalId } : "skip");
  const platforms = useMemo(() => [...new Set((citedRows ?? []).flatMap((row) => row.engines))] as AiEngine[], [citedRows]);
  const [platformTicks, setPlatforms] = useSiteTicks("platform");
  const ticked = platformTicks ?? platforms;
  const citedShown = citedRows?.filter((row) => ticked.length === platforms.length || row.engines.some((engine) => ticked.includes(engine)));
  const cited = useCitedPagesTable(citedShown, { fileName: `${site?.host ?? "site"}-${hold?.host ?? "tracked-website"}-cited-pages`, withHost: false, table: "cited" });

  // What it did last month, beside every competitor's average.
  const mine = moves?.find((row) => row.host === hold?.host) ?? null;
  const averages = useMemo(() => {
    const average = (pick: (row: NonNullable<typeof moves>[number]) => number) =>
      moves && moves.length > 0 ? Math.round(moves.reduce((sum, row) => sum + pick(row), 0) / moves.length) : null;
    return { newSearches: average((row) => row.newSearches), climbed: average((row) => row.climbed), fell: average((row) => row.fell) };
  }, [moves]);
  const lately = useMemo(() => (mine ? { newSearches: mine.newSearches, climbed: mine.climbed, fell: mine.fell, average: averages } : undefined), [mine, averages]);

  // What the eye reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): the four boxes, the chart's 12
  // months, the keywords it leads on of all you share, the table's keywords, its pages AI cites and its moves.
  const te = useTranslations("sites.rivalRecord.eye");
  const seen = useMemo(() => (hold && figures && table.result
    ? rivalSeen(hold.host, figures, rivals?.find((row) => row.host === hold.host)?.verdict ?? null, sharedInAll, lead, table.result, lines, citedRows,
      { you: site?.host ?? "", theyLead: te("theyLead", { rival: hold.host }), competitorsAverage: te("competitorsAverage") },
      lately)
    : undefined), [hold, figures, rivals, sharedInAll, lead, table.result, lines, citedRows, site?.host, te, lately]);

  if (!asked) {
    return <DetailHeader back={back} icon={<Swords className="h-6 w-6 text-brand" />} title={t("missingTitle")} description={t("missingBody")} />;
  }
  if (site && !hold) {
    return <DetailHeader back={back} icon={<Swords className="h-6 w-6 text-brand" />} title={t("notFoundTitle")} description={t("notFoundBody")} />;
  }

  const theirs = figures?.find((row) => !row.isYou && row.host === hold?.host) ?? null;
  const yours = figures?.find((row) => row.isYou) ?? null;
  const compared = rivals?.find((row) => row.host === hold?.host) ?? null;
  const verdict = compared?.verdict ?? null;
  const yoursLine = (value: number | null | undefined) =>
    value === null || value === undefined ? undefined : <span className="text-muted">{t("figures.yours", { value: formatNumber(value) })}</span>;
  const averageLine = (value: number | null) => (value === null ? undefined : <span className="text-muted">{t("month.average", { value: formatNumber(value) })}</span>);
  // The day it was last checked. How many of your keywords it ranks above you on is not shown: the keywords and their
  // positions are in the table below (Anthony, 2026-12-03: "a duplicate, we can see that in positions").
  const about = compared?.lastSeenDay ? t("lastChecked", { day: formatDay(compared.lastSeenDay) }) : "";
  const head = (key: string) => <span className="whitespace-nowrap" title={t(`columns.${key}Hint`)}>{t(`columns.${key}`)}</span>;
  const number = (value: number | null | undefined, strong = false) => <span className={`font-mono text-[12px] ${strong ? "text-foreground" : "text-secondary"}`}>{formatNumber(value ?? null)}</span>;
  const viewSwitch = <SiteViewSwitch label={t("show")} options={VIEWS.map((entry) => ({ value: entry, label: t(`views.${entry}`) }))} value={view} onChange={setView} />;

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={hold ? <SiteMark host={hold.host} iconUrl={heldIcon(site?.holds, { siteId: hold.siteId })} owned={false} /> : undefined}
        title={hold?.host ?? ""}
        description={hold && site ? t("description", { site: site.host }) : undefined}
        pills={verdict || about ? (
          <>
            {verdict ? <StatusLabel tone={VERDICT_TONES[verdict] ?? "neutral"}>{ts(`verdicts.${verdict}`)}</StatusLabel> : null}
            {about ? <TagLabel>{about}</TagLabel> : null}
          </>
        ) : undefined}
        action={hold ? (
          <Link href={`/app/sites/${hold.siteId}${sharedSiteQuery(params)}`} className="text-[13px] text-info hover:underline">
            {t("openTheirs")} →
          </Link>
        ) : undefined}
      />
      <SiteSees screen="competitorsRival" seen={table.result?.seen} data={seen} />

      <FigureRow>
        <Figure label={t("figures.traffic")} value={formatNumber(theirs?.estimatedTraffic)} detail={yoursLine(yours?.estimatedTraffic)} />
        <Figure label={t("figures.keywordsShort")} about={t("figures.keywords")} value={formatNumber(theirs?.keywords)} detail={yoursLine(yours?.keywords)} />
        <Figure label={t("figures.linkingShort")} about={t("figures.linking")} value={formatNumber(theirs?.referringDomains)} detail={yoursLine(yours?.referringDomains)} />
        <Figure label={t("figures.rank")} value={formatNumber(theirs?.domainRank)} detail={yoursLine(yours?.domainRank)} />
      </FigureRow>

      <YearChart
        dated={false}
        title={t("chartTitle", { rival: hold?.host ?? "" })}
        exportName={`${site?.host ?? "site"}-and-${hold?.host ?? "tracked-website"}`}
        host={site?.host ?? ""}
        months={year.months}
        measures={MEASURES.map((measure) => ({ key: measure, name: ts(`measures.${measure}`) }))}
        opening={["estimatedTraffic"]}
        openingLines="tracked"
        own={(month, measure) => year.own(month, read(measure))}
        tracked={{ websites: pair, measures: MEASURES, value: (website, month, measure) => year.tracked(website, month, read(measure)) }}
        notChecked={site?.rivalsNotChecked.filter((host) => host === hold?.host) ?? []}
        onLinesChange={year.setLines}
      />

      {mine ? (
        <FigureRow>
          <Figure label={t("month.newShort")} about={t("month.new")} value={formatNumber(mine.newSearches)} detail={averageLine(averages.newSearches)} />
          <Figure label={t("month.climbedShort")} about={t("month.climbed")} value={formatNumber(mine.climbed)} detail={averageLine(averages.climbed)} />
          <Figure label={t("month.fellShort")} about={t("month.fell")} value={formatNumber(mine.fell)} detail={averageLine(averages.fell)} />
          <Figure
            named
            label={t("month.biggestShort")} about={t("month.biggest")}
            value={mine.biggestNew?.keyword ?? "–"}
            detail={mine.biggestNew ? <span className="text-muted">{t("month.biggestDetail", { position: mine.biggestNew.position ?? "–", volume: formatNumber(mine.biggestNew.volume) })}</span> : undefined}
          />
        </FigureRow>
      ) : null}

      {view === "PAGES" ? (
        <DataTable
          rows={cited.pager.pageRows}
          rowKey={(row) => row.url}
          onRowClick={(row) => { if (hold) router.push(generativeYourPagePath(hold.siteId, row.page)); }}
          search={{ ...cited.search, placeholder: t("pages.search") }}
          filters={
            <>
              {viewSwitch}
              <TickSelect label={t("pages.citedBy")} everyWord={t("pages.everyPlatform")} choices={platforms.map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={ticked} onChange={setPlatforms} />
            </>
          }
          cardHeader={<TableBar footer={cited.pager.footer} noun="pages" title={t("pages.title")} actions={cited.download} />}
          empty={{ icon: <Swords className="h-8 w-8 text-muted/30" />, label: cited.search.value.trim() || ticked.length < platforms.length ? t("pages.noMatch") : t("pages.empty") }}
          footer={cited.pager.footer}
          sort={cited.sort}
          columns={[
            // By its address on its own website since 16 December 2026, as every screen names a page, opening the page's own
            // screen in Generative Search. The path alone: the header names the website, and the answers are counted by
            // path, so a "?utm_source=…" never shows.
            {
              key: "page",
              header: t("pages.columns.page"),
              sortable: true,
              className: `${CUT_COLUMN.first} min-w-[160px]`,
              cell: (row) => hold
                ? <PageLinkCell href={generativeYourPagePath(hold.siteId, row.page)} page={row.page} />
                : <span className="block truncate text-[12px] text-secondary">{row.page || "/"}</span>,
            },
            { key: "prompt", header: t("pages.columns.prompt"), className: `${CUT_COLUMN.second} min-w-[160px]`, cell: (row) => <span className="block truncate text-[12px] text-secondary" title={row.prompts.join(" · ")}>{row.prompts[0] ?? "–"}</span> },
            { key: "platforms", header: <span className="whitespace-nowrap" title={t("pages.columns.platformsHint")}>{t("pages.columns.platforms")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary" title={row.engines.map(engineLabel).join(", ")}>{row.engines.length}</span> },
            { key: "times", header: <span className="whitespace-nowrap" title={t("pages.columns.citationsHint")}>{t("pages.columns.citations")}</span>, align: "right", sortable: true, cell: (row) => number(row.times, true) },
          ]}
        />
      ) : (
        <DataTable
          rows={table.pageRows}
          rowKey={(row) => row._id}
          onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.keyword }))}
          search={{ value: search, onChange: setSearch, placeholder: t("searchKeyword") }}
          filters={viewSwitch}
          cardHeader={<TableBar
            footer={table.footer}
            noun="keywords"
            title={t("tableTitle")}
            description={sharedInAll && hold
              ? (view === "ALL" && table.result && table.result.total < sharedInAll && !term
                ? t("sharedHeldOf", { held: formatNumber(table.result.total), total: formatNumber(sharedInAll), rival: hold.host })
                : t("sharedOf", { total: sharedInAll, rival: hold.host }))
              : t("tableHint")}
          />}
          empty={{ icon: <Swords className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("empty") }}
          footer={table.footer}
          sort={order.tableSort}
          columns={[
            { key: "keyword", header: t("columns.keyword"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.keyword })}>{row.keyword}</RecordLinkCell> },
            { key: "theirs", header: head("theirs"), align: "right", sortable: true, cell: (row) => number(row.theirPosition, true) },
            { key: "yours", header: head("yours"), align: "right", sortable: true, cell: (row) => number(row.yourPosition, true) },
            // The arrow says who is ahead, without the colour: up is this site.
            { key: "gap", header: head("gap"), align: "right", sortable: true, cell: (row) => <Change by={row.theirPosition - row.yourPosition} kind="places" format={formatNumber} /> },
            { key: "volume", header: head("volume"), align: "right", sortable: true, cell: (row) => number(row.volume) },
            { key: "theirVisits", header: head("theirVisits"), align: "right", sortable: true, cell: (row) => number(row.theirTraffic === null ? null : Math.round(row.theirTraffic), true) },
          ]}
        />
      )}
    </div>
  );
}
