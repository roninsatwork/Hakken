"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Puzzle } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { formatNumber } from "../../../_components/siteFormat";
import { useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { useSiteParam, useSiteSearch } from "../../../_components/useSiteParam";
import { TableDownload } from "../../../_components/SiteDownloads";
import { useSiteListPage } from "../../../_components/useSitePagedTable";
import { useSiteSort } from "../../../_components/useSiteSort";

const INTENTS = ["BUYING", "RESEARCHING", "BRANDED", "IRRELEVANT", "OTHER", "UNJUDGED"] as const;
type Intent = (typeof INTENTS)[number];

type GapRow = FunctionReturnType<typeof api.siteCompetitors.listContentGap>["rows"][number];

/**
 * The columns that sort, over every gap (docs/plans/active/sites-table-sorting-plan.md): the search A to Z, the most
 * searched and the easiest first, the most tracked websites ranking and the best position first.
 */
const GAP_SORTS = { keyword: "asc", volume: "desc", kd: "asc", websites: "desc", best: "asc" } as const;

const numberCell = (value: string, strong = false) => (
  <span className={`font-mono text-[12px] ${strong ? "text-foreground" : "text-secondary"}`}>{value}</span>
);
const blank = <NoFigure />;

/**
 * Content gap: searches the other websites in the group rank for and this one does not, most searched first unless a
 * heading asks otherwise (Anthony, 2026-09-30, docs/plans/active/content-gap-ahrefs-layout-plan.md). Lean since
 * 17 December 2026 (Seven tables made lean, https://claude.ai/artifact/QbLJkeXj36q6vNhJmYHWpu): the keyword, its volume
 * and difficulty, how many tracked websites rank for it and the best place any of them holds. Each website's own
 * position and traffic is on the keyword's page, which the row opens; Ahrefs' pair of columns per competitor and the
 * sideways scroll are gone. Worked out when read from the keyword lists kept for the website and its competitors, then
 * searched, filtered, sorted and paged on the server. For the company's own websites only (Anthony, 2026-10-06): on a
 * competitor the page says so and leads to the website it is measured against, as Your pages does.
 */
export default function SiteContentGapPage() {
  const router = useRouter();
  const t = useTranslations("sites.gap");
  const tc = useTranslations("sites.common");
  const siteId = useSiteId();
  const recordHref = useSiteRecordHref(siteId);
  const site = useSite();
  const [search, setSearch, settled] = useSiteSearch();
  const [intent, setIntent] = useSiteParam<Intent | "">("intent", "", INTENTS);
  const [rivalsText, setRivalsText] = useSiteParam<string>("rivals", "1");
  const minRivals = Math.max(1, Number(rivalsText) || 1);
  const order = useSiteSort<keyof typeof GAP_SORTS>(GAP_SORTS, "volume");
  const table = useSiteListPage(api.siteCompetitors.listContentGap, {
    siteId,
    ...(settled ? { search: settled } : {}),
    ...(intent ? { intent } : {}),
    ...(minRivals > 1 ? { minRivals } : {}),
    sort: order.key,
    direction: order.direction,
  }, [{ siteId, list: "gap" }]);
  const competitors = table.result?.competitors ?? [];
  const most = Math.max(1, site?.rivals.length ?? 1);

  if (site?.relationship === "TRACKED") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader icon={<Puzzle className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
        <Notice
          action={site.ofSiteId && site.ofHost ? (
            <Link href={`/app/sites/${site.ofSiteId}/competitors/gap`} className="text-[12.5px] text-info hover:underline">
              {t("notices.competitorLink", { host: site.ofHost })}
            </Link>
          ) : undefined}
        >
          {t("notices.competitor")}
        </Notice>
      </div>
    );
  }

  const hinted = (key: "volume" | "kd" | "websites" | "best") => (
    <span title={t(`hints.${key}`)}>{t(`columns.${key}`)}</span>
  );
  // The lean table (Anthony, 17 December 2026: "build lean tables and this is our standard going forward"): the keyword
  // and four more, one line a row. Each tracked website's position and traffic for it moved to the keyword's own page,
  // which the row opens; what the searcher wants is still the Intent filter.
  const columns: DataTableColumn<GapRow>[] = [
    { key: "keyword", header: t("columns.keyword"), sortable: true, className: CUT_COLUMN.first, cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.keyword })}>{row.keyword}</RecordLinkCell> },
    { key: "volume", header: hinted("volume"), align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: (row) => numberCell(formatNumber(row.volume), true) },
    { key: "kd", header: hinted("kd"), align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: (row) => numberCell(formatNumber(row.difficulty)) },
    {
      key: "websites",
      header: hinted("websites"),
      align: "right",
      sortable: true,
      className: "w-px whitespace-nowrap",
      cell: (row) => numberCell(t("websitesOf", { count: row.rivalsRanking, total: competitors.length }), true),
    },
    {
      key: "best",
      header: hinted("best"),
      align: "right",
      sortable: true,
      className: "w-px whitespace-nowrap",
      cell: (row) => (row.rivals.length > 0 ? numberCell(String(Math.min(...row.rivals.map((rival) => rival.position))), true) : blank),
    },
  ];

  return (
    <div className="flex flex-col gap-9">
      <PageHeader
        icon={<Puzzle className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        pills={<span className="text-[12px] text-secondary">{t("ceiling")}</span>}
      />
      <SiteSees screen="competitorsGap" seen={table.result?.seen} data={table.result} />
      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row.keyword}
        onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.keyword }))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <Select chip={{ label: tc("intentFilter"), choice: intent ? tc(`intents.${intent}`) : null }} value={intent} onChange={(value) => setIntent(value as Intent | "")}>
              <option value="">{tc("anyIntent")}</option>
              {INTENTS.map((entry) => <option key={entry} value={entry}>{tc(`intents.${entry}`)}</option>)}
            </Select>
            <Select chip={{ label: t("rivalsFilter"), choice: minRivals > 1 ? t("atLeast", { count: minRivals }) : null }} value={String(minRivals)} onChange={(value) => setRivalsText(value)}>
              <option value="1">{t("anyRivals")}</option>
              {Array.from({ length: most - 1 }, (_, index) => index + 2).map((count) => (
                <option key={count} value={count}>{t("atLeast", { count })}</option>
              ))}
            </Select>
          </>
        }
        cardHeader={<TableBar footer={table.footer} noun="keywords" title={t("tableTitle")} description={t("tableDescription")} actions={<TableDownload siteId={siteId} kind="gap" sort={order.tableSort} />} />}
        empty={{ icon: <Puzzle className="h-8 w-8 text-muted/30" />, label: settled || intent || minRivals > 1 ? t("noMatch") : t("empty") }}
        footer={table.footer}
        sort={order.tableSort}
        columns={columns}
      />
    </div>
  );
}
