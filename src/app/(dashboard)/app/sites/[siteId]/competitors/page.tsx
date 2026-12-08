"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, Plus, Swords, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Change } from "@/src/ui/components/screens/Change";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useTrackingPaths } from "../../../_components/trackingPaths";
import { CUT_COLUMN, RecordLinkCell } from "../../_components/SiteCells";
import { heldIcon } from "../../_components/siteGroups";
import { MarkedHost } from "../../_components/SiteMark";
import { formatDay, formatMonthInWords, formatNumber } from "../../_components/siteFormat";
import { useSiteRecordHref } from "../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../_components/useSite";
import { sideBySideSees } from "@/convex/utils/sees/competitors";
import { SiteSees } from "../../_components/SiteSees";
import { sideBySideSeen } from "@/convex/utils/sees/eyeData/visibility";
import { useSitePager } from "../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../_components/useSiteSort";
import { sharedSiteQuery, useSiteParam, useSiteSearch, useSiteTicks } from "../../_components/useSiteParam";
import { ListDownload } from "../../_components/SiteDownloads";
import { SiteViewSwitch } from "../../_components/SiteViewSwitch";
import { YearChart } from "../../_components/YearChart";
import { useYearSeries, type YearSeriesPoint } from "../../_components/useYearSeries";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { ukDay } from "@/convex/utils/calendarPeriods";

type Measure = "estimatedTraffic" | "rankedKeywordsTotal" | "referringDomains" | "domainRank";
const MEASURES: Measure[] = ["estimatedTraffic", "rankedKeywordsTotal", "referringDomains", "domainRank"];
/** A month's figure for one of the chart's measures. */
const read = (measure: string) => (point: YearSeriesPoint) => point[measure as Measure] as number | null | undefined;

type View = "stand" | "moves";
const VIEWS: View[] = ["stand", "moves"];
type Way = "UP" | "DOWN";
const WAYS: Way[] = ["UP", "DOWN"];

type StandRow = { websiteId: string; host: string; isYou: boolean; estimatedTraffic: number | null; keywords: number | null; referringDomains: number | null; change: number | null; day: string | null };
type MoveRow = { siteId: string; host: string; newSearches: number; climbed: number; fell: number; change: number | null };

/** The columns that sort (sites-table-sorting-plan.md): the website A to Z, every figure the most first. */
const STAND_SORTS: SiteSortColumns<StandRow, "website" | "traffic" | "change" | "keywords" | "domains"> = {
  website: { value: (row) => row.host, first: "asc" },
  traffic: { value: (row) => row.estimatedTraffic, first: "desc" },
  change: { value: (row) => row.change, first: "desc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  domains: { value: (row) => row.referringDomains, first: "desc" },
};
const MOVE_SORTS: SiteSortColumns<MoveRow, "website" | "new" | "climbed" | "fell" | "change"> = {
  website: { value: (row) => row.host, first: "asc" },
  new: { value: (row) => row.newSearches, first: "desc" },
  climbed: { value: (row) => row.climbed, first: "desc" },
  fell: { value: (row) => row.fell, first: "desc" },
  change: { value: (row) => row.change, first: "desc" },
};

/** The month before another, `2026-11` → `2026-10`. */
function monthBefore(month: string): string {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 2, 1)).toISOString().slice(0, 7);
}

/**
 * Competitor comparison, Side by side until 1 December 2026 (docs/plans/active/competitor-comparison-plan-2026-12-01.md;
 * Anthony: "it needs a new UX to look at this / charts over time / search and filter tables / too much on one screen",
 * then of the drawings "i think way 3"). This website beside the competitors it tracks: their last 12 months on one
 * chart, opening on organic traffic, then one lean table whose view switch picks where each stands at its newest check
 * or what each competitor did last month. Neither follows the dates, so the page has no dates menu.
 *
 * Since 5 December 2026 the company tracks its own websites here, where only a super admin could in Admin
 * (clients-mix-build-plan-2026-12-05.md; drawn as `docs/plans/assets/clients-add-websites/look/mixRivals-1440.png`):
 * Track a website opens its own page, and each tracked website's row has a move button, to compare it with another of
 * the company's own websites instead (shown only where it has another), and a bin, to stop tracking it after a yes.
 * People who can only read see none of them, and a tracked website's own page has none. The same page is copied inside
 * the website's Settings as Tracked websites (`trackingPaths.ts`), with no eye and no row opening a page outside Settings.
 */
