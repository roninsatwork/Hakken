"use client";

import { lazy, Suspense } from "react";
import { useMutation, useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FlaskConical, Loader2, Play } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDateTime } from "@/src/lib/dates";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Button } from "@/src/ui/components/screens/Button";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import type { AgentCheckDetail } from "./AgentCheckDetailContent";

const AgentCheckDetailContent = lazy(() => import("./AgentCheckDetailContent"));

type CheckRun = {
  status: string;
  gradingMode: string;
};

function describeStatus(entry: CheckRun | undefined, t: (key: string) => string): { label: string; tone: StatusTone } {
  if (!entry) return { label: t("status.notRunYet"), tone: "neutral" };
  if (entry.gradingMode !== "MODEL_GRADED") return { label: t("status.setupOnly"), tone: "warning" };
  if (entry.status === "SUCCESS") return { label: t("status.passing"), tone: "success" };
  if (entry.status === "FAILED") return { label: t("status.failing"), tone: "danger" };
  return { label: t("status.running"), tone: "info" };
}

function DetailLoadingState() {
  return (
    <div className="flex min-h-[420px] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-brand" />
    </div>
  );
}

function EarlierRuns({ history, number }: { history: AgentCheckDetail["history"]; number: number }) {
  const t = useTranslations("admin.agents.details.evals");

  return (
    <section>
      <SectionBar number={number} title={t("detail.earlierRuns")} />
      <div className="mt-4 flex flex-col gap-2">
        {history.map((run) => {
          const earlier = describeStatus(run, t);
          return (
            <div key={run.runId} className="flex items-center justify-between gap-4 border-b border-line-faint pb-2 last:border-0 last:pb-0">
              <StatusLabel tone={earlier.tone}>{earlier.label}</StatusLabel>
              <span className="font-mono text-[12px] text-secondary">{formatDateTime(run.completedAt)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * The check detail page for an agent.
 *
 * The company screen got one first; this is the same idea for the other surface. What
 * an agent actually produced, and why it was marked down, was previously reachable
 * only from an undifferentiated stream of every run the agent had ever had, clamped
 * to two lines. It is the most useful thing this feature holds.
 */
export default function AgentCheckDetailPage() {
  const t = useTranslations("admin.agents.details.evals");
  const params = useParams();
  const agentId = params.id as Id<"agents">;
  const fixtureId = params.fixtureId as Id<"agentEvalFixtures">;
  const backHref = `/admin/agents/${agentId}/evals`;

  const detail = useQuery(api.agentEvalFixtures.getCheckDetail, { fixtureId });
  const runSmokeEval = useMutation(api.agentEvalFixtures.runSmokeEval);
  const runRehearsalEval = useMutation(api.agentEvalFixtures.runRehearsalEval);
  const action = useAdminAction({ scope: "admin-agent-check-detail-run" });
  const rehearseAction = useAdminAction({ scope: "admin-agent-check-detail-rehearse" });

  if (detail === undefined) {
    return <DetailLoadingState />;
  }

  const latest = detail.history[0];
  const status = describeStatus(latest, t);

  return (
    <Suspense fallback={<DetailLoadingState />}>
      <AgentCheckDetailContent
        detail={detail}
        backHref={backHref}
        status={status}
        earlierRuns={(number) => (detail.history.length > 1 ? <EarlierRuns number={number} history={detail.history.slice(1)} /> : null)}
        action={
          <div className="flex shrink-0 items-center gap-2">
            {/* A rehearsal runs the agent for real but records its writes instead
                of performing them, then grades what it did. The safe way to ask
                "would it behave?" against live data. */}
            <Button
              variant="outline"
              onClick={() => rehearseAction.run(
                () => runRehearsalEval({ agentId, fixtureId }),
                { fallbackMessage: t("detail.rehearseFailed") },
              )}
              disabled={rehearseAction.isBusy() || action.isBusy()}
            >
              {rehearseAction.isBusy() ? <Loader2 className="h-4 w-4 animate-spin" /> : <FlaskConical className="h-4 w-4" />}
              {t("detail.rehearse")}
            </Button>
            <Button
              variant="brand"
              onClick={() => action.run(
                () => runSmokeEval({ agentId, fixtureId, gradingMode: "MODEL_GRADED" }),
                { fallbackMessage: t("detail.runCheckFailed") },
              )}
              disabled={action.isBusy() || rehearseAction.isBusy()}
            >
              {action.isBusy() ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {t("detail.runThisCheck")}
            </Button>
          </div>
        }
      />
    </Suspense>
  );
}
