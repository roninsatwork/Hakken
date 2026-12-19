"use client";

import { Select } from "@/src/ui/components/screens/Select";
import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useRouter, useParams } from "next/navigation";
import { BrainCircuit, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { useAdminAction } from "@/src/hooks/useAdminAction";

// Catalogue keys for the four priority tiers, relative to `ai.rules.form`.
const PRIORITY_LABEL_KEYS = {
  LOW: "priority.LOW",
  NORMAL: "priority.NORMAL",
  HIGH: "priority.HIGH",
  CRITICAL: "priority.CRITICAL",
} as const;

export default function NewCompanyRulePage() {
  const t = useTranslations("ai.rules.form");
  const router = useRouter();
  const params = useParams();
  const companyId = params.id as Id<"companies">;
  
  const createRule = useMutation(api.aiRules.createRule);

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("");
  const [instruction, setInstruction] = useState("");
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "HIGH" | "CRITICAL">("NORMAL");
  const action = useAdminAction({ scope: "admin-company-rule-create" });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !instruction.trim()) return;

    await action.run(
      async () => {
        await createRule({
          companyId,
          name: name.trim(),
          trigger: trigger.trim(),
          instruction: instruction.trim(),
          priority,
          isActive: true,
        });
        router.push(`/admin/companies/${companyId}/ai/rules`);
      },
      { fallbackMessage: t("createFailed") },
    );
  };


  return (
    <div className="flex flex-col gap-4 w-full pb-8">
      <DetailHeader
        back={{ label: t("back"), href: `/admin/companies/${companyId}/ai/rules` }}
        icon={<BrainCircuit className="w-6 h-6 text-brand" />}
        title={t("newTitle")}
        description={t("newSubtitle")}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1 relative max-w-4xl">
        
        {/* Name Block */}
        <section className="flex flex-col gap-[22px]">
           <SectionBar number={1} title={t("sectionName")} />

           <div>
             <Field
               label={t("nameLabel")}
               autoFocus
               value={name}
               onChange={(e) => setName(e.target.value)}
               placeholder={t("namePlaceholder")}
             />
           </div>
        </section>

        {/* Trigger Block */}
        <section className="flex flex-col gap-[22px]">
           <SectionBar number={2} title={t("sectionTrigger")} />

           <div>
             <Field
               label={t("triggerLabel")}
               value={trigger}
               onChange={(e) => setTrigger(e.target.value)}
               placeholder={t("triggerPlaceholder")}
             />
           </div>
        </section>

        {/* Priority Block */}
        <section className="flex flex-col gap-[22px]">
           <SectionBar number={3} title={t("sectionPriority")} />
           
           {/* A drop-down, not a row of buttons (AGENTS.md, "No view switches": never a choice on a form). */}
           <Select
             aria-label={t("sectionPriority")}
             value={priority}
             onChange={(next) => setPriority(next as typeof priority)}
             className="w-full max-w-[320px]"
           >
             {(["LOW", "NORMAL", "HIGH", "CRITICAL"] as const).map((p) => (
               <option key={p} value={p}>{t(PRIORITY_LABEL_KEYS[p])}</option>
             ))}
           </Select>
        </section>

        {/* Instruction Block */}
        <section className="flex flex-col gap-[22px] flex-1">
           <SectionBar number={4} title={t("sectionInstruction")} />

           <div>
             <TextAreaField
               label={t("instructionLabel")}
               value={instruction}
               onChange={(e) => setInstruction(e.target.value)}
               placeholder={t("instructionPlaceholder")}
               className="min-h-[300px] resize-y"
               spellCheck={false}
             />
           </div>
        </section>

        <AiRuleSafetyWarningPanel trigger={trigger} instruction={instruction} />

        {/* Submit Actions */}
        <div className="flex justify-end pt-4 border-t border-line mt-2">
          <WriteButton
             type="submit"
             disabled={!name.trim() || !trigger.trim() || !instruction.trim() || action.isBusy()}
             className={buttonClasses("brand", "disabled:cursor-not-allowed")}
          >
             {action.isBusy() ? <Loader2 className="w-4 h-4 animate-spin" /> : <BrainCircuit className="w-4 h-4" />}
             <span>{t("create")}</span>
          </WriteButton>
        </div>
      </form>
    </div>
  );
}
