"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { toneForStatus, type StatusTone } from "@/src/ui/components/screens/statusTone";

export type AdminRuleTableRow = {
  _id: Id<"aiRules">;
  priority: string;
  name?: string;
  trigger?: string;
  isActive: boolean;
};

type AdminRulesTableProps = {
  rules: AdminRuleTableRow[];
  isLoading: boolean;
  emptyIcon: ReactNode;
  emptyLabel: ReactNode;
  page: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  getRowHref: (rule: AdminRuleTableRow) => string;
  labels: {
    priority: string;
    rule: string;
    status: string;
    on: string;
    off: string;
  };
};

/**
 * Rule priorities are a four-step scale (LOW/NORMAL/HIGH/CRITICAL), so NORMAL
 * reads as info and HIGH as warning — only CRITICAL is danger. toneForStatus
 * covers anything else that ends up in the priority column.
 */
const PRIORITY_TONES: Record<string, StatusTone> = {
  CRITICAL: "danger",
  HIGH: "warning",
  NORMAL: "info",
  LOW: "neutral",
};

function priorityTone(priority: string): StatusTone {
  return PRIORITY_TONES[priority] ?? toneForStatus(priority);
}

export function AdminRulesTable({
  rules,
  isLoading,
  emptyIcon,
  emptyLabel,
  page,
  totalPages,
  totalCount,
  pageSize,
  onPageChange,
  getRowHref,
  labels,
}: AdminRulesTableProps) {
  const router = useRouter();

  return (
    <DataTable
      rows={isLoading ? undefined : rules}
      rowKey={(rule) => rule._id}
      onRowClick={(rule) => router.push(getRowHref(rule))}
      empty={{ icon: emptyIcon, label: emptyLabel }}
      footer={{
        mode: "paged",
        page,
        totalPages,
        totalCount,
        pageSize,
        isLoading,
        onPageChange,
      }}
      columns={[
        {
          key: "priority",
          header: labels.priority,
          className: "w-[120px]",
          cell: (rule) => (
            <StatusLabel tone={priorityTone(rule.priority)} className="shrink-0">
              {rule.priority}
            </StatusLabel>
          ),
        },
        {
          key: "rule",
          header: labels.rule,
          className: "w-[250px]",
          cell: (rule) => (
            <h3 className="text-[13px] font-bold text-foreground group-hover:text-brand transition-colors line-clamp-1">
              {rule.name || `"${rule.trigger}"`}
            </h3>
          ),
        },
        {
          // On or off in words. Switching it and deleting it are on the rule's own page, which the row opens: a row
          // opens its page or carries buttons, never both (docs/design-system/components/RowActions).
          key: "status",
          header: labels.status,
          align: "right",
          className: "w-[100px]",
          cell: (rule) => (
            <StatusLabel tone={rule.isActive ? "success" : "neutral"}>{rule.isActive ? labels.on : labels.off}</StatusLabel>
          ),
        },
      ]}
    />
  );
}
