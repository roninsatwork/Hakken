"use client";

import { useQuery } from "convex/react";
import { useServerPagedTable } from "@/src/hooks/useServerPagedTable";
import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";
import { Bot, Workflow, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AGENT_RUN_KINDS,
  AGENT_WORK_KINDS,
  agentWorkOf,
  type AgentRunKind,
  type AgentWork,
  type AgentWorkKind,
} from "@/convex/utils/agentWork";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { CUT_COLUMN } from "../../app/sites/_components/SiteCells";
import { useSiteSearch } from "../../app/sites/_components/useSiteParam";
import { useScheduleSummary } from "../_lib/useScheduleSummary";

type Agent = Doc<"agents">;
type Status = "working" | "active" | "draft";
const STATUSES: readonly Status[] = ["working", "active", "draft"];
/** One agent as the list shows it: what it does, when it runs, and its status now. */
type Row = { agent: Agent; work: AgentWork; runs: string; status: Status };
type Filters = { what: AgentWorkKind[]; when: AgentRunKind[]; status: Status[] };


/** The choices ticked, from the address (`?what=collect,own`), or every one when it names none. */
const chosen = <Value extends string>(raw: string | null, allowed: readonly Value[]): Value[] => {
  const picked = (raw ?? "").split(",").filter((value): value is Value => (allowed as readonly string[]).includes(value));
  return raw === null ? [...allowed] : picked;
};

/**
 * Agents (docs/plans/active/agents-and-clarity-plan.md, Part 5; drawn on the
 * Hakken — Agents canvas and liked 2026-10-16, after Conterra's agents list):
 * three tick lists beside the search — what an agent does, when it runs, its
 * status (17 December 2026: filters are tick lists, never a side menu of
 * counts); then the list itself,
 * every agent's work and when it runs read from its role (`agentWork.ts`) and
 * the Schedules page's own rows, 15 a page. The choices stay in the address.
 *
 * The list is narrowed and paged on the server (`agents.getPaginatedAgents`),
 * as every admin inventory is; the counts beside each choice and the exact
 * total come from one small query beside it (`agentInventory.getAgentFilterCounts`).
 */
