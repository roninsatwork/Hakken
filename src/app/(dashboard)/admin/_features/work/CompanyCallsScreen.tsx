"use client";

import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useState } from "react";
import Link from "next/link";

import { useTranslations } from "next-intl";
import { Phone } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { useServerPagedTable } from "@/src/hooks/useServerPagedTable";
import { formatDateTime } from "@/src/lib/dates";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";

type CallStatus = "RINGING" | "IN_PROGRESS" | "COMPLETED" | "FAILED";

const STATUSES: CallStatus[] = ["RINGING", "IN_PROGRESS", "COMPLETED", "FAILED"];

/**
 * A company's calls, from the admin's seat (seven-gaps plan, phase 1).
 * The work was always recorded and only workspace staff could see it.
 * Numbers stay masked here exactly as on the tenant list — the full
 * number lives only on the call's own page.
 *
 * Searching, filtering and paging all happen in the query. A company with
 * a year of calls costs the same to open as one with five, and the browser
 * never holds more than a page.
 */
export function CompanyCallsScreen({ companyId }: { companyId: Id<"companies"> }) {
  const t = useTranslations("aiCalls");
  const tCalls = useTranslations("calls");
  const [search, setSearch] = useState("");
  // Show is a tick list, every status ticked to start (AGENTS.md: "Filters are tick lists").
  const [statuses, setStatuses] = useState<string[]>(STATUSES);
  const narrowed = statuses.length !== STATUSES.length;

  const searchTerm = search.trim();
  const calls = useServerPagedTable(api.telephony.listCallsForCompany, {
    companyId,
    ...(searchTerm ? { searchTerm } : {}),
    ...(narrowed ? { statuses: statuses as CallStatus[] } : {}),
  });

  // Blue/amber with written labels, never green-vs-red: a state is an icon and words (StatusLabel).
  const statusTone: Record<string, StatusTone> = {
    RINGING: "warning",
    IN_PROGRESS: "info",
    COMPLETED: "neutral",
    FAILED: "neutral",
  };

  return (
    <div className="flex flex-col gap-6 pb-12 w-full">
      <PageHeader
        icon={<Phone className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        divider
      />

      <DataTable
        rows={calls.isLoading ? undefined : calls.rows}
        rowKey={(call) => call._id}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <TickSelect
            label={t("filter.show")}
            everyWord={t("filter.every")}
            choices={STATUSES.map((key) => ({ key, label: tCalls(`status.${key}`) }))}
            ticked={statuses}
            onChange={setStatuses}
          />
        }
        empty={{
          icon: <Phone className="w-5 h-5" />,
          label: searchTerm || narrowed ? t("emptyFiltered") : t("emptyState"),
        }}
        footer={{
          mode: "paged",
          page: calls.page,
          totalPages: calls.totalPages,
          totalCount: calls.loadedCount,
          pageSize: TABLE_PAGE_SIZE,
          isLoading: calls.isBusy,
          onPageChange: calls.goToPage,
          labels: { empty: t("empty") },
        }}
        columns={[
          {
            key: "caller",
            header: t("columns.caller"),
            className: "whitespace-nowrap",
            cell: (call) => (
              <Link href={`calls/${call._id}`} className="font-mono text-[13px] text-brand hover:underline">
                {call.fromMasked}
              </Link>
            ),
          },
          {
            key: "about",
            header: t("columns.about"),
            className: "max-w-[380px]",
            cell: (call) => <span className="line-clamp-2 text-[13px] text-foreground">{call.summary ?? "—"}</span>,
          },
          {
            key: "status",
            header: t("columns.status"),
            className: "whitespace-nowrap",
            cell: (call) => (
              <StatusLabel tone={statusTone[call.status] ?? "neutral"}>
                {tCalls(`status.${call.status}`)}
              </StatusLabel>
            ),
          },
          {
            key: "when",
            header: t("columns.when"),
            className: "whitespace-nowrap",
            cell: (call) => <span className="text-[13px] text-secondary">{formatDateTime(call.startedAt)}</span>,
          },
          {
            key: "exchanges",
            header: t("columns.exchanges"),
            align: "right",
            cell: (call) => <span className="text-[13px] text-foreground tabular-nums">{call.turnCount}</span>,
          },
        ]}
      />
    </div>
  );
}
