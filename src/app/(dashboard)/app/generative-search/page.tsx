"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { RecordLinkCell } from "../sites/_components/SiteCells";
import { SiteMark } from "../sites/_components/SiteMark";
import { formatNumber } from "../sites/_components/siteFormat";
import { useSitePager } from "../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../sites/_components/useSiteSort";

type SiteRow = FunctionReturnType<typeof api.generativeSearch.listGenerativeSites>[number];

/** The columns that sort: the website A to Z, the order it opens on, and the most of each figure first. */
const SORTS: SiteSortColumns<SiteRow, "host" | "questions" | "namedYou" | "onlyRivals"> = {
  host: { value: (row) => row.host, first: "asc" },
  questions: { value: (row) => row.questions, first: "desc" },
  namedYou: { value: (row) => row.namedYou, first: "desc" },
  onlyRivals: { value: (row) => row.onlyRivals, first: "desc" },
};
const hostOf = (row: SiteRow) => row.host;

/**
 * Generative Search (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G1; drawn as
 * `docs/plans/assets/generative-search-mentions/GenerativeSearch.dc.html`): the company's own websites, as Search
 * Console's list, each opening on its Mentions.
 */
export default function GenerativeSearchPage() {
  const t = useTranslations("generativeSearch.list");
  const tc = useTranslations("sites.common");
  const router = useRouter();
  const params = useSearchParams();
  const sites = useQuery(api.generativeSearch.listGenerativeSites, {});
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = sites?.filter((row) => !matches || matches(row.host));
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "host", name: hostOf });
  const paged = useSitePager(sorted, { isLoading: sorted === undefined });
  // Into a website go the dates only.
  const hrefOf = (row: SiteRow) => `/app/generative-search/${row.siteId}/mentions${sharedSiteQuery(params)}`;
  const figure = (value: number) => <span className="font-mono text-[12px]">{formatNumber(value)}</span>;

  return (
    <>
      <Header />
      <div className="flex flex-col gap-6 pb-8">
        <PageHeader icon={<Sparkles className="h-6 w-6 text-brand" />} title={t("title")} description={t("description")} divider />
        <DataTable
          rows={paged.pageRows}
          rowKey={(row) => row.siteId}
          onRowClick={(row) => router.push(hrefOf(row))}
          search={{ value: search, onChange: setSearch, placeholder: tc("findWebsite") }}
          cardHeader={<TableBar footer={paged.footer} noun="websites" />}
          empty={{ icon: <Sparkles className="h-8 w-8 text-muted/30" />, label: settled ? tc("noWebsiteMatch") : t("empty") }}
          footer={paged.footer}
          sort={tableSort}
          columns={[
            {
              key: "host",
              header: t("columns.website"),
              sortable: true,
              className: "w-full max-w-0 min-w-[160px]",
              cell: (row) => (
                <span className="flex min-w-0 items-center gap-2">
                  <SiteMark small host={row.host} iconUrl={row.iconUrl} owned />
                  <RecordLinkCell cut href={hrefOf(row)}>{row.host}</RecordLinkCell>
                </span>
              ),
            },
            { key: "questions", header: <span title={t("columns.questionsHover")}>{t("columns.questions")}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: (row) => figure(row.questions) },
            { key: "namedYou", header: <span title={t("columns.namedYouHover")}>{t("columns.namedYou")}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: (row) => figure(row.namedYou) },
            { key: "onlyRivals", header: <span title={t("columns.onlyRivalsHover")}>{t("columns.onlyRivals")}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: (row) => figure(row.onlyRivals) },
          ]}
        />
      </div>
    </>
  );
}
