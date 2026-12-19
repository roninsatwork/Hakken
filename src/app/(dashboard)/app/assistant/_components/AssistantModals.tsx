import { AlertTriangle } from "lucide-react";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { Button } from "@/src/ui/components/screens/Button";
import type { Translate } from "./types";

type AssistantModalsProps = {
  onClearUploadError: () => void;
  onPermissionErrorClose: () => void;
  permissionError: boolean;
  platformName: string;
  t: Translate;
  tCommon: Translate;
  uploadError: string | null;
};

export function AssistantModals({
  onClearUploadError,
  onPermissionErrorClose,
  permissionError,
  platformName,
  t,
  tCommon,
  uploadError,
}: AssistantModalsProps) {
  return (
    <>
      <HakkenModal isOpen={permissionError} onClose={onPermissionErrorClose} title={t("errors.mic.title")}>
        <div className="flex flex-col gap-5 pt-2">
          <div className="w-12 h-12 bg-destructive/10 flex items-center justify-center border border-destructive/20">
            <AlertTriangle className="w-6 h-6 text-destructive opacity-80" />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[16px] font-semibold tracking-wide">{t("errors.mic.subtitle")}</span>
            <p className="text-[14px] text-secondary font-light leading-relaxed">
              {t("errors.mic.description", { platformName })}
            </p>
          </div>
          <div className="mt-2 border-l-2 border-line-control pl-4 text-[13px] text-secondary">
            {t("errors.mic.instruction")}
          </div>
          <div className="w-full flex justify-end mt-2">
            <Button variant="outline" onClick={onPermissionErrorClose}>
              {tCommon("actions.dismiss")}
            </Button>
          </div>
        </div>
      </HakkenModal>

      <HakkenModal isOpen={!!uploadError} onClose={onClearUploadError} title={t("errors.upload.title")}>
        <div className="flex flex-col gap-5 pt-2">
          <div className="w-12 h-12 bg-destructive/10 flex items-center justify-center border border-destructive/20">
            <AlertTriangle className="w-6 h-6 text-destructive opacity-80" />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[16px] font-semibold tracking-wide">{t("errors.upload.subtitle")}</span>
            <p className="text-[14px] text-secondary font-light leading-relaxed">{uploadError}</p>
          </div>
          <div className="mt-2 border-l-2 border-line-control pl-4 text-[13px] text-secondary">
            {t("errors.upload.tip")}
          </div>
          <div className="w-full flex justify-end mt-2">
            <Button variant="outline" onClick={onClearUploadError}>
              {t("errors.upload.clear")}
            </Button>
          </div>
        </div>
      </HakkenModal>
    </>
  );
}
