"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useFormatter, useTranslations } from "next-intl";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { RemoveClassificationDialog, type RemovingClassification } from "@/src/app/(dashboard)/_features/classification/RemoveClassificationDialog";
import { useClassificationTypes, useClassificationWords } from "@/src/app/(dashboard)/_features/classification/classificationWords";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { SETTINGS_CLASSIFICATION_WORDS } from "../_components/settingsWords";

type Row = NonNullable<FunctionReturnType<typeof api.pageClassifications.pageClassificationList>>["classifications"][number];

const SORTS: SiteSortColumns<Row, "name" | "type" | "pages"> = {
  name: { value: (row) => row.name, first: "asc" },
  type: { value: (row) => row.type, first: "asc" },
  pages: { value: (row) => row.pages, first: "desc" },
};

/**
 * Settings → Your websites → a website → Classifications (docs/plans/active/clients-mix-build-plan-2026-12-05.md;
 * drawn as `look/mixClasses-1440.png`): the website's Classifications, each with its type, its pages and the rules that
 * catch them. A row opens its own page, the bin removes it after a yes, and Classify pages is a click away. The same
 * functions and checks as Admin's Page classification.
 */
export default function ClassificationsPage() {
  const t = useTranslations("yourWebsites.classification.list");
  const format = useFormatter();
  const router = useRouter();
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const base = `/app/settings/websites/${siteId}`;
  const data = useQuery(api.pageClassifications.pageClassificationList, { companyWebsiteId: siteId });
  const words = useClassificationWords(SETTINGS_CLASSIFICATION_WORDS);
  const types = useClassificationTypes();
  const [removing, setRemoving] = useState<RemovingClassification | null>(null);

  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term.toLowerCase());
  const matching = data?.classifications.filter((row) => !matches || matches(row.name));
  const { rows, tableSort } = useSiteSortedList(matching, SORTS, { opening: "pages", name: (row) => row.name });
  const pages = useSitePager(data ? rows : undefined, { isLoading: data === undefined });

  const limit = data?.summary.limits.classifications ?? 0;
  const full = data !== undefined && data !== null && data.summary.classifications >= limit;
  const open = (row: Row) => router.push(`${base}/classifications/${row._id}`);
  const rules = (row: Row) => (row.lines.length > 0 ? row.lines.map((line) => `${words.kind(line.kind)} ${line.value}`).join(" · ") : t("byHandOnly"));

  return (
    <>
      <PageHeader
        icon={<Tags className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={(
          // A disabled button shows no tooltip, so the reason sits on what holds it.
          <span title={full ? t("addFullTip", { limit }) : undefined}>
            <PagePrimaryAction variant="brand" icon={<Plus className="h-4 w-4" />} disabled={full || data === undefined} onClick={() => router.push(`${base}/classifications/new`)}>
              {t("add")}
            </PagePrimaryAction>
          </span>
        )}
      />
      <Notice>{t("notice")}</Notice>
      <DataTable
        rows={pages.pageRows}
        rowKey={(row) => row._id}
        onRowClick={open}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={(
          <TableBar
            footer={pages.footer}
            noun="classifications"
            title={t("tableTitle")}
            description={t("tableHint", { limit })}
            actions={(
              <Link href={`${base}/classify`} className={buttonClasses("quiet")}>
                {t("classifyPages")}
              </Link>
            )}
          />
        )}
        empty={{ icon: <Tags className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("empty") }}
        footer={pages.footer}
        sort={tableSort}
        columns={[
          { key: "name", header: t("columns.name"), sortable: true, cell: (row) => <span className="text-[13px] text-foreground">{row.name}</span> },
          { key: "type", header: t("columns.type"), sortable: true, className: "w-[200px]", cell: (row) => <span className="text-[12px] text-secondary">{types.nameOf(row.type)}</span> },
          { key: "pages", header: t("columns.pages"), sortable: true, align: "right", className: "w-24", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{format.number(row.pages)}</span> },
          { key: "rules", header: t("columns.rules"), className: "w-[30%] max-w-0", cell: (row) => <span title={rules(row)} className="block truncate text-[12px] text-secondary">{rules(row)}</span> },
          {
            key: "actions",
            hiddenHeader: t("columns.actions"),
            align: "right",
            className: "w-24",
            cell: (row) => (
              <RowActions alwaysVisible>
                <RowIconButton navigates label={t("edit", { name: row.name })} onClick={() => open(row)}>
                  <Pencil className="h-4 w-4" />
                </RowIconButton>
                <RowIconButton
                  tone="danger"
                  label={t("remove", { name: row.name })}
                  onClick={() => setRemoving({ _id: row._id, name: row.name, lines: row.lines.length, byHand: row.byHand, pages: row.pages })}
                >
                  <Trash2 className="h-4 w-4" />
                </RowIconButton>
              </RowActions>
            ),
          },
        ]}
      />
      <RemoveClassificationDialog
        words={`${SETTINGS_CLASSIFICATION_WORDS}.remove`}
        companyWebsiteId={siteId}
        removing={removing}
        onClose={() => setRemoving(null)}
        onRemoved={() => setRemoving(null)}
      />
    </>
  );
}
