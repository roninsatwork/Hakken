"use client";

import type { ReactNode } from "react";
import { Button } from "@/src/ui/components/screens/Button";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { ModalFormError } from "@/src/ui/components/screens/ModalForm";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";

type AdminConfirmationWarningProps = {
  title?: ReactNode;
  description: ReactNode;
};

type AdminConfirmationModalProps = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  size?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
  cancelLabel: ReactNode;
  confirmLabel: ReactNode;
  /** The yes button: red for a removal, the default. `brand` for a yes that removes nothing, such as swapping a model. */
  confirmVariant?: "destructive" | "brand";
  isSubmitting: boolean;
  onConfirm: () => void;
  error?: ReactNode;
  warning?: AdminConfirmationWarningProps;
};

export function ConfirmationModal({
  isOpen,
  onClose,
  title,
  size = "md",
  children,
  cancelLabel,
  confirmLabel,
  confirmVariant = "destructive",
  isSubmitting,
  onConfirm,
  error,
  warning,
}: AdminConfirmationModalProps) {
  const canWriteHere = useCanWriteHere();

  const handleClose = () => {
    if (!isSubmitting) onClose();
  };

  return (
    <HakkenModal isOpen={isOpen} onClose={handleClose} title={title} size={size}>
      <div className="text-secondary text-[13px] leading-relaxed flex flex-col gap-4">
        {children}
        {warning ? (
          <div className="border border-destructive/40 p-4 text-destructive text-[13px]">
            {warning.title ? (
              <strong className="font-semibold block mb-1 uppercase tracking-[0.08em] text-[11px]">
                {warning.title}
              </strong>
            ) : null}
            {warning.description}
          </div>
        ) : null}
        <ModalFormError>{error}</ModalFormError>
      </div>

      {/* The safe choice first, as a second button, then the action, under a line (docs/design-system/components/ConfirmationModal). */}
      <div className="flex justify-end gap-2 mt-5 -mx-5 -mb-5 px-5 py-3 border-t border-line">
        <Button
          variant="outline"
          onClick={handleClose}
          disabled={isSubmitting}
        >
          {cancelLabel}
        </Button>
        {canWriteHere ? (
          <Button variant={confirmVariant} onClick={onConfirm} disabled={isSubmitting}>
            {confirmLabel}
          </Button>
        ) : null}
      </div>
    </HakkenModal>
  );
}
