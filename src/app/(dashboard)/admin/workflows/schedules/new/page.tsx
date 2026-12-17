"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  Timer,
  CheckCircle2
} from "lucide-react";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel, Switch } from "@/src/ui/components/screens/SettingsCard";
import { useTranslations } from "next-intl";
import ScheduleBuilder from "@/src/app/(dashboard)/admin/_components/ScheduleBuilder";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field } from "@/src/ui/components/screens/Field";
import { InlineSearchInput } from "@/src/ui/components/screens/Table";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import {
  createDefaultScheduleDraft,
  serializeScheduleDraft,
  validateScheduleDraft,
} from "@/src/app/(dashboard)/admin/_lib/scheduleConfig";

type PayloadType = "workflow" | "agent";
type WorkflowRow = Doc<"workflows">;
type AgentRow = Doc<"agents">;

const loadScheduleErrorDialog = () =>
  import("./ScheduleErrorDialog").then((module) => module.ScheduleErrorDialog);
const ScheduleErrorDialog = dynamic(loadScheduleErrorDialog);

type ScheduleFormData = {
  name: string;
  workflowId: Id<"workflows"> | "";
  agentId: Id<"agents"> | "";
};

export default function NewSchedulePage() {
  const router = useRouter();
  const t = useTranslations('admin.workflows.schedules.editor');
  const tCommon = useTranslations('common');

  const workflows = (useQuery(api.workflows.list) || []) as WorkflowRow[];
  const agents = (useQuery(api.agents.list) || []) as AgentRow[];
  const createSchedule = useMutation(api.scheduler.createSchedule);
  const action = useAdminAction({ scope: "admin-schedule-editor" });

  const [payloadType, setPayloadType] = useState<PayloadType>("agent"); // matched screenshot
  
  const [formData, setFormData] = useState<ScheduleFormData>({
    name: "",
    workflowId: "",
    agentId: "",
  });

  const [scheduleDraft, setScheduleDraft] = useState(() => createDefaultScheduleDraft());

  const [searchQuery, setSearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [errorModal, setErrorModal] = useState("");

  const showError = (message: string) => {
    void loadScheduleErrorDialog();
    setErrorModal(message);
  };

  const filteredWorkflows = workflows.filter((w) =>
    w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (w.description || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredAgents = agents.filter((a) =>
    a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (a.description || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const choosePayload = (next: PayloadType) => {
    setPayloadType(next);
    setFormData((p) => (next === "workflow" ? { ...p, agentId: "" } : { ...p, workflowId: "" }));
    setSearchQuery("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payloadType === "workflow" && !formData.workflowId) {
      showError(t('errors.noWorkflow'));
      return;
    }
    if (payloadType === "agent" && !formData.agentId) {
      showError(t('errors.noWorkflow')); // Maps to generic no payload text
      return;
    }

    const scheduleError = validateScheduleDraft(scheduleDraft);
    if (scheduleError) {
      showError(t(`errors.${scheduleError}`));
      return;
    }

    setIsSubmitting(true);

    const outcome = await action.run(
      () => createSchedule({
        name: formData.name,
        workflowId: formData.workflowId || undefined,
        agentId: formData.agentId || undefined,
        intervalStr: serializeScheduleDraft(scheduleDraft),
        isActive
      }),
      { suppressErrorToast: true, fallbackMessage: t('createFailed') },
    );

    if (outcome.ok) {
      router.push("/admin/workflows/schedules");
      return;
    }
    if (outcome.message) {
      showError(outcome.message);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">

      {/* Header */}
      <DetailHeader
        back={{ label: tCommon('actions.back'), href: "/admin/workflows/schedules" }}
        icon={<Timer className="w-6 h-6 text-brand" />}
        title={t('createTitle')}
        description={t('description')}
        action={
          /* On or paused, said in words beside the kit's switch. */
          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end gap-0.5 text-right">
              <span className="text-[13px] font-medium text-foreground">{isActive ? t('status.armed') : t('status.paused')}</span>
              <span className="text-[12px] text-secondary">{isActive ? t('status.armedDesc') : t('status.pausedDesc')}</span>
            </div>
            <Switch
              label={isActive ? t('status.armed') : t('status.paused')}
              checked={isActive}
              onChange={(next) => setIsActive(next)}
            />
          </div>
        }
      />

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 flex-1 relative w-full pt-2">

        {/* Core Settings Block */}
        <section className="flex flex-col gap-4">

          <div className="flex flex-col gap-3 ml-1">
            <Field
              label={t('fields.name.label')}
              required
              autoFocus
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder={t('fields.name.placeholder')}
            />
          </div>
        </section>

        <div className="my-1 w-full border-t border-line" />

        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 ml-1">
            {/* A drop-down, never a pair of buttons that switch (AGENTS.md, "No view switches"). */}
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="schedule-payload">{t('fields.payload.label')}</FieldLabel>
              <Select
                id="schedule-payload"
                value={payloadType}
                onChange={(value) => choosePayload(value as PayloadType)}
                className="w-full sm:max-w-[380px]"
                selectClassName="h-[38px]"
              >
                <option value="workflow">{t('fields.payload.workflowGraph')}</option>
                <option value="agent">{t('fields.payload.autonomousAgent')}</option>
              </Select>
            </div>

            {/* Workflow Mode */}
            {payloadType === "workflow" && (
              formData.workflowId ? (
                // Selected State
                <div className="flex items-center justify-between gap-4 border border-line p-4">
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                      {workflows.find((w) => w._id === formData.workflowId)?.name}
                    </span>
                    <span className="text-[12px] text-secondary">{t('fields.workflow.selectedDesc')}</span>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setFormData({ ...formData, workflowId: "" })}
                  >
                    {t('fields.workflow.change')}
                  </Button>
                </div>
              ) : (
                // Search & Select State
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3 border border-line-control px-3 py-2 transition-colors focus-within:border-brand/50">
                    <InlineSearchInput
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder={t('fields.workflow.searchPlaceholder')}
                    />
                  </div>

                  <div className="flex max-h-[220px] flex-col divide-y divide-line-faint overflow-y-auto border border-line custom-scrollbar">
                    {filteredWorkflows.map((w) => (
                      <div
                        key={w._id}
                        onClick={() => { setFormData({ ...formData, workflowId: w._id }); setSearchQuery(""); }}
                        className="flex cursor-pointer flex-col gap-0.5 px-4 py-2 transition-colors hover:bg-foreground/[0.03]"
                      >
                        <span className="text-[13px] font-medium text-foreground">{w.name}</span>
                        <span className="text-[12px] text-muted line-clamp-1">{w.description || t('fields.workflow.noDescription')}</span>
                      </div>
                    ))}
                    {filteredWorkflows.length === 0 && (
                      <div className="py-6 text-center text-muted text-[13px]">
                        {t('fields.workflow.noWorkflows')}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {/* Agent Mode */}
            {payloadType === "agent" && (
              formData.agentId ? (
                // Selected Agent State (matching screenshot style)
                <div className="flex items-center justify-between gap-4 border border-line p-4">
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                      {agents.find((a) => a._id === formData.agentId)?.name}
                    </span>
                    <span className="text-[12px] text-secondary">{t('fields.agent.selectedDesc')}</span>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setFormData({ ...formData, agentId: "" })}
                  >
                    {t('fields.agent.change')}
                  </Button>
                </div>
              ) : (
                // Search & Select Agent State
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3 border border-line-control px-3 py-2 transition-colors focus-within:border-brand/50">
                    <InlineSearchInput
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder={t('fields.agent.searchPlaceholder')}
                    />
                  </div>

                  <div className="flex max-h-[220px] flex-col divide-y divide-line-faint overflow-y-auto border border-line custom-scrollbar">
                    {filteredAgents.map((a) => (
                      <div
                        key={a._id}
                        onClick={() => { setFormData({ ...formData, agentId: a._id }); setSearchQuery(""); }}
                        className="flex cursor-pointer flex-col gap-0.5 px-4 py-2 transition-colors hover:bg-foreground/[0.03]"
                      >
                        <span className="text-[13px] font-medium text-foreground">{a.name}</span>
                        <span className="text-[12px] text-muted line-clamp-1">{a.description || t('fields.agent.noDescription')}</span>
                      </div>
                    ))}
                    {filteredAgents.length === 0 && (
                      <div className="py-6 text-center text-muted text-[13px]">
                        {t('fields.agent.noAgents')}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

          </div>
        </section>

        <div className="my-1 w-full border-t border-line" />

        <section className="ml-1">
          <ScheduleBuilder
            draft={scheduleDraft}
            onChange={setScheduleDraft}
            targetKind={payloadType}
          />
        </section>

        {/* Action Belt */}
        <div className="mt-2 flex items-center justify-end border-t border-line pt-4">
          <div className="flex items-center">
            <Button
              variant="outline"
              onClick={() => router.push("/admin/workflows/schedules")}
              className="mr-3"
              disabled={isSubmitting}
            >
              {t('actions.cancel')}
            </Button>
            <WriteButton
              type="submit"
              disabled={isSubmitting || (payloadType === "workflow" ? !formData.workflowId : !formData.agentId) || !formData.name}
              className={buttonClasses("brand", "disabled:cursor-not-allowed")}
            >
              {isSubmitting ? t('actions.deploying') : t('actions.deploy')}
              {!isSubmitting && <Timer className="w-4 h-4" />}
            </WriteButton>
          </div>
        </div>

      </form>

      {errorModal && (
        <ScheduleErrorDialog
          dismissLabel={tCommon('actions.dismiss')}
          message={errorModal}
          onClose={() => setErrorModal("")}
          title={t('errors.configError')}
        />
      )}
    </div>
  );
}
