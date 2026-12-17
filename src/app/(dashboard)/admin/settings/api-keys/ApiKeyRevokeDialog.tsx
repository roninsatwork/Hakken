"use client";

import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field } from "@/src/ui/components/screens/Field";

type ApiKeyRevokeDialogProps = {
  body: ReactNode;
  busy: boolean;
  cancelLabel: string;
  confirmLabel: string;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  onReasonChange: (reason: string) => void;
  reason: string;
  reasonLabel: string;
  reasonPlaceholder: string;
  title: string;
};

export function ApiKeyRevokeDialog({
  body,
  busy,
  cancelLabel,
  confirmLabel,
  error,
  onClose,
  onConfirm,
  onReasonChange,
  reason,
  reasonLabel,
  reasonPlaceholder,
  title,
}: ApiKeyRevokeDialogProps) {
  return (
    <HakkenModal isOpen onClose={onClose} title={title} size="sm">
      <div className="flex flex-col gap-4">
        <p className="text-[13px] leading-relaxed text-secondary">{body}</p>
        <Field
          id="api-key-revoke-reason"
          label={reasonLabel}
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
          placeholder={reasonPlaceholder}
        />
        {error ? <Notice tone="problem">{error}</Notice> : null}
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={onClose}
          >
            {cancelLabel}
          </Button>
          <WriteButton
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={buttonClasses("destructive")}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </WriteButton>
        </div>
      </div>
    </HakkenModal>
  );
}
