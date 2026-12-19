"use client";

import type { ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { ClipboardCheck, XCircle } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { formatDateTime } from "@/src/lib/dates";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";

const MUST_PASS_TAG = "critical";

export type AgentCheckDetail = NonNullable<
  FunctionReturnType<typeof api.agentEvalFixtures.getCheckDetail>
>;

type Status = {
  label: string;
  tone: StatusTone;
};

type AgentCheckDetailContentProps = {
  detail: AgentCheckDetail;
  backHref: string;
  status: Status;
  action: ReactNode;
  /** Drawn last, given the number its section bar takes, which depends on whether anything went wrong. */
  earlierRuns: (number: number) => ReactNode;
};

/**
 * What the run cost. Zero and "not priced" are different facts, so an unpriced run
 * says nothing rather than claiming it was free.
 */
function formatRunCost(costUsd: number | undefined) {
  if (typeof costUsd !== "number" || !Number.isFinite(costUsd) || costUsd <= 0) return null;
  // Dollars: the stored figure is the provider's own price and nothing converts
  // it. Sub-cent runs are the norm here, so cents read better than a string of
  // zeros after a currency sign.
  const cents = costUsd * 100;
  return cents < 1 ? `${cents.toFixed(2)}¢` : `$${costUsd.toFixed(2)}`;
}

export default function AgentCheckDetailContent({
  detail,
  backHref,
  status,
  action,
  earlierRuns,
}: AgentCheckDetailContentProps) {
  const t = useTranslations("admin.agents.details.evals");
  const latest = detail.history[0];
  const mustPass = detail.check.tags.includes(MUST_PASS_TAG);
  const wentWrong = Boolean(latest && (latest.failures.length > 0 || latest.missingToolMappings.length > 0));

  return (
    <div className="flex w-full flex-col gap-6 pb-12">
      <DetailHeader
        back={{ label: t("detail.back"), href: backHref }}
        icon={<ClipboardCheck className="mt-1 h-6 w-6 shrink-0 text-brand" />}
        title={detail.check.objective}
        pills={
          <>
            <StatusLabel tone={status.tone} size="md">{status.label}</StatusLabel>
            {latest && <span className="text-[12px] text-secondary">{t("detail.lastRun", { date: formatDateTime(latest.completedAt) })}</span>}
            {mustPass && <span className="text-[12px] text-secondary">{t("detail.mustPassBadge")}</span>}
          </>
        }
        action={action}
      />

      <section>
        <SectionBar number={1} title={t("detail.goodResult")} />
        <p className="mt-4 text-[14px] leading-relaxed text-foreground">{detail.check.expectedFinalOutputRubric}</p>
      </section>

      {/* What the agent produced, in full. */}
      <section>
        <SectionBar number={2} title={t("detail.whatAgentDid")} />
        {!latest ? (
          <p className="mt-4 text-[13px] text-muted">
            {t.rich("detail.neverRun", {
              highlight: (chunks) => <span className="text-foreground">{chunks}</span>,
            })}
          </p>
        ) : (
          <>
            <p className="mt-4 whitespace-pre-wrap text-[14px] leading-relaxed text-foreground">
              {latest.error || latest.finalOutput || t("detail.noOutput")}
            </p>
            {latest.gradingMode !== "MODEL_GRADED" && (
              <p className="mt-4 text-[12px] text-warning">
                {t("detail.setupNote")}
              </p>
            )}
            <p className="mt-4 text-[12px] text-secondary">
              {latest.modelId ? t("detail.answeredBy", { model: latest.modelId }) : t("detail.modelNotRecorded")}
              {typeof latest.inputTokens === "number" ? ` ${t("detail.tokensInOut", { input: latest.inputTokens, output: latest.outputTokens ?? 0 })}` : ""}
              {detail.check.sampleCount > 1 ? ` ${t("detail.askedUpTo", { count: detail.check.sampleCount })}` : ""}
              {formatRunCost(latest.costUsd) ? ` ${t("detail.cost", { cost: formatRunCost(latest.costUsd) ?? "" })}` : ""}
            </p>
          </>
        )}
      </section>

      {latest && wentWrong && (
        <section>
          <SectionBar number={3} title={t("detail.whatWentWrong")} />
          <div className="mt-4 flex flex-col gap-2">
            {latest.failures.map((failure) => (
              <div key={failure} className="flex items-start gap-3">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <p className="text-[13px] leading-relaxed text-foreground">{failure}</p>
              </div>
            ))}
            {latest.missingToolMappings.map((tool) => (
              <div key={tool} className="flex items-start gap-3">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                <p className="text-[13px] leading-relaxed text-foreground">
                  {t.rich("detail.missingTool", {
                    tool: tool,
                    highlight: (chunks) => <span className="font-semibold">{chunks}</span>,
                  })}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* History, so a regression reads as a change rather than as one red row. */}
      {earlierRuns(wentWrong ? 4 : 3)}
    </div>
  );
}
