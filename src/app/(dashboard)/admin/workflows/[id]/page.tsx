"use client";

import { useCallback, useState, use } from "react";
import type { DragEvent } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  NodeProps,
  NodeTypes
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { AgentNode, type AgentNodeType } from "@/src/ui/components/workflows/AgentNode";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import { AgentEditorModal } from "@/src/ui/components/workflows/AgentEditorModal";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, Play, Save, Loader2, Plus } from "lucide-react";
import { WorkflowDeleteButton } from "../WorkflowDeleteButton";
import { GenericNode } from "@/src/ui/components/workflows/GenericNode";
import { WorkflowSidebar } from "@/src/ui/components/workflows/WorkflowSidebar";
import { ConfigDrawer } from "@/src/ui/components/workflows/ConfigDrawer";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import type {
  UpdatableWorkflowNodeData,
  WorkflowCanvasEdge,
  WorkflowCanvasNode,
  WorkflowNodeType,
  WorkflowTriggerType,
} from "@/src/ui/components/workflows/types";

type WorkflowDoc = Doc<"workflows">;

type FlowCanvasWithProviderProps = {
  workflow: WorkflowDoc;
  isSaving: boolean;
  isRunning: boolean;
  feedbackMessage: string;
  handleSave: (nodes: WorkflowCanvasNode[], edges: WorkflowCanvasEdge[]) => Promise<void>;
  handleManualRun: () => Promise<void>;
};

function parseWorkflowNodesJson(serialized?: string): WorkflowCanvasNode[] {
  if (!serialized || serialized === "[]") return [];
  try {
    const parsed: unknown = JSON.parse(serialized);
    return Array.isArray(parsed) ? (parsed as WorkflowCanvasNode[]) : [];
  } catch {
    return [];
  }
}

function parseWorkflowEdgesJson(serialized?: string): WorkflowCanvasEdge[] {
  if (!serialized || serialized === "[]") return [];
  try {
    const parsed: unknown = JSON.parse(serialized);
    return Array.isArray(parsed) ? (parsed as WorkflowCanvasEdge[]) : [];
  } catch {
    return [];
  }
}

function GenericWorkflowNode({ data, type }: NodeProps<WorkflowCanvasNode>) {
  return <GenericNode data={data} type={(type || "actionNode") as WorkflowNodeType} />;
}

function AgentWorkflowNode(props: NodeProps<WorkflowCanvasNode>) {
  return <AgentNode {...(props as unknown as NodeProps<AgentNodeType>)} />;
}

const nodeTypes: NodeTypes = {
  agentNode: AgentWorkflowNode,
  triggerNode: GenericWorkflowNode,
  actionNode: GenericWorkflowNode,
  logicNode: GenericWorkflowNode,
  codeNode: GenericWorkflowNode,
  databaseNode: GenericWorkflowNode,
  waitNode: GenericWorkflowNode,
  approvalNode: GenericWorkflowNode,
  iteratorNode: GenericWorkflowNode,
  mergeNode: GenericWorkflowNode,
  emailNode: GenericWorkflowNode,
};

