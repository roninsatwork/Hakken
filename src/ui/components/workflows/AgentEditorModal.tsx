import { useMemo, useState } from "react";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Bot, Wand2, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import type { WorkflowCanvasEdge, WorkflowCanvasNode, WorkflowNodeUpdateHandler } from "./types";
import { Button } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { useAdminAction } from "@/src/hooks/useAdminAction";

type ReasoningEffort = "LOW" | "MEDIUM" | "HIGH";
type ModelSelectionMode = "inherit" | "override";

type AgentEditorFormData = {
  name: string;
  systemPrompt: string;
  inputSchema: string;
  outputSchema: string;
  modelId: string;
  modelSelectionMode: ModelSelectionMode;
  thinkingMode: boolean;
  reasoningEffort: ReasoningEffort;
  allowInternetAccess: boolean;
  temperature: number | string;
  _inputMapping: string;
  _inputTemplate: string;
  _inputFields: string;
  _outputFields: string;
  selectedSkillIds: Array<Id<"agentSkills">>;
};

type JsonSchemaObject = {
  properties?: Record<string, unknown>;
};

function deriveCSVFromSchema(schemaStr: string) {
  try {
    const parsed = JSON.parse(schemaStr) as JsonSchemaObject;
    return Object.keys(parsed.properties || {}).join(", ");
  } catch { return ""; }
}

const AUTO_CONFIGURE_KEY = "auto-configure";
const SAVE_KEY = "save-agent";
const PROMOTE_KEY = "promote";

type AgentEditorModalProps = {
  node: WorkflowCanvasNode | null;
  allNodes?: WorkflowCanvasNode[];
  edges?: WorkflowCanvasEdge[];
  onClose: () => void;
  onUpdateNode: WorkflowNodeUpdateHandler;
};


