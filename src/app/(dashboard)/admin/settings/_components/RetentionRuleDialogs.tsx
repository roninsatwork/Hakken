"use client";

import { useId, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useLocale, useTranslations } from "next-intl";
import { EXPECTED_RETENTION_DAYS } from "@/convex/governanceDashboardService";
import { Clock, Loader2, Play, Square } from "lucide-react";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field } from "@/src/ui/components/screens/Field";
import type { PurgeConfigMap, PurgePipelineConfig, PurgePipelineKey } from "./types";

type RetentionRuleDialogsProps = {
  purgeConfigs: Partial<PurgeConfigMap>;
  configModalOpen: boolean;
  configModalPipeline: PurgePipelineKey | null;
  configModalData: PurgePipelineConfig;
  setConfigModalData: Dispatch<SetStateAction<PurgePipelineConfig>>;
  renderConfigToggle: () => ReactNode;
  closeConfigModal: () => void;
  saveConfig: () => Promise<void>;
  confirmModalOpen: boolean;
  confirmModalPipeline: PurgePipelineKey | null;
  getConfirmCutoffDate: () => string;
  closeConfirmModal: () => void;
  confirmManualPurge: () => Promise<void>;
  isManualRunning: boolean;
  cancelModalOpen: boolean;
  cancelModalPipeline: PurgePipelineKey | null;
  closeCancelModal: () => void;
  confirmCancelPurge: () => Promise<void>;
  isCancelRunning: boolean;
};

