import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Zap, Webhook, ArrowRightLeft, Settings2, Mail, Database } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { WorkflowCanvasNodeData, WorkflowNodeType } from './types';
import { HANDLE_IN, HANDLE_OUT, NODE_TAG, nodeColour } from './nodeLooks';

export function GenericNode({ data, type }: { data: WorkflowCanvasNodeData; type: WorkflowNodeType }) {
  const t = useTranslations('admin.workflows.designer.node');
  // The step's name from the library list ("Loop", "API call"), never its code name ("iterator").
  const tStep = useTranslations('admin.workflows.designer.library');
  let Icon = Settings2;
  if (type === 'triggerNode') Icon = Zap;
  else if (type === 'actionNode') Icon = Webhook;
  else if (type === 'logicNode') Icon = ArrowRightLeft;
  else if (type === 'emailNode') Icon = Mail;
  else if (type === 'databaseNode') Icon = Database;

  return (
    // A step is one of the canvas's own marks: square, in a thin line (the new look, docs/design-system).
    <div className="flex flex-col w-[300px] bg-background border border-line relative group transition-colors duration-300 hover:border-line-control">
      {type !== 'triggerNode' && (
        <Handle type="target" position={Position.Left} className={HANDLE_IN} />
      )}

      <div className="p-4 flex items-center gap-4 border-b border-line-faint">
        <div className="w-10 h-10 flex items-center justify-center border border-line" style={{ color: nodeColour(type) }}>
            <Icon className="w-5 h-5" />
        </div>
        <div className="flex flex-col">
            <span className="font-semibold text-[14px] text-foreground leading-tight">
                {data.label || t('unnamed')}
            </span>
            <span className="text-[12px] text-secondary mt-0.5">
                {t('module', { type: tStep(`nodes.${type.replace('Node', '')}`) })}
            </span>
        </div>
      </div>

      <div className="p-5 flex flex-col min-h-[80px] gap-3">
         {type === 'databaseNode' ? (
             data._dbConfig?.tableName ? (
               <div className="flex flex-col gap-3">
                 <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{t('configuration')}</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                       <span className={`${NODE_TAG} text-foreground`}>{data._dbConfig.operation || 'INSERT'}</span>
                       <span className={`${NODE_TAG} text-foreground`}>{data._dbConfig.tableName || t('notAvailable')}</span>
                    </div>
                 </div>
                 <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{t('outputs')}</span>
                    <div className="flex flex-wrap gap-1">
                       <span className={`${NODE_TAG} text-brand`}>result</span>
                       <span className={`${NODE_TAG} text-brand`}>operation</span>
                       <span className={`${NODE_TAG} text-brand`}>tableName</span>
                    </div>
                 </div>
               </div>
             ) : (
                 <span className="text-[12px] text-secondary italic text-center w-full mt-2">{t('unconfiguredDatabase')}</span>
             )
         ) : (
             <div className="flex w-full h-full items-center justify-center">
                 <span className="text-[12px] text-secondary italic">
                     {data._inputMapping ? t('schemaBound') : t('noSchema')}
                 </span>
             </div>
         )}
      </div>

      <Handle type="source" position={Position.Right} className={HANDLE_OUT} />
    </div>
  );
}