export default function SiteSideBySidePage() {
  const t = useTranslations("sites.sideBySide");
  const tc = useTranslations("sites.common");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const query = sharedSiteQuery(useSearchParams());
  const paths = useTrackingPaths(siteId);
  const room = useQuery(api.siteTracking.trackedWebsiteRoom, { siteId });
  const stopTracking = useMutation(api.siteTracking.stopTrackingMine);
  const { run, isBusy } = useAdminAction({ scope: "sites-stop-tracking" });
  const [stopping, setStopping] = useState<{ siteId: string; host: string } | null>(null);
  // Changes are made from one of the company's own websites, by someone who can do more than read.
  const canChange = useCanWriteHere() && site?.relationship === "OWNED";
  const canMove = (room?.owned.length ?? 0) > 1;
  const year = useYearSeries(siteId, "tracked");
  const figures = useQuery(api.siteCharts.siteAndRivals, { siteId });
  const rivals = useQuery(api.siteCompetitors.listRivals, { siteId });
  const moves = useQuery(api.siteRivalMoves.rivalMoves, { siteId, period: "lastMonth" });
  // Every website's last 12 months, read whatever the Compare menu shows: the table's moves and the eye read them too.
  // The same read as the chart's Competitors line, so the two share it.
  const lines = useQuery(api.siteCharts.siteSeries, { siteId, from: `${year.months[0]}-01`, to: ukDay(), step: "month", withRivals: true });
  const [view, setView] = useSiteParam<View>("show", "stand", VIEWS);
  const [wayTicks, setWays] = useSiteTicks("traffic");
  const ways = (wayTicks ?? WAYS).filter((entry): entry is Way => (WAYS as string[]).includes(entry));
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term);
  const keep = (row: { host: string; change: number | null }) =>
    (!matches || matches(row.host)) && (ways.length === WAYS.length || (row.change !== null && ((row.change > 0 && ways.includes("UP")) || (row.change < 0 && ways.includes("DOWN")))));

  // Each website's traffic at its newest check against the month before, from its own 12 months.
  const traffic = useMemo(() => new Map((lines ?? []).map((line) => [line.host, new Map(line.points.map((point) => [point.day.slice(0, 7), point.estimatedTraffic ?? null]))])), [lines]);
  const newestMonth = (figures ?? []).map((row) => row.day).filter((day): day is string => Boolean(day)).sort().at(-1)?.slice(0, 7) ?? null;
  const since = newestMonth ? formatMonthInWords(monthBefore(newestMonth)) : "";
  const standRows: StandRow[] = (figures ?? []).map((row) => {
    const before = row.day ? traffic.get(row.host)?.get(monthBefore(row.day.slice(0, 7))) ?? null : null;
    return {
      websiteId: row.websiteId, host: row.host, isYou: row.isYou, estimatedTraffic: row.estimatedTraffic, keywords: row.keywords,
      referringDomains: row.referringDomains, day: row.day, change: row.estimatedTraffic !== null && before !== null ? row.estimatedTraffic - before : null,
    };
  });
  const moveRows: MoveRow[] = (moves ?? []).map((row) => ({
    siteId: row.siteId, host: row.host, newSearches: row.newSearches, climbed: row.climbed, fell: row.fell,
    change: row.visits !== null && row.visitsBefore !== null ? row.visits - row.visitsBefore : null,
  }));
  const stand = useSiteSortedList(figures ? standRows.filter(keep) : undefined, STAND_SORTS, { opening: "traffic", name: (row) => row.host });
  const moved = useSiteSortedList(moves ? moveRows.filter(keep) : undefined, MOVE_SORTS, { opening: "new", name: (row) => row.host, table: "moves" });
  const standPager = useSitePager(stand.rows, { isLoading: figures === undefined });
  const movePager = useSitePager(moved.rows, { isLoading: moves === undefined, table: "moves" });
  // Competitors are checked once a month: a month with no new check says when the newest was, rather than noughts.
  const lastCheck = moves && moves.length > 0 && moves.every((row) => !row.checked)
    ? moves.reduce<string | null>((newest, row) => (row.lastCheck && (!newest || row.lastCheck > newest) ? row.lastCheck : newest), null)
    : null;

  // A competitor opens its own page; this site is the one being read. Inside Settings it opens nothing, so nobody leaves.
  const rivalHref = (host: string): string | null => {
    if (paths.inSettings) return null;
    const hold = site?.rivals.find((entry) => entry.host === host);
    return hold ? recordHref({ kind: "rival", rivalId: hold.siteId }) : null;
  };
  // A tracked website's move and stop buttons; the website itself has none.
  const actionsColumn = (holdOf: (row: { host: string }) => string | null) => (canChange ? [{
    key: "actions",
    hiddenHeader: t("columns.actions"),
    align: "right" as const,
    className: "w-px",
    cell: (row: { host: string }) => {
      const hold = holdOf(row);
      if (!hold) return null;
      return (
        <RowActions alwaysVisible>
          {canMove ? (
            <RowIconButton label={t("moveTip", { host: row.host })} navigates onClick={() => router.push(`${paths.moveWebsite}${query}${query ? "&" : "?"}website=${hold}`)}>
              <ArrowLeftRight className="h-4 w-4" />
            </RowIconButton>
          ) : null}
          <RowIconButton label={t("stopTip", { host: row.host })} onClick={() => setStopping({ siteId: hold, host: row.host })}>
            <Trash2 className="h-4 w-4" />
          </RowIconButton>
        </RowActions>
      );
    },
  }] : []);
  const rivalHold = (row: { host: string }) => site?.rivals.find((entry) => entry.host === row.host)?.siteId ?? null;

  const websiteCell = (host: string, isYou: boolean) => {
    const href = isYou ? null : rivalHref(host);
    const className = `text-[13px] text-foreground ${isYou ? "font-medium" : ""}`;
    return (
      <MarkedHost host={host} iconUrl={heldIcon(site?.holds, { host })} owned={isYou && site?.relationship === "OWNED"}>
        {href ? <RecordLinkCell cut href={href} className={className}>{host}</RecordLinkCell> : <span className={`truncate ${className}`}>{host}</span>}
      </MarkedHost>
    );
  };
  const head = (key: string, hover: string) => <span className="whitespace-nowrap" title={hover}>{t(`columns.${key}`)}</span>;
  const number = (value: number | null, strong = false) => <span className={`font-mono text-[12px] ${strong ? "text-foreground" : "text-secondary"}`}>{formatNumber(value)}</span>;
  const changeHint = since ? t("columns.changeHint", { month: since }) : t("columns.trafficHint");

  // What the eye reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): each website's newest check as the
  // table shows it, the chart's 12 months, the searches compared, and what each competitor did last month.
  const te = useTranslations("sites.sideBySide.eye");
  const seen = useMemo(() => (figures && rivals ? sideBySideSeen(figures, rivals, lines, moves, { middle: te("middle"), youAbove: te("youAbove") }) : undefined), [figures, rivals, lines, moves, te]);
  const filters = (
    <>
      <SiteViewSwitch label={t("show")} options={VIEWS.map((entry) => ({ value: entry, label: t(`views.${entry}`) }))} value={view} onChange={setView} />
      <TickSelect label={t("trafficFilter")} everyWord={t("trafficEvery")} choices={WAYS.map((entry) => ({ key: entry, label: t(`ways.${entry}`) }))} ticked={ways} onChange={setWays} />
    </>
  );
  const filtered = Boolean(term) || ways.length < WAYS.length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Swords className="h-5 w-5 text-brand" />}
        title={t("title")}
        // Inside Settings a row opens nothing, so the line doesn't say to click one.
        description={paths.inSettings ? t("descriptionSettings") : t("description")}
        action={canChange ? (
          <PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={() => router.push(`${paths.trackWebsite}${query}`)}>{t("track")}</PagePrimaryAction>
        ) : undefined}
      />
      {paths.inSettings ? null : <SiteSees screen="competitors" seen={rivals && sideBySideSees(rivals, (host) => site?.holds.find((entry) => entry.host === host)?.siteId ?? null)} data={seen} />}

      <YearChart
        dated={false}
        title={t("chartTitle")}
        exportName={`${site?.host ?? "site"}-tracked-websites`}
        host={site?.host ?? ""}
        months={year.months}
        measures={MEASURES.map((measure) => ({ key: measure, name: t(`measures.${measure}`) }))}
        opening={["estimatedTraffic"]}
        openingLines="tracked"
        own={(month, measure) => year.own(month, read(measure))}
        tracked={{ websites: year.websites, measures: MEASURES, value: (website, month, measure) => year.tracked(website, month, read(measure)) }}
        years={(month, measure) => year.years(month, read(measure))}
        onLinesChange={year.setLines}
      />

      {view === "stand" ? (
        <DataTable
          rows={standPager.pageRows}
          rowKey={(row) => row.websiteId}
          onRowClick={(row) => { const href = row.isYou ? null : rivalHref(row.host); if (href) router.push(href); }}
          rowClickable={(row) => !row.isYou && rivalHref(row.host) !== null}
          search={{ value: search, onChange: setSearch, placeholder: tc("findWebsite") }}
          filters={filters}
          cardHeader={<TableBar footer={standPager.footer} noun="websites" actions={<ListDownload fileName={`${site?.host ?? "site"}-tracked-websites`} rows={stand.rows ?? []} columns={[{ header: t("columns.website"), value: (row) => row.host }, { header: t("columns.trafficHint"), value: (row) => row.estimatedTraffic }, { header: changeHint, value: (row) => row.change }, { header: t("columns.keywordsHint"), value: (row) => row.keywords }, { header: t("columns.domainsHint"), value: (row) => row.referringDomains }, { header: tc("lastChecked"), value: (row) => row.day }]} />} />}
          empty={{ icon: <Swords className="h-8 w-8 text-muted/30" />, label: filtered ? tc("noWebsiteMatch") : t("empty") }}
          footer={standPager.footer}
          sort={stand.tableSort}
          columns={[
            { key: "website", header: t("columns.website"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => websiteCell(row.host, row.isYou) },
            { key: "traffic", header: head("traffic", t("columns.trafficHint")), align: "right", sortable: true, cell: (row) => number(row.estimatedTraffic, true) },
            { key: "change", header: head("change", changeHint), align: "right", sortable: true, cell: (row) => <Change by={row.change} format={formatNumber} /> },
            { key: "keywords", header: head("keywords", t("columns.keywordsHint")), align: "right", sortable: true, cell: (row) => number(row.keywords) },
            { key: "domains", header: head("domains", t("columns.domainsHint")), align: "right", sortable: true, cell: (row) => number(row.referringDomains) },
            ...actionsColumn((row) => (standRows.find((one) => one.host === row.host)?.isYou ? null : rivalHold(row))),
          ]}
        />
      ) : (
        <DataTable
          rows={movePager.pageRows}
          rowKey={(row) => row.siteId}
          onRowClick={(row) => { if (!paths.inSettings) router.push(recordHref({ kind: "rival", rivalId: row.siteId })); }}
          rowClickable={() => !paths.inSettings}
          search={{ value: search, onChange: setSearch, placeholder: t("findCompetitor") }}
          filters={filters}
          cardHeader={<TableBar footer={movePager.footer} noun="websites" {...(lastCheck ? { description: t("notChecked", { day: formatDay(lastCheck) }) } : {})} actions={<ListDownload fileName={`${site?.host ?? "site"}-tracked-websites-last-month`} rows={moved.rows ?? []} columns={[{ header: t("columns.competitor"), value: (row) => row.host }, { header: t("columns.newHint"), value: (row) => row.newSearches }, { header: t("columns.climbedHint"), value: (row) => row.climbed }, { header: t("columns.fellHint"), value: (row) => row.fell }, { header: changeHint, value: (row) => row.change }]} />} />}
          empty={{ icon: <Swords className="h-8 w-8 text-muted/30" />, label: filtered ? tc("noWebsiteMatch") : t("movesEmpty") }}
          footer={movePager.footer}
          sort={moved.tableSort}
          columns={[
            { key: "website", header: t("columns.competitor"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => websiteCell(row.host, false) },
            { key: "new", header: head("new", t("columns.newHint")), align: "right", sortable: true, cell: (row) => number(row.newSearches, true) },
            { key: "climbed", header: head("climbed", t("columns.climbedHint")), align: "right", sortable: true, cell: (row) => number(row.climbed) },
            { key: "fell", header: head("fell", t("columns.fellHint")), align: "right", sortable: true, cell: (row) => number(row.fell) },
            { key: "change", header: head("change", changeHint), align: "right", sortable: true, cell: (row) => <Change by={row.change} format={formatNumber} /> },
            ...actionsColumn((row) => moveRows.find((one) => one.host === row.host)?.siteId ?? null),
          ]}
        />
      )}

      <ConfirmationModal
        isOpen={stopping !== null}
        onClose={() => setStopping(null)}
        title={t("stopConfirm.title", { host: stopping?.host ?? "" })}
        cancelLabel={t("stopConfirm.keep")}
        confirmLabel={t("stopConfirm.stop")}
        isSubmitting={isBusy("stop")}
        onConfirm={async () => {
          if (!stopping) return;
          const outcome = await run(() => stopTracking({ siteId: stopping.siteId as Id<"companyWebsites"> }), { key: "stop", fallbackMessage: t("stopConfirm.failed") });
          if (outcome.ok) setStopping(null);
        }}
      >
        <p>{t("stopConfirm.body")}</p>
      </ConfirmationModal>
    </div>
  );
}
