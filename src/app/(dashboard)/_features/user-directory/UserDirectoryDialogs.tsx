"use client";

import { SaveError } from "@/src/ui/components/screens/SaveControls";
import type { ClientInvite } from "@/convex/invites";
import type { FormEvent } from "react";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { ModalField } from "@/src/ui/components/screens/ModalForm";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import type {
  DirectoryUser,
  Translator,
  UserDirectoryFormData,
  UserDirectoryRoleFields,
} from "./UserDirectoryScreen";

export default function UserDirectoryDialogs({
  t,
  tCommon,
  platformName,
  isAddModalOpen,
  editingUser,
  deletingUser,
  deletingInvite,
  formData,
  isSubmitting,
  submitError,
  roleFields,
  onSubmit,
  onUpdateForm,
  onCloseAdd,
  onCloseDelete,
  onCloseRevoke,
  onConfirmDelete,
  onConfirmRevoke,
}: {
  t: Translator;
  tCommon: Translator;
  platformName: string;
  isAddModalOpen: boolean;
  editingUser: DirectoryUser | null;
  deletingUser: DirectoryUser | null;
  deletingInvite: ClientInvite | null;
  formData: UserDirectoryFormData;
  isSubmitting: boolean;
  submitError: string;
  roleFields: UserDirectoryRoleFields;
  onSubmit: (event: FormEvent) => void;
  onUpdateForm: (patch: Partial<UserDirectoryFormData>) => void;
  onCloseAdd: () => void;
  onCloseDelete: () => void;
  onCloseRevoke: () => void;
  onConfirmDelete: () => Promise<void>;
  onConfirmRevoke: () => Promise<void>;
}) {
  return (
    <>
      <HakkenModal
        isOpen={isAddModalOpen}
        onClose={onCloseAdd}
        title={editingUser ? t("modal.editTitle") : t("modal.inviteTitle")}
      >
        <p className="text-secondary mb-6 text-[15px]">
          {editingUser ? t("modal.editDesc") : t("modal.inviteDesc", { platformName })}
        </p>
        {submitError ? <div className="mb-4"><SaveError>{submitError}</SaveError></div> : null}
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          <ModalField
            label={t("modal.fullName")}
            type="text"
            required
            value={formData.name}
            onChange={(event) => onUpdateForm({ name: event.target.value })}
            placeholder={t("modal.namePlaceholder")}
          />

          <ModalField
            label={t("modal.email")}
            type="email"
            required
            value={formData.email}
            onChange={(event) => onUpdateForm({ email: event.target.value })}
            placeholder={t("modal.emailPlaceholder")}
          />

          {roleFields({ data: formData, update: onUpdateForm })}

          <ModalField
            label={t("modal.avatar")}
            type="url"
            value={formData.image}
            onChange={(event) => onUpdateForm({ image: event.target.value })}
            placeholder={t("modal.avatarPlaceholder")}
          >
            <p className="text-[11px] text-muted">{t("modal.avatarHint")}</p>
          </ModalField>

          <div className="flex justify-end gap-4 mt-6 pt-6 border-t border-border-dim">
            <Button
              variant="ghost"
              onClick={onCloseAdd}
              disabled={isSubmitting}
            >
              {t("buttons.cancel")}
            </Button>
            <WriteButton
              type="submit"
              disabled={isSubmitting}
              className={buttonClasses("primary")}
            >
              {isSubmitting
                ? tCommon("saving")
                : editingUser
                  ? t("buttons.updateUser")
                  : t("buttons.sendInvite")}
            </WriteButton>
          </div>
        </form>
      </HakkenModal>

      <ConfirmationModal
        isOpen={!!deletingUser}
        onClose={onCloseDelete}
        title={t("modal.deleteTitle")}
        cancelLabel={t("buttons.cancel")}
        confirmLabel={isSubmitting ? tCommon("deleting") : t("buttons.delete")}
        isSubmitting={isSubmitting}
        onConfirm={onConfirmDelete}
        error={submitError}
      >
        <p>{t("modal.deleteConfirm", { name: deletingUser?.name ?? "" })}</p>
      </ConfirmationModal>

      <ConfirmationModal
        isOpen={!!deletingInvite}
        onClose={onCloseRevoke}
        title={t("modal.revokeTitle")}
        cancelLabel={t("buttons.cancel")}
        confirmLabel={isSubmitting ? tCommon("deleting") : t("buttons.revoke")}
        isSubmitting={isSubmitting}
        onConfirm={onConfirmRevoke}
        error={submitError}
      >
        <p>{t("modal.revokeConfirm", { email: deletingInvite?.email ?? "" })}</p>
      </ConfirmationModal>
    </>
  );
}
