"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, LinkStatusLabel, RecordLinkCell } from "../../../_components/SiteCells";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { formatDay, formatNumber } from "../../../_components/siteFormat";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { useBacklinkStepLinks } from "../../../_components/useBacklinkStepLinks";
import { linkingWebsitesSees } from "@/convex/utils/sees/eyeData/visibilityLinkLists";
import { useSiteParam, useSiteSearch } from "../../../_components/useSiteParam";
import { TableDownload } from "../../../_components/SiteDownloads";
import { useSiteListPage } from "../../../_components/useSitePagedTable";
import { useSiteSort } from "../../../_components/useSiteSort";
import { ListHeldLine } from "../../../_components/SiteCoverage";
import { YearChart } from "../../../_components/YearChart";
import { YearBars } from "../../../_components/YearBars";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { useYearSeries, type YearSeriesPoint } from "../../../_components/useYearSeries";

type Status = "LIVE" | "LOST";
type Attribute = "DOFOLLOW" | "NOFOLLOW";
type Measure = "referringDomains" | "backlinks" | "domainRank";

const STATUSES: Status[] = ["LIVE", "LOST"];
const ATTRIBUTES: Attribute[] = ["DOFOLLOW", "NOFOLLOW"];
const MEASURES: Measure[] = ["referringDomains", "backlinks", "domainRank"];

/**
 * The columns that sort, over every linking website (docs/plans/active/
 * sites-table-sorting-plan.md): the website A to Z; the strongest, most links,
 * most suspicious and newest first.
 */
const SORTS = { domain: "asc", rank: "desc", backlinks: "desc", spam: "desc", firstSeen: "desc" } as const;

/** A month's figure for one of the chart's measures. */
const read = (measure: string) => (point: YearSeriesPoint) => point[measure as Measure];

/**
 * Referring domains: every website linking here — its strength, its links,
 * when it first linked and whether it still does — paged on the server.
 *
 * Two charts over the last 12 months sit above the table, whatever the list holds
 * (docs/plans/active/backlinks-charts-plan-2026-12-01.md; Anthony, 1 December 2026, "ok i think we can build this
 * now"): Overview's chart of referring domains, backlinks and Domain rank, set beside the competitors or last year, and
 * the websites that started and stopped linking each month. The filters are tick lists and every label is the SEO
 * term agreed on 30 November 2026.
 */
