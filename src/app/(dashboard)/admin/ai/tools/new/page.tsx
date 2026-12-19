"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { Wrench, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";

type ToolSideEffectLevel = "READ" | "WRITE" | "DESTRUCTIVE" | "EXTERNAL";

export default function RegisterToolPage() {
  const router = useRouter();
  const t = useTranslations("admin.aiTools.new");
  const createTool = useMutation(api.aiTools.createTool);
  const action = useAdminAction({ scope: "admin-ai-tools-new" });

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [handlerMapping, setHandlerMapping] = useState("");
  const [requiredRole, setRequiredRole] = useState<"ADMIN" | "SUPER_ADMIN">("ADMIN");
  const [sideEffectLevel, setSideEffectLevel] = useState<ToolSideEffectLevel>("READ");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [inputSchema, setInputSchema] = useState('{\n  "type": "object",\n  "properties": {}\n}');
  const [outputSchema, setOutputSchema] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim() || !handlerMapping.trim() || action.isBusy()) return;

    const outcome = await action.run(
      () =>
        createTool({
          // One box on screen, two fields behind it: the assistant's name for
          // this tool, and the label shown in lists. An administrator should not
          // have to type the same words twice; a friendlier label can be edited
          // later without touching what the assistant calls it.
          modelName: name.trim(),
          name: name.trim(),
          description: description.trim(),
          handlerMapping: handlerMapping.trim(),
          requiredRole,
          sideEffectLevel,
          confirmationRequired,
          isActive,
          inputSchema: inputSchema.trim() || undefined,
          outputSchema: outputSchema.trim() || undefined,
        }),
      { fallbackMessage: t("createFailed") },
    );

    if (outcome.ok) router.push("/admin/ai/tools");
  };

  return (
    <div className="flex flex-col gap-6 w-full pb-12">
      <DetailHeader
        back={{ label: t("back"), href: "/admin/ai/tools" }}
        icon={<Wrench className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1 relative max-w-[1200px]">
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          
          {/* Left Column */}
          <div className="flex flex-col gap-8">
            <Field
              label={t("fields.name.label")}
              hint={t("fields.name.help")}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
              placeholder={t("fields.name.placeholder")}
            />

            <Field
              label={t("fields.handler.label")}
              value={handlerMapping}
              onChange={(e) => setHandlerMapping(e.target.value)}
              placeholder={t("fields.handler.placeholder")}
              className="font-mono"
            />

            <div className="flex flex-col gap-2">
              <FieldLabel>{t("fields.role.label")}</FieldLabel>
              <Select
                aria-label={t("fields.role.label")}
                value={requiredRole}
                onChange={(next) => (setRequiredRole)(next as typeof requiredRole)}
                className="w-full max-w-[320px]"
              >
                {([
                  { value: "ADMIN", label: t("fields.role.admin") },
                  { value: "SUPER_ADMIN", label: t("fields.role.systemAdmin") },
                ]).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <FieldLabel htmlFor="tool-side-effect">{t("fields.sideEffect.label")}</FieldLabel>
                <Select
                  id="tool-side-effect"
                  value={sideEffectLevel}
                  onChange={(next) => setSideEffectLevel(next as ToolSideEffectLevel)}
                  className="w-full"
                >
                  <option value="READ">{t("fields.sideEffect.read")}</option>
                  <option value="WRITE">{t("fields.sideEffect.write")}</option>
                  <option value="DESTRUCTIVE">{t("fields.sideEffect.destructive")}</option>
                  <option value="EXTERNAL">{t("fields.sideEffect.external")}</option>
                </Select>
              </div>

              <div className="flex flex-col gap-3">
                <FieldLabel>{t("fields.gates.label")}</FieldLabel>
                <Checkbox
                  label={t("fields.gates.requireApproval")}
                  checked={confirmationRequired}
                  onChange={setConfirmationRequired}
                />
                <Checkbox
                  label={t("fields.gates.active")}
                  checked={isActive}
                  onChange={setIsActive}
                />
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="flex flex-col gap-5 relative group h-full">
            <TextAreaField
              label={t("fields.description.label")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("fields.description.placeholder")}
              className="min-h-[150px] resize-y"
              spellCheck={false}
            />

            <div className="grid grid-cols-1 gap-5">
              <TextAreaField
                label={t("fields.inputSchema.label")}
                value={inputSchema}
                onChange={(e) => setInputSchema(e.target.value)}
                className="min-h-[130px] resize-y font-mono text-[12px]"
                spellCheck={false}
              />
              <TextAreaField
                label={t("fields.outputSchema.label")}
                value={outputSchema}
                onChange={(e) => setOutputSchema(e.target.value)}
                placeholder='Optional: {"type":"object","properties":{}}'
                className="min-h-[110px] resize-y font-mono text-[12px]"
                spellCheck={false}
              />
            </div>
          </div>

        </div>

        {/* Submit Actions */}
        <div className="flex justify-end pt-6 border-t border-line mt-2">
          <WriteButton
            type="submit"
            disabled={!name.trim() || !description.trim() || !handlerMapping.trim() || action.isBusy()}
            className={buttonClasses("brand", "disabled:cursor-not-allowed")}
          >
             {action.isBusy() ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
            <span>{t("submit")}</span>
          </WriteButton>
        </div>
      </form>
    </div>
  );
}
