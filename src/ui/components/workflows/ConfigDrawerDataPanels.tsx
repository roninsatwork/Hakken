"use client";

import type { Dispatch, SetStateAction } from "react";
import { X, Zap } from "lucide-react";

import { useTranslations } from "next-intl";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { Button } from "@/src/ui/components/screens/Button";
import { Field } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import type {
  WorkflowCanvasNode,
  WorkflowDatabaseConfig,
  WorkflowLogicRule,
  WorkflowMergeConfig,
} from "./types";
import {
  workflowDbSelectIndexes,
  type ConfigDrawerFormData,
} from "./ConfigDrawer";

/**
 * The node types that shape and route what passes through them.
 *
 * Reading and writing rows, branching on a rule, walking a list, and joining
 * branches back together. Split from ConfigDrawerPanels.tsx on 2026-08-26.
 */

export function DatabasePanel({
  formData,
  updateDbConfig,
}: {
  formData: ConfigDrawerFormData;
  updateDbConfig: (updates: Partial<WorkflowDatabaseConfig>) => void;
}) {
  const t = useTranslations('admin.workflows.designer.drawer');

  return (
    <>
      <div className="flex flex-col gap-6 mt-4">
   
         <div className="flex flex-col gap-2">
           <FieldLabel>{t('db.operation')}</FieldLabel>
           <Select 
              value={formData._dbConfig?.operation || 'INSERT'}
              onChange={(value) => updateDbConfig({ operation: value as WorkflowDatabaseConfig["operation"] })}
              className="w-full" selectClassName="h-[38px]"
           >
              {['INSERT', 'UPDATE', 'DELETE', 'SELECT'].map(m => <option key={m} value={m}>{m}</option>)}
           </Select>
         </div>

         <div className="flex flex-col gap-2">
           <FieldLabel>{t('db.table')}</FieldLabel>
           <Select 
              value={formData._dbConfig?.tableName || ''}
              onChange={(value) => updateDbConfig({ tableName: value })}
              className="w-full" selectClassName="h-[38px]"
           >
              <option value="">{t('db.selectTable')}</option>
              {['companies', 'users', 'knowledgeDocuments', 'knowledgeChunks', 'aiRules', 'agents', 'aiTools'].map(m => <option key={m} value={m}>{m}</option>)}
           </Select>
         </div>

         {formData._dbConfig?.operation !== 'INSERT' && (
           <Field
              label={formData._dbConfig?.operation === 'SELECT' ? t('db.docIdOptional') : t('db.docId')}
              type="text"
              value={formData._dbConfig?.docId || ''}
              onChange={(e) => updateDbConfig({ docId: e.target.value })}
              placeholder={formData._dbConfig?.operation === 'SELECT' ? t('db.docIdOptionalPlaceholder') : "e.g. {{nodes.agent-123.output.docId}} or jd7abcd..."}
              className="font-mono text-[12px]"
           />
         )}

         {formData._dbConfig?.operation === 'SELECT' && !formData._dbConfig?.docId && (
           <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
             <div className="flex flex-col gap-2 md:col-span-3">
               <FieldLabel>{t('db.indexedQuery')}</FieldLabel>
               <Select
                 value={formData._dbConfig.query?.indexName || ''}
                 onChange={(value) => {
                   const tableIndexes = workflowDbSelectIndexes[formData._dbConfig.tableName] || [];
                   const selected = tableIndexes.find((option) => option.indexName === value);
                   updateDbConfig({
                     query: selected
                       ? {
                           indexName: selected.indexName,
                           equals: selected.filters.map((field) => ({ field, value: "" })),
                           order: formData._dbConfig.query?.order || "desc",
                           limit: formData._dbConfig.query?.limit || 15,
                         }
                       : undefined,
                   });
                 }}
                 className="w-full" selectClassName="h-[38px]"
               >
                 <option value="">{t('db.selectIndex')}</option>
                 {(workflowDbSelectIndexes[formData._dbConfig.tableName] || []).map((option) => (
                   <option key={option.indexName} value={option.indexName}>{t(option.labelKey)} ({option.indexName})</option>
                 ))}
               </Select>
             </div>

             {(formData._dbConfig.query?.equals || []).map((filter, index) => (
               <Field
                   key={`${filter.field}-${index}`}
                   label={filter.field}
                   type="text"
                   value={String(filter.value ?? '')}
                   onChange={(e) => {
                     const equals = [...(formData._dbConfig.query?.equals || [])];
                     equals[index] = { ...equals[index], value: e.target.value };
                     updateDbConfig({ query: { ...formData._dbConfig.query!, equals } });
                   }}
                   placeholder={filter.field === "companyId" ? t('db.tenantPlaceholder') : `{{${filter.field}}}`}
                   className="font-mono text-[12px]"
               />
             ))}

             <Field
               label={t('db.limit')}
               type="number"
               min={1}
               max={100}
               value={formData._dbConfig.query?.limit || 15}
               onChange={(e) => updateDbConfig({ query: { ...formData._dbConfig.query!, limit: Number(e.target.value) } })}
               className="font-mono"
             />

             <div className="flex flex-col gap-2">
               <FieldLabel>{t('db.order')}</FieldLabel>
               <Select
                 value={formData._dbConfig.query?.order || "desc"}
                 onChange={(value) => updateDbConfig({ query: { ...formData._dbConfig.query!, order: value as "asc" | "desc" } })}
                 className="w-full" selectClassName="h-[38px]"
               >
                 <option value="desc">{t('db.newestFirst')}</option>
                 <option value="asc">{t('db.oldestFirst')}</option>
               </Select>
             </div>
           </div>
         )}
      </div>
    </>
  );
}

