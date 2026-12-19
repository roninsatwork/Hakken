"use client";

import type { Dispatch, SetStateAction } from "react";
import { X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useTranslations } from "next-intl";

import { Button } from "@/src/ui/components/screens/Button";
import { CodeBlock } from "@/src/ui/components/screens/CodeBlock";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import type {
  WorkflowCanvasNode,
  WorkflowHeaderConfig,
} from "./types";
import {
  type ConfigDrawerFormData,
  type ScheduleMode,
} from "./ConfigDrawer";

/**
 * How a workflow starts, and what it runs when it does.
 *
 * The trigger's shape, the agent or tool an action step calls, and the code a
 * code step executes. Split from ConfigDrawerPanels.tsx on 2026-08-26, which
 * had grown to 818 lines holding all ten node types — a file created by an
 * earlier split and never mentioned in the report that claimed it.
 */

export function TriggerPanel({
  formData,
  setFormData,
  webhookEndpoint,
}: {
  formData: ConfigDrawerFormData;
  setFormData: Dispatch<SetStateAction<ConfigDrawerFormData>>;
  webhookEndpoint: string;
}) {
  const t = useTranslations('admin.workflows.designer.drawer');

  return (
    <>
      <div className="flex flex-col gap-6 mt-4">
         {/* A drop-down, never a row of cards that switch (AGENTS.md, "No view switches"). */}
         <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="trigger-type">{t('trigger.type')}</FieldLabel>
            <Select
               id="trigger-type"
               value={formData._triggerType}
               onChange={(value) => setFormData({ ...formData, _triggerType: value as ConfigDrawerFormData["_triggerType"] })}
               className="w-full"
               selectClassName="h-[38px]"
            >
               <option value="MANUAL">{t('trigger.manual')}</option>
               <option value="SCHEDULE">{t('trigger.schedule')}</option>
               <option value="WEBHOOK">{t('trigger.webhook')}</option>
            </Select>
         </div>

         <AnimatePresence mode="popLayout">
           {formData._triggerType === 'WEBHOOK' && (
             <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-2 overflow-hidden">
               <FieldHint>{t('trigger.webhookHint')}</FieldHint>
               <CodeBlock label={t('trigger.webhookEndpoint')} value={webhookEndpoint} />
             </motion.div>
           )}

           {formData._triggerType === 'SCHEDULE' && (
             <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="flex flex-col gap-2 overflow-hidden">
               <FieldLabel htmlFor="trigger-frequency">{t('trigger.runFrequency')}</FieldLabel>
               <Select
                  id="trigger-frequency"
                  value={formData._scheduleMode}
                  onChange={(value) => setFormData({ ...formData, _scheduleMode: value as ScheduleMode })}
                  className="w-full"
                  selectClassName="h-[38px]"
               >
                  <option value="interval">{t('trigger.modes.interval')}</option>
                  <option value="daily">{t('trigger.modes.daily')}</option>
                  <option value="weekly">{t('trigger.modes.weekly')}</option>
                  <option value="monthly">{t('trigger.modes.monthly')}</option>
               </Select>

               {formData._scheduleMode === 'interval' && (
                  <div className="flex items-center gap-2 mt-2">
                     <span className="text-[12px] text-secondary">{t('trigger.every')}</span>
                     <Field
                        label={t('trigger.every')}
                        labelHidden
                        type="number"
                        min="1"
                        max="999"
                        value={formData._scheduleIntervalValue || 1}
                        onChange={(e) => setFormData({ ...formData, _scheduleIntervalValue: parseInt(e.target.value) || 1 })}
                        wrapperClassName="w-20"
                        className="text-center font-mono"
                     />
                     <Select
                        value={formData._scheduleIntervalUnit || 'minutes'}
                        onChange={(value) => setFormData({ ...formData, _scheduleIntervalUnit: value })}
                        aria-label={t('trigger.unitLabel')}
                        className="flex-1"
                        selectClassName="h-[38px]"
                     >
                        <option value="minutes">{t('trigger.units.minutes')}</option>
                        <option value="hours">{t('trigger.units.hours')}</option>
                        <option value="days">{t('trigger.units.days')}</option>
                     </Select>
                  </div>
               )}

               {formData._scheduleMode !== 'interval' && (
                  <div className="flex flex-col gap-3 mt-2 border border-line p-3">
                     {formData._scheduleMode === 'weekly' && (
                        <div className="flex flex-col gap-1.5">
                           <FieldLabel htmlFor="trigger-day-of-week">{t('trigger.dayOfWeek')}</FieldLabel>
                           <Select
                              id="trigger-day-of-week"
                              value={formData._scheduleDayOfWeek}
                              onChange={(value) => setFormData({ ...formData, _scheduleDayOfWeek: parseInt(value) })}
                              className="w-full"
                              selectClassName="h-[38px]"
                           >
                              <option value={1}>{t('trigger.days.monday')}</option>
                              <option value={2}>{t('trigger.days.tuesday')}</option>
                              <option value={3}>{t('trigger.days.wednesday')}</option>
                              <option value={4}>{t('trigger.days.thursday')}</option>
                              <option value={5}>{t('trigger.days.friday')}</option>
                              <option value={6}>{t('trigger.days.saturday')}</option>
                              <option value={0}>{t('trigger.days.sunday')}</option>
                           </Select>
                        </div>
                     )}

                     {formData._scheduleMode === 'monthly' && (
                        <Field
                           label={t('trigger.dayOfMonth')}
                           type="number"
                           min="1"
                           max="31"
                           value={formData._scheduleDayOfMonth}
                           onChange={(e) => setFormData({ ...formData, _scheduleDayOfMonth: parseInt(e.target.value) || 1 })}
                           className="font-mono"
                        />
                     )}

                     <Field
                        label={t('trigger.timeUtc')}
                        type="time"
                        value={formData._scheduleTime}
                        onChange={(e) => setFormData({ ...formData, _scheduleTime: e.target.value })}
                        className="font-mono"
                     />
                  </div>
               )}
             </motion.div>
           )}
         </AnimatePresence>
      </div>
    </>
  );
}

