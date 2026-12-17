"use client";

import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useMemo, useState, type ButtonHTMLAttributes, type ComponentType } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ChevronDown,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  describeInteractionType,
  describeTrigger,
  formatDuration,
  formatMoney,
  formatRelativeTime,
  type LabelRef,
} from "@/src/app/(dashboard)/admin/agents/_lib/observabilityFormat";
import {
  buildWaterfall,
  describeToolCallSubject,
  humaniseToolName,
  STEP_PROVIDER_NAMES,
  summariseWaterfall,
  type WaterfallRow,
} from "@/src/app/(dashboard)/admin/agents/_lib/jobWaterfall";
import { useNow } from "@/src/hooks/useNow";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { CodeBlock } from "@/src/ui/components/screens/CodeBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { SMALL_LABEL } from "@/src/app/(dashboard)/admin/agents/_lib/agentLook";
import { FAILED_HATCH } from "@/src/app/(dashboard)/admin/agents/_lib/observabilityStyles";

const TONE_CLASS: Record<WaterfallRow["tone"], string> = {
  thinking: "bg-secondary/40",
  tool: "bg-brand",
  waiting: "bg-warning/70",
  failed: "bg-destructive",
};

/**
 * The four tones are four warm hues, which is a weak way to separate them and
 * an unusable one for a reader who cannot tell red from green.
 *
 * Rather than recolour a timeline that reads well otherwise, the one state that
 * must never be missed is given the texture the seven-day chart already uses
 * for the same meaning — so a failed step is identifiable by shape, in
 * greyscale, and in a screenshot. Each bar also names its own state, which is
 * what a screen reader gets, and what a hover confirms.
 */
const FAILED_TONE: WaterfallRow["tone"] = "failed";

/** The word for each tone, so a bar is never only a colour. */
const TONE_KEY: Record<WaterfallRow["tone"], string> = {
  thinking: "toneThinking",
  tool: "toneTool",
  waiting: "toneWaiting",
  failed: "toneFailed",
};

type RunDetail = NonNullable<FunctionReturnType<typeof api.agentRuns.getRunDetail>>;

