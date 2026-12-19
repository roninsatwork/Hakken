"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/src/ui/components/screens/Button";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";

type ScheduleDialogsProps = {
  /** The yes or no before Delete, on a schedule's own page. The list has no Delete (docs/design-system/components/RowActions). */
  deletingSchedule?: { name?: string } | null;
  isSubmitting?: boolean;
  onCloseDelete?: () => void;
  onConfirmDelete?: () => void | Promise<void>;
  messageModal: { title: string; body: string } | null;
  onCloseMessage: () => void;
};

export function ScheduleDialogs({
  deletingSchedule = null,
  isSubmitting = false,
  onCloseDelete,
  onConfirmDelete,
  messageModal,
  onCloseMessage,
}: ScheduleDialogsProps) {
  const t = useTranslations("admin.workflows.schedules");

  return (
    <>
      {onCloseDelete && onConfirmDelete ? (
      <ConfirmationModal
        isOpen={!!deletingSchedule}
        onClose={onCloseDelete}
        title={t("modals.delete.title")}
        cancelLabel={t("modals.delete.cancel")}
        confirmLabel={isSubmitting ? t("modals.delete.submitting") : t("modals.delete.submit")}
        isSubmitting={isSubmitting}
        onConfirm={onConfirmDelete}
      >
        <p>
          {t("modals.delete.confirm", { name: deletingSchedule?.name ?? "" })}
        </p>
      </ConfirmationModal>
      ) : null}

      <HakkenModal
        isOpen={!!messageModal}
        onClose={onCloseMessage}
        title={messageModal?.title || ""}
      >
        <div className="text-secondary mb-6 text-[15px] leading-relaxed flex flex-col gap-4">
          <p>{messageModal?.body}</p>
        </div>
        <div className="flex justify-end mt-8 pt-6 border-t border-line">
          <Button variant="outline" onClick={onCloseMessage}>
            {t("modals.error.dismiss")}
          </Button>
        </div>
      </HakkenModal>
    </>
  );
}