export function AgentEditorModal({ node, allNodes = [], edges = [], onClose, onUpdateNode }: AgentEditorModalProps) {
  const { platformName } = useSystemSettings();
  const t = useTranslations('admin.workflows.designer.editor');
  const tAlerts = useTranslations('admin.workflows.designer.alerts');
  const tDesigner = useTranslations('admin.workflows.designer');
  const tCommon = useTranslations('common');

  const getUpstreamNodes = (): WorkflowCanvasNode[] => {
    if (!node?.id) return [];
    const upstreamIds = new Set<string>();
    const queue = [node.id];
    while (queue.length > 0) {
      const current = queue.shift();
      const incoming = edges.filter((e) => e.target === current).map((e) => e.source);
      for (const id of incoming) {
        if (!upstreamIds.has(id)) {
          upstreamIds.add(id);
          queue.push(id);
        }
      }
    }
    return allNodes.filter((n) => upstreamIds.has(n.id));
  };

  const upstreamNodes = getUpstreamNodes();

  const agentId = node?.data?._agentId;
  const agent = useQuery(api.agents.get, agentId ? { id: agentId } : "skip");
  const activeSkillsData = useQuery(api.agentSkills.getActiveSkills);
  const activeSkills = useMemo(() => activeSkillsData ?? [], [activeSkillsData]);
  const existingSkillBindingsData = useQuery(api.agentSkills.getForAgent, agentId ? { agentId } : "skip");
  const existingSkillBindings = useMemo(() => existingSkillBindingsData ?? [], [existingSkillBindingsData]);
  const activeModelsData = useQuery(api.aiModels.getActiveModels, { useCase: "workflow" });
  const activeModels = useMemo(() => activeModelsData ?? [], [activeModelsData]);
  const defaultModelId = useMemo(() => activeModels.find((m) => m.isDefault)?.modelId || "", [activeModels]);
  const params = useParams();

  const updateAgent = useMutation(api.agents.updateAgent);
  const createInlineAgent = useMutation(api.agents.createInlineAgent);
  const promoteToGlobal = useMutation(api.agents.promoteToGlobal);
  const bindSkillToAgent = useMutation(api.agentSkills.bindSkillToAgent);
  const unbindSkillFromAgent = useMutation(api.agentSkills.unbindSkillFromAgent);
  const action = useAdminAction({ scope: "admin-workflow-agent-editor" });

  const [formData, setFormData] = useState<AgentEditorFormData>({
    name: "",
    systemPrompt: "",
    inputSchema: "",
    outputSchema: "",
    modelId: defaultModelId,
    modelSelectionMode: "inherit",
    thinkingMode: false,
    reasoningEffort: "MEDIUM",
    allowInternetAccess: false,
    temperature: 1.0,
    _inputMapping: "",
    _inputTemplate: "",
    _inputFields: "",
    _outputFields: "",
    selectedSkillIds: [],
  });
  const [activeTab, setActiveTab] = useState<'IDENTITY' | 'MAPPING'>('MAPPING');
  const [isDeveloperMode, setIsDeveloperMode] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);

  const isGenerating = action.isBusy(AUTO_CONFIGURE_KEY);
  const isSaving = action.isBusy(SAVE_KEY);

  const generateConfig = useAction(api.workflowNodeConfig.generateNodeConfig);

  // Adopted during render rather than in an effect, per the React docs on
  // deriving state from props. The sentinel is the pair of ids the form is
  // seeded from — this agent and this canvas node — because Convex and the
  // canvas both hand back new objects for records that have not changed, and
  // keying on those objects re-seeded the editor over whatever was being typed.
  // The platform's default model and the skill bindings arrive from their own
  // queries, which can land after the agent does, so the seed waits for them as
  // the agent settings screen waits: seeding without them meant a second seed a
  // moment later that threw away anything typed in between.
  const seedKey = agent && node ? `${agent._id}:${node.id}` : null;
  const seedInputsReady =
    (Boolean(agent?.modelId) || activeModelsData !== undefined)
    && existingSkillBindingsData !== undefined;

  const [seenSeedKey, setSeenSeedKey] = useState<string | null>(null);

  if (agent && node && seedInputsReady && seenSeedKey !== seedKey) {
    const bindingSkillIds = existingSkillBindings.map((row) => row.skill._id);
    const nodeSkillIds = node.data?._skillIds ?? [];
    setSeenSeedKey(seedKey);
    setFormData({
      name: agent.name || "",
      systemPrompt: agent.systemPrompt || "",
      inputSchema: agent.inputSchema || "",
      outputSchema: agent.outputSchema || "",
      modelId: agent.modelId || defaultModelId,
      modelSelectionMode: agent.modelSelectionMode || "override",
      thinkingMode: agent.thinkingMode || false,
      reasoningEffort: agent.reasoningEffort || "MEDIUM",
      allowInternetAccess: agent.allowInternetAccess || false,
      temperature: agent.temperature ?? 1.0,
      _inputMapping: typeof node.data?._inputMapping === 'object' ? JSON.stringify(node.data._inputMapping, null, 2) : node.data?._inputMapping || "",
      _inputTemplate: node.data?._inputTemplate || "",
      _inputFields: agent.inputSchema ? deriveCSVFromSchema(agent.inputSchema) : "",
      _outputFields: agent.outputSchema ? deriveCSVFromSchema(agent.outputSchema) : "",
      selectedSkillIds: Array.from(new Set([...bindingSkillIds, ...nodeSkillIds])),
    });
  }

  const createSchemaFromCSV = (csv: string) => {
    const fields = csv.split(',').map(f => f.trim()).filter(Boolean);
    if (fields.length === 0) return "";
    const properties: Record<string, { type: "string" }> = {};
    fields.forEach(f => properties[f] = { type: "string" });
    return JSON.stringify({ type: "object", properties }, null, 2);
  };

  const selectedSkillNames = useMemo(() => {
    const nameById = new Map<string, string>();
    for (const skill of activeSkills) nameById.set(skill._id, skill.name);
    for (const row of existingSkillBindings) nameById.set(row.skill._id, row.skill.name);
    return formData.selectedSkillIds.map((skillId) => nameById.get(skillId)).filter((name): name is string => Boolean(name));
  }, [activeSkills, existingSkillBindings, formData.selectedSkillIds]);

  const toggleSkill = (skillId: Id<"agentSkills">) => {
    setFormData((current) => ({
      ...current,
      selectedSkillIds: current.selectedSkillIds.includes(skillId)
        ? current.selectedSkillIds.filter((id) => id !== skillId)
        : [...current.selectedSkillIds, skillId],
    }));
  };

  const handleAutoConfigure = async () => {
	    if (!node) return;
	    if (!aiPrompt.trim() || isGenerating) return;
    setFeedbackMessage("");

    const outcome = await action.run(
      () => generateConfig({
        prompt: aiPrompt,
        nodeType: node.type,
        availableNodes: upstreamNodes.map((n) => ({
          id: n.id,
          type: n.type,
          label: n.data?.label
        }))
      }),
      { key: AUTO_CONFIGURE_KEY, suppressErrorToast: true, fallbackMessage: tAlerts('autoConfigureFailed') },
    );

    if (!outcome.ok) {
      if (outcome.message) setFeedbackMessage(outcome.message);
      return;
    }

    const result = outcome.data;
    setFormData({
       ...formData,
       _inputMapping: result.mapping ? result.mapping.trim() : "",
       _inputTemplate: result.template ? result.template.trim() : "",
       name: result.agentName || formData.name,
       systemPrompt: result.agentSystemPrompt || formData.systemPrompt,
       _inputFields: result.agentInputFields || formData._inputFields,
       _outputFields: result.agentOutputFields || formData._outputFields,
       allowInternetAccess: result.agentAllowInternet !== undefined ? result.agentAllowInternet : formData.allowInternetAccess,
    });
    setAiPrompt("");
    setIsDeveloperMode(true);
  };

  const handleSave = async (e: React.FormEvent) => {
	    e.preventDefault();
	    if (!node) return;
    setFeedbackMessage("");

    const outcome = await action.run(
      async () => {
        let targetAgentId = agentId;
        if (!targetAgentId) {
           targetAgentId = await createInlineAgent({ workflowId: params.id as Id<"workflows"> });
        }

        const generatedInputSchema = formData._inputFields ? createSchemaFromCSV(formData._inputFields) : formData.inputSchema;
        const generatedOutputSchema = formData._outputFields ? createSchemaFromCSV(formData._outputFields) : formData.outputSchema;

        await updateAgent({
          id: targetAgentId,
          name: formData.name,
          systemPrompt: formData.systemPrompt,
          inputSchema: generatedInputSchema,
          outputSchema: generatedOutputSchema,
          modelSelectionMode: formData.modelSelectionMode,
          ...(formData.modelSelectionMode === "override" ? { modelId: formData.modelId } : {}),
          thinkingMode: formData.thinkingMode,
          reasoningEffort: formData.reasoningEffort,
          allowInternetAccess: formData.allowInternetAccess,
          temperature: parseFloat(String(formData.temperature)),
        });

        for (const skillId of formData.selectedSkillIds) {
          await bindSkillToAgent({
            agentId: targetAgentId,
            skillId,
            isEnabled: true,
            seedEvalFixtures: false,
          });
        }
        const selectedSkillIdSet = new Set(formData.selectedSkillIds);
        for (const row of existingSkillBindings) {
          if (!selectedSkillIdSet.has(row.skill._id)) {
            await unbindSkillFromAgent({ bindingId: row.binding._id });
          }
        }

        return { targetAgentId, generatedInputSchema, generatedOutputSchema };
      },
      { key: SAVE_KEY, suppressErrorToast: true, fallbackMessage: tAlerts('saveAgentFailed') },
    );

    if (!outcome.ok) {
      if (outcome.message) setFeedbackMessage(outcome.message);
      return;
    }

    let parsedMapping = formData._inputMapping;
    if (parsedMapping) {
      try { parsedMapping = JSON.parse(parsedMapping); } catch {}
    }

    // Update the visual node on the canvas too
    onUpdateNode(node.id, {
      ...node.data,
      label: formData.name,
      inputSchema: outcome.data.generatedInputSchema,
      outputSchema: outcome.data.generatedOutputSchema,
      modelId: formData.modelSelectionMode === "override" ? formData.modelId : defaultModelId,
      _agentId: outcome.data.targetAgentId,
      _inputMapping: parsedMapping,
      _inputTemplate: formData._inputTemplate,
      _skillIds: formData.selectedSkillIds,
      _skillNames: selectedSkillNames,
    });

    onClose();
	  };

	  const handlePromote = async () => {
	    if (!agent) return;
    const outcome = await action.run(() => promoteToGlobal({ id: agent._id }), {
      key: PROMOTE_KEY,
      suppressErrorToast: true,
      fallbackMessage: tAlerts('promoteFailed'),
    });

    if (outcome.ok) {
      onClose();
      return;
    }
    if (outcome.message) {
      setIsPromoteModalOpen(false);
      setFeedbackMessage(outcome.message);
    }
	  };

  if (!node) return null;
  const isLoading = Boolean(agentId) && (agent === undefined || !seedInputsReady);

	  return (
      <>
	    <HakkenModal size="xl" isOpen={!!node} onClose={onClose} title={formData.name || t('configureAgent')}>
	      {isLoading ? (
	        <LoadingBlock label={t('loading')} className="h-24" />
	      ) : (
	        <form onSubmit={handleSave} className="flex flex-col gap-6">
            {feedbackMessage && <Notice tone="problem">{feedbackMessage}</Notice>}

	          {/* Tabs, both raw on purpose: an underline tab strip, not a Button
	              variant's recipe. */}
          <div className="flex border-b border-line mb-2 w-full max-w-[400px]">
             <button
                type="button"
                onClick={() => setActiveTab('MAPPING')}
                className={`flex-1 py-3 px-4 font-medium text-[13px] transition-colors border-b-2 -mb-px flex items-center justify-center gap-2 ${activeTab === 'MAPPING' ? 'border-brand text-foreground' : 'border-transparent text-muted hover:text-foreground'}`}
             >
                <Wand2 className="w-4 h-4" aria-hidden="true" /> {t('tabs.aiConfiguration')}
             </button>
             <button
                type="button"
                onClick={() => setActiveTab('IDENTITY')}
                className={`flex-1 py-3 px-4 font-medium text-[13px] transition-colors border-b-2 -mb-px flex items-center justify-center gap-2 ${activeTab === 'IDENTITY' ? 'border-brand text-foreground' : 'border-transparent text-muted hover:text-foreground'}`}
             >
                <Bot className="w-4 h-4" aria-hidden="true" /> {t('tabs.advancedEngine')}
             </button>
          </div>

          {activeTab === 'IDENTITY' && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {/* Left Column: Core Identity & Instructions */}
              <div className="md:col-span-3 flex flex-col gap-6">
                <Field
                  label={t('identity.label')}
                  type="text"
                  required
                  value={formData.name || ""}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder={t('identity.placeholder')}
                />

                <TextAreaField
                  label={t('directives.label')}
                  value={formData.systemPrompt || ""}
                  onChange={e => setFormData({ ...formData, systemPrompt: e.target.value })}
                  rows={8}
                  className="custom-scrollbar"
                  placeholder={t('directives.placeholder')}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextAreaField
                    label={t('variables.inputLabel')}
                    value={formData._inputFields !== undefined ? formData._inputFields : formData.inputSchema || ""}
                    onChange={e => setFormData({ ...formData, _inputFields: e.target.value })}
                    rows={2}
                    className="text-[12px] custom-scrollbar"
                    placeholder={t('variables.inputPlaceholder')}
                    hint={t('variables.inputHint', { platformName })}
                  />
                  <TextAreaField
                    label={t('variables.outputLabel')}
                    value={formData._outputFields !== undefined ? formData._outputFields : formData.outputSchema || ""}
                    onChange={e => setFormData({ ...formData, _outputFields: e.target.value })}
                    rows={2}
                    className="text-[12px] custom-scrollbar"
                    placeholder={t('variables.outputPlaceholder')}
                    hint={t('variables.outputHint', { platformName })}
                  />
                </div>
              </div>

              {/* Right Column: Engine & Tools */}
              <div className="min-w-0 flex flex-col gap-6">

                <div className="flex flex-col gap-2">
                  <FieldLabel htmlFor="agent-engine-mode">{t('engine.label')}</FieldLabel>
                  <Select
                    id="agent-engine-mode"
                    value={formData.modelSelectionMode}
                    onChange={value => setFormData({ ...formData, modelSelectionMode: value as ModelSelectionMode })}
                    className="w-full"
                    selectClassName="h-[38px]"
                  >
                    <option value="inherit">{t('engine.modes.inherit')}</option>
                    <option value="override">{t('engine.modes.override')}</option>
                  </Select>
                  <Select
                    value={formData.modelId || ''}
                    onChange={value => setFormData({ ...formData, modelId: value })}
                    disabled={formData.modelSelectionMode === "inherit"}
                    aria-label={t('engine.placeholder')}
                    className="w-full"
                    selectClassName="h-[38px]"
                  >
                    <option value="" disabled>{t('engine.placeholder')}</option>
                    {activeModels.map((m) => (
                      <option key={m.modelId} value={m.modelId}>
                        {m.friendlyName || m.displayName || m.modelId} {m.isDefault && t('engine.systemDefault')}
                      </option>
                    ))}

                    {formData.modelId && activeModels.length > 0 && !activeModels.find(m => m.modelId === formData.modelId) && (
                      <option value={formData.modelId}>
                        {t('engine.legacy', { id: formData.modelId })}
                      </option>
                    )}
                  </Select>
                </div>

                <div className="flex flex-col gap-2 border border-line p-4">
                  <Checkbox
                    label={t('thinking.label')}
                    checked={formData.thinkingMode}
                    onChange={next => setFormData({ ...formData, thinkingMode: next })}
                  />
                  <FieldHint>{t('thinking.hint')}</FieldHint>
                  {formData.thinkingMode && (
                    <div className="pt-3 border-t border-line-faint mt-1 flex flex-col gap-1.5">
                      <FieldLabel htmlFor="agent-reasoning-effort">{t('thinking.effort')}</FieldLabel>
                      {/* A drop-down, never a row of buttons that switch (AGENTS.md, "No view switches"). */}
                      <Select
                        id="agent-reasoning-effort"
                        value={formData.reasoningEffort}
                        onChange={value => setFormData({ ...formData, reasoningEffort: value as ReasoningEffort })}
                        className="w-full"
                      >
                        <option value="LOW">{t('effort.low')}</option>
                        <option value="MEDIUM">{t('effort.medium')}</option>
                        <option value="HIGH">{t('effort.high')}</option>
                      </Select>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 border border-line p-4">
                  <Checkbox
                    label={t('search.label')}
                    checked={formData.allowInternetAccess}
                    onChange={next => setFormData({ ...formData, allowInternetAccess: next })}
                  />
                  <FieldHint>{t('search.hint')}</FieldHint>
                </div>

                <div className="flex flex-col gap-3 border border-line p-4">
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium text-foreground">{t('skills.label')}</span>
                    <span className="text-[12px] text-muted">{t('skills.selectedCount', { count: formData.selectedSkillIds.length })}</span>
                  </div>
                  <div className="max-h-[220px] overflow-y-auto custom-scrollbar flex flex-col divide-y divide-line-faint pr-1">
                    {activeSkills.length === 0 ? (
                      <p className="border border-line-faint px-3 py-2 text-[12px] text-secondary">
                        {t('skills.empty')}
                      </p>
                    ) : activeSkills.map((skill) => {
                      const isSelected = formData.selectedSkillIds.includes(skill._id);
                      return (
                        <div key={skill._id} className="flex flex-col gap-1 py-2">
                          <Checkbox
                            label={skill.name}
                            checked={isSelected}
                            onChange={() => toggleSkill(skill._id)}
                            className="font-medium"
                          />
                          <span className="pl-[26px] flex flex-col gap-0.5">
                            <TagLabel>{t('skills.risk', { level: skill.riskLevel.toLowerCase() })}</TagLabel>
                            <span className="line-clamp-2 text-[12px] text-secondary">{skill.description || t('skills.noDescription')}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <FieldHint>{t('skills.bindHint')}</FieldHint>
                </div>

                <div className="flex flex-col gap-2 border border-line p-4">
                  <FieldLabel htmlFor="agent-temperature">
                    {t('temperature.label', { value: Number(formData.temperature).toFixed(1) })}
                  </FieldLabel>
                  {/* The browser's own slider, kept as the brief allows; it takes the brand colour and no box. */}
                  <input
                    id="agent-temperature"
                    type="range"
                    min="0" max="2" step="0.1"
                    value={formData.temperature}
                    onChange={e => setFormData({ ...formData, temperature: e.target.value })}
                    className="w-full accent-brand"
                  />
                  <FieldHint>{t('temperature.hint')}</FieldHint>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'MAPPING' && (
             <div className="flex flex-col gap-6 w-full max-w-3xl mx-auto py-2">
                {/* A drop-down, never a pair of buttons that switch (AGENTS.md, "No view switches"). */}
                <Select
                  value={isDeveloperMode ? "developer" : "standard"}
                  onChange={(value) => setIsDeveloperMode(value === "developer")}
                  aria-label={t('mapping.modeLabel')}
                  className="mb-2 w-[300px]"
                  selectClassName="h-[38px]"
                >
                  <option value="standard">{t('mapping.standardTab')}</option>
                  <option value="developer">{t('mapping.developerTab')}</option>
                </Select>

                {!isDeveloperMode ? (
                  <div className="flex flex-col gap-3 border border-line p-6">
                     <span className="text-[13px] font-semibold text-foreground flex items-center gap-2">
                        <Wand2 className="w-4 h-4 text-brand" aria-hidden="true" /> {t('mapping.autoTitle')}
                     </span>
                     <p className="text-[13px] text-secondary leading-relaxed">
                        {t('mapping.autoDescription')}
                     </p>
                     <TextAreaField
                       label={t('mapping.autoTitle')}
                       labelHidden
                       value={aiPrompt}
                       onChange={(e) => setAiPrompt(e.target.value)}
                       placeholder={t('mapping.autoPlaceholder')}
                       className="min-h-[120px]"
                       wrapperClassName="mt-2"
                     />
                     {/* The pop-up's one cream button is Save; this is the second. */}
                     <Button
                       variant="outline"
                       disabled={isGenerating || !aiPrompt.trim()}
                       onClick={handleAutoConfigure}
                       className="w-full mt-2"
                     >
                       {isGenerating ? <><Loader2 className="w-4 h-4 animate-spin" /> {tDesigner('analyzing')}</> : <><Wand2 className="w-4 h-4" /> {t('mapping.autoConfigure')}</>}
                     </Button>
                  </div>
                ) : (
                  <>
                    {/* Code typed by hand, so it keeps the numbers' face. */}
                    <TextAreaField
                      label={t('mapping.jsonLabel')}
                      value={formData._inputMapping}
                      onChange={(e) => setFormData({ ...formData, _inputMapping: e.target.value })}
                      rows={10}
                      className="text-[12px] custom-scrollbar font-mono"
                      placeholder='{&#10;  "textToAnalyze": "{{nodes.triggerNode-123.output.emailBody}}"&#10;}'
                      hint={t.rich('mapping.jsonHint', {
                        syntax: () => <code className="text-brand">{"{{nodes.id.output}}"}</code>,
                        strong: (chunks) => <strong className="text-foreground">{chunks}</strong>,
                      })}
                    />

                    <TextAreaField
                      label={t('mapping.templateLabel')}
                      value={formData._inputTemplate}
                      onChange={(e) => setFormData({ ...formData, _inputTemplate: e.target.value })}
                      rows={6}
                      className="text-[12px] custom-scrollbar font-mono"
                      wrapperClassName="mt-4"
                      placeholder='Summarize this: {{nodes.someId.output.data}}'
                    />
                  </>
                )}
             </div>
          )}

          <div className="flex flex-col sm:flex-row justify-between items-center mt-4 pt-6 border-t border-line gap-4">
            <div>
              {agent?.isGlobal === false && (
                <Button
                  variant="outline"
                  onClick={() => setIsPromoteModalOpen(true)}
                  className="w-full sm:w-auto"
                >
                  {t('promote')}
                </Button>
              )}
            </div>

            <div className="flex gap-3 w-full sm:w-auto justify-end">
              <Button variant="outline" onClick={onClose}>
                {tCommon('cancel')}
              </Button>
              <Button variant="brand" type="submit" disabled={isSaving}>
                {isSaving ? tCommon('saving') : (agent?.isGlobal ? tCommon('save') : t('save'))}
              </Button>
            </div>
          </div>
	        </form>
	      )}
	    </HakkenModal>
      <HakkenModal
        isOpen={isPromoteModalOpen}
        onClose={() => setIsPromoteModalOpen(false)}
        title={t('promote')}
        size="sm"
      >
        <div className="flex flex-col gap-6">
          <p className="text-[14px] text-secondary leading-relaxed">{t('promoteConfirm')}</p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setIsPromoteModalOpen(false)}>
              {tCommon('cancel')}
            </Button>
            <Button variant="brand" onClick={handlePromote}>
              {t('promote')}
            </Button>
          </div>
        </div>
      </HakkenModal>
      </>
	  );
}