export function AgentJobDetailContent({
  agentId,
  runId,
  detail,
  logs,
  RawButton,
}: {
  agentId: Id<"agents">;
  runId: Id<"agentRuns">;
  detail: RunDetail | null;
  logs: Doc<"agentLogs">[] | undefined;
  RawButton: ComponentType<ButtonHTMLAttributes<HTMLButtonElement>>;
}) {
  const t = useTranslations("admin.agents.details.observability.run");
  const tLabels = useTranslations("admin.agents.labels");
  const label = (ref: LabelRef) => tLabels(ref.key, ref.params);
  const router = useRouter();
  const now = useNow();

  const replayRun = useMutation(api.agentRuns.replayRun);
  const upsertFeedback = useMutation(api.agentRunFeedback.upsertForRun);
  const createEvalFixture = useMutation(api.agentEvalFixtures.createFromRun);

  const action = useAdminAction({ scope: "admin-agent-run-detail" });
  const [notice, setNotice] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [rating, setRating] = useState(false);

  const handleReplay = async () => {
    setNotice(null);
    const outcome = await action.run(() => replayRun({ runId, mode: "CURRENT_ACTIVE" }), {
      key: "replay",
      suppressErrorToast: true,
      fallbackMessage: t("actionFailed"),
    });
    if (outcome.ok) setNotice({ tone: "good", text: t("replayDone") });
    else if (outcome.message) setNotice({ tone: "bad", text: outcome.message });
  };

  const handleCreateCheck = async () => {
    setNotice(null);
    const outcome = await action.run(() => createEvalFixture({ runId }), {
      key: "check",
      suppressErrorToast: true,
      fallbackMessage: t("actionFailed"),
    });
    if (outcome.ok) setNotice({ tone: "good", text: t("checkDone") });
    else if (outcome.message) setNotice({ tone: "bad", text: outcome.message });
  };

  const handleRateGood = async () => {
    setNotice(null);
    const outcome = await action.run(
      () => upsertFeedback({ runId, rating: "POSITIVE", labels: ["GOOD_ANSWER"] }),
      { key: "rate-good", suppressErrorToast: true, fallbackMessage: t("actionFailed") },
    );
    if (outcome.ok) setNotice({ tone: "good", text: t("ratedGood") });
    else if (outcome.message) setNotice({ tone: "bad", text: outcome.message });
  };

  const handleRateBad = async () => {
    setNotice(null);
    const outcome = await action.run(
      () => upsertFeedback({ runId, rating: "NEGATIVE", labels: ["INCORRECT"] }),
      { key: "rate-bad", suppressErrorToast: true, fallbackMessage: t("actionFailed") },
    );
    if (outcome.ok) setNotice({ tone: "good", text: t("ratedBad") });
    else if (outcome.message) setNotice({ tone: "bad", text: outcome.message });
  };

  const rows = useMemo(() => {
    if (!detail) return [];

    const nameByStepId = new Map<string, string>();
    const nameByRuntimeName = new Map<string, string>();
    const subjectByStepId = new Map<string, string>();
    for (const toolCall of detail.toolCalls) {
      if (toolCall.stepId) {
        const subject = describeToolCallSubject(toolCall.argumentsPreview);
        if (subject) subjectByStepId.set(toolCall.stepId, subject);
      }
      const name = toolCall.toolName ?? humaniseToolName(toolCall.normalizedToolName);
      if (!name) continue;
      if (toolCall.stepId) nameByStepId.set(toolCall.stepId, name);
      nameByRuntimeName.set(toolCall.normalizedToolName, name);
    }

    const steps = detail.steps.map((step) => {
      // A fixed-job agent's call names its provider on the step, and its own
      // input says what it fetched — there is no tool record to read.
      const provider = step.kind === "TOOL_CALL" && step.providerKey && !nameByStepId.has(step._id)
        ? STEP_PROVIDER_NAMES[step.providerKey] ?? step.providerKey
        : undefined;
      return {
        ...step,
        toolName: provider
          ?? nameByStepId.get(step._id)
          ?? (step.input ? nameByRuntimeName.get(step.input.trim()) : undefined)
          ?? (step.kind === "TOOL_RESULT" && step.input ? humaniseToolName(step.input) : undefined),
        toolSubject: subjectByStepId.get(step._id) ?? (provider ? step.input : undefined),
      };
    });

    return buildWaterfall(steps, {
      runStartedAt: detail.run.startedAt,
      runCompletedAt: detail.run.completedAt,
      now,
    });
  }, [detail, now]);

  const summary = useMemo(() => summariseWaterfall(rows), [rows]);

  if (detail === null) {
    return (
      <div className="w-full py-20 flex flex-col items-center justify-center gap-4 text-center">
        <p className="text-[15px] font-semibold text-foreground">{t("notFoundTitle")}</p>
        <p className="text-[13px] text-secondary max-w-md">{t("notFoundBody")}</p>
        <RawButton
          type="button"
          onClick={() => router.push(`/admin/agents/${agentId}/observability`)}
          className={buttonClasses("outline")}
        >
          {t("backToOverview")}
        </RawButton>
      </div>
    );
  }

  const { run } = detail;
  const runTitle = run.title ?? run.objective;
  const durationMs = run.completedAt ? run.completedAt - run.startedAt : undefined;
  const canReplay = run.status === "FAILED" || run.status === "CANCELLED";

  return (
    <div className="flex flex-col gap-5 w-full pb-12 animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* A record's page: the kit's header, its way back on a quiet row above the title (never a raw button). */}
      <DetailHeader
        back={{ label: t("backToOverview"), href: `/admin/agents/${agentId}/observability` }}
        title={runTitle}
        description={<>            {label(describeTrigger(run.triggerType))} {label(formatRelativeTime(run.startedAt, now))}
            {durationMs === undefined ? ` ${t("stillRunning")}` : ` ${t("took", { duration: formatDuration(durationMs) })}`}
            {run.costUsd !== undefined ? ` ${t("cost", { amount: formatMoney(run.costUsd) })}` : ""}
            {run.status === "FAILED"
              ? run.continuedByRunId
                ? ` ${t("handedOver")}`
                : ` ${t("didNotFinish")}`
              : run.status === "PENDING_APPROVAL"
                ? ` ${t("waitingApproval")}`
                : run.status === "SUCCESS"
                  ? ` ${t("finishedCleanly")}`
                  : ""}
          </>}
        action={
        <div className="flex flex-wrap gap-2 shrink-0">
          {canReplay && (
            <Action
              RawButton={RawButton}
              busy={action.isBusy("replay")}
              disabled={action.isBusy()}
              onClick={() => void handleReplay()}
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              label={t("runAgain")}
            />
          )}
          <Action
            RawButton={RawButton}
            onClick={() => setRating((open) => !open)}
            disabled={action.isBusy()}
            icon={<ThumbsUp className="w-3.5 h-3.5" />}
            label={t("rate")}
            active={rating}
          />
          {detail.evalFixtureContext.canCreateFromRun && (
            <Action
              RawButton={RawButton}
              busy={action.isBusy("check")}
              disabled={action.isBusy()}
              onClick={() => void handleCreateCheck()}
              icon={<ClipboardCheck className="w-3.5 h-3.5" />}
              label={detail.evalFixtureContext.activeCount > 0 ? t("updateCheck") : t("turnIntoCheck")}
            />
          )}
        </div>
        }
      />

      {rating && (
        <div className="border border-line px-4 py-3 flex flex-wrap items-center gap-3">
          <span className="text-[12.5px] text-secondary">{t("ratingQuestion")}</span>
          <div className="flex gap-2">
            <Action
              RawButton={RawButton}
              busy={action.isBusy("rate-good")}
              disabled={action.isBusy()}
              onClick={() => void handleRateGood()}
              icon={<ThumbsUp className="w-3.5 h-3.5" />}
              label={t("itDid")}
            />
            <Action
              RawButton={RawButton}
              busy={action.isBusy("rate-bad")}
              disabled={action.isBusy()}
              onClick={() => void handleRateBad()}
              icon={<ThumbsDown className="w-3.5 h-3.5" />}
              label={t("itDidNot")}
            />
          </div>
        </div>
      )}

      {notice && (
        <Notice tone={notice.tone === "good" ? "done" : "problem"}>{notice.text}</Notice>
      )}

      <RepeatHistory
        detail={detail}
        onOpenRun={(other) => router.push(`/admin/agents/${agentId}/observability/${other}`)}
      />

      {run.error && (
        <Notice tone="problem">
          <span className="flex flex-col gap-1">
            <span className={SMALL_LABEL}>{t("whyStopped")}</span>
            <span className="whitespace-pre-wrap">{run.error}</span>
          </span>
        </Notice>
      )}


      {run.finalOutput && !run.error && (
        <CollapsedAccount finalOutput={run.finalOutput} RawButton={RawButton} />
      )}

      <section
        aria-label={t("timeTitle")}
        className="flex flex-col gap-4"
      >
        <SectionBar number={1} title={t("timeTitle")} description={t("timeHint")} />

        {rows.length === 0 ? (
          <div className="border border-line px-4 py-8 text-center">
            <p className="text-[13px] text-foreground font-medium">{t("noSteps")}</p>
            <p className="text-[12px] text-muted mt-1">{t("noStepsHint")}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {rows.map((row) => (
              <div key={row.id} className="grid grid-cols-[minmax(120px,190px)_minmax(0,1fr)_64px] gap-3 items-center">
                <span className={`text-[12.5px] truncate ${row.isLongest ? "text-foreground font-medium" : "text-secondary"}`}>
                  {label(row.label)}
                </span>
                <span className="h-[22px] border border-line-faint relative">
                  <span
                    title={t(TONE_KEY[row.tone])}
                    className={`absolute top-[3px] bottom-[3px] ${TONE_CLASS[row.tone]}`}
                    style={{
                      left: `${row.offsetPercent}%`,
                      width: `${row.widthPercent}%`,
                      ...(row.tone === FAILED_TONE ? FAILED_HATCH : {}),
                    }}
                  >
                    <span className="sr-only">{t(TONE_KEY[row.tone])}</span>
                  </span>
                </span>
                <span className="font-mono text-[11.5px] text-muted tabular-nums text-right">
                  {formatDuration(row.durationMs)}
                </span>
              </div>
            ))}
          </div>
        )}

        {summary && (
          <p className="text-[12px] text-muted">
            {tLabels(summary.key, { share: summary.share, step: label(summary.step).toLowerCase() })}
          </p>
        )}
      </section>

      <RawExchange logs={logs} RawButton={RawButton} />
    </div>
  );
}


