"use client";

import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { lazy, Suspense, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { SquareTerminal, RefreshCcw, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { TextAreaField } from "@/src/ui/components/screens/Field";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { SMALL_LABEL } from "@/src/app/(dashboard)/admin/agents/_lib/agentLook";

const DeferredSaveFeedback = lazy(async () => {
  const { SaveFeedback: Component } = await import("@/src/ui/components/screens/SaveControls");
  return { default: Component };
});

export default function AgentSystemPromptPage() {
  const t = useTranslations("admin.agents.details.systemPrompt");
  const params = useParams();
  const agentId = params.id as Id<"agents">;

  const agent = useQuery(api.agents.get, { id: agentId });
  // An Insights agent's fixed rules, shown read-only beneath its brief so nothing it is told is out of sight (12 Oct 2026).
  const fixedRules = useQuery(api.insightsTeam.insightFixedRules, { agentId });
  const updateAgent = useMutation(api.agents.updateAgent);

  const [promptValue, setPromptValue] = useState("");
  const [jobValue, setJobValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const action = useAdminAction({ scope: "admin-agent-prompt" });
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const currentPrompt = agent?.systemPrompt ?? "";
  const currentJob = agent?.standingObjective ?? "";
  const isLoaded = agent !== undefined;

  const [seenAgentId, setSeenAgentId] = useState<Id<"agents"> | null>(null);
  if (agent && agent._id !== seenAgentId) {
    setSeenAgentId(agent._id);
    setPromptValue(agent.systemPrompt ?? "");
    setJobValue(agent.standingObjective ?? "");
  }

  const hasUnsavedChanges = isLoaded && (promptValue !== currentPrompt || jobValue !== currentJob);

  const handleSave = async () => {
    if (!hasUnsavedChanges || isSaving) return;

    setIsSaving(true);
    setSaveStatus("idle");

    const outcome = await action.run(async () => {
      await updateAgent({ id: agentId, systemPrompt: promptValue, standingObjective: jobValue });
    }, { key: "save", suppressErrorToast: true, fallbackMessage: t("errors.saveFailed") });
    if (outcome.ok) {
      setSaveStatus("success");
      setTimeout(() => setSaveStatus("idle"), 3500);
    } else {
      setSaveStatus("error");
      if (outcome.message) setErrorMessage(outcome.message);
    }
    setIsSaving(false);
  };

  const handleRevert = () => {
    if (isLoaded) {
      setPromptValue(currentPrompt);
      setJobValue(currentJob);
      setSaveStatus("idle");
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12 w-full h-full">
      {/* Admin Headers */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <PageHeader icon={<SquareTerminal className="w-6 h-6 text-brand" />} title={t("title")} description={t("subtitle", { name: agent?.name || "this agent" })} />

        {/* Dynamic Action Area */}
        <div className="flex items-center gap-3">
          {hasUnsavedChanges && (
            <WriteButton
              onClick={handleRevert}
              disabled={isSaving}
              className={buttonClasses("outline")}
            >
              <RefreshCcw className="w-3.5 h-3.5" />
              <span>{t("revertButton")}</span>
            </WriteButton>
          )}

          <WriteButton
            onClick={handleSave}
            disabled={!hasUnsavedChanges || isSaving}
            className={buttonClasses("brand", hasUnsavedChanges ? "" : "cursor-not-allowed")}
          >
            {isSaving ? (
              <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{t("saveButton")}</span>
          </WriteButton>
        </div>
      </header>

      {saveStatus !== "idle" ? (
        <Suspense fallback={null}>
          <DeferredSaveFeedback
            status={saveStatus}
            successTitle={t("feedback.success.title")}
            successMessage={t("feedback.success.subtitle")}
            errorTitle={t("feedback.error.title")}
            errorMessage={errorMessage}
          />
        </Suspense>
      ) : null}

      {/* The job comes first because it is the thing that decides whether the
          agent can be run at all. Behaviour is refinement on top of it. */}
      <section className="flex flex-col gap-4">
        <SectionBar number={1} title={t("sections.job.title")} />

        <TextAreaField
          label={t("sections.job.label")}
          value={jobValue}
          onChange={(e) => setJobValue(e.target.value)}
          disabled={!isLoaded || isSaving}
          rows={4}
          className="custom-scrollbar"
          placeholder={t("sections.job.placeholder")}
          spellCheck={false}
        />
      </section>

      <section className="flex flex-col gap-6 flex-1 min-h-[50vh] h-full relative">
        <SectionBar
          number={2}
          title={t("sections.editor.title")}
          action={(
            <StatusLabel tone={hasUnsavedChanges ? "warning" : "neutral"} size="md">
              {hasUnsavedChanges ? t("sections.editor.statusUnsaved") : t("sections.editor.statusSynced")}
            </StatusLabel>
          )}
        />

        <div className="flex flex-col flex-1 relative">
          {!isLoaded ? (
            <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <div className="flex flex-col items-center gap-3 text-muted">
                <RefreshCcw className="w-5 h-5 animate-spin opacity-50" />
                <span className="text-[12px]">{t("sections.editor.loading")}</span>
              </div>
            </div>
          ) : null}

          {/* The technical name, on the field it belongs to. Somebody who knows
              what a system prompt is should not have to guess which box it is. */}
          <TextAreaField
            label={t("sections.editor.label")}
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            disabled={!isLoaded || isSaving}
            wrapperClassName="flex-1"
            className="min-h-[50vh] custom-scrollbar"
            placeholder={t("sections.editor.placeholder")}
            spellCheck={false}
          />
        </div>

        <AiRuleSafetyWarningPanel trigger="" instruction={promptValue} subject="prompt" />
      </section>

      {fixedRules && fixedRules.length > 0 ? (
        <section className="flex flex-col gap-4">
          <SectionBar number={3} title={t("sections.fixed.title")} />
          <p className="max-w-2xl text-[13px] leading-relaxed text-secondary">{t("sections.fixed.note")}</p>
          {fixedRules.map((rule) => (
            <div key={rule.part} className="flex flex-col gap-2">
              <span className={SMALL_LABEL}>{t(`sections.fixed.parts.${rule.part}`)}</span>
              <div className="w-full whitespace-pre-wrap px-3 py-2.5 border border-line text-secondary text-[13px] leading-relaxed">{rule.text}</div>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
