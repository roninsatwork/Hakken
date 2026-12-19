"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useFormatter, useTranslations } from "next-intl";
import { FileText, Sparkles, X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { GROUPS_OFFERED } from "@/convex/utils/autoClassify";
import { useClassificationWords } from "@/src/app/(dashboard)/_features/classification/classificationWords";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Meter } from "@/src/ui/components/screens/Meter";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { cn } from "@/src/ui/lib/utils";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useToast } from "@/src/context/ToastContext";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { SITE_ROW_CHOICES } from "../../../../sites/_components/siteTableRows";
import { useSiteSearch, useSiteTablePaging } from "../../../../sites/_components/useSiteParam";
import { useSiteSort } from "../../../../sites/_components/useSiteSort";
import { SETTINGS_CLASSIFICATION_WORDS } from "../_components/settingsWords";

type PagesData = NonNullable<FunctionReturnType<typeof api.pageClassifications.pageClassificationPages>>;
type PageRow = PagesData["rows"][number];
type ClassificationId = Id<"pageClassifications">;
/** A tick in the Classification filter: one of the website's Classifications, or the pages none catches. */
type Tick = ClassificationId | "NOT_SORTED";

const SORT_FIRSTS = { page: "asc", clicks: "desc" } as const;

/**
 * Settings → Your websites → a website → Classify pages (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn
 * as `look/mixClassPages-1440.png`): every page of the website with its Classification, changed in its row and taken
 * off with the cross. Auto Classify sorts the pages no rule catches, and each press uses credits
 * (`startMyAutoClassify`). The same functions and checks as Admin's Page classification; each row's change is saved as
 * it is made, so there is no Save.
 */