function CollapsedAccount({
  finalOutput,
  RawButton,
}: {
  finalOutput: string;
  RawButton: ComponentType<ButtonHTMLAttributes<HTMLButtonElement>>;
}) {
  const t = useTranslations("admin.agents.details.observability.run.account");
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-line">
      {/* Raw: a full-width fold header is the hit target — a layout, not a button recipe. */}
      <RawButton
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full flex items-center gap-2 px-4 py-3 text-left"
      >
        <span className="text-[12.5px] font-medium text-foreground flex-1">{t("title")}</span>
        <span className="text-[11.5px] text-muted">{t("unchecked")}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </RawButton>
      {open && (
        <p className="px-4 pb-4 text-[13px] leading-relaxed whitespace-pre-wrap text-secondary">
          {finalOutput}
        </p>
      )}
    </div>
  );
}

function Action({
  RawButton,
  label,
  icon,
  onClick,
  busy,
  disabled,
  active,
}: {
  RawButton: ComponentType<ButtonHTMLAttributes<HTMLButtonElement>>;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    // The second button's look; open, its line and words take the cream, as a chosen row in a menu does.
    <RawButton
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active === undefined ? undefined : active}
      className={buttonClasses("outline", active ? "border-brand/60 text-brand" : "")}
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : icon}
      {label}
    </RawButton>
  );
}

