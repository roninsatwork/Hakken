"use client";

import { Select } from "@/src/ui/components/screens/Select";

import { useState } from "react";
import type { FormEvent } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { BrainCircuit, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { AiRuleSafetyWarningPanel } from "@/src/app/(dashboard)/admin/_components/AiRuleSafetyWarning";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";


// Catalogue keys for the four priority tiers, relative to `ai.rules.form`.
const PRIORITY_LABEL_KEYS = {
  LOW: "priority.LOW",
  NORMAL: "priority.NORMAL",
  HIGH: "priority.HIGH",
  CRITICAL: "priority.CRITICAL",
} as const;

export default function NewRulePage() {
  const t = useTranslations("ai.rules.form");
  const router = useRouter();
  const createRule = useMutation(api.aiRules.createRule);
  const action = useAdminAction({ scope: "admin-ai-rules-new" });

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("");
  const [instruction, setInstruction] = useState("");
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "HIGH" | "CRITICAL">("NORMAL");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !instruction.trim() || action.isBusy()) return;

    const outcome = await action.run(
      () =>
        createRule({
          name: name.trim(),
          trigger: trigger.trim(),
          instruction: instruction.trim(),
          priority,
          isActive: true,
        }),
      { fallbackMessage: t("createFailed") },
    );

    if (outcome.ok) router.push("/admin/ai/rules");
  };

  return (
    <div className="flex flex-col gap-6 w-full pb-12">
      <DetailHeader
        back={{ label: t("back"), href: "/admin/ai/rules" }}
        icon={<BrainCircuit className="w-6 h-6 text-brand" />}
        title={t("newTitle")}
        description={t("newSubtitle")}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1 relative max-w-4xl">
        
        {/* Name Block */}
        <section className="flex flex-col gap-3">
           <SectionBar number={1} title={t("sectionName")} />

           <div className="ml-1">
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
        <section className="flex flex-col gap-3">
           <SectionBar number={2} title={t("sectionTrigger")} />

           <div className="ml-1">
             <Field
               label={t("triggerLabel")}
               value={trigger}
               onChange={(e) => setTrigger(e.target.value)}
               placeholder={t("triggerPlaceholder")}
             />
           </div>
        </section>

        {/* Priority Block */}
        <section className="flex flex-col gap-3">
           <SectionBar number={3} title={t("sectionPriority")} />
           
           {/* The kit's four-way choice: the words say which is picked, never a colour alone. */}
           <div className="ml-1">
             <Select
               aria-label={t("sectionPriority")}
               value={priority}
               onChange={(next) => (setPriority)(next as typeof priority)}
               className="w-full max-w-[320px]"
             >
               {((["LOW", "NORMAL", "HIGH", "CRITICAL"] as const).map((p) => ({ value: p, label: t(PRIORITY_LABEL_KEYS[p]) }))).map((option) => (
                 <option key={option.value} value={option.value}>{option.label}</option>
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
        <div className="flex justify-end pt-6 border-t border-line mt-4">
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
