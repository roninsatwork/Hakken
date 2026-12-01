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
import { YearChart } from "../../../_components/YearChart";
import { useYearSeries, type YearSeriesPoint } from "../../../_components/useYearSeries";
import { formatNumber } from "../../../_components/siteFormat";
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

/**
 * Top pages (Organic search › Top pages): the site's pages by how many
 * searches each ranks for. Paged and searched on the server; the table is the
 * newest check. The chart is Overview's own over the last 12 months, opening on
 * the ranking pages, with Show and Compare (monthly-collection-plan-2026-11-30.md,
 * part 2; Anthony, 30 November 2026, "Pages, position bands and new and lost",
 * then "Yes, build them"). With nothing here following them, the screen has no
 * Dates menu, and its eye reads the same 12 months.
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
  // The chart's 12 months, which the eye reads too; the competitors' months and the two calendar years only once Compare
  // draws them. Ranking pages are counted from the website's own list, so only estimated visits are set beside theirs.
  const year = useYearSeries(siteId);
  const series = year.series;
  const valueOf = (measure: string) => (point: YearSeriesPoint) => (measure === "pages" ? point.pages : point.estimatedTraffic);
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

      <YearChart
        dated={false}
        title={t("chartTitle")}
        exportName={`${site?.host ?? "site"}-ranking-pages`}
        host={site?.host ?? ""}
        months={year.months}
        measures={[{ key: "pages", name: t("chartTitle") }, { key: "estimatedTraffic", name: t("chartVisits") }]}
        opening={["pages"]}
        own={(month, measure) => year.own(month, valueOf(measure))}
        tracked={{
          websites: year.websites,
          measures: ["estimatedTraffic"],
          value: (website, month, measure) => year.tracked(website, month, valueOf(measure)),
        }}
        years={(month, measure) => year.years(month, valueOf(measure))}
        onLinesChange={year.setLines}
      />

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
