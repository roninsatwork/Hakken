"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Unlink } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { formatNumber } from "../../../_components/siteFormat";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { useBacklinkStepLinks } from "../../../_components/useBacklinkStepLinks";
import { brokenLinksSees } from "@/convex/utils/sees/eyeData/visibilityLinkLists";
import { useSiteSearch } from "../../../_components/useSiteParam";
import { TableDownload } from "../../../_components/SiteDownloads";
import { useSiteListPage } from "../../../_components/useSitePagedTable";
import { useSiteSort } from "../../../_components/useSiteSort";
import { ListHeldLine } from "../../../_components/SiteCoverage";
import { CompetitorNotCollected, useIsCompetitor } from "../../../_components/CompetitorNotCollected";
import { YearChart } from "../../../_components/YearChart";
import { useYearSeries } from "../../../_components/useYearSeries";

/**
 * The columns that sort, over every broken link (docs/plans/active/
 * sites-table-sorting-plan.md): the linking website A to Z, the answer the
 * broken page gives (server errors before a 404), and the strongest first.
 */
const SORTS = { from: "asc", code: "desc", domainRank: "desc" } as const;

/**
 * Broken backlinks: links from other websites that land on a page here that
 * no longer works — the links worth mending — strongest linking website
 * first, from the broken-only pass of the backlinks list.
 *
 * Above it, the last 12 months of broken backlinks, counted since 23 September 2026, beside the competitors; and one line
 * a row, the referring page's address alone (docs/plans/active/backlinks-charts-plan-2026-12-01.md; Anthony on the
 * canvas, 1 December 2026: "one line per row", then "ok i think we can build this now").
 */
export default function SiteBrokenBacklinksPage() {
  const t = useTranslations("sites.backlinksBroken");
  const competitor = useIsCompetitor();
  const siteId = useSiteId();
  const stepLinks = useBacklinkStepLinks();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const [search, setSearch, term] = useSiteSearch();
  const order = useSiteSort(SORTS, "domainRank");
  const table = useSiteListPage(api.siteLinkLists.listBrokenBacklinks, { siteId, ...(term ? { search: term } : {}), sort: order.key, direction: order.direction });
  // The whole list's length, for what the rows kept are of (sites-data-completeness-plan.md, §4.E).
  const totals = useQuery(api.siteLinks.linkListTotals, { siteId });
  const tn = useTranslations("sites.seesNames");
  const site = useSite();
  const year = useYearSeries(siteId);

  // Bought for a company's own websites only (finish-off plan, items 6b, 6c and 14).
  if (competitor) {
    return (
      <CompetitorNotCollected
        icon={<Unlink className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        notice={t("competitor")}
        tab="backlinks/broken"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Unlink className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees
        screen="backlinksBroken"
        links={stepLinks}
        seen={table.result?.seen}
        data={brokenLinksSees(table.result, totals, { brokenLinks: tn("brokenLinks"), brokenFollowed: tn("brokenFollowed"), brokenWebsites: tn("brokenWebsites"), brokenSince: tn("brokenSince") }, year.series?.[0]?.points)}
      />
      <YearChart
        dated={false}
        title={t("chartTitle")}
        exportName={`${site?.host ?? "site"}-broken-backlinks`}
        host={site?.host ?? ""}
        months={year.months}
        measures={[{ key: "brokenBacklinks", name: t("measure") }]}
        opening={["brokenBacklinks"]}
        own={(month) => year.own(month, (point) => point.brokenBacklinks)}
        tracked={{ websites: year.websites, measures: ["brokenBacklinks"], value: (website, month) => year.tracked(website, month, (point) => point.brokenBacklinks) }}
        onLinesChange={year.setLines}
      />
      <ListHeldLine held={!term ? table.result?.total : undefined} total={totals?.broken} />
      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row._id}
        onRowClick={(row) => router.push(recordHref({ kind: "page", page: row.pageTo }))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        cardHeader={<TableBar footer={table.footer} noun="brokenBacklinks" actions={<TableDownload siteId={siteId} kind="broken" sort={order.tableSort} />} />}
        empty={{ icon: <Unlink className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("empty") }}
        footer={table.footer}
        sort={order.tableSort}
        columns={[
          {
            key: "from",
            header: <span className="whitespace-nowrap" title={t("columns.fromHint")}>{t("columns.from")}</span>,
            sortable: true,
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            // One line a row: the referring page's address without https://, whole on hover, opening the page it points at.
            cell: (row) => (
              <RecordLinkCell cut hover={row.urlFrom} href={recordHref({ kind: "page", page: row.pageTo })} className="text-[12px] text-info">
                {row.urlFrom.replace(/^https:\/\//, "")}
              </RecordLinkCell>
            ),
          },
          { key: "to", header: <span className="whitespace-nowrap" title={t("columns.toHint")}>{t("columns.to")}</span>, className: CUT_COLUMN.second, cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "page", page: row.pageTo })} className="text-[12px] text-info">{row.pageTo || "/"}</RecordLinkCell> },
          { key: "code", header: <span className="whitespace-nowrap" title={t("columns.codeHint")}>{t("columns.code")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{row.statusCode ?? "–"}</span> },
          { key: "anchor", header: <span className="whitespace-nowrap">{t("columns.anchor")}</span>, cell: (row) => <span className="block max-w-[28ch] truncate text-[12px] text-secondary" title={row.anchor ?? undefined}>{row.anchor ?? "–"}</span> },
          { key: "domainRank", header: <span className="whitespace-nowrap">{t("columns.domainRank")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.domainRank)}</span> },
        ]}
      />
    </div>
  );
}
