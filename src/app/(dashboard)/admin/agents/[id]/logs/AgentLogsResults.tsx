"use client";

import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import type { ReactNode } from "react";
import { api } from "@/convex/_generated/api";
import { useTranslations } from "next-intl";
import { DatabaseZap } from "lucide-react";
import { PaginationFooter } from "@/src/ui/components/screens/Table";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import {
  describeInteractionType,
  describeRunStatus,
  describeTrigger,
  formatCount,
  formatDuration,
  formatMoney,
  formatRelativeTime,
  summariseLogContent,
  type LabelRef,
} from "@/src/app/(dashboard)/admin/agents/_lib/observabilityFormat";
import { classifyLogEntry, type LogCategory } from "@/convex/agentLogGroupingService";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { CodeBlock } from "@/src/ui/components/screens/CodeBlock";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { toneForStatus } from "@/src/ui/components/screens/statusTone";

type FilterKey = "ALL" | "THINKING" | "TOOLS" | "PROBLEMS";
type LogsData = FunctionReturnType<typeof api.agentLogs.getJobGroups>;

export function AgentLogsResults({
  data,
  hasSearch,
  filter,
  page,
  now,
  openEntryId,
  onToggleEntry,
  onOpenJob,
  onFocusFailure,
  onPageChange,
  renderOpenJob,
  renderEntryToggle,
  renderSeeOthers,
}: {
  data: LogsData;
  hasSearch: boolean;
  filter: FilterKey;
  page: number;
  now: number;
  openEntryId: string | null;
  onToggleEntry: (entryId: string) => void;
  onOpenJob: (runId: Id<"agentRuns">) => void;
  onFocusFailure?: (failureKey: string) => void;
  onPageChange: (page: number) => void;
  renderOpenJob: (props: { onClick: () => void; children: ReactNode }) => ReactNode;
  renderEntryToggle: (props: {
    isOpen: boolean;
    onClick: () => void;
    children: ReactNode;
  }) => ReactNode;
  renderSeeOthers: (props: { onClick: () => void; children: ReactNode }) => ReactNode;
}) {
  const t = useTranslations("admin.agents.details.logs.raw");
  const groups = data.groups;

  return (
    <>
      {groups.length === 0 ? (
        <EmptyLogs hasSearch={hasSearch} filter={filter} />
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((group) => (
            <JobGroup
              key={group.runId ?? `${group.startedAt}-${group.entries[0]?._id}`}
              group={group}
              now={now}
              failureCounts={data.failureCounts}
              openEntryId={openEntryId}
              onToggleEntry={onToggleEntry}
              onOpenJob={onOpenJob}
              onFocusFailure={onFocusFailure}
              renderOpenJob={renderOpenJob}
              renderEntryToggle={renderEntryToggle}
              renderSeeOthers={renderSeeOthers}
            />
          ))}
        </div>
      )}

      {groups.length > 0 && (
        <PaginationFooter
          page={page}
          totalPages={data.totalPages}
          totalCount={data.totalGroups}
          pageSize={TABLE_PAGE_SIZE}
          isLoading={false}
          onPageChange={onPageChange}
          labels={{
            previous: t("footer.previous"),
            next: t("footer.next"),
            empty: t("footer.empty"),
            page: (current, total) => t("footer.page", { current, total }),
            showing: (start, end, total) => t("footer.showing", { start, end, total }),
          }}
        />
      )}

      {data.windowTruncated && (
        <p className="text-[12px] text-muted">
          {t("truncated")}
        </p>
      )}
    </>
  );
}

function EmptyLogs({ hasSearch, filter }: { hasSearch: boolean; filter: FilterKey }) {
  const t = useTranslations("admin.agents.details.logs.raw");
  const message = hasSearch
    ? { title: t("empty.searchTitle"), body: t("empty.searchBody") }
    : filter === "PROBLEMS"
      ? { title: t("empty.problemsTitle"), body: t("empty.problemsBody") }
      : filter !== "ALL"
        ? { title: t("empty.kindTitle"), body: t("empty.kindBody") }
        : {
            title: t("empty.allTitle"),
            body: t("empty.allBody"),
          };

  return <HakkenEmptyState icon={DatabaseZap} title={message.title} description={message.body} />;
}

type Group = {
  runId?: string;
  startedAt: number;
  lastAt: number;
  job: {
    objective: string;
    status: string;
    startedAt: number;
    completedAt?: number;
    costUsd?: number;
    triggerType: string;
  } | null;
  entries: Array<{
    _id: string;
    interactionType: string;
    promptContent: string;
    responseContent: string;
    outcome?: string;
    durationMs?: number;
    failureKey?: string;
    createdAt: number;
  }>;
};

