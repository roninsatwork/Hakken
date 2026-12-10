"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { KeyRound } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { CompareControl } from "../../_components/CompareControl";
import { Change } from "@/src/ui/components/screens/Change";
import { CUT_COLUMN, PageLinkCell, PositionCell, RecordLinkCell } from "../../_components/SiteCells";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { YearBars } from "../../_components/YearBars";
import { lastTwelveMonths } from "../../_components/YearChart";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { useSiteRange } from "../../_components/SiteDateRange";
import { formatDay, formatNumber, formatVisits } from "../../_components/siteFormat";
import { useSiteRecordHref } from "../../_components/siteRecordLinks";
import { useCompareDay, useSite, useSiteId } from "../../_components/useSite";
import { SiteSees } from "../../_components/SiteSees";
import { keywordsSees } from "@/convex/utils/sees/eyeData/visibilityKeywords";
import { useSiteParam, useSiteSearch } from "../../_components/useSiteParam";
import { useSiteSort } from "../../_components/useSiteSort";
import { TableDownload } from "../../_components/SiteDownloads";
import { useSiteListPage } from "../../_components/useSitePagedTable";
import { HeldLine, isPartHeld } from "../../_components/SiteCoverage";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";

const BANDS = ["p01_03", "p04_10", "p11_20", "p21_50", "p51_up"] as const;
const INTENTS = ["BUYING", "RESEARCHING", "BRANDED", "IRRELEVANT", "OTHER", "UNJUDGED"] as const;
/** The movements, and the searches still held from an older check (T9): "OLDER" is not a movement, and asks for those. */
const STATUSES = ["NEW", "UP", "DOWN", "SAME", "LOST", "OLDER"] as const;
const KD_BANDS = ["kd00_10", "kd11_30", "kd31_70", "kd71_100"] as const;
/**
 * The columns whose headings order the list — the whole list, on the server
 * (docs/plans/active/sites-table-sorting-plan.md) — each with its first
 * press: the keyword A to Z, position from the top, the biggest rise, most
 * searched, most visits. Change gives way to "On {day}" when a day is
 * compared, which is fetched for the rows on screen only and so cannot order
 * the list; Last seen is only in the view that shows it.
 *
 * No cost per click, in either view (Anthony, 2026-11-03, on every guessed
 * money figure: "Yes, all of it"): it is our data supplier's guess at what an
 * advertiser pays, not money anyone measured. It stays in what is stored.
 */
const SORTS = { keyword: "asc", position: "asc", change: "desc", volume: "desc", traffic: "desc" } as const;
const SORTS_COMPARED = { keyword: "asc", position: "asc", volume: "desc", traffic: "desc" } as const;
const SORTS_OLDER = { ...SORTS, lastSeen: "desc" } as const;

type Band = (typeof BANDS)[number];
type Intent = (typeof INTENTS)[number];
type Status = (typeof STATUSES)[number];
type KdBand = (typeof KD_BANDS)[number];

/**
 * Every search the site ranks for (Organic search › Keywords).
 *
 * Searched, filtered, sorted and counted on the server (D14, D15), from the
 * site's compact keyword copy (docs/plans/active/sites-table-pages-plan.md
 * §5.2): the footer shows the exact total and opens any page. The searches
 * the latest check found, unless "Not in the latest check" asks for those
 * still held from an older one (T9). The "compare with" column fetches the
 * chosen day's position for the rows on screen only. The chart above is the
 * position bands over the last 12 months, a point a month, whatever the dates say: rankings are collected once a month
 * (docs/plans/active/monthly-collection-plan-2026-11-30.md, part 2; Anthony picked Way 1 on 30 November 2026, "i like
 * this version and chart"), with a Positions menu to pick the bands.
 *
 * Seven columns, the ones a reader decides on, so the table fits a 13-inch
 * screen; each row opens the keyword's own screen, with everything else we
 * keep about it (docs/plans/active/sites-ux-updates-plan.md §3).
 *
 * Laid out like Ahrefs' Organic keywords (Anthony, 2026-09-26): the search
 * box and four compact filters on one row; the count, the comparison and the
 * download in the table's own top bar; and the order chosen by pressing a
 * heading — its best first, then the other way — in place of a sort dropdown.
 */
