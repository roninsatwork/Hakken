"use client";

import type { FunctionReturnType } from "convex/server";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useQueryOrFailed } from "@/src/hooks/useQueryOrFailed";
import { pageLinkersEye } from "@/convex/utils/sees/eyeData/centrality";
import { pageLinkersSees } from "@/convex/utils/sees/site";
import { SiteSees } from "../../../../_components/SiteSees";
import { usePlaceWords } from "../../../../_components/CentralityPart";
import { PageLinkCell } from "../../../../_components/SiteCells";
import { formatNumber } from "../../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../../_components/siteRecordLinks";
import { useSiteId } from "../../../../_components/useSite";
import { useSitePager } from "../../../../_components/useSitePagedTable";
import { useSiteSearch } from "../../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../_components/useSiteSort";

type Row = FunctionReturnType<typeof api.sitePageReach.pageLinkers>[number];
const SORTS: SiteSortColumns<Row, "page" | "words" | "centrality" | "depth"> = {
  page: { value: (row) => row.page, first: "asc" },
  words: { value: (row) => row.words || null, first: "asc" },
  centrality: { value: (row) => row.rank, first: "asc" },
  depth: { value: (row) => row.depth, first: "asc" },
};
const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Site audit → a page → Pages linking here (internal-links-build-plan-2026-12-19.md, phase 2; the canvas's board Linkers):
 * every page of the website that links to one in its words, the menu and footer left out, easiest to get to first. A row
 * opens that page's own site audit.
 */
export default function PageLinkersPage() {
  const t = useTranslations("sites.centrality.linkers");
  const tc = useTranslations("sites.centrality");
  const router = useRouter();
  const siteId = useSiteId();
  const page = useRecordKey("auditLinkers");
  const back = useRecordBack("auditLinkers");
  const recordHref = useSiteRecordHref(siteId);
  const place = usePlaceWords();
  const asked = useQueryOrFailed(api.sitePageReach.pageLinkers, page ? { siteId, page } : "skip");
  const failed = asked === "FAILED";
  const answer = failed ? undefined : asked;
  const reach = useQueryOrFailed(api.sitePageReach.pageReach, page ? { siteId, page } : "skip");
  const reached = reach === "FAILED" ? null : reach;
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = failed ? [] : page ? answer?.filter((row) => !matches || matches(row.page.toLowerCase()) || matches(row.words.toLowerCase())) : [];
  const { rows, tableSort } = useSiteSortedList(kept, SORTS, { opening: "centrality", name: (row) => row.page });
  const table = useSitePager(rows, { isLoading: page !== "" && asked === undefined });
  const open = (row: Row) => recordHref({ kind: "auditPage", page: row.page });
  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={page ? (answer ? t("description", { count: answer.length, page }) : t("descriptionLoading", { page })) : t("choose")}
      />
      <SiteSees screen="auditLinkers" seen={answer && pageLinkersSees(answer, page, reached?.shown?.typicalLinks ?? null)} data={answer ? pageLinkersEye(page, answer, reached) : null} links={[{ label: page, href: recordHref({ kind: "auditPage", page }) }]} />
      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row.page}
        onRowClick={(row) => router.push(open(row))}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={<TableBar footer={table.footer} noun="pages" />}
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: failed ? tc("loadFailed") : settled ? t("noMatch") : t("none") }}
        footer={table.footer}
        sort={tableSort}
        columns={[
          { key: "page", header: t("page"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <PageLinkCell href={open(row)} page={row.page} /> },
          { key: "words", header: head(t("words"), t("wordsHover")), sortable: true, className: "max-w-[280px]", cell: (row) => <span className="block truncate text-[13px] text-foreground" data-words="source" title={row.words}>{row.words || t("noWords")}</span> },
          { key: "centrality", header: head(tc("boxes.centrality"), t("centralityHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(place(row.rank)) },
          { key: "depth", header: head(tc("boxes.depth"), t("depthHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.depth)) },
        ]}
      />
    </div>
  );
}
