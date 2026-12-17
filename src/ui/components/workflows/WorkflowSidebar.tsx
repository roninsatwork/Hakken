import React from 'react';
import { Bot, Webhook, Zap, ArrowRightLeft, X, Code2, Clock, Database, UserCheck, RefreshCcw, GitMerge, Mail } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Button } from '@/src/ui/components/screens/Button';
import { nodeColour } from './nodeLooks';

export const WorkflowSidebar = ({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) => {
  const t = useTranslations('admin.workflows.designer.library');
  const tNode = useTranslations('admin.workflows.designer.node');
  const onDragStart = (event: React.DragEvent, nodeType: string, label: string) => {
    event.dataTransfer.setData('application/reactflow', nodeType);
    event.dataTransfer.setData('application/reactflow-label', label);
    event.dataTransfer.effectAllowed = 'move';
  };

  const nodeTypes = [
    { type: 'triggerNode', label: t('nodes.trigger'), icon: Zap },
    { type: 'agentNode', label: t('nodes.agent'), icon: Bot },
    { type: 'actionNode', label: t('nodes.action'), icon: Webhook },
    { type: 'logicNode', label: t('nodes.logic'), icon: ArrowRightLeft },
    { type: 'mergeNode', label: t('nodes.merge'), icon: GitMerge },
    { type: 'iteratorNode', label: t('nodes.iterator'), icon: RefreshCcw },
    { type: 'codeNode', label: t('nodes.code'), icon: Code2 },
    { type: 'databaseNode', label: t('nodes.database'), icon: Database },
    { type: 'waitNode', label: t('nodes.wait'), icon: Clock },
    { type: 'approvalNode', label: t('nodes.approval'), icon: UserCheck },
    { type: 'emailNode', label: t('nodes.email'), icon: Mail }
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside 
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 300, mass: 0.8 }}
          // It slides over the canvas, so it takes the side menu's fill, as an open menu does.
          className="absolute top-0 right-0 w-[320px] h-full bg-sidebar border-l border-line flex flex-col pt-6 z-40"
        >
          <div className="px-6 pb-4 border-b border-line relative">
            <h3 className="text-[14px] font-semibold text-foreground">{t('title')}</h3>
            <p className="text-[12px] text-secondary mt-1">{t('description')}</p>
            <Button variant="icon" onClick={onClose} aria-label={t('close')} className="absolute -top-1 right-4">
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 custom-scrollbar">
            {nodeTypes.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.type}
                  className="flex items-center gap-4 p-3 border border-line hover:border-line-control cursor-grab active:cursor-grabbing transition-colors"
                  onDragStart={(event) => onDragStart(event, item.type, item.label)}
                  draggable
                >
                  <div className="w-10 h-10 flex items-center justify-center shrink-0 border border-line" style={{ color: nodeColour(item.type) }}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[13px] font-medium text-foreground">{item.label}</span>
                    <span className="text-[11px] text-muted">{tNode('module', { type: t(`nodes.${item.type.replace('Node', '')}`) })}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
