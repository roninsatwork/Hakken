"use client";

import { AlertOctagon, RefreshCcw, Trash2 } from "lucide-react";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";

type RuleDeleteDialogProps = {
  isDeleting: boolean;
  labels: {
    abort: string;
    confirm: string;
    description: string;
    title: string;
    warning: string;
  };
  onClose: () => void;
  onConfirm: () => Promise<void>;
};

export function RuleDeleteDialog({
  isDeleting,
  labels,
  onClose,
  onConfirm,
}: RuleDeleteDialogProps) {
  return (
    <HakkenModal isOpen onClose={onClose} title={labels.title} size="sm">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <AlertOctagon className="w-8 h-8 text-destructive mb-2" aria-hidden="true" />
          <p className="text-[14px] text-secondary leading-relaxed">{labels.description}</p>
          <p className="text-[13px] font-semibold text-foreground mt-2">{labels.warning}</p>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-line">
          <Button
            variant="quiet"
            onClick={onClose}
            className="px-5 py-2.5 text-[13px]"
          >
            {labels.abort}
          </Button>
          <WriteButton
            onClick={() => void onConfirm()}
            disabled={isDeleting}
            className={buttonClasses("destructive")}
          >
            {isDeleting ? (
              <RefreshCcw className="w-4 h-4 animate-spin" />
            ) : (
              <Trash2 className="w-4 h-4" />
            )}
            <span>{labels.confirm}</span>
          </WriteButton>
        </div>
      </div>
    </HakkenModal>
  );
}
