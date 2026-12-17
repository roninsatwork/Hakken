"use client";

import { useState } from "react";
import type { ComponentType } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useRouter } from "next/navigation";
import { Wrench, Loader2, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";

type ToolRole = "ADMIN" | "SUPER_ADMIN";
type ToolSideEffectLevel = "READ" | "WRITE" | "DESTRUCTIVE" | "EXTERNAL";

type ToolDraft = {
  /** What the assistant is offered this tool as. The box on screen asks for this. */
  modelName: string;
  description: string;
  handlerMapping: string;
  requiredRole: ToolRole;
  inputSchema: string;
  outputSchema: string;
  sideEffectLevel: ToolSideEffectLevel;
  confirmationRequired: boolean;
  isActive: boolean;
};

function createToolDraft(tool: Doc<"aiTools">): ToolDraft {
  return {
    modelName: tool.modelName ?? "",
    description: tool.description,
    handlerMapping: tool.handlerMapping,
    requiredRole: tool.requiredRole,
    inputSchema: tool.inputSchema || "",
    outputSchema: tool.outputSchema || "",
    sideEffectLevel: tool.sideEffectLevel || "READ",
    confirmationRequired: tool.confirmationRequired ?? false,
    isActive: tool.isActive ?? true,
  };
}

type EditToolContentProps = {
  RuleCheckboxes: ComponentType<ToolRuleCheckboxesProps>;
  tool: Doc<"aiTools">;
  toolId: Id<"aiTools">;
};

export type ToolRuleCheckboxesProps = {
  confirmationRequired: boolean;
  isActive: boolean;
  onConfirmationRequiredChange: (checked: boolean) => void;
  onIsActiveChange: (checked: boolean) => void;
};

export default function EditToolContent({ RuleCheckboxes, tool, toolId }: EditToolContentProps) {
  const t = useTranslations("admin.aiTools.edit");
  const tFields = useTranslations("admin.aiTools.new.fields");
  const router = useRouter();
  const updateTool = useMutation(api.aiTools.updateTool);
  const deleteTool = useMutation(api.aiTools.deleteTool);
  const action = useAdminAction({ scope: "admin-ai-tools-edit" });
  // Delete lives here, on the tool's own page, behind a yes or no: the shelf's rows open this page (the row rule).
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const handleDelete = async () => {
    setDeleteError("");
    const outcome = await action.run(() => deleteTool({ id: toolId }), {
      key: "delete",
      suppressErrorToast: true,
      fallbackMessage: t("deleteFailed"),
    });
    if (outcome.ok) router.push("/admin/ai/tools");
    else if (outcome.message) setDeleteError(outcome.message);
  };

  const [draft, setDraft] = useState<ToolDraft | null>(null);

  const updateDraft = (updates: Partial<ToolDraft>) => {
    if (!tool) return;
    setDraft((current) => ({ ...(current ?? createToolDraft(tool)), ...updates }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tool) return;
    const form = draft ?? createToolDraft(tool);
    if (!form.modelName.trim() || !form.description.trim() || !form.handlerMapping.trim() || action.isBusy()) return;

    const outcome = await action.run(
      () =>
        updateTool({
          id: toolId,
          // One box on screen, two fields behind it: the assistant's name for
          // this tool, and the label shown in lists. An administrator should not
          // have to type the same words twice; a friendlier label can be edited
          // later without touching what the assistant calls it.
          modelName: form.modelName.trim(),
          name: form.modelName.trim(),
          description: form.description.trim(),
          handlerMapping: form.handlerMapping.trim(),
          requiredRole: form.requiredRole,
          inputSchema: form.inputSchema.trim() || undefined,
          outputSchema: form.outputSchema.trim() || undefined,
          sideEffectLevel: form.sideEffectLevel,
          confirmationRequired: form.confirmationRequired,
          isActive: form.isActive,
        }),
      { fallbackMessage: t("saveFailed") },
    );

    if (outcome.ok) router.push(`/admin/ai/tools`);
  };

  const form = draft ?? createToolDraft(tool);

  return (
    <div className="flex flex-col gap-6 w-full pb-12">
      <DetailHeader
        back={{ label: t("back"), href: "/admin/ai/tools" }}
        icon={<Wrench className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        action={
          <WriteButton type="button" className={buttonClasses("destructive")} onClick={() => setConfirmingDelete(true)}>
            <Trash2 className="h-4 w-4" />
            {t("delete")}
          </WriteButton>
        }
      />

      <ConfirmationModal
        isOpen={confirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        title={t("deleteTitle")}
        cancelLabel={t("deleteKeep")}
        confirmLabel={t("delete")}
        isSubmitting={action.isBusy("delete")}
        onConfirm={() => void handleDelete()}
        error={deleteError || undefined}
      >
        <p className="text-[13px] leading-relaxed text-secondary">{t("deleteBody", { name: tool.name })}</p>
      </ConfirmationModal>

      <form onSubmit={handleSubmit} className="flex flex-col gap-10 flex-1 relative max-w-4xl">
        
        <section className="flex flex-col gap-4">
           {/* Read-Only Identity Tag. It used to end in a pulsing dot that
               said nothing about the tool, so it went with the pill. */}
           <SectionBar number={1} title={t("sectionName")} action={<TagLabel>{t("idTag", { id: toolId.slice(0, 8) })}</TagLabel>} />
           
           <div className="ml-1">
             <Field
               label={tFields("name.label")}
               hint={tFields("name.help")}
               value={form.modelName}
               onChange={(e) => updateDraft({ modelName: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
               placeholder={tFields("name.placeholder")}
             />
           </div>
        </section>

        <section className="flex flex-col gap-4">
           <SectionBar number={2} title={t("sectionDoes")} />

           <div className="ml-1">
             <TextAreaField
               label={tFields("description.label")}
               value={form.description}
               onChange={(e) => updateDraft({ description: e.target.value })}
               placeholder={tFields("description.placeholder")}
               className="min-h-[150px] resize-y"
               spellCheck={false}
             />
           </div>
        </section>

        <section className="flex flex-col gap-4">
           <SectionBar number={3} title={t("sectionRuns")} />

           <div className="ml-1">
             <Field
               label={tFields("handler.label")}
               value={form.handlerMapping}
               onChange={(e) => updateDraft({ handlerMapping: e.target.value })}
               placeholder={tFields("handler.placeholder")}
               className="font-mono"
             />
           </div>
        </section>

        <section className="flex flex-col gap-4">
           <SectionBar number={4} title={t("sectionWho")} />
           
           <div className="ml-1">
             <Select
               aria-label={t("sectionWho")}
               value={form.requiredRole}
               onChange={(next) => ((next) => updateDraft({ requiredRole: next }))(next as typeof form.requiredRole)}
               className="w-full max-w-[320px]"
             >
               {([
                 { value: "ADMIN", label: t("roleAdmin") },
                 { value: "SUPER_ADMIN", label: t("roleSystemAdmin") },
               ]).map((option) => (
                 <option key={option.value} value={option.value}>{option.label}</option>
               ))}
             </Select>
           </div>
        </section>

        <section className="flex flex-col gap-4">
           <SectionBar number={5} title={t("sectionRules")} />

           <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 ml-1">
             <div className="flex flex-col gap-2">
               <FieldLabel htmlFor="tool-side-effect">{t("sideEffectLabel")}</FieldLabel>
               <Select
                 id="tool-side-effect"
                 value={form.sideEffectLevel}
                 onChange={(next) => updateDraft({ sideEffectLevel: next as ToolSideEffectLevel })}
                 className="w-full"
               >
                 <option value="READ">{t("sideEffectRead")}</option>
                 <option value="WRITE">{t("sideEffectWrite")}</option>
                 <option value="DESTRUCTIVE">{t("sideEffectDestructive")}</option>
                 <option value="EXTERNAL">{t("sideEffectExternal")}</option>
               </Select>
             </div>

             <div className="flex flex-col gap-3">
               <RuleCheckboxes
                 confirmationRequired={form.confirmationRequired}
                 isActive={form.isActive}
                 onConfirmationRequiredChange={(checked) => updateDraft({ confirmationRequired: checked })}
                 onIsActiveChange={(checked) => updateDraft({ isActive: checked })}
               />
             </div>
           </div>
        </section>

        <section className="flex flex-col gap-4">
           <SectionBar number={6} title={t("sectionInOut")} />

           <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 ml-1">
             <TextAreaField
               label={t("inputLabel")}
               value={form.inputSchema}
               onChange={(e) => updateDraft({ inputSchema: e.target.value })}
               placeholder='{"type":"object","properties":{}}'
               className="min-h-[180px] resize-y font-mono text-[12px]"
               spellCheck={false}
             />
             <TextAreaField
               label={t("outputLabel")}
               value={form.outputSchema}
               onChange={(e) => updateDraft({ outputSchema: e.target.value })}
               placeholder={t("outputPlaceholder")}
               className="min-h-[180px] resize-y font-mono text-[12px]"
               spellCheck={false}
             />
           </div>
        </section>

        {/* Submit Actions */}
        <div className="flex justify-end pt-6 border-t border-line mt-4">
          <WriteButton
            type="submit"
	            disabled={!form.modelName.trim() || !form.description.trim() || !form.handlerMapping.trim() || action.isBusy()}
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
