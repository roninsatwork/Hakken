"use client";

import { useId, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { ModalFormError } from "@/src/ui/components/screens/ModalForm";

type EvalForm = {
  objective: string;
  rubric: string;
  tools: string;
  mustPass: boolean;
  sampleCount: number;
};

export function AgentEvalDialogs({
  form,
  setForm,
  mustPassControl,
  isFormOpen,
  isEditing,
  formError,
  formBusy,
  archiveOpen,
  archiveBusy,
  onCloseForm,
  onSave,
  onCloseArchive,
  onArchive,
}: {
  form: EvalForm;
  setForm: Dispatch<SetStateAction<EvalForm>>;
  mustPassControl: ReactNode;
  isFormOpen: boolean;
  isEditing: boolean;
  formError?: string | null;
  formBusy: boolean;
  archiveOpen: boolean;
  archiveBusy: boolean;
  onCloseForm: () => void;
  onSave: () => void;
  onCloseArchive: () => void;
  onArchive: () => void;
}) {
  const t = useTranslations("admin.agents.details.evals");
  const sampleId = useId();

  return (
    <>
      <HakkenModal
        isOpen={isFormOpen}
        onClose={onCloseForm}
        title={isEditing ? t("form.editTitle") : t("form.newTitle")}
        size="lg"
      >
        <div className="flex flex-col gap-5 pt-2">
          <ModalFormError>{formError}</ModalFormError>

          <TextAreaField
            label={t("form.objectiveLabel")}
            className="min-h-[110px] resize-y"
            value={form.objective}
            onChange={(event) => setForm((current) => ({ ...current, objective: event.target.value }))}
            placeholder={t("form.objectivePlaceholder")}
          />

          <TextAreaField
            label={t("form.rubricLabel")}
            hint={t("form.rubricHint")}
            className="min-h-[130px] resize-y"
            value={form.rubric}
            onChange={(event) => setForm((current) => ({ ...current, rubric: event.target.value }))}
            placeholder={t("form.rubricPlaceholder")}
          />

          {mustPassControl}

          <details className="border border-line px-3 py-2.5">
            <summary className="cursor-pointer text-[13px] font-semibold text-foreground">{t("form.advanced")}</summary>
            <div className="mt-4 flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor={sampleId}>{t("form.sampleLabel")}</FieldLabel>
                <Select
                  id={sampleId}
                  value={String(form.sampleCount)}
                  onChange={(next) => setForm((current) => ({ ...current, sampleCount: Number(next) }))}
                  className="w-full"
                >
                  <option value="1">{t("form.once")}</option>
                  <option value="3">{t("form.three")}</option>
                  <option value="5">{t("form.five")}</option>
                </Select>
                <FieldHint>{t("form.sampleHint")}</FieldHint>
              </div>
              <Field
                label={t("form.toolsLabel")}
                hint={t("form.toolsHint")}
                value={form.tools}
                onChange={(event) => setForm((current) => ({ ...current, tools: event.target.value }))}
                placeholder={t("form.toolsPlaceholder")}
              />
            </div>
          </details>

          <div className="flex justify-end gap-3 border-t border-line pt-5">
            <Button variant="ghost" onClick={onCloseForm} disabled={formBusy}>
              {t("form.cancel")}
            </Button>
            <WriteButton type="button" onClick={onSave} disabled={formBusy} className={buttonClasses("brand")}>
              {formBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? t("form.saveCheck") : t("form.createCheck")}
            </WriteButton>
          </div>
        </div>
      </HakkenModal>

      <HakkenModal isOpen={archiveOpen} onClose={onCloseArchive} title={t("removeModal.title")} size="sm">
        <div className="flex flex-col gap-6">
          <p className="text-[13px] leading-relaxed text-secondary">{t("removeModal.body")}</p>
          <div className="flex justify-end gap-3 border-t border-line pt-5">
            <Button variant="ghost" onClick={onCloseArchive} disabled={archiveBusy}>
              {t("removeModal.cancel")}
            </Button>
            <WriteButton type="button" onClick={onArchive} disabled={archiveBusy} className={buttonClasses("destructive")}>
              {archiveBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {t("removeModal.confirm")}
            </WriteButton>
          </div>
        </div>
      </HakkenModal>
    </>
  );
}