export function ActionPanel({
  formData,
  setFormData,
  upstreamNodes,
}: {
  formData: ConfigDrawerFormData;
  setFormData: Dispatch<SetStateAction<ConfigDrawerFormData>>;
  upstreamNodes: WorkflowCanvasNode[];
}) {
  const t = useTranslations('admin.workflows.designer.drawer');

  return (
    <>
      <div className="flex flex-col gap-6 mt-4">

         <div className="flex flex-col gap-1.5">
           <FieldLabel htmlFor="action-method">{t('action.method')}</FieldLabel>
           <Select
              id="action-method"
              value={formData._actionConfig?.method || 'GET'}
              onChange={(value) => setFormData({ ...formData, _actionConfig: { ...formData._actionConfig, method: value } })}
              className="w-full"
              selectClassName="h-[38px]"
           >
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(m => <option key={m} value={m}>{m}</option>)}
           </Select>
         </div>

         <Field
            label={t('action.url')}
            type="text"
            value={formData._actionConfig?.url || ''}
            onChange={(e) => setFormData({ ...formData, _actionConfig: { ...formData._actionConfig, url: e.target.value } })}
            placeholder="https://api.external.com/v1/users"
            hint={t.rich('action.urlHint', { syntax: () => <code className="text-brand">{'{{nodes.[NODE_ID].output.[FIELD]}}'}</code> })}
         />

         <div className="flex flex-col gap-2">
           <div className="flex items-center justify-between">
              <FieldLabel>{t('action.headers')}</FieldLabel>
              <Button
                variant="quiet"
                onClick={() => setFormData({ ...formData, _actionConfig: { ...formData._actionConfig, headers: [...(formData._actionConfig?.headers || []), {key: '', value: ''}] }})}
              >
                {t('action.addHeader')}
              </Button>
           </div>

           {formData._actionConfig?.headers?.map((header: WorkflowHeaderConfig, index: number) => (
              <div key={index} className="flex gap-2 items-center">
                 <Field
                   label={t('action.headerKeyPlaceholder')}
                   labelHidden
                   type="text" placeholder={t('action.headerKeyPlaceholder')} value={header.key}
                   onChange={(e) => {
                      const newHeaders = [...formData._actionConfig.headers];
                      newHeaders[index].key = e.target.value;
                      setFormData({...formData, _actionConfig: {...formData._actionConfig, headers: newHeaders}});
                   }}
                   wrapperClassName="flex-1"
                 />
                 <Field
                   label={t('action.headerValuePlaceholder')}
                   labelHidden
                   type="text" placeholder={t('action.headerValuePlaceholder')} value={header.value}
                   onChange={(e) => {
                      const newHeaders = [...formData._actionConfig.headers];
                      newHeaders[index].value = e.target.value;
                      setFormData({...formData, _actionConfig: {...formData._actionConfig, headers: newHeaders}});
                   }}
                   wrapperClassName="flex-[2]"
                 />
                 <Button variant="icon" aria-label={t('action.removeHeader')} onClick={() => {
                    const newHeaders = formData._actionConfig.headers.filter((_, i) => i !== index);
                    setFormData({...formData, _actionConfig: {...formData._actionConfig, headers: newHeaders}});
                 }} className="text-destructive hover:text-destructive"><X className="w-4 h-4"/></Button>
              </div>
           ))}
           {(!formData._actionConfig?.headers || formData._actionConfig.headers.length === 0) && (
              <div className="text-[12px] text-muted p-3 border border-dashed border-line-control text-center">{t('action.noHeaders')}</div>
           )}
         </div>

         {formData._actionConfig?.method !== 'GET' && formData._actionConfig?.method !== 'HEAD' && (
           <div className="flex flex-col gap-2">
             <div className="flex items-center justify-between gap-3">
                <FieldLabel htmlFor="action-body">{t('action.body')}</FieldLabel>
                {/* Puts a step's whole answer in the body; it always reads as its label, as nothing stays picked. */}
                <Select
                   value=""
                   chip={{ label: t('action.forwardData'), changed: false }}
                   onChange={(value) => {
                      if (value) {
                         setFormData({ ...formData, _actionConfig: { ...formData._actionConfig, body: `{{nodes.${value}.output}}` }});
                      }
                   }}
                >
                   <option value="">{t('action.forwardData')}</option>
                   {upstreamNodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
                   ))}
                </Select>
             </div>
             {/* Code typed by hand, so it keeps the numbers' face. */}
             <TextAreaField
                id="action-body"
                label={t('action.body')}
                labelHidden
                value={formData._actionConfig?.body || ''}
                onChange={(e) => setFormData({ ...formData, _actionConfig: { ...formData._actionConfig, body: e.target.value } })}
                rows={6}
                placeholder={'{\n  "email": "{{nodes.agentNode-1.output.extractedEmail}}"\n}'}
                className="text-[12px] font-mono custom-scrollbar"
                hint={t.rich('action.bodyHint', { syntax: () => <code className="text-brand">{'{{nodes.id.output}}'}</code> })}
             />
           </div>
         )}
      </div>
    </>
  );
}

export function CodePanel({
  formData,
  setFormData,
}: {
  formData: ConfigDrawerFormData;
  setFormData: Dispatch<SetStateAction<ConfigDrawerFormData>>;
}) {
  const t = useTranslations('admin.workflows.designer.drawer');

  return (
    <>
      <div className="flex flex-col gap-6 mt-4">
         {/* Code typed by hand, so it keeps the numbers' face. */}
         <TextAreaField
            label={t('code.label')}
            value={formData._inputTemplate || ''}
            onChange={(e) => setFormData({ ...formData, _inputTemplate: e.target.value })}
            rows={12}
            placeholder={"// Use the global 'nodes' dict to evaluate dynamic conditions.\n\nconst agentData = nodes['agentNode-123']?.output;\n\nif (agentData?.score > 80) {\n  return { status: 'approved', payload: agentData };\n}\n\nreturn { status: 'rejected' };"}
            className="text-[13px] font-mono custom-scrollbar resize-y selection:bg-brand/30"
            hint={t('code.hint')}
         />
      </div>
    </>
  );
}
