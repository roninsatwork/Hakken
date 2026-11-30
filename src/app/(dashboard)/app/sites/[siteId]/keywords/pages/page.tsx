"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, PageTypeLabel, RecordLinkCell } from "../../../_components/SiteCells";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { SiteChartCard } from "../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "../../../_components/SiteCharts";
import { useSiteRange } from "../../../_components/SiteDateRange";
import { datedRow } from "../../../_components/datedRows";
import { formatDayInWords, formatMonthInWords, formatNumber, toCsv } from "../../../_components/siteFormat";
import { useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { pagesSees } from "@/convex/utils/sees/eyeData/visibilityKeywords";
import { useSiteSearch, useSiteTicks } from "../../../_components/useSiteParam";
import { TableDownload } from "../../../_components/SiteDownloads";
import { useSiteListPage } from "../../../_components/useSitePagedTable";
import { useSiteSort } from "../../../_components/useSiteSort";
import { HeldLine, isPartHeld } from "../../../_components/SiteCoverage";
import { usePageKinds } from "../../../../_components/usePageKinds";

/**
 * The columns that sort, over every page (docs/plans/active/
 * sites-table-sorting-plan.md): the address A to Z, the best position from
 * the top, and the most visits and searches first.
 */
const SORTS = { page: "asc", traffic: "desc", keywords: "desc", best: "asc" } as const;

/** The last day of a month, from any day in it. */
const lastOfMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

/**
 * Top pages (Organic search › Top pages): the site's pages by how many
 * searches each ranks for. Paged and searched on the server; the chart is the
 * number of ranking pages over the dates chosen.
 *
 * A lean table (Anthony kept the layout on 27 November 2026, "the pages
 * overview page is good", and its words and table were redone:
 * visibility-top-pages-and-page-detail-plan-2026-11-27.md): the page and four
 * figures, one line a row. The share of the website's visits under each
 * figure and the supplier's count of linking websites, which can't be listed,
 * came off. Folder and the type or classification are tick lists. Each row
 * opens the page's own screen.
 *
 * Once the website has classifications of the company's own, the Type
 * column and filter are the page's classification — each classification
 * and Not sorted — in place of Hakken's page types (page-groups-plan.md,
 * decision 2).
 */
export default function SitePagesPage() {
  const t = useTranslations("sites.pages");
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const tc = useTranslations("sites.common");
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const [search, setSearch, term] = useSiteSearch();
  // Tick lists kept in the address, every choice ticked to start (Anthony, 2026-11-26: "multi select drop downs"). A
  // link with one folder or one classification (the page's Folder, the Overview's pages by kind) ticks that one.
  const [folderTicks, setFolders] = useSiteTicks("section");
  const pageKinds = usePageKinds(siteId);
  const [typeTicks, setTypes] = useSiteTicks("type");
  const classified = pageKinds.classified;
  const tr = useTranslations("sites.keywordRecord");
  // The dates chosen, said as the keyword page's chart says them: "in October", else "from 28 May to 27 November".
  const wholeMonth = range.from.endsWith("-01") && range.to === lastOfMonth(range.from);
  const when = wholeMonth
    ? tr("when.inMonth", { month: formatMonthInWords(range.from.slice(0, 7)) })
    : tr("when.fromTo", { from: formatDayInWords(range.from), to: formatDayInWords(range.to) });
  const order = useSiteSort(SORTS, "keywords");

  const sections = useQuery(api.siteKeywords.listSections, { siteId })?.rows;
  const folderChoices = (sections ?? []).map((entry) => ({ key: entry.section, label: entry.section }));
  const typeChoices = pageKinds.options.map((entry) => ({ key: entry.value, label: entry.label }));
  const folders = folderTicks ?? folderChoices.map((choice) => choice.key);
  const types = typeTicks ?? typeChoices.map((choice) => choice.key);
  // A list ticked in full asks for every page; one the reader narrowed asks for those it ticks.
  const narrowedFolders = folderTicks !== null && !(sections && folderChoices.every((choice) => folderTicks.includes(choice.key)));
  const narrowedTypes = typeTicks !== null && !typeChoices.every((choice) => typeTicks.includes(choice.key));
  const table = useSiteListPage(api.siteKeywords.listPages, {
    siteId,
    ...(term ? { search: term } : {}),
    ...(narrowedFolders ? { sections: folderTicks } : {}),
    ...(narrowedTypes ? { pageTypes: typeTicks } : {}),
    sort: order.key,
    direction: order.direction,
  }, [{ siteId, list: "pages" }]);
  const series = useQuery(api.siteCharts.siteSeries, { siteId, from: range.from, to: range.to, step: range.step });
  // Every page summed on the server, for the eye alone (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): the
  // table shows one page of them. Each kind of page in the reader's words, as the Type column names it.
  const figures = useQuery(api.siteKeywords.pageFigures, { siteId });
  const tn = useTranslations("sites.seesNames");
  // Each kind's words as one text, the same while they are: `label` is new on every draw, so the figures are built again
  // only when a part changes.
  const kindWords = (figures?.kinds ?? []).map((kind) => `${kind.kind}\u0000${pageKinds.label(kind.kind)}`).join("\u0001");
  const sees = useMemo(() => {
    const words = new Map(kindWords.split("\u0001").map((entry) => entry.split("\u0000") as [string, string]));
    return pagesSees(table.result, figures, series, (kind) => words.get(kind) ?? kind, { website: site?.host ?? tn("wholeWebsite"), itsSearches: tn("itsSearches"), quietPages: tn("quietPages"), topFive: tn("topFive"), oneSearch: tn("oneSearch") });
  }, [table.result, figures, series, kindWords, site?.host, tn]);
  const points = (series?.[0]?.points ?? []).filter((point) => point.pages !== undefined || point.estimatedTraffic !== undefined);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<FileText className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees screen="keywordsPages" seen={table.result?.seen} data={sees} />
      {/* A list held in part (sites-data-completeness-plan.md, §4.E): the pages are those of the searches held. */}
      {isPartHeld(site?.coverage) ? (
        <div className="flex flex-col gap-1">
          <HeldLine coverage={site?.coverage} />
          <p className="text-[12px] leading-relaxed text-secondary">{t("ofHeld")}</p>
        </div>
      ) : null}

      <SiteChartCard
        title={t("chartTitle")}
        hint={t("chartHint", { when })}
        exportName={`${site?.host ?? "site"}-ranking-pages-${range.from}-to-${range.to}`}
        csv={() => toCsv(["day", t("chartTitle"), t("chartVisits")], points.map((point) => [point.day, point.pages, point.estimatedTraffic]))}
        enoughData={points.length > 0}
      >
        <SiteLineChart
          data={points.map((point) => datedRow(point, { pages: point.pages ?? null, traffic: point.estimatedTraffic ?? null }))}
          series={[
            { key: "pages", name: t("chartTitle"), colour: SITE_SERIES_COLOURS[1] },
            { key: "traffic", name: t("chartVisits"), colour: SITE_SERIES_COLOURS[0] },
          ]}
        />
      </SiteChartCard>

      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row._id}
        onRowClick={(row) => router.push(recordHref({ kind: "page", page: row.page }))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <TickSelect label={t("folderFilter")} everyWord={t("everyFolder")} choices={folderChoices} ticked={folders} onChange={setFolders} />
            <TickSelect
              label={classified ? t("categoryFilter") : t("typeShort")}
              everyWord={classified ? t("everyCategory") : t("everyType")}
              choices={typeChoices}
              ticked={types}
              onChange={setTypes}
            />
          </>
        }
        cardHeader={<TableBar footer={table.footer} noun="pages" actions={<TableDownload siteId={siteId} kind="pages" sort={order.tableSort} />} />}
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: term || narrowedFolders || narrowedTypes ? t("noMatch") : t("empty") }}
        footer={table.footer}
        sort={order.tableSort}
        columns={[
          {
            key: "page",
            header: t("columns.page"),
            sortable: true,
            className: CUT_COLUMN.first,
            cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "page", page: row.page })} className="text-[12px] text-info">{row.page || "/"}</RecordLinkCell>,
          },
          {
            key: "type",
            // "Category", with Classification on hover, as Search Console's redone Classifications screen heads it.
            header: classified ? <span title={tc("classification")}>{t("columns.category")}</span> : t("typeShort"),
            cell: (row) => <PageTypeLabel type={row.kind} kinds={pageKinds} />,
          },
          // One line a row: the share of the website's visits that sat under each figure is gone (the table rule).
          { key: "traffic", header: <span title={t("columns.trafficHover")}>{t("columns.traffic")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[13px] text-foreground">{formatNumber(row.traffic)}</span> },
          { key: "keywords", header: <span title={t("columns.searchesHover")}>{t("columns.searches")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[13px]">{formatNumber(row.keywords)}</span> },
          { key: "best", header: <span title={t("columns.bestHover")}>{t("columns.bestShort")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{row.bestPosition}</span> },
        ]}
      />
    </div>
  );
}