function RepeatHistory({
  detail,
  onOpenRun,
}: {
  detail: RunDetail;
  onOpenRun: (runId: Id<"agentRuns">) => void;
}) {
  const t = useTranslations("admin.agents.details.observability.run.repeat");
  const { sourceRun, replayRuns } = detail.replayContext;
  const related = [...(sourceRun ? [sourceRun] : []), ...replayRuns];
  if (related.length === 0) return null;

  const total = related.length + 1;
  const worked = related.filter((other) => other.status === "SUCCESS").length;

  return (
    <div className="border border-line px-5 py-4 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0">
        <div className={SMALL_LABEL}>{t("timesRun", { count: total })}</div>
        <div className="text-[13.5px] text-foreground mt-1">
          {worked === related.length
            ? t("allWorked", { count: related.length })
            : worked === 0
              ? t("noneWorked", { count: related.length })
              : t("someWorked", { worked, count: related.length })}
        </div>
      </div>
      <Button
        variant="outline"
        onClick={() => onOpenRun((sourceRun ?? related[0]).runId as Id<"agentRuns">)}
        className="shrink-0"
      >
        {sourceRun ? t("seeSource") : t("seeAnother")}
      </Button>
    </div>
  );
}

function RawExchange({
  logs,
  RawButton,
}: {
  logs: Doc<"agentLogs">[] | undefined;
  RawButton: ComponentType<ButtonHTMLAttributes<HTMLButtonElement>>;
}) {
  const t = useTranslations("admin.agents.details.observability.run");
  const tLabels = useTranslations("admin.agents.labels");
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section
      aria-label={t("exchange.title")}
      className="flex flex-col gap-4"
    >
      <SectionBar number={2} title={t("exchange.title")} description={t("exchange.hint")} />

      {logs === undefined ? (
        <div className="py-8 flex items-center justify-center text-muted">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : logs.length === 0 ? (
        <div className="border border-line px-4 py-8 text-center">
          <p className="text-[13px] text-foreground font-medium">{t("exchange.nothingRecorded")}</p>
          <p className="text-[12px] text-muted mt-1">{t("exchange.nothingHint")}</p>
        </div>
      ) : (
        <div className="flex flex-col">
          {logs.map((log) => {
            const isOpen = openId === log._id;
            return (
              <div key={log._id} className="border-t border-line-faint first:border-t-0">
                {/* Raw: a whole list row is the hit target — a layout, not a button recipe. */}
                <RawButton
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : log._id)}
                  className="w-full flex items-center gap-3 py-2.5 text-left min-w-0"
                >
                  <StatusLabel tone={outcomeTone(log.outcome)} className="w-[86px] shrink-0">
                    {t(outcomeKey(log.outcome))}
                  </StatusLabel>
                  <span className="flex-1 min-w-0 text-[12.5px] text-foreground truncate">
                    {tLabels(describeInteractionType(log.interactionType).key, describeInteractionType(log.interactionType).params)}
                  </span>
                  <span className="font-mono text-[11px] text-muted tabular-nums whitespace-nowrap shrink-0">
                    {log.durationMs !== undefined ? formatDuration(log.durationMs) : ""}
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </RawButton>

                {isOpen && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pb-4 pt-1">
                    <CodeBlock label={t("exchange.whatWeSent")} value={log.promptContent} className="min-w-0 max-h-[320px]" />
                    <CodeBlock label={t("exchange.whatCameBack")} value={log.responseContent} className="min-w-0 max-h-[320px]" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function outcomeKey(outcome: string | undefined) {
  if (outcome === "SUCCESS") return "outcome.worked";
  if (outcome === "FAILED") return "outcome.failed";
  return "outcome.notRecorded";
}

/** A call's outcome as a state: an icon and words, never a coloured chip. */
function outcomeTone(outcome: string | undefined): StatusTone {
  if (outcome === "SUCCESS") return "success";
  if (outcome === "FAILED") return "danger";
  return "neutral";
}
