"use client";

import { useAdminAction } from "@/src/hooks/useAdminAction";
import { lazy, Suspense, useState } from "react";
import { 
  TerminalSquare, 
  Save, 
  RefreshCcw
} from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { TextAreaField } from "@/src/ui/components/screens/Field";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { useTranslations } from "next-intl";

const DeferredSaveFeedback = lazy(async () => {
  const { SaveFeedback: Component } = await import("@/src/ui/components/screens/SaveControls");
  return { default: Component };
});

export default function CompanySystemPromptPage() {
  const t = useTranslations("admin.companyDetails.prompt");
  const params = useParams();
  const companyId = params.id as Id<"companies">;
  
  const company = useQuery(api.companies.getCompanyById, { id: companyId });
  const updatePrompt = useMutation(api.companies.updateCompanyPrompt);
  
  const [promptValue, setPromptValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const action = useAdminAction({ scope: "admin-company-prompt" });
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const currentPrompt = company?.systemPrompt ?? "";
  const isLoaded = company !== undefined;

  const [seenCompanyId, setSeenCompanyId] = useState<Id<"companies"> | null>(null);
  if (company && company._id !== seenCompanyId) {
    setSeenCompanyId(company._id);
    setPromptValue(company.systemPrompt ?? "");
  }

  const hasUnsavedChanges = isLoaded && promptValue !== currentPrompt;

  const handleSave = async () => {
    if (!hasUnsavedChanges || isSaving) return;
    
    setIsSaving(true);
    setSaveStatus("idle");
    
    const outcome = await action.run(async () => {
      await updatePrompt({ id: companyId, systemPrompt: promptValue });
    }, { key: "save", suppressErrorToast: true, fallbackMessage: t("saveFailedFallback") });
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
      setSaveStatus("idle");
    }
  };

  return (
    <div className="flex flex-col gap-9 pb-12 w-full h-full">
      <PageHeader
        icon={<TerminalSquare className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle", { name: company?.name || t("thisWorkspace") })}
        action={
          <div className="flex items-center gap-3">
            {hasUnsavedChanges && (
              <WriteButton
                type="button"
                onClick={handleRevert}
                disabled={isSaving}
                className={buttonClasses("outline")}
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                <span>{t("revert")}</span>
              </WriteButton>
            )}

            <WriteButton
              type="button"
              onClick={handleSave}
              disabled={!hasUnsavedChanges || isSaving}
              className={buttonClasses("brand", "disabled:cursor-not-allowed")}
            >
              {isSaving ? (
                <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{t("savePrompt")}</span>
            </WriteButton>
          </div>
        }
      />

      {saveStatus !== "idle" ? (
        <Suspense fallback={null}>
          <DeferredSaveFeedback
            status={saveStatus}
            successTitle={t("savedTitle")}
            successMessage={t("savedMessage")}
            errorTitle={t("saveFailedTitle")}
            errorMessage={errorMessage}
          />
        </Suspense>
      ) : null}

      <section className="flex flex-col gap-[22px] flex-1 min-h-[40vh] h-full relative">
        <SectionBar
          number={1}
          title={t("sectionTitle")}
          action={
            <StatusLabel tone={hasUnsavedChanges ? "warning" : "neutral"}>
              {hasUnsavedChanges ? t("unsaved") : t("synced")}
            </StatusLabel>
          }
        />

        <div className="flex flex-col flex-1 relative">
          {!isLoaded ? (
            <div className="absolute inset-0 flex items-center justify-center bg-background z-20">
               <div className="flex flex-col items-center gap-3 text-muted">
                 <RefreshCcw className="w-5 h-5 animate-spin opacity-50" />
                 <span className="text-[12px]">{t("connecting")}</span>
               </div>
            </div>
          ) : null}

          <TextAreaField
            label={t("instructionsLabel")}
            wrapperClassName="flex-1"
            value={promptValue}
            onChange={(e) => setPromptValue(e.target.value)}
            disabled={!isLoaded || isSaving}
            className="min-h-[40vh] p-5 custom-scrollbar"
            placeholder={t("placeholder")}
            spellCheck={false}
          />
        </div>

        <AiRuleSafetyWarningPanel trigger="" instruction={promptValue} subject="prompt" />
      </section>
    </div>
  );
}
