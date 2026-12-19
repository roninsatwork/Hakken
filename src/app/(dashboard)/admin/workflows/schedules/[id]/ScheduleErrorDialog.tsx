"use client";

import { Button } from "@/src/ui/components/screens/Button";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";

type ScheduleErrorDialogProps = {
  dismissLabel: string;
  message: string;
  onClose: () => void;
  title: string;
};

export function ScheduleErrorDialog({
  dismissLabel,
  message,
  onClose,
  title,
}: ScheduleErrorDialogProps) {
  return (
    <HakkenModal isOpen onClose={onClose} title={title}>
      <div className="text-secondary mb-6 text-[15px] leading-relaxed flex flex-col gap-4">
        <p>{message}</p>
      </div>
      <div className="flex justify-end mt-8 pt-6 border-t border-line">
        {/* Preserve the original solid-red hover treatment on the shared button atom. */}
        <Button type="button" variant="outline" onClick={onClose}>
          {dismissLabel}
        </Button>
      </div>
    </HakkenModal>
  );
}