function FlowCanvasWithProvider({ workflow, isSaving, isRunning, feedbackMessage, handleSave, handleManualRun }: FlowCanvasWithProviderProps) {
  const t = useTranslations('admin.workflows.designer');
  const deleteAgent = useMutation(api.agents.deleteAgent);
  const { run } = useAdminAction({ scope: "admin-workflow-designer" });

  const [nodes, setNodes, onNodesChange] = useNodesState<WorkflowCanvasNode>(parseWorkflowNodesJson(workflow.nodes));
  const [edges, setEdges, onEdgesChange] = useEdgesState<WorkflowCanvasEdge>(parseWorkflowEdgesJson(workflow.edges));
  const [isManualRunModalOpen, setIsManualRunModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<WorkflowCanvasNode | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const { screenToFlowPosition } = useReactFlow();

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();

      const type = event.dataTransfer.getData('application/reactflow');
      const label = event.dataTransfer.getData('application/reactflow-label');

      if (typeof type === 'undefined' || !type) {
        return;
      }

      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const newNode: WorkflowCanvasNode = {
        id: `${type}-${Date.now()}`,
        type: type as WorkflowNodeType,
        position,
        data: { label },
      };

      setNodes((nds) => nds.concat(newNode));
    },
    [screenToFlowPosition, setNodes]
  );

  const onConnect = useCallback(
    (params: Connection | Edge) => setEdges((eds) => addEdge({ ...params, animated: true }, eds)),
    [setEdges]
  );

  const onNodesDelete = useCallback(
    (deletedNodes: WorkflowCanvasNode[]) => {
      deletedNodes.forEach((node) => {
        const agentId = node.data?._agentId;
        if (node.type === 'agentNode' && node.data?.isInline && agentId) {
          void run(() => deleteAgent({ id: agentId }), {
            key: `delete-agent:${agentId}`,
            fallbackMessage: t('alerts.deleteAgentFailed'),
          });
        }
      });
    },
    [deleteAgent, run, t]
  );

  const handleUpdateNodeData = (nodeId: string, newData: UpdatableWorkflowNodeData) => {
    setNodes(nds => nds.map(n => {
      if (n.id === nodeId) {
        return { ...n, data: newData };
      }
      return n;
    }));
  };

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden -m-8 mr-0" style={{ height: 'calc(100vh - 80px)' }}>
      {/* Header Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-line z-10 shrink-0">
        <div className="flex items-center gap-4">
          <Link href="/admin/workflows" aria-label={t('header.back')} className="flex h-8 w-8 items-center justify-center border border-transparent text-secondary transition-colors hover:border-line-control hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex flex-col">
            <h1 className="text-[16px] font-semibold text-foreground">{workflow.name}</h1>
            <span className="text-[12px] text-secondary">{t('header.trigger', { type: workflow.triggerType })}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
           <WriteButton
              onClick={() => handleSave(nodes, edges)}
              disabled={isSaving}
              className={buttonClasses("brand")}
           >
              <Save className="w-4 h-4" />
              <span>{isSaving ? t('header.saving') : t('header.saveGraph')}</span>
           </WriteButton>
           <Button
              // The page's one cream button is Save; running it is the second button (docs/design-system).
              variant="outline"
              onClick={handleManualRun}
              disabled={isRunning}
           >
              {isRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{isRunning ? t('header.dispatching') : t('header.manualRun')}</span>
           </Button>
           <WorkflowDeleteButton workflowId={workflow._id} name={workflow.name} />
        </div>
      </div>

	      <div className="flex w-full flex-1 relative">
          {feedbackMessage && (
            // It floats over the canvas, so it takes the fill a pop-up has.
            <Notice tone="problem" className="absolute top-4 left-1/2 z-20 w-[min(560px,calc(100%-2rem))] -translate-x-1/2 bg-sidebar">
              {feedbackMessage}
            </Notice>
          )}
	        <div className="flex-1 h-full w-full custom-react-flow react-flow-wrapper" onDragOver={onDragOver} onDrop={onDrop}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodesDelete={onNodesDelete}
            onNodeDoubleClick={(_, node) => {
              setEditingNode(node);
              setIsSidebarOpen(false);
            }}
            nodeTypes={nodeTypes}
            fitView
            proOptions={{ hideAttribution: true }}
            colorMode="dark"
            className="bg-background"
          >
            <Background gap={24} size={2} color="var(--color-line-faint)" />
            <Controls className="!bg-sidebar !border-line-control !fill-foreground [&>button]:!border-line [&>button]:hover:!bg-foreground/5" />
          </ReactFlow>
        </div>

        <WorkflowSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        {/* Floating Library Toggle Button right */}
        <div className="absolute top-4 right-4 z-10 flex gap-2">
           <Button
              variant="outline"
              onClick={() => {
                 setIsSidebarOpen(true);
                 setEditingNode(null);
              }}
              // Over the canvas, so it has the side menu's fill behind it.
              className="bg-sidebar"
           >
              <Plus className="w-4 h-4" />
              <span>{t('library.title')}</span>
           </Button>
        </div>

        {/* Manual Run Modal */}
        <HakkenModal
          isOpen={isManualRunModalOpen}
          onClose={() => setIsManualRunModalOpen(false)}
          title={t('runModal.title')}
        >
          <p className="text-secondary mb-6 text-[13px]">{t('runModal.description')}</p>
          <div className="flex justify-end gap-3">
            <Button
              variant="primary"
              onClick={() => setIsManualRunModalOpen(false)}
            >
              {t('runModal.acknowledge')}
            </Button>
          </div>
        </HakkenModal>

        {editingNode?.type === 'agentNode' ? (
          <AgentEditorModal
            node={editingNode}
            allNodes={nodes}
            edges={edges}
            onClose={() => setEditingNode(null)}
            onUpdateNode={handleUpdateNodeData}
          />
        ) : (
          <ConfigDrawer
            node={editingNode}
            allNodes={nodes}
            edges={edges}
            onClose={() => setEditingNode(null)}
            onUpdateNode={handleUpdateNodeData}
          />
        )}
      </div>
    </div>
  );
}