export default function SiteKeywordsPage() {
  const t = useTranslations("sites.keywords");
  const tc = useTranslations("sites.common");
  const to = useTranslations("sites.overview");
  const tb = useTranslations("sites.overview.bands");
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const compareDay = useCompareDay();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);

  const [search, setSearch, term] = useSiteSearch();
  const [band, setBand] = useSiteParam<Band | "">("band", "", BANDS);
  const [intent, setIntent] = useSiteParam<Intent | "">("intent", "", INTENTS);
  const [status, setStatus] = useSiteParam<Status | "">("status", "", STATUSES);
  const [kdBand, setKdBand] = useSiteParam<KdBand | "">("kd", "", KD_BANDS);
  const order = useSiteSort<keyof typeof SORTS_OLDER>(status === "OLDER" ? SORTS_OLDER : compareDay ? SORTS_COMPARED : SORTS, "position");

  const table = useSiteListPage(api.siteKeywords.listKeywords, {
    siteId,
    ...(term ? { search: term } : {}),
    ...(band ? { band } : {}),
    ...(intent ? { intent } : {}),
    ...(status === "OLDER" ? { older: true } : status ? { status } : {}),
    ...(kdBand ? { kdBand } : {}),
    sort: order.key,
    direction: order.direction,
  }, [{ siteId, list: "keywords" }]);
  const shownRows = table.pageRows ?? [];
  const compared = useQuery(
    api.siteKeywords.keywordsOnDay,
    compareDay && shownRows.length > 0 ? { siteId, day: compareDay, keywords: shownRows.map((row) => row.keyword) } : "skip",
  );
  const onDay = new Map((compared ?? []).map((row) => [row.keyword, row]));

  // With the rivals' lines beside yours, and the whole list summed on the server, for the eye alone (ask-hakken-every-
  // chart-page-plan-2026-11-03.md, section 10: "Searches that fell carried 1,240 estimated visitors; those that rose 310"):
  // the chart draws only its own, the first line, and the table one page.
  const series = useQuery(api.siteCharts.siteSeries, { siteId, from: range.from, to: range.to, step: range.step, withRivals: true });
  const figures = useQuery(api.siteKeywords.keywordFigures, { siteId });
  const tn = useTranslations("sites.seesNames");
  const sees = useMemo(() => keywordsSees(table.result, figures, series, { rivals: tn("rivals"), rose: tn("rose"), fell: tn("fell") }), [table.result, figures, series, tn]);
  // The chart's own 12 months, a point a month, whatever the dates say. DataForSEO's bands over everything the site
  // ranks for where it has them; the list's own only for a list that is the whole site (§8.7).
  const today = ukDay();
  const months = useMemo(() => lastTwelveMonths(today), [today]);
  const year = useQuery(api.siteCharts.siteSeries, { siteId, from: `${months[0]}-01`, to: today, step: "month", withRivals: false });
  const yearByMonth = new Map((year?.[0]?.points ?? []).map((point) => [point.day.slice(0, 7), point]));
  const listWhole = site?.coverage?.whole ?? false;
  const filtered = Boolean(term || band || intent || status || kdBand);

  // A list held in part (sites-data-completeness-plan.md, §4.E): a band or a
  // movement chosen alone says how many of every such search are held.
  const coverage = site?.coverage;
  const heldCount = table.result?.total;
  const moveKey = status === "NEW" ? "fresh" : status === "UP" ? "up" : status === "DOWN" ? "down" : status === "LOST" ? "lost" : null;
  const everyOfFilter = !isPartHeld(coverage) || term || intent || kdBand || (band && status) ? null
    : band ? coverage?.bands?.[band] ?? null
      : moveKey ? coverage?.moves?.[moveKey] ?? null
        : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<KeyRound className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        pills={isPartHeld(coverage) ? <HeldLine coverage={coverage} className="text-[12px] text-secondary" /> : null}
      />
      <SiteSees screen="keywords" seen={table.result?.seen} data={sees} />

      {/* A competitor's list goes as far as your own website's, refreshed monthly (finish-off plan, items 6c and 14; 2026-12-10). */}
      {site?.relationship === "TRACKED" ? <Notice>{t("competitorTop")}</Notice> : null}

      <YearBars
        areas
        title={to("positions")}
        hint={to("yearPositionsHint")}
        exportName={`${site?.host ?? "site"}-keywords-positions`}
        months={months}
        pick={to("positionsPick")}
        parts={BANDS.map((entry, index) => ({ key: entry, name: tb(entry), colour: SITE_SERIES_COLOURS[index] }))}
        value={(month, entry) => {
          const point = yearByMonth.get(month);
          const bands = point?.allBands ?? (listWhole ? point?.bands : undefined);
          return bands ? bands[entry as Band] ?? null : null;
        }}
      />

      {everyOfFilter !== null && heldCount !== undefined ? (
        <p className="text-[12px] leading-relaxed text-secondary">
          {band
            ? t("bandOfEvery", { held: formatNumber(heldCount), total: formatNumber(everyOfFilter), band: tb(band) })
            : t("moveOfEvery", { held: formatNumber(heldCount), total: formatNumber(everyOfFilter), move: t(`statuses.${status}`) })}
          {status === "NEW" && !band ? ` ${t("newToHeld")}` : null}
        </p>
      ) : null}

      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row._id}
        onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.keyword }))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <Select chip={{ label: t("bandFilter"), choice: band ? tb(band) : null }} value={band} onChange={(value) => setBand(value as Band | "")}>
              <option value="">{t("anyBand")}</option>
              {BANDS.map((entry) => <option key={entry} value={entry}>{tb(entry)}</option>)}
            </Select>
            <Select chip={{ label: tc("intentFilter"), choice: intent ? tc(`intents.${intent}`) : null }} value={intent} onChange={(value) => setIntent(value as Intent | "")}>
              <option value="">{tc("anyIntent")}</option>
              {INTENTS.map((entry) => <option key={entry} value={entry}>{tc(`intents.${entry}`)}</option>)}
            </Select>
            <Select chip={{ label: t("statusFilter"), choice: status ? t(`statuses.${status}`) : null }} value={status} onChange={(value) => setStatus(value as Status | "")}>
              <option value="">{t("anyStatus")}</option>
              {STATUSES.map((entry) => <option key={entry} value={entry}>{t(`statuses.${entry}`)}</option>)}
            </Select>
            <Select chip={{ label: t("kdFilter"), choice: kdBand ? t(`kdBands.${kdBand}`) : null }} value={kdBand} onChange={(value) => setKdBand(value as KdBand | "")}>
              <option value="">{t("anyKd")}</option>
              {KD_BANDS.map((entry) => <option key={entry} value={entry}>{t(`kdBands.${entry}`)}</option>)}
            </Select>
          </>
        }
        cardHeader={
          <TableBar
            footer={table.footer}
            noun="keywords"
            actions={<TableDownload siteId={siteId} kind="keywords" sort={order.tableSort} />}
          >
            <CompareControl days={site?.checkDays ?? []} />
          </TableBar>
        }
        sort={order.tableSort}
        empty={{ icon: <KeyRound className="h-8 w-8 text-muted/30" />, label: filtered ? t("noMatch") : t("empty") }}
        footer={table.footer}
        columns={[
          {
            key: "keyword",
            header: t("columns.keyword"),
            sortable: true,
            className: CUT_COLUMN.first,
            cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.keyword })}>{row.keyword}</RecordLinkCell>,
          },
          { key: "position", header: t("columns.position"), align: "right", sortable: true, cell: (row) => <PositionCell position={row.position} /> },
          ...(compareDay
            ? [{
              key: "compared",
              header: t("columns.compared", { day: formatDay(compareDay) }),
              align: "right" as const,
              cell: (row: (typeof shownRows)[number]) => {
                const then = onDay.get(row.keyword);
                if (compared === undefined) return <span className="text-muted">…</span>;
                // Not in that day's list says nothing of where it stood; a check that found it nowhere does.
                if (!then?.checked) return <span className="text-[12px] text-muted">{t("notInListThatDay")}</span>;
                if (then.position === null) return <span className="text-[12px] text-muted">{tc("notOnPageOne")}</span>;
                return <span className="font-mono text-[12px] text-secondary">{then.position}{row.position !== null && then.comparable ? <Change by={then.position - row.position} /> : null}</span>;
              },
            }]
            : [{ key: "change", header: t("columns.change"), align: "right" as const, sortable: true, cell: (row: (typeof shownRows)[number]) => <Change by={row.change} /> }]),
          { key: "volume", header: t("columns.volume"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.volume)}</span> },
          {
            key: "traffic",
            header: <span title={t("trafficHint")}>{t("columns.traffic")}</span>,
            align: "right",
            sortable: true,
            cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatVisits(row.traffic)}</span>,
          },
          ...(status === "OLDER"
            ? [{
              key: "lastSeen",
              header: t("columns.lastSeen"),
              sortable: true,
              cell: (row: (typeof shownRows)[number]) => <span className="text-[12px] text-secondary">{formatDay(row.day)}</span>,
            }]
            : []),
          {
            key: "page",
            header: t("columns.page"),
            className: CUT_COLUMN.second,
            cell: (row) => row.page
              ? <PageLinkCell href={recordHref({ kind: "page", page: row.page })} page={row.page} was={row.previousPage} />
              : <NoFigure />,
          },
        ]}
      />
    </div>
  );
}
