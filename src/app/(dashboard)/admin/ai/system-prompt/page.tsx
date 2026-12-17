"use client";

import { useAdminAction } from "@/src/hooks/useAdminAction";
import { lazy, Suspense, useState } from "react";
import { useTranslations } from "next-intl";
import {
  TerminalSquare,
  Save,
  RefreshCcw
} from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { TextAreaField } from "@/src/ui/components/screens/Field";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";

const DeferredSaveFeedback = lazy(async () => {
  const { SaveFeedback: Component } = await import("@/src/ui/components/screens/SaveControls");
  return { default: Component };
});

export default function SystemPromptPage() {
  const t = useTranslations("ai.systemPrompt");
  const currentPrompt = useQuery(api.system.getSystemPrompt);
  const updatePrompt = useMutation(api.system.updateSystemPrompt);

  const [promptValue, setPromptValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const action = useAdminAction({ scope: "admin-system-prompt" });
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [hasLoadedPrompt, setHasLoadedPrompt] = useState(false);
  if (currentPrompt !== undefined && !hasLoadedPrompt) {
    setHasLoadedPrompt(true);
    setPromptValue(currentPrompt || "");
  }

  const hasUnsavedChanges = currentPrompt !== undefined && promptValue !== currentPrompt;

  const handleSave = async () => {
    if (!hasUnsavedChanges || isSaving) return;

    setIsSaving(true);
    setSaveStatus("idle");

    const outcome = await action.run(async () => {
      await updatePrompt({ prompt: promptValue });
    }, { key: "save", suppressErrorToast: true, fallbackMessage: t("error.defaultMsg") });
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
    if (currentPrompt !== undefined) {
      setPromptValue(currentPrompt || "");
      setSaveStatus("idle");
    }
  };

  return (
    <div className="flex flex-col gap-6 pb-12 w-full h-full">
      {/* Admin Headers */}
      <PageHeader
        icon={<TerminalSquare className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        action={
          <div className="flex items-center gap-3">
            {hasUnsavedChanges && (
              <WriteButton
                onClick={handleRevert}
                disabled={isSaving}
                className={buttonClasses("outline")}
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                <span>{t("revert")}</span>
              </WriteButton>
            )}

            <WriteButton
              onClick={handleSave}
              disabled={!hasUnsavedChanges || isSaving}
              className={buttonClasses("brand")}
            >
              {isSaving ? (
                <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{t("commit")}</span>
            </WriteButton>
          </div>
        }
      />
      {saveStatus !== "idle" ? (
        <Suspense fallback={null}>
          <DeferredSaveFeedback
            status={saveStatus}
            successTitle={t("success.title")}
            successMessage={t("success.message")}
            errorTitle={t("error.title")}
            errorMessage={errorMessage}
          />
        </Suspense>
      ) : null}

      <section className="flex flex-col gap-6 flex-1 min-h-[75vh] h-full relative">
        <div className="flex items-center justify-between">
          <SectionBar
            number={1}
            title={t("section.title")}
            className="flex-1"
            action={
              <StatusLabel tone={hasUnsavedChanges ? "warning" : "neutral"}>
                {hasUnsavedChanges ? t("section.unsaved") : t("section.synced")}
              </StatusLabel>
            }
          />
        </div>

        {/* The kit's text area, stretched to the room the page leaves; a quiet line over it while the prompt loads. */}
        <div className="relative flex flex-1 flex-col">
          <TextAreaField
            label={t("section.label")}
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            disabled={currentPrompt === undefined || isSaving}
            wrapperClassName="flex-1"
            className="h-full p-5 custom-scrollbar"
            placeholder={t("section.placeholder")}
            spellCheck={false}
          />
          {currentPrompt === undefined ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center">
              <div className="flex flex-col items-center gap-3 text-muted">
                <RefreshCcw className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span className="text-[13px] text-secondary">{t("section.connecting")}</span>
              </div>
            </div>
          ) : null}
        </div>

        <AiRuleSafetyWarningPanel trigger="" instruction={promptValue} subject="prompt" />
      </section>
    </div>
  );
}