function JobGroup({
  group,
  now,
  failureCounts,
  openEntryId,
  onToggleEntry,
  onOpenJob,
  onFocusFailure,
  renderOpenJob,
  renderEntryToggle,
  renderSeeOthers,
}: {
  group: Group;
  now: number;
  failureCounts: Record<string, number>;
  openEntryId: string | null;
  onToggleEntry: (entryId: string) => void;
  onOpenJob: (runId: Id<"agentRuns">) => void;
  onFocusFailure?: (failureKey: string) => void;
  renderOpenJob: (props: { onClick: () => void; children: ReactNode }) => ReactNode;
  renderEntryToggle: (props: {
    isOpen: boolean;
    onClick: () => void;
    children: ReactNode;
  }) => ReactNode;
  renderSeeOthers: (props: { onClick: () => void; children: ReactNode }) => ReactNode;
}) {
  const t = useTranslations("admin.agents.details.logs.raw");
  const tLabels = useTranslations("admin.agents.labels");
  // The pure formatters return catalogue keys, not words; this says them.
  const label = (ref: LabelRef) => tLabels(ref.key, ref.params);
  const { job } = group;
  const durationMs = job?.completedAt ? job.completedAt - job.startedAt : undefined;

  return (
    <div className="border border-line overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3.5 border-b border-line min-w-0">
        <StatusLabel tone={job ? toneForStatus(job.status) : "neutral"} className="w-[86px] shrink-0">
          {job ? label(describeRunStatus(job.status)) : t("noJob")}
        </StatusLabel>
        <div className="flex-1 min-w-0">
          <p className="text-[13.5px] text-foreground truncate">
            {job?.objective ?? t("outsideJob")}
          </p>
          <p className="text-[11.5px] text-muted truncate">
            {job ? `${label(describeTrigger(job.triggerType))} · ` : ""}
            {label(formatRelativeTime(group.startedAt, now))} · {t("entries", { formatted: formatCount(group.entries.length), count: group.entries.length })}
            {durationMs !== undefined ? ` · ${formatDuration(durationMs)}` : ""}
            {job?.costUsd !== undefined ? ` · ${formatMoney(job.costUsd)}` : ""}
          </p>
        </div>
        {group.runId &&
          renderOpenJob({
            onClick: () => onOpenJob(group.runId as Id<"agentRuns">),
            children: t("openJob"),
          })}
      </div>

      <div className="flex flex-col">
        {group.entries.map((entry) => {
          const isOpen = openEntryId === entry._id;
          const repeats = entry.failureKey ? failureCounts[entry.failureKey] ?? 0 : 0;

          return (
            <div key={entry._id} className="border-t border-line-faint first:border-t-0">
              {renderEntryToggle({
                isOpen,
                onClick: () => onToggleEntry(entry._id),
                children: (
                  <>
                    <span className="text-[11px] font-mono text-muted tabular-nums shrink-0 w-[68px]">
                      {new Date(entry.createdAt).toLocaleTimeString("en-GB", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                    {classifyLogEntry(entry) === "PROBLEM" ? (
                      <StatusLabel tone="danger" className="w-[74px] shrink-0">{t(categoryKey("PROBLEM"))}</StatusLabel>
                    ) : (
                      <TagLabel className="w-[74px] shrink-0">{t(categoryKey(classifyLogEntry(entry)))}</TagLabel>
                    )}
                    <span className="flex-1 min-w-0 text-[12.5px] truncate">
                      <span className="text-foreground">{label(describeInteractionType(entry.interactionType))}</span>
                      <span className="text-muted"> — {summariseLogContent(entry.promptContent) ?? tLabels("log.nothingRecorded")}</span>
                    </span>
                    <span className="text-[11px] tabular-nums whitespace-nowrap shrink-0 hidden sm:flex items-center gap-1">
                      {entry.durationMs !== undefined && (
                        <span className="font-mono text-muted">{formatDuration(entry.durationMs)} ·</span>
                      )}
                      <span className={outcomeTone(entry.outcome)}>{t(outcomeKey(entry.outcome))}</span>
                    </span>
                  </>
                ),
              })}

              {isOpen && (
                <div className="px-5 pb-4 pt-1 flex flex-col gap-3">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <CodeBlock label={t("whatWeSent")} value={entry.promptContent} className="min-w-0 max-h-[320px]" />
                    <CodeBlock label={t("whatCameBack")} value={entry.responseContent} className="min-w-0 max-h-[320px]" />
                  </div>
                  {repeats > 1 && (
                    <p className="text-[12px] text-muted">
                      {t("repeats", { count: formatCount(repeats) })}{" "}
                      {onFocusFailure &&
                        entry.failureKey &&
                        renderSeeOthers({
                          onClick: () => onFocusFailure(entry.failureKey as string),
                          children: t("seeOthers", { count: formatCount(repeats - 1) }),
                        })}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function outcomeKey(outcome: string | undefined) {
  if (outcome === "SUCCESS") return "outcome.worked";
  if (outcome === "FAILED") return "outcome.failed";
  return "outcome.notRecorded";
}

function outcomeTone(outcome: string | undefined) {
  if (outcome === "SUCCESS") return "text-success";
  if (outcome === "FAILED") return "text-destructive";
  return "text-muted";
}

function categoryKey(category: LogCategory) {
  if (category === "THINKING") return "category.thinking";
  if (category === "TOOL") return "category.tool";
  if (category === "PROBLEM") return "category.problem";
  return "category.other";
}

