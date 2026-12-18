"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { listsEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { researchListsSees } from "@/convex/utils/sees/research";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDate } from "@/src/lib/dates";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../sites/_components/SiteCells";
import { formatNumber } from "../../sites/_components/siteFormat";
import { useSitePager } from "../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../sites/_components/useSiteSort";
import { ResearchFrame } from "../_components/ResearchFrame";
import { ResearchSees } from "../_components/ResearchSees";
import { FigureCell } from "../_components/ResearchCells";
import { listHref } from "../_components/useLookup";

type List = FunctionReturnType<typeof api.keywordResearch.researchLists>[number];

/** Research lists' order: last changed first, as it opens; a name A to Z; the most keywords and searches. */
const SORTS: SiteSortColumns<List, "name" | "keywords" | "volume" | "changed"> = {
  name: { value: (row) => row.name.toLowerCase(), first: "asc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  volume: { value: (row) => row.volume, first: "desc" },
  changed: { value: (row) => row.updatedAt, first: "desc" },
};

/**
 * Keyword research → Research lists (board Lists2 of keyword-research-four-pages-plan-2026-12-03.md): What Hakken
 * sees of the lists, four boxes, then
 * every list the company keeps, each opening its own page, with Rename and Delete on its row. New list is the page's
 * action. A pop-up only asks yes or no, before a list is deleted. A read-only account sees no control that changes
 * anything.
 */
export default function ResearchListsPage() {
  const t = useTranslations("keywordResearch");
  const router = useRouter();
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const lists = useQuery(api.keywordResearch.researchLists, {});
  const canChange = setup?.canLookUp === true;
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const found = lists?.filter((row) => !matches || matches(row.name));
  const { rows, tableSort } = useSiteSortedList(found, SORTS, { opening: "changed", name: (row) => row.name.toLowerCase(), table: "lists" });
  const page = useSitePager(rows, { table: "lists" });

  const deleteList = useMutation(api.keywordResearch.deleteResearchList);
  const { run, isBusy } = useAdminAction({ scope: "keyword-research-lists" });
  const [deleting, setDeleting] = useState<List | null>(null);

  const all = lists ?? [];
  const sum = (pick: (row: List) => number) => (lists ? formatNumber(all.reduce((total, row) => total + pick(row), 0)) : "…");

  return (
    <ResearchFrame
      current="lists"
      header={
        <PageHeader
          divider
          icon={<ListChecks className="h-6 w-6 text-brand" />}
          title={t("lists.title")}
          description={t("lists.description")}
          action={canChange ? <PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={() => router.push("/app/keyword-research/lists/new")}>{t("lists.newList")}</PagePrimaryAction> : null}
        />
      }
    >
      <ResearchSees screen="lists" seen={lists && researchListsSees(lists, canChange)} eye="lists" data={lists ? listsEye(lists, rows ?? lists) : undefined} />
      <FigureRow columns={4}>
        <Figure label={t("lists.figures.lists")} value={lists ? formatNumber(all.length) : "…"} detail={t("lists.figures.listsDetail")} />
        <Figure label={t("lists.figures.keywords")} value={sum((row) => row.keywords)} detail={t("lists.figures.keywordsDetail")} />
        <Figure label={t("lists.figures.volume")} value={sum((row) => row.volume)} detail={t("lists.figures.volumeDetail")} />
        <Figure label={t("lists.figures.trackedShort")} about={t("lists.figures.tracked")} value={sum((row) => row.tracked)} detail={t("lists.figures.trackedDetail")} />
      </FigureRow>
      <DataTable
        rows={page.pageRows}
        rowKey={(row) => row.listId}
        onRowClick={(row) => router.push(listHref(row.listId))}
        search={{ value: search, onChange: setSearch, placeholder: t("lists.search") }}
        cardHeader={<TableBar footer={page.footer} noun="lists" />}
        empty={{ icon: <ListChecks className="h-8 w-8 text-muted/30" />, label: settled ? t("past.noMatch") : t(canChange ? "lists.empty" : "lists.emptyReadOnly") }}
        footer={page.footer}
        sort={tableSort}
        columns={[
          { key: "name", header: t("columns.list"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell href={listHref(row.listId)} cut>{row.name}</RecordLinkCell> },
          { key: "keywords", header: t("columns.keywords"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.keywords} /> },
          { key: "volume", header: <span title={t("columns.listVolumeHover")}>{t("columns.volume")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} /> },
          { key: "host", header: t("columns.website"), cell: (row) => <span className="text-[13px] text-secondary">{row.host ?? t("lists.noWebsite")}</span> },
          { key: "changed", header: t("columns.changed"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] tabular-nums text-secondary">{formatDate(row.updatedAt)}</span> },
          {
            key: "actions",
            hiddenHeader: t("lists.actions"),
            align: "right",
            cell: (row) =>
              canChange ? (
                <RowActions alwaysVisible>
                  <RowIconButton label={t("lists.rename")} onClick={() => router.push(`${listHref(row.listId)}/rename`)}>
                    <Pencil className="h-4 w-4" />
                  </RowIconButton>
                  <RowIconButton label={t("lists.delete")} onClick={() => setDeleting(row)}>
                    <Trash2 className="h-4 w-4" />
                  </RowIconButton>
                </RowActions>
              ) : null,
          },
        ]}
      />

      <ConfirmationModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t("lists.deleteTitle")}
        cancelLabel={t("lists.cancel")}
        confirmLabel={t("lists.deleteConfirm")}
        isSubmitting={isBusy()}
        onConfirm={async () => {
          if (!deleting) return;
          const outcome = await run(() => deleteList({ listId: deleting.listId }), { fallbackMessage: t("lists.deleteFailed") });
          if (outcome.ok) setDeleting(null);
        }}
      >
        {deleting ? t("lists.deleteBody", { name: deleting.name, count: deleting.keywords }) : null}
      </ConfirmationModal>
    </ResearchFrame>
  );
}
