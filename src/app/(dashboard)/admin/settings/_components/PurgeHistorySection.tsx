"use client";

import { useState } from "react";
import { usePaginatedQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { History } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { toneForStatus } from "@/src/ui/components/screens/statusTone";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SectionLabel } from "@/src/ui/components/screens/SectionLabel";
import {
  purgePipelineKeys,
  type PurgeHistoryRow,
  type PurgePipelineKey,
} from "./types";

type HistoryStatus = "RUNNING" | "SUCCESS" | "FAILED" | "CANCELLED";
const HISTORY_STATUSES: HistoryStatus[] = ["RUNNING", "SUCCESS", "FAILED", "CANCELLED"];

/**
 * The purge ledger, on its own screen and on the standard admin table. It
 * shared one very long page with the retention rules; the rules are
 * configuration and this is evidence, and the two answer different
 * questions. Filters run on the server (the old feed capped at 500 rows and
 * silently hid the rest); the search narrows what has loaded; the footer is
 * the platform's standard 15-row pager, fetching more as pages advance.
 */
export function PurgeHistorySection() {
  const t = useTranslations("admin.settings");

  // Tick lists, every choice ticked to start. With one ticked the server narrows the ledger, as the old one-choice
  // drop-downs did; with some ticked, what has loaded is narrowed here, as the search is.
  const [pipelinesTicked, setPipelinesTicked] = useState<string[]>([...purgePipelineKeys]);
  const [statusesTicked, setStatusesTicked] = useState<string[]>([...HISTORY_STATUSES]);
  const pipelineFilter = pipelinesTicked.length === 1 ? (pipelinesTicked[0] as PurgePipelineKey) : "all";
  const statusFilter = statusesTicked.length === 1 ? (statusesTicked[0] as HistoryStatus) : "all";
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const history = usePaginatedQuery(
    api.purges.getPurgeHistoryPaginated,
    {
      ...(pipelineFilter !== "all" ? { pipelineKey: pipelineFilter } : {}),
      ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    },
    { initialNumItems: TABLE_PAGE_SIZE },
  );

  const needle = searchTerm.trim().toLowerCase();
  const rows = (history.results as PurgeHistoryRow[]).filter((log) => {
    // A list with every choice ticked narrows nothing, so a row of a kind it doesn't name still shows.
    const pipelinesNarrowed = pipelinesTicked.length < purgePipelineKeys.length;
    const statusesNarrowed = statusesTicked.length < HISTORY_STATUSES.length;
    if (pipelinesNarrowed && !pipelinesTicked.includes(log.pipelineKey)) return false;
    if (statusesNarrowed && !statusesTicked.includes(log.status)) return false;
    if (!needle) return true;
    const haystack = `${t(`purges.categories.${log.pipelineKey}.title`)} ${log.actorName ?? ""} ${log.status}`.toLowerCase();
    return haystack.includes(needle);
  });

  const isLoading = history.status === "LoadingFirstPage";
  const pageStart = (page - 1) * TABLE_PAGE_SIZE;
  const pageRows = rows.slice(pageStart, pageStart + TABLE_PAGE_SIZE);
  // No maintained total for the ledger, so the count is what has been
  // fetched — honest, if conservative, while more pages remain.
  const knownTotal = rows.length;
  const totalPages = Math.max(1, Math.ceil(knownTotal / TABLE_PAGE_SIZE));

  const goToPage = (next: number) => {
    setPage(next);
    if (history.results.length < next * TABLE_PAGE_SIZE && history.status === "CanLoadMore") {
      history.loadMore(TABLE_PAGE_SIZE);
    }
  };

  const resetPaging = () => setPage(1);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <SectionLabel as="h3" className="flex items-center gap-2">
          <History className="w-3.5 h-3.5" aria-hidden="true" /> {t("purges.history.title")}
        </SectionLabel>
        <p className="text-[13px] text-secondary mt-1">{t("purges.history.subtitle")}</p>
      </div>

      <DataTable
        rows={isLoading ? undefined : pageRows}
        rowKey={(log) => log._id}
        search={{
          value: searchTerm,
          onChange: (value) => {
            setSearchTerm(value);
            resetPaging();
          },
          placeholder: t("purges.history.searchPlaceholder"),
        }}
        filters={
          <>
            <TickSelect
              label={t("purges.history.table.pipeline")}
              everyWord={t("purges.history.allPipelines")}
              choices={purgePipelineKeys.map((key) => ({ key, label: t(`purges.categories.${key}.title`) }))}
              ticked={pipelinesTicked}
              onChange={(next) => {
                setPipelinesTicked(next);
                resetPaging();
              }}
            />
            <TickSelect
              label={t("purges.history.table.status")}
              everyWord={t("purges.history.allStatuses")}
              choices={HISTORY_STATUSES.map((status) => ({ key: status, label: t(`purges.history.table.${status.toLowerCase()}`) }))}
              ticked={statusesTicked}
              onChange={(next) => {
                setStatusesTicked(next);
                resetPaging();
              }}
            />
          </>
        }
        empty={{
          icon: <History className="h-8 w-8 text-muted/30" />,
          label: t("purges.history.table.empty"),
        }}
        footer={{
          mode: "paged",
          page,
          totalPages,
          totalCount: knownTotal,
          pageSize: TABLE_PAGE_SIZE,
          isLoading: history.status === "LoadingMore" || history.status === "LoadingFirstPage",
          onPageChange: goToPage,
          labels: {
            showing: (start, end, total) => t("purges.history.showingRange", { start, end, total }),
            empty: t("purges.history.table.empty"),
          },
        }}
        columns={[
          {
            key: "pipeline",
            header: t("purges.history.table.pipeline"),
            cell: (log) => (
              <span className="text-[13px] font-medium text-foreground">
                {t(`purges.categories.${log.pipelineKey}.title`)}
              </span>
            ),
          },
          {
            key: "trigger",
            header: t("purges.history.table.trigger"),
            cell: (log) => (
              <span className="text-[13px] text-secondary">
                {log.triggerType === "SCHEDULED"
                  ? t("purges.history.table.system")
                  : `${t("purges.history.table.manual")} (${log.actorName})`}
              </span>
            ),
          },
          {
            key: "status",
            header: t("purges.history.table.status"),
            className: "w-[130px]",
            cell: (log) => (
              <StatusLabel
                tone={log.status === "SUCCESS" ? "success" : toneForStatus(log.status)}
                icon={log.status === "RUNNING" ? "working" : undefined}
              >
                {t(`purges.history.table.${log.status.toLowerCase()}`)}
              </StatusLabel>
            ),
          },
          {
            key: "purged",
            header: t("purges.history.table.purged"),
            className: "w-[140px]",
            cell: (log) => (
              <span className="text-[13px] font-mono text-foreground">
                {log.recordsPurged.toLocaleString()}
              </span>
            ),
          },
          {
            key: "started",
            header: t("purges.history.table.started"),
            className: "w-[190px]",
            align: "right",
            cell: (log) => (
              <span className="text-[12px] font-mono text-secondary">
                {new Date(log.startedAt).toLocaleString()}
              </span>
            ),
          },
        ]}
      />
    </section>
  );
}
