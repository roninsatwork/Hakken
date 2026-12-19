"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import Image from "next/image";
import type { Id } from "@/convex/_generated/dataModel";
import type { ReactNode } from "react";
import { useParams, useRouter } from "next/navigation";
import { BookOpen, Settings, Terminal, Library, Scale, Bot, Cpu, LayoutDashboard, FileText, Play, Loader2, Brain, BrainCircuit, Timer, ClipboardCheck, Activity, Ban, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { DetailLayout } from "@/src/ui/components/screens/DetailLayout";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { AUTO_SETUP } from "@/convex/utils/autoSetupAgent";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { AgentDeleteDialog } from "../AgentDeleteDialog";


export default function AgentDashboardLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("admin.agents.details");
  const tAutoSetup = useTranslations("admin.autoSetup");
  const params = useParams();
  const router = useRouter();
  const agentId = params.id as Id<"agents">;
  const agent = useQuery(api.agents.get, { id: agentId });
  const runningRuns = useQuery(api.agentRuns.getForAgent, {
    agentId,
    status: "RUNNING",
    paginationOpts: { numItems: 1, cursor: null },
  });
  const pendingApprovalRuns = useQuery(api.agentRuns.getForAgent, {
    agentId,
    status: "PENDING_APPROVAL",
    paginationOpts: { numItems: 1, cursor: null },
  });
  const queuedRuns = useQuery(api.agentRuns.getForAgent, {
    agentId,
    status: "QUEUED",
    paginationOpts: { numItems: 1, cursor: null },
  });

  const runManualSchedule = useMutation(api.scheduler.manualRunSchedule);
  const cancelRun = useMutation(api.agentRuns.cancelRun);
  const deleteAgent = useMutation(api.agents.deleteAgent);
  const tList = useTranslations("admin.agents");
  const [deleting, setDeleting] = useState(false);
  const action = useAdminAction({ scope: "admin-agent-header" });
  const [stopRunId, setStopRunId] = useState<Id<"agentRuns"> | null>(null);
  const [modalState, setModalState] = useState<{ title: string; message: string } | null>(null);

  const handleManualRun = async (objective?: string) => {
    const outcome = await action.run(
      () => runManualSchedule({ agentId, ...(objective ? { objective } : {}) }),
      {
        key: "run",
        successMessage: t("manualRun.started"),
        fallbackMessage: t("manualRun.startFallback"),
        suppressErrorToast: true,
      },
    );
    if (outcome.ok) {
      // Lands on Activity rather than Overview, because Activity is where the
      // new job appears — top row, marked Running. Overview looks identical
      // the instant a job starts, so pressing the button read as doing nothing.
      router.push(`/admin/agents/${agentId}/runs`);
      return;
    }
    if (outcome.message) {
      setModalState({ title: t("manualRun.couldNotStart"), message: outcome.message });
    }
  };

  const handleConfirmStop = async () => {
    if (!stopRunId) return;
    const outcome = await action.run(
      () => cancelRun({ runId: stopRunId, reason: "Cancelled from the agent header" }),
      {
        key: "stop",
        successMessage: t("manualRun.stopped"),
        fallbackMessage: t("manualRun.stopFallback"),
        suppressErrorToast: true,
      },
    );
    if (outcome.ok) {
      setStopRunId(null);
      return;
    }
    if (outcome.message) {
      setModalState({ title: t("manualRun.couldNotStop"), message: outcome.message });
    }
  };

  if (agent === undefined) {
    return <div className="p-8 text-secondary">{t("loading")}</div>;
  }
  if (agent === null) {
    return <div className="p-8 text-destructive">{t("notFound")}</div>;
  }

  const tabs = [
    { label: t('tabs.dashboard'), href: `/admin/agents/${agentId}`, icon: LayoutDashboard },
    {
      // Context now means only the things that shape the agent. Runs used to sit
      // here, which put the strongest account of what the agent had actually
      // done under a heading that gave no hint of it, three clicks from the top.
      label: t('tabs.context'),
      href: `/admin/agents/${agentId}/evals`,
      icon: BrainCircuit,
      dropdownItems: [
        { label: t('tabs.evals'), href: `/admin/agents/${agentId}/evals`, icon: ClipboardCheck },
        { label: t('tabs.skills'), href: `/admin/agents/${agentId}/skills`, icon: BrainCircuit },
        { label: t('tabs.knowledge'), href: `/admin/agents/${agentId}/knowledge`, icon: Library },
        // The Knowledge articles that teach every agent (topical-authority-cheap-plan-2026-12-08.md).
        { label: t('tabs.articles'), href: `/admin/agents/${agentId}/articles`, icon: BookOpen },
        { label: t('tabs.memory'), href: `/admin/agents/${agentId}/memory`, icon: Brain },
      ],
    },
    {
      label: t('tabs.instructions'),
      href: `/admin/agents/${agentId}/system-prompt`,
      icon: Scale,
      dropdownItems: [
        { label: t('tabs.prompt'), href: `/admin/agents/${agentId}/system-prompt`, icon: Terminal },
        { label: t('tabs.rules'), href: `/admin/agents/${agentId}/rules`, icon: Scale },
      ],
    },
    // One screen, so no dropdown. It was two — Integrations and I/O Schemas —
    // which are two halves of the same question: what the agent can use, and
    // what shape its answer comes back in.
    { label: t('tabs.interfaces'), href: `/admin/agents/${agentId}/interfaces`, icon: Cpu },
    {
      // The three depths of the same question, in order: is it working, what has
      // it done, and what exactly was said. Runs and Logs live here rather than
      // beside it — an overview built next to them would have been a second
      // screen answering the first question, and the two would have drifted.
      label: t('tabs.observability'),
      href: `/admin/agents/${agentId}/observability`,
      icon: Activity,
      dropdownItems: [
        { label: t('tabs.overview'), href: `/admin/agents/${agentId}/observability`, icon: Activity },
        { label: t('tabs.activity'), href: `/admin/agents/${agentId}/runs`, icon: Timer },
        { label: t('tabs.rawLogs'), href: `/admin/agents/${agentId}/logs`, icon: FileText },
      ],
    },
    { label: t('tabs.settings'), href: `/admin/agents/${agentId}/settings`, icon: Settings },
  ];
  // `page` is optional-chained too. The guard stopped one level short, so a
  // result that arrived without a page — rather than not arriving at all — took
  // the whole agent detail screen down to its error boundary.
  const activeRun = runningRuns?.page?.[0] ?? pendingApprovalRuns?.page?.[0] ?? queuedRuns?.page?.[0] ?? null;
  const isRunStateLoading = runningRuns === undefined || pendingApprovalRuns === undefined || queuedRuns === undefined;
  const handleConfirmDelete = async () => {
    const outcome = await action.run(() => deleteAgent({ id: agentId }), {
      key: "delete",
      suppressErrorToast: true,
      fallbackMessage: tList("errors.delete"),
    });
    if (outcome.ok) router.push("/admin/agents");
  };

  const hasActiveRun = activeRun !== undefined && activeRun !== null;
  const isStoppingAgent = action.isBusy("stop");
  const isPrimaryActionBusy = action.isBusy() || isRunStateLoading;
  const startsElsewhere = agent.systemKey === AUTO_SETUP.systemKey;

  return (
    <DetailLayout
      className="absolute inset-0 pl-2 pr-4 pb-4 overflow-hidden"
      headerClassName="shrink-0 pr-4"
      contentClassName="w-full pr-4 overflow-y-auto custom-scrollbar"
      leading={
        agent.avatar ? (
          <Image
            src={agent.avatar}
            alt={t("avatarAlt")}
            width={40}
            height={40}
            unoptimized
            className="w-10 h-10 border border-line object-cover"
          />
        ) : (
          <div className="flex items-center justify-center text-brand">
            <Bot className="w-6 h-6" />
          </div>
        )
      }
      title={agent.name || t('unnamed')}
      description={agent.description || t('noDescription')}
      tabs={tabs}
      rootHref={`/admin/agents/${agentId}`}
      back={{ label: t("backButton"), href: "/admin/agents" }}
      actions={
        <>
            {/* Auto Setup starts only from a company's Websites tab (auto-setup-plan.md, decision 1): its page says so, and keeps Stop for a run under way. */}
            {startsElsewhere && !hasActiveRun ? (
              <p className="max-w-[280px] text-[12px] leading-relaxed text-secondary">{tAutoSetup("startHere")}</p>
            ) : (
            /* Outlined, as every tab has its own cream button (one cream button a page); while a run is under way it becomes the outlined red Stop. */
            <Button
              variant={hasActiveRun ? "destructive" : "outline"}
              onClick={() => {
                if (hasActiveRun) {
                  setStopRunId(activeRun._id);
                  return;
                }
                // Run runs. It does not stop to ask (Anthony, 2026-08-20:
                // *"i want it to run"*). An agent with no job line of its own
                // is started on what it says it is for — see
                // convex/agentObjectiveService.ts.
                void handleManualRun();
              }}
              disabled={isPrimaryActionBusy}
            >
              {isPrimaryActionBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : hasActiveRun ? (
                <Ban className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              {hasActiveRun ? t("headerStop") : t("headerRun")}
            </Button>
            )}
            {/* Delete is on the agent's own page, not its row in the list: a row opens its page or carries buttons,
                never both (docs/design-system/components/RowActions). An agent holding a role is switched off, never
                deleted (`agents.deleteAgent` refuses it), so only one a person made offers it. */}
            {agent.systemKey ? null : (
              <RowIconButton label={tList("buttons.delete")} tone="danger" onClick={() => { action.clearError(); setDeleting(true); }}>
                <Trash2 className="w-4 h-4" />
              </RowIconButton>
            )}
        </>
      }
    >
      {children}

      <HakkenModal
        isOpen={stopRunId !== null}
        onClose={() => (isStoppingAgent ? undefined : setStopRunId(null))}
        title={t("stopModal.title")}
        size="sm"
      >
        <div className="pt-2 pb-4 px-1 flex flex-col gap-4">
          <p className="text-[13px] text-secondary">
            {t("stopModal.body")}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setStopRunId(null)}
              disabled={isStoppingAgent}
            >
              {t("stopModal.keep")}
            </Button>
            <WriteButton
              onClick={() => void handleConfirmStop()}
              disabled={isStoppingAgent}
              className={buttonClasses("destructive", "disabled:cursor-not-allowed")}
            >
              {isStoppingAgent ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
              {t("stopModal.stop")}
            </WriteButton>
          </div>
        </div>
      </HakkenModal>

      <HakkenModal
        isOpen={!!modalState}
        onClose={() => setModalState(null)}
        title={modalState?.title || ""}
        size="sm"
      >
        <div className="pt-2 pb-4 px-1 text-[14px] text-secondary flex flex-col gap-6">
           <p>{modalState?.message}</p>
           <div className="flex justify-end">
             <Button
               variant="brand"
               onClick={() => setModalState(null)}
             >
                {t("manualRun.acknowledge")}
             </Button>
          </div>
        </div>
      </HakkenModal>

      <AgentDeleteDialog
        agentName={agent.name ?? ""}
        isOpen={deleting}
        isSubmitting={action.isBusy("delete")}
        error={action.error ?? ""}
        onClose={() => {
          setDeleting(false);
          action.clearError();
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </DetailLayout>
  );
}
