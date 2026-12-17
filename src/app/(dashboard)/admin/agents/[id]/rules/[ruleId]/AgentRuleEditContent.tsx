"use client";

import { useId, useState, type ReactNode } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useRouter } from "next/navigation";
import { BrainCircuit, Loader2, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { RuleDeleteAction } from "@/src/app/(dashboard)/admin/_features/rules/RuleDeleteAction";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { useAdminAction } from "@/src/hooks/useAdminAction";

type RulePriority = "LOW" | "NORMAL" | "HIGH" | "CRITICAL";

type RuleDraft = {
  name: string;
  trigger: string;
  instruction: string;
  priority: RulePriority;
  isActive: boolean;
};

type AgentRuleEditContentProps = {
  agentId: Id<"agents">;
  ruleId: Id<"aiRules">;
  rule: Doc<"aiRules">;
  renderSafetyWarning: (trigger: string, instruction: string) => ReactNode;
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

export default function AgentRuleEditContent({
  agentId,
  ruleId,
  rule,
  renderSafetyWarning,
}: AgentRuleEditContentProps) {
  const t = useTranslations("admin.agents.details.rules.form");
  const tCommon = useTranslations("common");
  const tRules = useTranslations("admin.agents.details.rules");
  const router = useRouter();
  const updateRule = useMutation(api.aiRules.updateRule);
  const [draft, setDraft] = useState<RuleDraft | null>(null);
  const action = useAdminAction({ scope: "admin-agent-rule-edit" });
  const priorityId = useId();

  const updateDraft = (updates: Partial<RuleDraft>) => {
    setDraft((current) => ({ ...(current ?? createRuleDraft(rule)), ...updates }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        router.push(`/admin/agents/${agentId}/rules`);
      },
      { fallbackMessage: tCommon("errors.default") },
    );
  };

  const form = draft ?? createRuleDraft(rule);

  return (
    <div className="flex flex-col gap-4 w-full pb-8">
      <DetailHeader
        back={{ label: t("back"), href: `/admin/agents/${agentId}/rules` }}
        icon={<BrainCircuit className="w-6 h-6 text-brand" />}
        title={t("edit.title")}
        description={t("edit.subtitle")}
        action={
          <RuleDeleteAction
            ruleId={ruleId}
            backHref={`/admin/agents/${agentId}/rules`}
            labels={{
              button: tRules("table.tooltips.delete"),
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
        <section className="flex flex-col gap-4">
          <SectionBar
            number={1}
            title={tCommon("table.name")}
            action={<TagLabel className="font-mono">{t("edit.idLabel", { id: ruleId.slice(0, 8) })}...</TagLabel>}
          />
          <Field
            label={t("name.label")}
            autoFocus
            value={form.name}
            onChange={(e) => updateDraft({ name: e.target.value })}
            placeholder={t("name.placeholder")}
          />
        </section>

        <section className="flex flex-col gap-4">
          <SectionBar number={2} title={t("trigger.label")} />
          <Field
            label={t("trigger.entity")}
            value={form.trigger}
            onChange={(e) => updateDraft({ trigger: e.target.value })}
            placeholder={t("trigger.placeholder")}
          />
        </section>

        {/* One of four, so a drop-down: a row of buttons is never a choice on a form (AGENTS.md, "No view switches"). */}
        <section className="flex flex-col gap-4">
          <SectionBar number={3} title={t("priority.label")} />
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor={priorityId}>{t("priority.label")}</FieldLabel>
            <Select
              id={priorityId}
              value={form.priority}
              onChange={(next) => updateDraft({ priority: next as RulePriority })}
              className="w-full sm:max-w-[320px]"
            >
              {(["LOW", "NORMAL", "HIGH", "CRITICAL"] as const).map((priority) => (
                <option key={priority} value={priority}>{t(`priority.levels.${priority}`)}</option>
              ))}
            </Select>
          </div>
        </section>

        <section className="flex flex-col gap-4 flex-1">
          <SectionBar number={4} title={t("instruction.label")} />
          <TextAreaField
            label={t("instruction.context")}
            value={form.instruction}
            onChange={(e) => updateDraft({ instruction: e.target.value })}
            placeholder={t("instruction.placeholder.edit")}
            className="min-h-[300px] resize-y"
            spellCheck={false}
          />
        </section>

        {renderSafetyWarning(form.trigger, form.instruction)}

        <div className="flex justify-end pt-4 border-t border-line mt-2">
          <WriteButton
            type="submit"
            disabled={!form.name.trim() || !form.trigger.trim() || !form.instruction.trim() || action.isBusy()}
            className={buttonClasses("brand", "disabled:cursor-not-allowed")}
          >
            {action.isBusy() ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{t("edit.submit")}</span>
          </WriteButton>
        </div>
      </form>
    </div>
  );
}