export default function AgentsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const t = useTranslations("admin.agents");
  const scheduleSummary = useScheduleSummary();
  const schedules = useQuery(api.scheduler.getSchedules);
  const activeModelsData = useQuery(api.aiModels.getActiveModels, { useCase: "agent" });
  const activeModels = activeModelsData || [];
  // Asked once for the whole page, not once per row.
  const inheritedModels = useQuery(api.agents.getInheritedAgentModels);
  // Live, so the list changes while an agent works instead of saying
  // "Active" identically for a working agent and an idle one.
  const workingAgentIds = useQuery(api.agentRuns.getWorkingAgentIds);

  const [search, setSearch, term] = useSiteSearch();

  const filters: Filters = {
    what: chosen(params.get("what"), AGENT_WORK_KINDS),
    when: chosen(params.get("when"), AGENT_RUN_KINDS),
    status: chosen(params.get("status"), STATUSES),
  };

  /** When the agent runs, in words: its row on the Schedules page, the timer it runs on, or what sets it off. */
  const runsOf = (work: AgentWork, schedule: { intervalStr: string; isActive: boolean } | undefined): string => {
    if (schedule) {
      const words = scheduleSummary(schedule.intervalStr);
      return schedule.isActive ? words : t("runs.paused", { schedule: words });
    }
    const timer = work.timer;
    if (timer && "every" in timer) {
      if (timer.every.minutes) return t("runs.everyMinutes", { minutes: timer.every.minutes });
      return timer.every.hours === 1 ? t("runs.everyHour") : t("runs.everyHours", { hours: timer.every.hours ?? 0 });
    }
    const clock = (hour: number, minute: number) => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    if (timer && "daily" in timer) return t("runs.daily", { time: clock(timer.daily.hourUTC, timer.daily.minuteUTC) });
    if (timer && "monthly" in timer) return t("runs.monthly", { day: timer.monthly.day, time: clock(timer.monthly.hourUTC, timer.monthly.minuteUTC) });
    if (work.when === "team") return t("runs.team");
    if (work.when === "never") return t("runs.never");
    if (work.when === "schedule") return t("runs.noSchedule");
    return t(`runs.${work.trigger ?? "asked"}`);
  };

  const scheduleOf = new Map((schedules ?? []).filter((schedule) => schedule.agentId).map((schedule) => [schedule.agentId as string, schedule]));
  const working = new Set<string>(workingAgentIds ?? []);
  const rowOf = (agent: Agent): Row => {
    const schedule = scheduleOf.get(agent._id);
    const work = agentWorkOf(agent.systemKey, Boolean(schedule));
    return { agent, work, runs: runsOf(work, schedule), status: working.has(agent._id) ? "working" : agent.isActive ? "active" : "draft" };
  };

  // Narrowed and paged on the server, 15 a page; the exact total asked once beside it. A filter with every choice
  // ticked isn't sent.
  const narrowedBy = <Value extends string>(ticked: Value[], every: readonly Value[]) => (ticked.length === every.length ? undefined : ticked);
  const asked = {
    searchTerm: term || undefined,
    what: narrowedBy(filters.what, AGENT_WORK_KINDS),
    when: narrowedBy(filters.when, AGENT_RUN_KINDS),
    status: narrowedBy(filters.status, STATUSES),
  };
  const agents = useServerPagedTable(api.agents.getPaginatedAgents, asked, TABLE_PAGE_SIZE, { fill: true });
  const counts = useQuery(api.agentInventory.getAgentFilterCounts, asked);
  const pageRows = agents.isLoading ? undefined : agents.rows.map(rowOf);
  const total = counts?.total ?? agents.loadedCount;
  const totalPages = counts ? Math.max(1, Math.ceil(counts.total / TABLE_PAGE_SIZE)) : agents.totalPages;
  const narrowed = Boolean(asked.what || asked.when || asked.status);

  /** Ticks go in the address, so they stay as the rows are opened and come back. */
  const tick = (key: keyof Filters, every: readonly string[]) => (next: string[]) => {
    const query = new URLSearchParams(params.toString());
    if (next.length === every.length) query.delete(key);
    else query.set(key, next.join(","));
    const rest = query.toString();
    router.replace(rest ? `${pathname}?${rest}` : pathname);
  };

  /**
   * What this agent actually runs. The runtime applies an agent's own model
   * only when its mode is "override"; an inheriting agent runs the platform's
   * default, named here, never a stored model it does not touch.
   */
  const describeAgentModel = (agent: Agent): { model: string; inherited: boolean } => {
    if (agent.modelSelectionMode === "override") {
      const ownModel = activeModels.find((model) => model.modelId === agent.modelId);
      return { model: ownModel?.friendlyName || ownModel?.displayName || agent.modelId, inherited: false };
    }
    const inherited = agent.workflowId ? inheritedModels?.workflow : inheritedModels?.agent;
    if (!inheritedModels) return { model: "", inherited: false };
    return inherited ? { model: inherited.displayName, inherited: true } : { model: t("table.platformDefaultNotSet"), inherited: false };
  };

  // Creating an agent is its own screen, not a box over this one: it collects
  // ten fields, and work typed into a modal is lost to a stray backdrop click.
  const handleOpenAdd = () => router.push("/admin/agents/new");



  const isLoading = agents.isLoading || activeModelsData === undefined;
  const footer = {
    mode: "paged" as const,
    page: agents.page,
    totalPages,
    totalCount: total,
    pageSize: TABLE_PAGE_SIZE,
    isLoading: agents.isBusy,
    onPageChange: agents.goToPage,
    labels: {
      empty: t("table.noneMatch"),
      showing: (start: number, end: number, count: number) => t("table.showing", { start, end, total: count }),
    },
  };

  return (
    <div className="flex flex-col gap-5 h-full">
      <PageHeader
        divider
        icon={<Workflow className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={
          <PagePrimaryAction variant="brand" icon={<Plus className="w-4 h-4" />} onClick={handleOpenAdd}>
            {t("new")}
          </PagePrimaryAction>
        }
      />

      <div className="flex flex-col">
        <section className="flex min-w-0 flex-col gap-3">
          <DataTable
            rows={isLoading ? undefined : pageRows}
            rowKey={(row) => row.agent._id}
            search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
            onRowClick={(row) => router.push(`/admin/agents/${row.agent._id}`)}
            filters={
              <>
                <TickSelect label={t("filters.what")} everyWord={t("filters.everyWhat")} choices={AGENT_WORK_KINDS.map((key) => ({ key, label: t(`what.${key}`) }))} ticked={filters.what} onChange={tick("what", AGENT_WORK_KINDS)} />
                <TickSelect label={t("filters.when")} everyWord={t("filters.everyWhen")} choices={AGENT_RUN_KINDS.map((key) => ({ key, label: t(`when.${key}`) }))} ticked={filters.when} onChange={tick("when", AGENT_RUN_KINDS)} />
                <TickSelect label={t("filters.status")} everyWord={t("filters.everyStatus")} choices={STATUSES.map((key) => ({ key, label: t(`statusFilter.${key}`) }))} ticked={filters.status} onChange={tick("status", STATUSES)} align="end" />
              </>
            }
            empty={{ icon: <Bot className="w-8 h-8 text-muted/30" />, label: term || narrowed ? t("table.noneMatch") : t("table.empty") }}
            footer={footer}
            columns={[
              {
                key: "agent",
                header: t("table.agent"),
                className: CUT_COLUMN.first,
                cell: (row) => (
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-medium text-[13px] text-foreground leading-tight">{row.agent.name}</span>
                    {row.agent.description ? (
                      <span className="truncate text-[12px] text-secondary" title={row.agent.description}>{row.agent.description}</span>
                    ) : null}
                  </div>
                ),
              },
              { key: "what", header: t("table.whatItDoes"), cell: (row) => <TagLabel>{t(`what.${row.work.what}`)}</TagLabel> },
              { key: "runs", header: t("table.runs"), cell: (row) => <span className="text-[12px] text-secondary">{row.runs}</span> },
              {
                key: "model",
                header: t("table.model"),
                cell: (row) => {
                  // Not lowercased: a published model name such as
                  // "MoonshotAI: Kimi K3" is not the platform's to restyle.
                  const { model, inherited } = describeAgentModel(row.agent);
                  return (
                    <span className="flex flex-col">
                      <span className="whitespace-nowrap text-[12px] text-foreground/85">{model}</span>
                      {inherited ? <span className="text-[11px] text-muted">{t("table.platformDefault")}</span> : null}
                    </span>
                  );
                },
              },
              {
                key: "status",
                header: t("table.status"),
                cell: (row) => (
                  <StatusLabel tone={row.status === "working" ? "info" : row.status === "active" ? "success" : "neutral"} icon={row.status === "working" ? "working" : undefined}>
                    {row.status === "working" ? t("table.working") : row.status === "active" ? t("table.active") : t("table.draft")}
                  </StatusLabel>
                ),
              },
            ]}
          />
        </section>
      </div>

    </div>
  );
}
