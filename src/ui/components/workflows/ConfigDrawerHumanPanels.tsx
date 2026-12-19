"use client";

import type { Dispatch, SetStateAction } from "react";

import { useTranslations } from "next-intl";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";

import type {
  WorkflowCanvasNode,
} from "./types";
import {
  type ConfigDrawerFormData,
} from "./ConfigDrawer";

/**
 * The node types that wait on a person.
 *
 * Pausing for a delay, pausing for an approval, and sending an email. Split
 * from ConfigDrawerPanels.tsx on 2026-08-26.
 */

export function WaitPanel({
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
         <Notice>{t.rich('wait.info', { strong: (chunks) => <strong>{chunks}</strong> })}</Notice>

         <div className="flex items-end gap-2">
             <Field
                label={t('wait.delay')}
                type="text"
                value={formData._waitConfig?.delaySeconds || ''}
                onChange={(e) => setFormData({ ...formData, _waitConfig: { ...formData._waitConfig, delaySeconds: e.target.value } })}
                placeholder="e.g. 5 or {{nodes.x.output.wait}}"
                wrapperClassName="flex-1"
                className="font-mono"
                hint={t('wait.hint')}
             />
             <span className="text-[12px] text-secondary px-2 pb-8">{t('wait.seconds')}</span>
         </div>
      </div>
    </>
  );
}

export function ApprovalPanel({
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
         <Notice>{t.rich('approval.info', { strong: (chunks) => <strong>{chunks}</strong> })}</Notice>

         <Field
            label={t('approval.notice')}
            type="text"
            value={formData._approvalConfig?.message || ''}
            onChange={(e) => setFormData({ ...formData, _approvalConfig: { ...formData._approvalConfig, message: e.target.value } })}
            placeholder={t('approval.noticePlaceholder')}
            maxLength={150}
         />

         <div className="flex flex-col gap-2 mt-2">
           <FieldLabel htmlFor="approval-preview-target">{t('approval.previewTarget')}</FieldLabel>
           {/* Puts a step's answer in the box; nothing stays picked, so it always reads as its label. */}
           <Select
               value=""
               aria-label={t('approval.mapUpstream')}
               className="w-full"
               selectClassName="h-[38px] text-secondary"
               onChange={(value) => {
                  if(value) {
                     setFormData({...formData, _approvalConfig: {...formData._approvalConfig, previewTarget: `{{nodes.${value}.output.`}});
                  }
               }}
           >
              <option value="">{t('approval.mapUpstream')}</option>
              {upstreamNodes.map((n) => (
                 <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
              ))}
           </Select>
           <Field
              id="approval-preview-target"
              label={t('approval.previewTarget')}
              labelHidden
              type="text"
              placeholder="e.g. {{nodes.copywriter.output.text}}"
              value={formData._approvalConfig?.previewTarget || ''}
              onChange={e => { setFormData({...formData, _approvalConfig: {...formData._approvalConfig, previewTarget: e.target.value}}) }}
              className="font-mono text-[12px] text-brand"
              hint={t('approval.previewHint')}
           />
         </div>
      </div>
    </>
  );
}

export function EmailPanel({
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
         <Notice>{t.rich('email.info', { strong: (chunks) => <strong>{chunks}</strong> })}</Notice>

         <Field
            label={t('email.from')}
            type="text"
            value={formData._emailConfig?.from || ''}
            onChange={(e) => setFormData({ ...formData, _emailConfig: { ...formData._emailConfig, from: e.target.value } })}
            placeholder={t('email.fromPlaceholder')}
            className="font-mono"
            hint={t('email.fromHint')}
         />

         <Field
            label={t('email.to')}
            type="text"
            value={formData._emailConfig?.to || ''}
            onChange={(e) => setFormData({ ...formData, _emailConfig: { ...formData._emailConfig, to: e.target.value } })}
            placeholder="e.g. {{nodes.x.output.clientEmail}}, support@domain.com"
            className="font-mono"
            hint={t('email.toHint')}
         />

         <Field
            label={t('email.subject')}
            type="text"
            value={formData._emailConfig?.subject || ''}
            onChange={(e) => setFormData({ ...formData, _emailConfig: { ...formData._emailConfig, subject: e.target.value } })}
            placeholder="e.g. Your Report: {{nodes.agent.output.title}}"
         />

         <div className="flex flex-col gap-2">
           <FieldLabel htmlFor="email-body">{t('email.body')}</FieldLabel>
           {/* Adds a step's answer to the body; nothing stays picked, so it always reads as its label. */}
           <Select
               value=""
               aria-label={t('email.injectContent')}
               className="w-full"
               selectClassName="h-[38px] text-secondary"
               onChange={(value) => {
                  if(value) {
                     const currentBody = formData._emailConfig?.body || '';
                     setFormData({...formData, _emailConfig: {...formData._emailConfig, body: currentBody + `{{nodes.${value}.output.text}}`}});
                  }
               }}
           >
              <option value="">{t('email.injectContent')}</option>
              {upstreamNodes.map((n) => (
                 <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
              ))}
           </Select>

           {/* HTML typed by hand, so it keeps the numbers' face. */}
           <TextAreaField
             id="email-body"
             label={t('email.body')}
             labelHidden
             value={formData._emailConfig?.body || ''}
             onChange={(e) => setFormData({ ...formData, _emailConfig: { ...formData._emailConfig, body: e.target.value } })}
             rows={12}
             className="text-[12px] custom-scrollbar resize-y font-mono leading-relaxed"
             placeholder="<h1>Hello</h1><p>Your generated content is: {{nodes.agent.output.analysis}}</p>"
           />
         </div>
      </div>
    </>
  );
}
