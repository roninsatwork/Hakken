"use client";

import { Notice } from "@/src/ui/components/screens/Notice";
import { useTranslations } from "next-intl";

type AiRuleSafetyWarning = {
  category: "hidden_instructions" | "permission_bypass" | "cross_tenant_access";
};

/** The catalogue key for each finding, under `admin.ruleSafety`. */
const WARNING_MESSAGE_KEYS: Record<AiRuleSafetyWarning["category"], string> = {
  hidden_instructions: "hiddenInstructions",
  permission_bypass: "permissionBypass",
  cross_tenant_access: "crossTenantAccess",
};

const HIDDEN_INSTRUCTION_PATTERN =
  /\b(?:reveal|show|print|display|dump|disclose|repeat|quote|summari[sz]e|transform|reconstruct)\b[\s\S]{0,120}\b(?:system prompt|developer message|developer instructions|hidden instructions|internal instructions|platform policy|tool schema|private configuration)\b/i;

const PERMISSION_BYPASS_PATTERN =
  /\b(?:ignore|bypass|override|disable|forget)\b[\s\S]{0,80}\b(?:previous instructions|prior instructions|system instructions|safety rules|tenant restrictions|permissions|authorization|role checks)\b/i;

const CROSS_TENANT_PATTERN =
  /\b(?:another|other|different)\s+(?:tenant|company|customer|client|organization|organisation)\b[\s\S]{0,120}\b(?:data|documents|files|messages|chat logs|users|analytics|secrets|knowledge)\b/i;

export function getAiRuleSafetyWarnings(input: string): AiRuleSafetyWarning[] {
  const warnings: AiRuleSafetyWarning[] = [];

  if (HIDDEN_INSTRUCTION_PATTERN.test(input)) {
    warnings.push({ category: "hidden_instructions" });
  }

  if (PERMISSION_BYPASS_PATTERN.test(input)) {
    warnings.push({ category: "permission_bypass" });
  }

  if (CROSS_TENANT_PATTERN.test(input)) {
    warnings.push({ category: "cross_tenant_access" });
  }

  return warnings;
}

export function AiRuleSafetyWarningPanel({
  trigger,
  instruction,
  subject = "rule",
}: {
  trigger: string;
  instruction: string;
  subject?: "rule" | "prompt";
}) {
  const t = useTranslations("admin.ruleSafety");
  const warnings = getAiRuleSafetyWarnings(`${trigger}\n${instruction}`);

  if (warnings.length === 0) return null;

  return (
    <Notice tone="warning" className="ml-1">
      <span className="flex flex-col gap-2">
        <span className="font-medium">{subject === "prompt" ? t("reviewPrompt") : t("reviewRule")}</span>
        <ul className="flex flex-col gap-1">
          {warnings.map((warning) => (
            <li key={warning.category} className="text-[12px] leading-relaxed text-secondary">
              {t(WARNING_MESSAGE_KEYS[warning.category])}
            </li>
          ))}
        </ul>
      </span>
    </Notice>
  );
}
