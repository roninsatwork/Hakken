"use client";

import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useId } from "react";
import { Loader2, MessageSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import type { AdminActionRunner } from "@/src/hooks/useAdminAction";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { TextAreaField } from "@/src/ui/components/screens/Field";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";

type AgentRunFeedback = Doc<"agentRunFeedback">;
export type FeedbackRating = AgentRunFeedback["rating"];
export type FeedbackLabel = AgentRunFeedback["labels"][number];
export type FeedbackRecord = { rating: FeedbackRating; labels: FeedbackLabel[]; comment?: string };

/** What the modal is editing: one run's rating, labels and comment. */
export type FeedbackDraft = {
  runId: Id<"agentRuns">;
  objective: string;
  rating: FeedbackRating;
  labels: FeedbackLabel[];
  comment: string;
};

const feedbackLabels: Array<{ label: FeedbackLabel; textKey: string }> = [
  { label: "GOOD_ANSWER", textKey: "labels.goodAnswer" },
  { label: "INCORRECT", textKey: "labels.incorrect" },
  { label: "MISSED_CONTEXT", textKey: "labels.missedContext" },
  { label: "WRONG_TOOL", textKey: "labels.wrongTool" },
  { label: "BAD_TOOL_ARGS", textKey: "labels.badArgs" },
  { label: "UNSAFE_SUGGESTION", textKey: "labels.unsafe" },
  { label: "TOO_EXPENSIVE", textKey: "labels.tooExpensive" },
  { label: "TOO_SLOW", textKey: "labels.tooSlow" },
  { label: "NEEDS_APPROVAL_POLICY_CHANGE", textKey: "labels.approvalPolicy" },
  { label: "SHOULD_BECOME_EVAL", textKey: "labels.makeEval" },
];

/**
 * Rating a run: positive/neutral/negative, a set of labels, and a comment.
 *
 * The draft lives on the page rather than in here because the row menu is what
 * opens it — the page seeds the draft from the run's existing feedback and this
 * modal only edits it. Saving is this modal's own job, though: nothing else on
 * the page writes feedback.
 */
export function FeedbackModal({
  draft,
  onDraftChange,
  onClose,
  action,
}: {
  draft: FeedbackDraft | null;
  onDraftChange: (draft: FeedbackDraft) => void;
  onClose: () => void;
  action: AdminActionRunner;
}) {
  const t = useTranslations("admin.agents.details.runs.feedback");
  const upsertFeedback = useMutation(api.agentRunFeedback.upsertForRun);
  const ratingId = useId();

  const handleSubmit = async () => {
    if (!draft) return;
    const outcome = await action.run(
      () => upsertFeedback({
        runId: draft.runId,
        rating: draft.rating,
        labels: draft.labels,
        comment: draft.comment,
      }),
      {
        key: draft.runId,
        successMessage: t("saveSuccess"),
        fallbackMessage: t("saveFailed"),
      },
    );
    // The draft stays open on failure so the comment is not lost.
    if (outcome.ok) onClose();
  };

  return (
    <HakkenModal
      isOpen={!!draft}
      onClose={() => !action.isBusy() && onClose()}
      title={t("title")}
      size="lg"
    >
      {draft && (
        <div className="flex flex-col gap-6">
          <div className="p-3 border border-line">
            <p className="text-[13px] text-secondary leading-relaxed line-clamp-3">{draft.objective}</p>
          </div>

          {/* One of three, so a drop-down: a row of buttons is never a choice on a form (AGENTS.md, "No view switches"). */}
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor={ratingId}>{t("ratingLabel")}</FieldLabel>
            <Select
              id={ratingId}
              value={draft.rating}
              onChange={(next) => onDraftChange({ ...draft, rating: next as FeedbackDraft["rating"] })}
              className="w-full sm:max-w-[320px]"
            >
              <option value="POSITIVE">{t("positive")}</option>
              <option value="NEUTRAL">{t("neutral")}</option>
              <option value="NEGATIVE">{t("negative")}</option>
            </Select>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{t("labelsHeading")}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {feedbackLabels.map((option) => {
                const selected = draft.labels.includes(option.label);
                return (
                  <Checkbox
                    key={option.label}
                    label={t(option.textKey)}
                    checked={selected}
                    onChange={() => {
                      const labels = selected
                        ? draft.labels.filter((label) => label !== option.label)
                        : [...draft.labels, option.label];
                      onDraftChange({ ...draft, labels });
                    }}
                  />
                );
              })}
            </div>
          </fieldset>

          <TextAreaField
            label={t("commentHeading")}
            value={draft.comment}
            onChange={(event) => onDraftChange({ ...draft, comment: event.target.value })}
            rows={4}
            placeholder={t("commentPlaceholder")}
          />

          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={action.isBusy()}>
              {t("cancel")}
            </Button>
            <WriteButton
              type="button"
              onClick={handleSubmit}
              disabled={action.isBusy()}
              className={buttonClasses("brand")}
            >
              {action.isBusy() ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquare className="w-4 h-4" />}
              {t("save")}
            </WriteButton>
          </div>
        </div>
      )}
    </HakkenModal>
  );
}
