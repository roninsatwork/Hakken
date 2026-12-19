"use client";

import { useId, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useParams, useRouter } from "next/navigation";
import { BrainCircuit, Loader2 } from "lucide-react";
import { Id } from "@/convex/_generated/dataModel";
import { useTranslations } from "next-intl";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { useAdminAction } from "@/src/hooks/useAdminAction";

export default function NewAgentRulePage() {
  const t = useTranslations("admin.agents.details.rules.form");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const agentId = params.id as Id<"agents">;

  const createRule = useMutation(api.aiRules.createRule);

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("");
  const [instruction, setInstruction] = useState("");
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "HIGH" | "CRITICAL">("NORMAL");
  const action = useAdminAction({ scope: "admin-agent-rule-create" });
  const priorityId = useId();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !instruction.trim()) return;

    await action.run(
      async () => {
        await createRule({
          agentId,
          name: name.trim(),
          trigger: trigger.trim(),
          instruction: instruction.trim(),
          priority,
          isActive: true,
        });
        router.push(`/admin/agents/${agentId}/rules`);
      },
      { fallbackMessage: tCommon("errors.default") },
    );
  };

  return (
    <div className="flex flex-col gap-6 w-full pb-12">
      <DetailHeader
        back={{ label: t("back"), href: `/admin/agents/${agentId}/rules` }}
        icon={<BrainCircuit className="w-6 h-6 text-brand" />}
        title={t("create.title")}
        description={t("create.subtitle")}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1 relative max-w-4xl">

        <section className="flex flex-col gap-4">
          <SectionBar number={1} title={tCommon("table.name")} />
          <Field
            label={t("name.label")}
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("name.placeholder")}
          />
        </section>

        <section className="flex flex-col gap-4">
          <SectionBar number={2} title={t("trigger.label")} />
          <Field
            label={t("trigger.entity")}
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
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
              value={priority}
              onChange={(next) => setPriority(next as typeof priority)}
              className="w-full sm:max-w-[320px]"
            >
              {(["LOW", "NORMAL", "HIGH", "CRITICAL"] as const).map((p) => (
                <option key={p} value={p}>{t(`priority.levels.${p}`)}</option>
              ))}
            </Select>
          </div>
        </section>

        <section className="flex flex-col gap-4 flex-1">
          <SectionBar number={4} title={t("instruction.label")} />
          <TextAreaField
            label={t("instruction.context")}
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder={t("instruction.placeholder.new")}
            className="min-h-[300px] resize-y"
            spellCheck={false}
          />
        </section>

        <AiRuleSafetyWarningPanel trigger={trigger} instruction={instruction} />

        {/* Submit Actions */}
        <div className="flex justify-end pt-6 border-t border-line mt-4">
          <WriteButton
            type="submit"
            disabled={!name.trim() || !trigger.trim() || !instruction.trim() || action.isBusy()}
            className={buttonClasses("brand", "disabled:cursor-not-allowed")}
          >
            {action.isBusy() ? <Loader2 className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4" />}
            <span>{t("create.submit")}</span>
          </WriteButton>
        </div>
      </form>
    </div>
  );
}