export function RetentionRuleDialogs({
  purgeConfigs,
  configModalOpen,
  configModalPipeline,
  configModalData,
  setConfigModalData,
  renderConfigToggle,
  closeConfigModal,
  saveConfig,
  confirmModalOpen,
  confirmModalPipeline,
  getConfirmCutoffDate,
  closeConfirmModal,
  confirmManualPurge,
  isManualRunning,
  cancelModalOpen,
  cancelModalPipeline,
  closeCancelModal,
  confirmCancelPurge,
  isCancelRunning,
}: RetentionRuleDialogsProps) {
  const t = useTranslations("admin.settings");
  const locale = useLocale();
  const fieldId = useId();

  const getOrdinalSuffix = (day: number) => {
    if (locale === "it") return `${day}°`;
    const j = day % 10;
    const k = day % 100;
    if (j === 1 && k !== 11) return `${day}st`;
    if (j === 2 && k !== 12) return `${day}nd`;
    if (j === 3 && k !== 13) return `${day}rd`;
    return `${day}th`;
  };

  return (
    <>
      <HakkenModal
        isOpen={configModalOpen}
        onClose={closeConfigModal}
        title={configModalPipeline ? t("purges.modals.config.title", { category: t(`purges.categories.${configModalPipeline}.title`) }) : ""}
      >
        <div className="flex flex-col gap-8">
          <div className="flex items-center justify-between border-y border-line py-3.5">
            <div className="flex flex-col gap-1">
              <span className="text-[14px] text-foreground font-semibold">{t("purges.modals.config.status")}</span>
            </div>
            {renderConfigToggle()}
          </div>

          <div className={`flex flex-col gap-6 transition-all duration-300 ${configModalData.enabled ? "opacity-100" : "opacity-40 pointer-events-none"}`}>
            <div className="flex flex-col gap-2 relative">
              <FieldLabel htmlFor={`${fieldId}-retention`}>{t("purges.modals.config.retention")}</FieldLabel>
              <Select
                id={`${fieldId}-retention`}
                className="w-full"
                value={[30, 60, 90, 180, 365].includes(configModalData.retentionDays ?? 90) ? (configModalData.retentionDays ?? 90) : "custom"}
                onChange={(value) => {
                  if (value === "custom") {
                    setConfigModalData({ ...configModalData, retentionDays: 90, isCustom: true });
                  } else {
                    setConfigModalData({ ...configModalData, retentionDays: parseInt(value), isCustom: false });
                  }
                }}
              >
                {[30, 60, 90, 180, 365].map((days) => (
                  <option key={days} value={days}>{t("purges.modals.config.days", { days })}</option>
                ))}
                <option value="custom">{t("purges.modals.config.custom")}</option>
              </Select>
            </div>

            {(configModalData.isCustom || (![30, 60, 90, 180, 365].includes(configModalData.retentionDays ?? 90) && (configModalData.retentionDays ?? 0) > 0)) && (
              <div className="flex flex-col gap-2 relative">
                <Field
                  label={t("purges.modals.config.customLabel")}
                  type="number"
                  min="30"
                  value={configModalData.retentionDays || ""}
                  onChange={(event) => {
                    const parsed = parseInt(event.target.value);
                    setConfigModalData({ ...configModalData, retentionDays: isNaN(parsed) ? 30 : parsed });
                  }}
                  onBlur={() => {
                    if ((configModalData.retentionDays ?? 30) < 30) {
                      setConfigModalData({ ...configModalData, retentionDays: 30 });
                    }
                  }}
                  placeholder={t("purges.modals.config.customPlaceholder")}
                />
              </div>
            )}

            {configModalData.enabled && (configModalData.retentionDays ?? 0) > 0
              && (configModalData.retentionDays ?? 0) < EXPECTED_RETENTION_DAYS ? (
              <Notice tone="warning">
                {t("purges.modals.config.tooShort", { days: EXPECTED_RETENTION_DAYS })}
              </Notice>
            ) : null}

            <div className="flex flex-col gap-2 relative">
              <FieldLabel htmlFor={`${fieldId}-interval`}>{t("purges.modals.config.interval")}</FieldLabel>
              <Select
                id={`${fieldId}-interval`}
                className="w-full"
                value={configModalData.interval || "Daily"}
                onChange={(value) => setConfigModalData({ ...configModalData, interval: value as PurgePipelineConfig["interval"] })}
              >
                {["Hourly", "Daily", "Weekly", "Monthly"].map((interval) => (
                  <option key={interval} value={interval}>{t(`purges.intervals.${interval}`)}</option>
                ))}
              </Select>
            </div>

            {configModalData.interval === "Weekly" && (
              <div className="flex flex-col gap-2 relative">
                <FieldLabel htmlFor={`${fieldId}-weekday`}>{t("purges.modals.config.dayOfWeek")}</FieldLabel>
                <Select
                  id={`${fieldId}-weekday`}
                  className="w-full"
                  value={configModalData.dayOfWeek !== undefined ? configModalData.dayOfWeek : 0}
                  onChange={(value) => setConfigModalData({ ...configModalData, dayOfWeek: parseInt(value) })}
                >
                  {Array.from({ length: 7 }, (_, index) => index).map((day) => (
                    <option key={day} value={day}>{t(`purges.daysOfWeek.${day}`)}</option>
                  ))}
                </Select>
              </div>
            )}

            {configModalData.interval === "Monthly" && (
              <div className="flex flex-col gap-2 relative">
                <FieldLabel htmlFor={`${fieldId}-monthday`}>{t("purges.modals.config.dayOfMonth")}</FieldLabel>
                <Select
                  id={`${fieldId}-monthday`}
                  className="w-full"
                  value={configModalData.dayOfMonth !== undefined ? configModalData.dayOfMonth : 1}
                  onChange={(value) => setConfigModalData({ ...configModalData, dayOfMonth: parseInt(value) })}
                >
                  {Array.from({ length: 28 }, (_, index) => index + 1).map((date) => (
                    <option key={date} value={date}>{getOrdinalSuffix(date)}</option>
                  ))}
                </Select>
              </div>
            )}

            {configModalData.interval !== "Hourly" && (
              <div className="flex flex-col gap-2 relative">
                <FieldLabel htmlFor={`${fieldId}-hour`}>{t("purges.modals.config.hour")}</FieldLabel>
                <Select
                  id={`${fieldId}-hour`}
                  className="w-full"
                  value={configModalData.hourUtc || 0}
                  onChange={(value) => setConfigModalData({ ...configModalData, hourUtc: parseInt(value) })}
                >
                  {Array.from({ length: 24 }, (_, index) => index).map((hour) => {
                    const hh = hour.toString().padStart(2, "0");
                    return <option key={hour} value={hour}>{hh}:00 UTC</option>;
                  })}
                </Select>
                <div className="mt-1 text-[12px] text-secondary flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-brand" />
                  <span>
                    {t("purges.modals.config.ukTimeDual", {
                      gmt: `${String(configModalData.hourUtc || 0).padStart(2, "0")}:00`,
                      bst: `${String(((configModalData.hourUtc || 0) + 1) % 24).padStart(2, "0")}:00`,
                    })}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-4 mt-2 pt-6 border-t border-line">
            <Button
              variant="ghost"
              onClick={closeConfigModal}
            >
              {t("purges.modals.config.cancel")}
            </Button>
            <WriteButton
              onClick={saveConfig}
              className={buttonClasses("brand")}
            >
              {t("purges.modals.config.save")}
            </WriteButton>
          </div>
        </div>
      </HakkenModal>

      <HakkenModal
        isOpen={confirmModalOpen}
        onClose={closeConfirmModal}
        title={t("purges.modals.confirm.title")}
      >
        <div className="flex flex-col gap-6">
          <Notice tone="problem">
            <span className="flex flex-col gap-2">
              <span className="font-medium">
                {confirmModalPipeline ? t("purges.modals.confirm.body", {
                  category: t(`purges.categories.${confirmModalPipeline}.title`),
                  cutoffDate: getConfirmCutoffDate(),
                  days: purgeConfigs[confirmModalPipeline]?.retentionDays || 90,
                }) : ""}
              </span>
              <span className="text-secondary">{t("purges.modals.confirm.warning")}</span>
            </span>
          </Notice>

          <div className="flex justify-end gap-4 mt-2 pt-6 border-t border-line">
            <Button
              variant="ghost"
              onClick={closeConfirmModal}
            >
              {t("purges.modals.confirm.cancel")}
            </Button>
            <WriteButton
              onClick={confirmManualPurge}
              disabled={isManualRunning}
              className={buttonClasses("destructive")}
            >
              {isManualRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {t("purges.modals.confirm.confirm")}
            </WriteButton>
          </div>
        </div>
      </HakkenModal>

      <HakkenModal
        isOpen={cancelModalOpen}
        onClose={closeCancelModal}
        title={t("purges.modals.cancelConfirm.title")}
      >
        <div className="flex flex-col gap-6">
          <Notice tone="problem">
            <span className="flex flex-col gap-2">
              <span className="font-medium">
                {cancelModalPipeline ? t("purges.modals.cancelConfirm.body", {
                  category: t(`purges.categories.${cancelModalPipeline}.title`),
                }) : ""}
              </span>
              <span className="text-secondary">{t("purges.modals.cancelConfirm.warning")}</span>
            </span>
          </Notice>

          <div className="flex justify-end gap-4 mt-2 pt-6 border-t border-line">
            <Button
              variant="ghost"
              onClick={closeCancelModal}
            >
              {t("purges.modals.cancelConfirm.cancel")}
            </Button>
            <WriteButton
              onClick={confirmCancelPurge}
              disabled={isCancelRunning}
              className={buttonClasses("destructive")}
            >
              {isCancelRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Square className="w-3.5 h-3.5 fill-current" />}
              {t("purges.modals.cancelConfirm.confirm")}
            </WriteButton>
          </div>
        </div>
      </HakkenModal>
    </>
  );
}
