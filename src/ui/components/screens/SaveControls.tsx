"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Save } from "lucide-react";
import { useCanWriteHere } from "./AccessLevel";
import { buttonClasses } from "./Button";
import { StatusLabel } from "./StatusLabel";
import { Notice } from "./Notice";

type AdminSaveActionProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  isSaving: boolean;
  label: ReactNode;
  savingLabel: ReactNode;
  successLabel?: ReactNode;
  showSuccess?: boolean;
  /**
   * The outlined button, for a page whose main cream action is something else: an invitation saves its template but
   * its main action is Send (one cream button a page, docs/design-system/README.md).
   */
  quiet?: boolean;
};

export function SaveAction({
  isSaving,
  label,
  savingLabel,
  successLabel,
  showSuccess = false,
  quiet = false,
  type = "button",
  ...buttonProps
}: AdminSaveActionProps) {
  const canWriteHere = useCanWriteHere();

  // Nothing to save when nothing can be changed. The fields on the settings
  // screens above this button read fine on their own.
  if (!canWriteHere) return null;

  return (
    <div data-part="save" className="flex items-center gap-3">
      {showSuccess && successLabel ? (
        <span className="text-success text-[12px] font-medium flex items-center gap-1.5 animate-in fade-in">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {successLabel}
        </span>
      ) : null}
      {/* The page's main cream button (docs/design-system/components/SettingsCard, agreed 17 December 2026). It stays a
          plain button here, as it passes its own props on. */}
      <button
        type={type}
        disabled={isSaving || buttonProps.disabled}
        className={buttonClasses(quiet ? "outline" : "brand", "disabled:cursor-not-allowed")}
        {...buttonProps}
      >
        <Save className="w-3.5 h-3.5" />
        {isSaving ? savingLabel : label}
      </button>
    </div>
  );
}

type AdminSaveErrorProps = {
  children?: ReactNode;
};

export function SaveError({ children }: AdminSaveErrorProps) {
  if (!children) return null;

  // A notice in the problem tone, never a red box (docs/design-system/components/SettingsCard, 17 December 2026).
  return <Notice tone="problem">{children}</Notice>;
}

type AdminSaveFeedbackProps = {
  status: "idle" | "success" | "error";
  successTitle: ReactNode;
  successMessage: ReactNode;
  errorTitle: ReactNode;
  errorMessage: ReactNode;
};

export function SaveFeedback({
  status,
  successTitle,
  successMessage,
  errorTitle,
  errorMessage,
}: AdminSaveFeedbackProps) {
  return (
    <AnimatePresence mode="wait">
      {status === "success" ? (
        <motion.div
          initial={{ opacity: 0, y: -10, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -10, height: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="overflow-hidden"
        >
          <Notice tone="done">
            <span className="flex flex-col">
              <span className="font-medium">{successTitle}</span>
              <span className="text-secondary">{successMessage}</span>
            </span>
          </Notice>
        </motion.div>
      ) : null}

      {status === "error" ? (
        <motion.div
          initial={{ opacity: 0, y: -10, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, y: -10, height: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="overflow-hidden"
        >
          <Notice tone="problem">
            <span className="flex flex-col">
              <span className="font-medium">{errorTitle}</span>
              <span className="text-secondary">{errorMessage}</span>
            </span>
          </Notice>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

type AdminFeedbackLabelProps = {
  children: ReactNode;
  tone: "success" | "error";
};

/**
 * What happened after an action — "Sent", or why it was not — as a status
 * label that may wrap: a tick or a crossed circle, then the words. It was a
 * tinted pill until every pill went (docs/plans/active/status-labels-plan.md).
 */
export function FeedbackLabel({ children, tone }: AdminFeedbackLabelProps) {
  return (
    <div role="status" className="animate-in slide-in-from-bottom-2 fade-in">
      <StatusLabel tone={tone === "success" ? "success" : "danger"} size="md" wrap>
        {children}
      </StatusLabel>
    </div>
  );
}
