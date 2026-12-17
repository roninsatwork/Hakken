"use client";

import { lazy, Suspense, useState } from "react";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Activity, LineChart, Save, RefreshCcw } from "lucide-react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { FieldHint } from "@/src/ui/components/screens/SettingsCard";
import { Field } from "@/src/ui/components/screens/Field";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { useTranslations } from "next-intl";

const DeferredSaveFeedback = lazy(async () => {
  const { SaveFeedback: Component } = await import("@/src/ui/components/screens/SaveControls");
  return { default: Component };
});

function formatCount(value: number) {
  return new Intl.NumberFormat("en-GB").format(value);
}

export default function AnalyticsPage() {
  const t = useTranslations("admin.settings.analytics");
  const currentId = useQuery(api.system.getAnalyticsId);
  const health = useQuery(api.systemHealth.getAnalyticsDataHealthForAdmin, { daysBack: 7 });
  const updateId = useMutation(api.system.updateAnalyticsId);
  
  const [trackingId, setTrackingId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const action = useAdminAction({ scope: "admin-analytics-settings" });
  const [saveStatus, setSaveStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  // Adopt the saved id once it loads. Typed as the string it is rather than as
  // `typeof currentId`: the sentinel being a primitive is the thing that makes
  // this safe, and spelling it out is what lets a reader — and the guard in
  // src/render-adoption-drift.test.ts — see that at a glance.
  const [seenId, setSeenId] = useState<string | null>(null);
  if (currentId !== undefined && currentId !== seenId) {
    setSeenId(currentId);
    setTrackingId(currentId || "");
  }

  const hasUnsavedChanges = currentId !== undefined && trackingId !== currentId;
  const healthIssueCount = health
    ? health.snapshotCoverage.missingGlobalDates.length +
      health.snapshotCoverage.duplicateSnapshotGroups.length +
      health.messageDimensions.missingDimensions +
      health.messageDimensions.mismatched +
      health.messageDimensions.missingThreads
    : 0;
  const isHealthLoading = health === undefined;
  const isHealthy = !isHealthLoading && healthIssueCount === 0;

  const handleSave = async () => {
    if (!hasUnsavedChanges || isSaving) return;
    
    setIsSaving(true);
    setSaveStatus("idle");
    
    const outcome = await action.run(async () => {
      await updateId({ trackingId: trackingId.trim() });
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
    if (currentId !== undefined) {
      setTrackingId(currentId || "");
      setSaveStatus("idle");
    }
  };

  return (
    <div className="flex flex-col gap-9 pb-12 w-full h-full">
      <PageHeader
        divider
        icon={<LineChart className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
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
              <span>{t("commit")}</span>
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

      <section className="flex flex-col gap-[22px] relative">
        <SectionBar
          number={1}
          icon={<Activity />}
          title={t("healthTitle")}
          description={t("healthSub")}
          action={
            isHealthLoading ? (
              <StatusLabel tone="info" icon="working">
                {t("checking")}
              </StatusLabel>
            ) : (
              <StatusLabel tone={isHealthy ? "success" : "warning"}>
                {isHealthy ? t("healthy") : t("signals", { count: healthIssueCount })}
              </StatusLabel>
            )
          }
        />

        <FigureRow>
          <Figure
            label={t("snapshots")}
            value={health ? formatCount(health.snapshotCoverage.totalSnapshots) : "--"}
            detail={
              <span className="text-secondary">
                {health
                  ? t("snapshotsSummary", { missing: formatCount(health.snapshotCoverage.missingGlobalDates.length), duplicates: formatCount(health.snapshotCoverage.duplicateSnapshotGroups.length) })
                  : t("snapshotsLoading")}
              </span>
            }
          />
          <Figure
            label={t("dimensions")}
            value={health ? formatCount(health.messageDimensions.scanned) : "--"}
            detail={
              <span className="text-secondary">
                {health
                  ? t("dimensionsSummary", { missing: formatCount(health.messageDimensions.missingDimensions), mismatched: formatCount(health.messageDimensions.mismatched), missingThreads: formatCount(health.messageDimensions.missingThreads) })
                  : t("dimensionsLoading")}
              </span>
            }
          />
          <Figure
            label={t("liveToday")}
            value={health ? formatCount(health.liveToday.assistantMessages) : "--"}
            detail={
              <span className="text-secondary">
                {health
                  ? t("liveTodaySummary", { count: formatCount(health.liveToday.agentTransactions), date: health.liveToday.date })
                  : t("liveTodayLoading")}
              </span>
            }
          />
          <Figure
            label={t("window")}
            value={health ? `${health.daysBack}d` : "--"}
            detail={
              <span className="text-secondary">
                {health
                  ? t("windowSummary", { from: health.checkedDates[0], to: health.checkedDates[health.checkedDates.length - 1] })
                  : t("windowLoading")}
              </span>
            }
          />
        </FigureRow>

        {health && !isHealthy ? (
          <Notice tone="warning">
            <span className="flex flex-col gap-3">
              <span className="font-medium">{t("attentionNeeded")}</span>
              <span className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[12px] text-secondary leading-relaxed">
                <span>
                  {t("missingDates", { dates: health.snapshotCoverage.missingGlobalDates.length > 0
                    ? health.snapshotCoverage.missingGlobalDates.join(", ")
                    : t("none") })}
                </span>
                <span>
                  {t("duplicateGroups", { groups: health.snapshotCoverage.duplicateSnapshotGroups.length > 0
                    ? health.snapshotCoverage.duplicateSnapshotGroups.map((group) => `${group.date} ${group.type}:${group.scopeId}`).join(", ")
                    : t("none") })}
                </span>
                <span>
                  {t("dimensionExamples", { examples: health.messageDimensions.examples.length > 0
                    ? health.messageDimensions.examples.join(", ")
                    : t("none") })}
                </span>
                <span>
                  {t("nextAction")}
                </span>
              </span>
            </span>
          </Notice>
        ) : null}
      </section>

      <section className="flex flex-col gap-[22px] relative">
        <SectionBar
          number={2}
          title={t("containerTitle")}
          action={
            <StatusLabel tone={hasUnsavedChanges ? "warning" : "neutral"}>
              {hasUnsavedChanges ? t("unsaved") : t("synced")}
            </StatusLabel>
          }
        />

        <div className="flex flex-col gap-2 relative group max-w-xl">
          {/* The border used to live on this wrapper, with a borderless box
              inside it. The shared field brings its own, so the wrapper is only
              a place for the connecting overlay to sit now. */}
          <div className="relative w-full">
            {currentId === undefined ? (
              <div className="absolute inset-0 flex items-center justify-center bg-background z-20">
                 <div className="flex flex-col items-center gap-3 text-muted">
                   <RefreshCcw className="w-5 h-5 animate-spin opacity-50" />
                   <span className="text-[12px]">{t("connecting")}</span>
                 </div>
              </div>
            ) : null}

            <Field
              label={t("trackingIdLabel")}
              labelHidden
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              disabled={currentId === undefined || isSaving}
              className="font-mono"
              placeholder={t("trackingIdPlaceholder")}
              spellCheck={false}
            />
          </div>
          <FieldHint>{t("trackingIdHelp")}</FieldHint>
        </div>
      </section>
    </div>
  );
}