export default function SiteReferringDomainsPage() {
  const t = useTranslations("sites.backlinksDomains");
  const tl = useTranslations("sites.linkLists");
  const siteId = useSiteId();
  const stepLinks = useBacklinkStepLinks();
  const site = useSite();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const [search, setSearch, term] = useSiteSearch();
  const [status, setStatus] = useSiteParam<Status | "">("status", "", STATUSES);
  // One of the two link attributes, or both (""): the websites with a nofollow link here, or a followed one.
  const [follow, setFollow] = useSiteParam<Attribute | "">("follow", "", ATTRIBUTES);
  const order = useSiteSort(SORTS, "rank");
  const table = useSiteListPage(api.siteLinkLists.listReferringDomains, {
    siteId,
    ...(term ? { search: term } : {}),
    ...(status ? { status } : {}),
    ...(follow === "NOFOLLOW" ? { follow } : {}),
    ...(follow === "DOFOLLOW" ? { dofollow: true } : {}),
    sort: order.key,
    direction: order.direction,
  });
  // The whole list's length, for what the rows kept are of (sites-data-completeness-plan.md, §4.E).
  const totals = useQuery(api.siteLinks.linkListTotals, { siteId });
  const tn = useTranslations("sites.seesNames");
  const year = useYearSeries(siteId);
  const months = useQuery(api.siteLinkLists.referringDomainMonths, { siteId, from: year.months[0], to: year.months[year.months.length - 1] });
  const byMonth = new Map((months?.months ?? []).map((row) => [row.month, row]));
  // A tick list keeps one choice when one is ticked, and none when both or neither are.
  const oneOf = <Choice extends string>(next: string[], every: readonly Choice[]): Choice | "" =>
    next.length === 1 && every.includes(next[0] as Choice) ? (next[0] as Choice) : "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Network className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees
        screen="backlinksDomains"
        links={stepLinks}
        seen={table.result?.seen}
        data={linkingWebsitesSees(
          table.result,
          totals,
          { linkingNow: tn("linkingNow"), stoppedLinking: tn("stoppedLinking"), referringDomainsYear: tn("referringDomainsYear"), domainRankYear: tn("domainRankYear"), lostYear: tn("lostYear"), newYear: tn("newYear") },
          // The two charts' 12 months, once both are read: the eye reads what the charts draw.
          year.series && months ? { series: year.series[0]?.points ?? [], months: months.months } : undefined,
        )}
      />

      <YearChart
        dated={false}
        title={t("chartTitle")}
        exportName={`${site?.host ?? "site"}-referring-domains`}
        host={site?.host ?? ""}
        months={year.months}
        measures={MEASURES.map((measure) => ({ key: measure, name: t(`measures.${measure}`) }))}
        opening={["referringDomains"]}
        own={(month, measure) => year.own(month, read(measure))}
        tracked={{ websites: year.websites, measures: MEASURES, value: (website, month, measure) => year.tracked(website, month, read(measure)) }}
        years={(month, measure) => year.years(month, read(measure))}
        onLinesChange={year.setLines}
      />
      <YearBars
        grouped
        title={t("newLostTitle")}
        hint={t("newLostHint")}
        exportName={`${site?.host ?? "site"}-new-and-lost-referring-domains`}
        months={year.months}
        pick={t("newLostPick")}
        parts={[
          { key: "gained", name: t("newLostGained"), colour: SITE_SERIES_COLOURS[0] },
          { key: "lost", name: t("newLostLost"), colour: SITE_SERIES_COLOURS[1] },
        ]}
        value={(month, part) => {
          const row = byMonth.get(month);
          return row ? (part === "gained" ? row.gained : row.lost) : null;
        }}
      />

      <ListHeldLine held={!term && !status && !follow ? table.result?.total : undefined} total={totals?.referringDomains} />
      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row.domain}
        onRowClick={(row) => router.push(recordHref({ kind: "domain", domain: row.domain }))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <TickSelect
              label={tl("statusFilter")}
              everyWord={tl("liveAndLost")}
              choices={STATUSES.map((key) => ({ key, label: tl(`statuses.${key}`) }))}
              ticked={status ? [status] : STATUSES}
              onChange={(next) => setStatus(oneOf(next, STATUSES))}
            />
            <TickSelect
              label={tl("attributeFilter")}
              everyWord={tl("anyAttribute")}
              choices={[{ key: "DOFOLLOW", label: tl("dofollow") }, { key: "NOFOLLOW", label: tl("nofollow") }]}
              ticked={follow ? [follow] : ATTRIBUTES}
              onChange={(next) => setFollow(oneOf(next, ATTRIBUTES))}
            />
          </>
        }
        cardHeader={<TableBar footer={table.footer} noun="referringDomains" actions={<TableDownload siteId={siteId} kind="domains" sort={order.tableSort} />} />}
        empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: term || status || follow ? t("noMatch") : t("empty") }}
        footer={table.footer}
        sort={order.tableSort}
        columns={[
          {
            key: "domain",
            header: <span className="whitespace-nowrap" title={t("domainHint")}>{t("columns.domain")}</span>,
            sortable: true,
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "domain", domain: row.domain })}>{row.domain}</RecordLinkCell>,
          },
          { key: "rank", header: <span className="whitespace-nowrap" title={t("rankHint")}>{t("columns.rank")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.rank)}</span> },
          { key: "backlinks", header: t("columns.backlinks"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.backlinks)}</span> },
          { key: "spam", header: <span className="whitespace-nowrap">{t("columns.spam")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.spamScore)}</span> },
          { key: "firstSeen", header: <span className="whitespace-nowrap">{t("columns.firstSeen")}</span>, sortable: true, cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{formatDay(row.firstSeen)}</span> },
          { key: "status", header: t("columns.status"), cell: (row) => <LinkStatusLabel status={row.status} /> },
        ]}
      />
    </div>
  );
}
