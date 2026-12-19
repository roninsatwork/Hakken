"use client";

import type { FormEvent } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";

/**
 * A file input stays the browser's own, as no kit part picks a file; only its button is drawn square in a thin line
 * with no fill, as the other controls are (admin-new-look-plan-2026-12-17.md, step 3).
 */
const FILE_INPUT_CLASS =
  "text-[13px] text-secondary file:mr-3 file:border file:border-line-control file:bg-transparent file:px-3 file:py-2 file:text-[12px] file:text-foreground hover:file:bg-foreground/[0.04]";

type DeleteTarget = { id: Id<"agentSkills">; name: string };

type SkillCatalogDialogsProps = {
  editTarget: Doc<"agentSkills"> | null;
  editName: string;
  editDescription: string;
  onEditNameChange: (value: string) => void;
  onEditDescriptionChange: (value: string) => void;
  onEditFileChange: (file: File | null) => void;
  onCloseEdit: () => void;
  onSaveEdit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  /** Delete, from the skill's own pop-up: the list's rows open it and carry no buttons (docs/design-system/components/RowActions). */
  onAskDelete: () => void;
  isEditBusy: boolean;
  deleteTarget: DeleteTarget | null;
  onCloseDelete: () => void;
  onConfirmDelete: () => void | Promise<void>;
  isDeleteBusy: boolean;
  isMarkdownOpen: boolean;
  newName: string;
  newDescription: string;
  onNewNameChange: (value: string) => void;
  onNewDescriptionChange: (value: string) => void;
  onNewFileChange: (file: File | null) => void;
  onCloseMarkdown: () => void;
  onAddSkill: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  isAddBusy: boolean;
  error: string | null;
};

export function SkillCatalogDialogs({
  editTarget,
  editName,
  editDescription,
  onEditNameChange,
  onEditDescriptionChange,
  onEditFileChange,
  onCloseEdit,
  onSaveEdit,
  onAskDelete,
  isEditBusy,
  deleteTarget,
  onCloseDelete,
  onConfirmDelete,
  isDeleteBusy,
  isMarkdownOpen,
  newName,
  newDescription,
  onNewNameChange,
  onNewDescriptionChange,
  onNewFileChange,
  onCloseMarkdown,
  onAddSkill,
  isAddBusy,
  error,
}: SkillCatalogDialogsProps) {
  const t = useTranslations("admin.agents.skillCenter");

  return (
    <>
      {editTarget && (
        <HakkenModal isOpen onClose={onCloseEdit} title={t("editTitle")} size="lg">
          <form onSubmit={onSaveEdit} className="flex flex-col gap-4 px-1 pb-2">
            {error && <Notice tone="problem">{error}</Notice>}
            <Field
              label={t("nameLabel")}
              value={editName}
              onChange={(event) => onEditNameChange(event.target.value)}
            />
            <TextAreaField
              label={t("descriptionLabel")}
              value={editDescription}
              onChange={(event) => onEditDescriptionChange(event.target.value)}
              rows={3}
              placeholder={t("descriptionPlaceholder")}
            />
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="skill-edit-file">{t("replaceFile")}</FieldLabel>
              <input
                id="skill-edit-file"
                type="file"
                accept=".md,.markdown,text/markdown"
                onChange={(event) => onEditFileChange(event.target.files?.[0] ?? null)}
                className={FILE_INPUT_CLASS}
              />
              <FieldHint>
                {editTarget.sourceFilename
                  ? t("currently", { filename: editTarget.sourceFilename })
                  : t("noFile")}
              </FieldHint>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <WriteButton type="button" onClick={onAskDelete} className={buttonClasses("destructive", "mr-auto")}>
                <Trash2 className="w-4 h-4" />
                {t("deleteConfirm")}
              </WriteButton>
              <Button variant="outline" onClick={onCloseEdit}>
                {t("cancel")}
              </Button>
              <WriteButton type="submit" disabled={isEditBusy} className={buttonClasses("brand")}>
                {isEditBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("save")}
              </WriteButton>
            </div>
          </form>
        </HakkenModal>
      )}

      {deleteTarget && (
        <HakkenModal isOpen onClose={onCloseDelete} title={t("deleteTitle")} size="sm">
          <div className="flex flex-col gap-5 px-1 pb-2">
            <p className="text-[13px] leading-relaxed text-secondary">
              {t.rich("deleteBody", {
                name: deleteTarget.name,
                highlight: (chunks) => <span className="text-foreground font-semibold">{chunks}</span>,
              })}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onCloseDelete}>
                {t("cancel")}
              </Button>
              <WriteButton
                type="button"
                onClick={onConfirmDelete}
                disabled={isDeleteBusy}
                className={buttonClasses("destructive")}
              >
                {isDeleteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {t("deleteConfirm")}
              </WriteButton>
            </div>
          </div>
        </HakkenModal>
      )}

      {isMarkdownOpen && (
        <HakkenModal isOpen onClose={onCloseMarkdown} title={t("addTitle")} size="lg">
          <form onSubmit={onAddSkill} className="flex flex-col gap-4 px-1 pb-2">
            {error && <Notice tone="problem">{error}</Notice>}
            <Field
              label={t("nameLabel")}
              value={newName}
              onChange={(event) => onNewNameChange(event.target.value)}
              placeholder={t("newNamePlaceholder")}
            />
            <TextAreaField
              label={t("descriptionLabel")}
              value={newDescription}
              onChange={(event) => onNewDescriptionChange(event.target.value)}
              rows={3}
              placeholder={t("descriptionPlaceholder")}
            />
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="skill-new-file">{t("fileLabel")}</FieldLabel>
              <input
                id="skill-new-file"
                type="file"
                accept=".md,.markdown,text/markdown"
                onChange={(event) => onNewFileChange(event.target.files?.[0] ?? null)}
                className={FILE_INPUT_CLASS}
              />
              <FieldHint>{t("fileHint")}</FieldHint>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={onCloseMarkdown}>
                {t("cancel")}
              </Button>
              <WriteButton type="submit" disabled={isAddBusy} className={buttonClasses("brand")}>
                {isAddBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("addSkill")}
              </WriteButton>
            </div>
          </form>
        </HakkenModal>
      )}
    </>
  );
}
