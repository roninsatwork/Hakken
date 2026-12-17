"use client";

import { Select } from "@/src/ui/components/screens/Select";
import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BrainCircuit, Loader2, Save } from "lucide-react";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { RuleDeleteAction } from "./RuleDeleteAction";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { useAdminAction } from "@/src/hooks/useAdminAction";

type RulePriority = "LOW" | "NORMAL" | "HIGH" | "CRITICAL";

type RuleDraft = {
  name: string;
  trigger: string;
  instruction: string;
  priority: RulePriority;
  isActive: boolean;
};

function createRuleDraft(rule: Doc<"aiRules">): RuleDraft {
  return {
    name: rule.name || "",
    trigger: rule.trigger,
    instruction: rule.instruction,
    priority: rule.priority,
    isActive: rule.isActive,
  };
}

/** Editing a rule, at both heights: the global AI's own, or one company's. */
export function EditRuleScreen({
  ruleId,
  companyId,
}: {
  ruleId: Id<"aiRules">;
  companyId?: Id<"companies">;
}) {
  const t = useTranslations("ai.rules.form");
  const tRules = useTranslations("ai.rules");
  const router = useRouter();
  const rulesHref = companyId ? `/admin/companies/${companyId}/ai/rules` : "/admin/ai/rules";

  const rule = useQuery(api.aiRules.getRuleById, { id: ruleId });
  const updateRule = useMutation(api.aiRules.updateRule);

  const [draft, setDraft] = useState<RuleDraft | null>(null);
  const action = useAdminAction({
    scope: companyId ? "admin-company-rule-edit" : "admin-ai-rule-edit",
  });

  const updateDraft = (updates: Partial<RuleDraft>) => {
    if (!rule) return;
    setDraft((current) => ({ ...(current ?? createRuleDraft(rule)), ...updates }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rule) return;
    const form = draft ?? createRuleDraft(rule);
    if (!form.name.trim() || !form.trigger.trim() || !form.instruction.trim()) return;

    await action.run(
      async () => {
        await updateRule({
          id: ruleId,
          name: form.name.trim(),
          trigger: form.trigger.trim(),
          instruction: form.instruction.trim(),
          priority: form.priority,
          isActive: form.isActive,
        });
        router.push(rulesHref);
      },
      { fallbackMessage: t("saveFailed") },
    );
  };

  const priorityLabels: Record<RulePriority, string> = {
    LOW: t("priority.LOW"),
    NORMAL: t("priority.NORMAL"),
    HIGH: t("priority.HIGH"),
    CRITICAL: t("priority.CRITICAL"),
  };


  if (rule === undefined) {
    return (
      <div className="flex-1 w-full h-full flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted" />
      </div>
    );
  }

  if (!rule) {
    return null;
  }

  const form = draft ?? createRuleDraft(rule);

  return (
    <div className="flex flex-col gap-4 w-full pb-8">
      <DetailHeader
        back={{ label: t("back"), href: rulesHref }}
        icon={<BrainCircuit className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        action={
          <RuleDeleteAction
            ruleId={ruleId}
            backHref={rulesHref}
            labels={{
              button: tRules("status.delete"),
              title: tRules("deleteModal.title"),
              description: tRules("deleteModal.description"),
              warning: tRules("deleteModal.warning"),
              abort: tRules("deleteModal.abort"),
              confirm: tRules("deleteModal.confirm"),
              failed: tRules("deleteFailed"),
            }}
          />
        }
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1 relative max-w-4xl">

        {/* Name Block */}
        <section className="flex flex-col gap-3">
           {/* Read-Only Identity Tag on the bar's right. */}
           <SectionBar number={1} title={t("sectionName")} action={<TagLabel>{t("idTag", { id: ruleId.slice(0, 8) })}</TagLabel>} />

           <div className="ml-1">
             <Field
               label={t("nameLabel")}
               autoFocus
               value={form.name}
               onChange={(e) => updateDraft({ name: e.target.value })}
               placeholder={t("namePlaceholder")}
             />
           </div>
        </section>

        {/* Trigger Block */}
        <section className="flex flex-col gap-3">
           <SectionBar number={2} title={t("sectionTrigger")} />

           <div className="ml-1">
             <Field
               label={t("triggerLabel")}
               value={form.trigger}
               onChange={(e) => updateDraft({ trigger: e.target.value })}
               placeholder={t("triggerPlaceholder")}
             />
           </div>
        </section>

        {/* Priority Block */}
        <section className="flex flex-col gap-3">
           <SectionBar number={3} title={t("sectionPriority")} />

           {/* A drop-down, not a row of buttons (AGENTS.md, "No view switches": never a choice on a form). */}
           <div className="ml-1">
             <Select
               aria-label={t("sectionPriority")}
               value={form.priority}
               onChange={(next) => updateDraft({ priority: next as typeof form.priority })}
               className="w-full max-w-[320px]"
             >
               {(["LOW", "NORMAL", "HIGH", "CRITICAL"] as const).map((p) => (
                 <option key={p} value={p}>{priorityLabels[p]}</option>
               ))}
             </Select>
           </div>
        </section>

        {/* Instruction Block */}
        <section className="flex flex-col gap-3 flex-1">
           <SectionBar number={4} title={t("sectionInstruction")} />

           <div className="ml-1">
             <TextAreaField
               label={t("instructionLabel")}
               value={form.instruction}
               onChange={(e) => updateDraft({ instruction: e.target.value })}
               placeholder={t("instructionPlaceholder")}
               className="min-h-[300px] resize-y"
               spellCheck={false}
             />
           </div>
        </section>

        <AiRuleSafetyWarningPanel trigger={form.trigger} instruction={form.instruction} />

        {/* Submit Actions */}
        <div className="flex justify-end pt-4 border-t border-line mt-2">
          <WriteButton
            type="submit"
            disabled={!form.name.trim() || !form.trigger.trim() || !form.instruction.trim() || action.isBusy()}
            className={buttonClasses("brand", "disabled:cursor-not-allowed")}
          >
            {action.isBusy() ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{t("save")}</span>
          </WriteButton>
        </div>
      </form>
    </div>
  );
}