export default function ClassifyPagesPage() {
  const t = useTranslations("yourWebsites.classification.classify");
  const tWords = useTranslations(SETTINGS_CLASSIFICATION_WORDS);
  const format = useFormatter();
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const words = useClassificationWords(SETTINGS_CLASSIFICATION_WORDS);
  const { showToast } = useToast();
  const action = useAdminAction({ scope: "settings-classify-pages" });
  const setClassification = useMutation(api.pageClassifications.setPageClassification);
  const removeFromPage = useMutation(api.pageClassifications.removeClassificationFromPage);
  const startAuto = useMutation(api.autoClassifyStart.startMyAutoClassify);

  const [search, setSearch, term] = useSiteSearch();
  const { page, setPage, rows, setRows } = useSiteTablePaging();
  const sort = useSiteSort(SORT_FIRSTS, "clicks");
  // Every box ticked until one is taken off: null sends no filter at all.
  const [tickedOnly, setTickedOnly] = useState<Tick[] | null>(null);
  const [error, setError] = useState("");

  const site = useQuery(api.websiteSettings.mySite, { siteId });
  const data = useQuery(api.pageClassifications.pageClassificationPages, {
    companyWebsiteId: siteId,
    search: term || undefined,
    ...(tickedOnly ? { ticked: tickedOnly } : {}),
    sort: sort.key,
    direction: sort.direction,
    page,
    rows,
  });
  const auto = useQuery(api.autoClassifyStart.autoClassifyStatus, { companyWebsiteId: siteId });

  const classifications = data?.classifications ?? [];
  const choices = [
    ...classifications.map((classification) => ({ key: classification._id as string, label: classification.name })),
    { key: "NOT_SORTED", label: t("unclassified") },
  ];
  const ticked = tickedOnly ?? choices.map((choice) => choice.key);
  const onTick = (next: string[]) => {
    setTickedOnly(next.length === choices.length ? null : (next as Tick[]));
    setPage(1);
  };

  const run = async (key: string, task: () => Promise<unknown>, fallback: string) => {
    setError("");
    const outcome = await action.run(task, { key, suppressErrorToast: true, fallbackMessage: fallback });
    if (!outcome.ok && !outcome.deduplicated) setError(outcome.message);
  };
  const setFor = (row: PageRow, classificationId: string) =>
    run(`row:${row.page}`, () => setClassification({ companyWebsiteId: siteId, classificationId: classificationId as ClassificationId, pages: [row.page] }), t("errors.setFailed"));
  const takeOff = (row: PageRow) =>
    run(`row:${row.page}`, () => removeFromPage({ companyWebsiteId: siteId, page: row.page }), t("errors.removeFailed"));

  // A press says back what it did; its progress is the notice, as Admin's (auto-classify-plan.md, AC6).
  const runAuto = async () => {
    setError("");
    const outcome = await action.run(() => startAuto({ companyWebsiteId: siteId }), { key: "auto", suppressErrorToast: true, fallbackMessage: t("failed") });
    if (!outcome.ok) {
      if (!outcome.deduplicated) setError(outcome.message);
      return;
    }
    showToast(t(`outcomes.${outcome.data}`), outcome.data === "STARTED" ? "success" : "info");
  };
  const sorting = auto?.run?.status === "SORTING" ? auto.run : null;

  const setTip = (row: PageRow) => {
    if (row.how === "BY_LINE" && row.line) return t("setTip.BY_LINE", { line: words.line(row.line) });
    if (row.how === "BY_AUTO" && row.certainty) return t("setTip.BY_AUTO", { certainty: tWords(`certainty.${row.certainty}`) });
    if (row.how === "TAKEN_OUT") return t("setTip.TAKEN_OUT");
    return undefined;
  };
  const narrowed = term !== "" || tickedOnly !== null;
  const footer = {
    mode: "paged" as const,
    page: data?.page ?? page,
    totalPages: data?.totalPages ?? 1,
    totalCount: data?.total ?? 0,
    pageSize: rows,
    isLoading: data === undefined,
    onPageChange: setPage,
    numbered: true,
    rowsChoice: { choices: SITE_ROW_CHOICES, value: rows, onChange: setRows },
  };

  return (
    <>
      <PageHeader
        icon={<FileText className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description", { host: site?.host ?? "…" })}
        action={(
          <PagePrimaryAction variant="brand" icon={<Sparkles className="h-4 w-4" />} disabled={Boolean(sorting) || action.isBusy("auto")} onClick={() => void runAuto()}>
            {t("auto")}
          </PagePrimaryAction>
        )}
      />
      <Notice>
        {sorting ? (
          <span className="flex flex-col gap-2">
            <span>{t("sorting", { done: format.number(sorting.done), total: format.number(sorting.total) })}</span>
            <Meter value={sorting.total > 0 ? sorting.done / sorting.total : 0} size="md" />
          </span>
        ) : t("notice")}
      </Notice>
      {auto?.run?.status === "STOPPED" && auto.run.stopped ? <Notice tone="warning">{t("stopped", { reason: auto.run.stopped })}</Notice> : null}
      {auto && auto.groupsLeftOut > 0 ? <Notice tone="warning">{t("groupsLeftOut", { offered: GROUPS_OFFERED, count: auto.groupsLeftOut })}</Notice> : null}
      {data?.summary.cut ? <Notice tone="warning">{t("cut", { count: data.summary.pagesRead })}</Notice> : null}
      <SaveError>{error}</SaveError>

      <DataTable
        rows={data?.rows}
        rowKey={(row) => row.page}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={<TickSelect label={t("filter")} everyWord={t("everyClassification")} choices={choices} ticked={ticked} onChange={onTick} align="end" />}
        cardHeader={<TableBar footer={footer} noun="pages" title={t("tableTitle")} description={t("tableHint")} />}
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: ticked.length === 0 ? t("noneTicked") : narrowed ? t("noMatch") : t("empty") }}
        footer={footer}
        sort={sort.tableSort}
        columns={[
          {
            key: "page",
            header: t("columns.page"),
            sortable: true,
            className: "max-w-0 min-w-[160px]",
            // By its address, as every screen names a page (16 December 2026). Settings has no page of its own to open,
            // so it's plain grey, never blue.
            cell: (row) => <span title={row.page} className="block truncate text-[12px] text-secondary">{row.page}</span>,
          },
          {
            key: "classified",
            header: t("columns.classified"),
            className: "w-[220px]",
            cell: (row) => (
              <Select bare
                aria-label={t("rowSelect", { page: row.page })}
                value={row.classificationId ?? ""}
                onChange={(next) => {
                  if (next && next !== row.classificationId) void setFor(row, next);
                }}
                disabled={classifications.length === 0 || action.isBusy(`row:${row.page}`)}
                className="w-[200px]"
                // Unclassified says so in words; the colour only repeats it.
                selectClassName={cn("h-[34px]", row.classificationId === null && "text-warning")}
              >
                {row.classificationId === null ? <option value="">{t("unclassified")}</option> : null}
                {classifications.map((classification) => <option key={classification._id} value={classification._id}>{classification.name}</option>)}
              </Select>
            ),
          },
          {
            key: "set",
            header: t("columns.set"),
            className: "w-[160px]",
            cell: (row) => <span title={setTip(row)} className="whitespace-nowrap text-[12px] text-secondary">{t(`set.${row.how}`)}</span>,
          },
          {
            key: "clicks",
            header: t("columns.clicks"),
            sortable: true,
            align: "right",
            className: "w-24",
            cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{formatNumber(row.clicks)}</span>,
          },
          {
            key: "remove",
            hiddenHeader: t("columns.remove"),
            align: "right",
            className: "w-14",
            cell: (row) => (row.classificationId === null ? null : (
              <RowActions alwaysVisible>
                <RowIconButton label={t("removeTip", { page: row.page })} onClick={() => void takeOff(row)}>
                  <X className="h-4 w-4" />
                </RowIconButton>
              </RowActions>
            )),
          },
        ]}
      />
    </>
  );
}