export function LogicPanel({
  formData,
  setFormData,
  upstreamNodes,
  downstreamNodes,
}: {
  formData: ConfigDrawerFormData;
  setFormData: Dispatch<SetStateAction<ConfigDrawerFormData>>;
  upstreamNodes: WorkflowCanvasNode[];
  downstreamNodes: WorkflowCanvasNode[];
}) {
  const t = useTranslations('admin.workflows.designer.drawer');

  return (
    <>
      <div className="flex flex-col gap-6 mt-4">
   
         <div className="flex flex-col gap-3">
           <div className="flex items-center justify-between">
              <FieldLabel>{t('logic.conditions')}</FieldLabel>
              <Button variant="quiet" onClick={() => setFormData({ ...formData, _logicConfig: { ...formData._logicConfig, rules: [...(formData._logicConfig?.rules || []), { variable: '', operator: 'EQUALS', value: '', branch: '' }] }})}>{t('logic.addRule')}</Button>
           </div>
     
           {formData._logicConfig?.rules?.map((rule: WorkflowLogicRule, index: number) => (
              <div key={index} className="flex flex-col gap-3 p-4 border border-line relative">
                 <Button variant="icon" aria-label={t('logic.removeRule')} onClick={() => { const r = formData._logicConfig.rules.filter((_, i) => i !== index); setFormData({...formData, _logicConfig: {...formData._logicConfig, rules: r}}) }} className="absolute top-2 right-2 text-muted hover:text-destructive"><X className="w-4 h-4"/></Button>
           
                 <div className="flex flex-col gap-1.5 pr-8">
                     <FieldLabel>{t('logic.testVariable')}</FieldLabel>
                     <div className="flex flex-col gap-2">
                         {/* Puts a step's answer in the box; nothing stays picked, so it always reads as its label. */}
                         <Select
                             value=""
                             aria-label={t('logic.injectUpstream')}
                             className="w-full"
                             selectClassName="h-[38px] text-secondary"
                             onChange={(value) => {
                                if(value) {
                                   const r = [...formData._logicConfig.rules];
                                   r[index].variable = `{{nodes.${value}.output.`;
                                   setFormData({...formData, _logicConfig: {...formData._logicConfig, rules: r}});
                                }
                             }}
                         >
                            <option value="">{t('logic.injectUpstream')}</option>
                            {upstreamNodes.map((n) => (
                               <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
                            ))}
                         </Select>
                         <Field label={t('logic.testVariable')} labelHidden type="text" placeholder="e.g. {{nodes.agent-123.output.score}}" value={rule.variable} onChange={e => { const r = [...formData._logicConfig.rules]; r[index].variable = e.target.value; setFormData({...formData, _logicConfig: {...formData._logicConfig, rules: r}}) }} className="font-mono text-[12px] text-brand" />
                     </div>
                 </div>
           
                 <div className="flex flex-col gap-1.5">
                     <FieldLabel>{t('logic.condition')}</FieldLabel>
                     <Select value={rule.operator} onChange={(value) => { const r = [...formData._logicConfig.rules]; r[index].operator = value as WorkflowLogicRule["operator"]; setFormData({...formData, _logicConfig: {...formData._logicConfig, rules: r}}) }} className="w-full" selectClassName="h-[38px]">
                        <option value="EQUALS">{t('logic.operators.equals')}</option>
                        <option value="NOT_EQUALS">{t('logic.operators.notEquals')}</option>
                        <option value="CONTAINS">{t('logic.operators.contains')}</option>
                        <option value="GREATER_THAN">{t('logic.operators.greaterThan')}</option>
                        <option value="LESS_THAN">{t('logic.operators.lessThan')}</option>
                        <option value="IS_EMPTY">{t('logic.operators.isEmpty')}</option>
                        <option value="NOT_EMPTY">{t('logic.operators.notEmpty')}</option>
                     </Select>
                 </div>

                 {rule.operator !== 'IS_EMPTY' && rule.operator !== 'NOT_EMPTY' && (
                   <Field label={t('logic.comparisonValue')} type="text" placeholder={t('logic.comparisonPlaceholder')} value={rule.value} onChange={e => { const r = [...formData._logicConfig.rules]; r[index].value = e.target.value; setFormData({...formData, _logicConfig: {...formData._logicConfig, rules: r}}) }} />
                 )}

                 <div className="flex gap-3 items-center mt-2 border-t border-line-faint pt-3">
                     <Zap className="w-5 h-5 text-brand shrink-0" aria-hidden="true" />
                     <div className="flex flex-col gap-1.5 w-full">
                         <FieldLabel>{t('logic.executeNext')}</FieldLabel>
                         <Select 
                             value={rule.branch} 
                             onChange={(value) => { const r = [...formData._logicConfig.rules]; r[index].branch = value; setFormData({...formData, _logicConfig: {...formData._logicConfig, rules: r}}) }} 
                             className="w-full" selectClassName="h-[38px]"
                         >
                             {downstreamNodes.map((n) => (
                                <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
                             ))}
                         </Select>
                     </div>
                 </div>
              </div>
           ))}

           {(!formData._logicConfig?.rules || formData._logicConfig.rules.length === 0) && (
              <div className="text-[12px] text-muted p-3 border border-dashed border-line-control text-center">{t('logic.noRules')}</div>
           )}
         </div>

         <div className="flex flex-col gap-2 mt-2">
           <FieldLabel>{t('logic.fallback')}</FieldLabel>
           <Select 
              value={formData._logicConfig?.fallbackBranch || ''}
              onChange={(value) => setFormData({ ...formData, _logicConfig: { ...formData._logicConfig, fallbackBranch: value } })}
              className="w-full" selectClassName="h-[38px]"
           >
              {downstreamNodes.map((n) => (
                 <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
              ))}
           </Select>
           <FieldHint>{t('logic.fallbackHint')}</FieldHint>
         </div>
      </div>
    </>
  );
}