const SAVE_KEY = "save-graph";
const RUN_KEY = "manual-run";

export default function WorkflowCanvas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const workflowId = id as Id<"workflows">;
  const t = useTranslations('admin.workflows.designer');

  const workflow = useQuery(api.workflows.get, { id: workflowId });
  const updateWorkflow = useMutation(api.workflows.updateWorkflow);
  const runWorkflow = useMutation(api.workflows.triggerManualRun);
  const action = useAdminAction({ scope: "admin-workflow-designer" });

  const [feedbackMessage, setFeedbackMessage] = useState("");

  const handleSave = async (nodes: WorkflowCanvasNode[], edges: WorkflowCanvasEdge[]) => {
	    if (!workflow) return;
    setFeedbackMessage("");

    // Phase 5: Graph Validation (DFS Cycle Detection)
    const hasCycle = () => {
      const graph = new Map<string, string[]>();
      nodes.forEach((n) => graph.set(n.id, []));
      edges.forEach((e) => {
        graph.get(e.source)?.push(e.target);
      });

      const visited = new Set<string>();
      const recStack = new Set<string>();

      const isCyclic = (nodeId: string) => {
        if (recStack.has(nodeId)) return true;
        if (visited.has(nodeId)) return false;

        visited.add(nodeId);
        recStack.add(nodeId);

        const children = graph.get(nodeId) || [];
        for (const childId of children) {
          if (isCyclic(childId)) return true;
        }

        recStack.delete(nodeId);
        return false;
      };

      for (const node of nodes) {
        if (isCyclic(node.id)) return true;
      }
      return false;
    };

	    if (hasCycle()) {
	      setFeedbackMessage(t('alerts.cycleDetected'));
	      return;
    }

    const outcome = await action.run(
      () => {
        const triggerNode = nodes.find((n) => n.type === 'triggerNode');
        const triggerType: WorkflowTriggerType = triggerNode?.data?._triggerType || 'MANUAL';

        return updateWorkflow({
          id: workflow._id,
          triggerType,
          nodes: JSON.stringify(nodes),
          edges: JSON.stringify(edges)
        });
      },
      { key: SAVE_KEY, suppressErrorToast: true, fallbackMessage: t('alerts.saveFailed') },
    );

    if (!outcome.ok) setFeedbackMessage(outcome.message);
  };

  const handleManualRun = async () => {
	    if (!workflow) return;
    setFeedbackMessage("");
    const outcome = await action.run(() => runWorkflow({ id: workflow._id }), {
      key: RUN_KEY,
      suppressErrorToast: true,
      fallbackMessage: t('alerts.dispatchFailed'),
    });

    if (!outcome.ok) setFeedbackMessage(outcome.message);
  };

  if (!workflow) return <div className="p-8 text-secondary">{t('loading')}</div>;

  return (
    <ReactFlowProvider>
       <FlowCanvasWithProvider
          workflow={workflow}
	          isSaving={action.isBusy(SAVE_KEY)}
	          isRunning={action.isBusy(RUN_KEY)}
            feedbackMessage={feedbackMessage}
	          handleSave={handleSave}
          handleManualRun={handleManualRun} 
       />
    </ReactFlowProvider>
  );
}