export function IteratorPanel({
  formData,
  setFormData,
  upstreamNodes,
}: {
  formData: ConfigDrawerFormData;
  setFormData: Dispatch<SetStateAction<ConfigDrawerFormData>>;
  upstreamNodes: WorkflowCanvasNode[];
}) {
  const t = useTranslations('admin.workflows.designer.drawer');
  const { platformName } = useSystemSettings();

  return (
    <>
      <div className="flex flex-col gap-6 mt-4">
         <Notice>{t('iterator.info', { platformName })}</Notice>

         <div className="flex flex-col gap-2">
           <FieldLabel>{t('iterator.target')}</FieldLabel>
           <div className="flex flex-col gap-2">
               {/* Puts a step's answer in the box; nothing stays picked, so it always reads as its label. */}
               <Select
                   value=""
                   aria-label={t('logic.injectUpstream')}
                   className="w-full"
                   selectClassName="h-[38px] text-secondary"
                   onChange={(value) => {
                      if(value) {
                         setFormData({...formData, _iteratorConfig: {...formData._iteratorConfig, listVariable: `{{nodes.${value}.output.`}});
                      }
                   }}
               >
                  <option value="">{t('logic.injectUpstream')}</option>
                  {upstreamNodes.map((n) => (
                     <option key={n.id} value={n.id}>{n.data?.label || n.type} ({n.id.split('-')[1] || n.id})</option>
                  ))}
               </Select>
               <Field label={t('iterator.target')} labelHidden type="text" placeholder="e.g. {{nodes.scraper.output.articlesArray}}" value={formData._iteratorConfig?.listVariable} onChange={e => { setFormData({...formData, _iteratorConfig: {...formData._iteratorConfig, listVariable: e.target.value}}) }} className="font-mono text-[12px]" />
           </div>
         </div>

      </div>
    </>
  );
}

export function MergePanel({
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
         <Notice>
             <span className="flex flex-col gap-2">
               <span>{t.rich('merge.info', { strong: (chunks) => <strong>{chunks}</strong> })}</span>
               <span className="text-[12px] text-secondary">{t.rich('merge.mapHint', { syntax: () => <code className="font-mono text-foreground">{'{{nodes.[THIS_NODE_ID].output.mergedContexts}}'}</code> })}</span>
             </span>
         </Notice>
   
         <div className="flex flex-col gap-2">
           <FieldLabel>{t('merge.behavior')}</FieldLabel>
           <Select 
              value={formData._mergeConfig?.mode || 'WAIT_FOR_ALL'}
              onChange={(value) => setFormData({ ...formData, _mergeConfig: { ...formData._mergeConfig, mode: value as WorkflowMergeConfig["mode"] } })}
              className="w-full" selectClassName="h-[38px]"
           >
              <option value="WAIT_FOR_ALL">{t('merge.waitAll')}</option>
              <option value="WAIT_FOR_ANY">{t('merge.waitAny')}</option>
           </Select>
         </div>
      </div>
    </>
  );
}
