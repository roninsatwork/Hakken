"use client";

import dynamic from "next/dynamic";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  Network,
  Plus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  PageHeader,
  PagePrimaryAction,
} from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useServerPagedTable } from "@/src/hooks/useServerPagedTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";

const loadWorkflowDialogs = () => import("./WorkflowDialogs");
const WorkflowDialogs = dynamic(() =>
  loadWorkflowDialogs().then((module) => module.WorkflowDialogs),
);

const CREATE_KEY = "create";

export default function WorkflowsPage() {
  const router = useRouter();
  const t = useTranslations('admin.workflows');
  const createWorkflow = useMutation(api.workflows.createWorkflow);
  const action = useAdminAction({ scope: "admin-workflows" });

  const [searchTerm, setSearchTerm] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [dialogsRequested, setDialogsRequested] = useState(false);

  const [formData, setFormData] = useState({ name: "", description: "" });
  const [submitError, setSubmitError] = useState("");

  const itemsPerPage = TABLE_PAGE_SIZE;
  // The house footer, over a query that pages on the server. This screen used to
  // draw a lone "Load more" button, which meant a short list — one workflow —
  // showed a count and no controls at all, and looked nothing like the other
  // list screens.
  const workflows = useServerPagedTable(api.workflows.getPaginatedWorkflows, { searchTerm }, itemsPerPage);

  const handleSearch = (v: string) => {
    setSearchTerm(v);
  };

  const prepareWorkflowDialogs = () => {
    setDialogsRequested(true);
    void loadWorkflowDialogs();
  };

  const handleOpenAdd = () => {
    prepareWorkflowDialogs();
    setFormData({ name: "", description: "" });
    setSubmitError("");
    setIsAddModalOpen(true);
  };


  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const outcome = await action.run(
      () => createWorkflow({
        name: formData.name,
        description: formData.description
      }),
      { key: CREATE_KEY, suppressErrorToast: true, fallbackMessage: t('errors.create') },
    );

    if (!outcome.ok) {
      setSubmitError(outcome.message);
      return;
    }

    setIsAddModalOpen(false);
    router.push(`/admin/workflows/${outcome.data}`);
  };


  return (
    <div className="flex flex-col gap-5 h-full">
      <PageHeader
        divider
        icon={<Network className="w-6 h-6 text-brand" />}
        title={t('title')}
        description={t('description')}
        action={
          <PagePrimaryAction variant="brand" icon={<Plus className="w-4 h-4" />} onClick={handleOpenAdd}>
            {t('new')}
          </PagePrimaryAction>
        }
      />

      <DataTable
        rows={workflows.isLoading ? undefined : workflows.rows}
        rowKey={(workflow) => workflow._id}
        onRowClick={(workflow) => router.push(`/admin/workflows/${workflow._id}`)}
        search={{ value: searchTerm, onChange: handleSearch, placeholder: t('searchPlaceholder') }}
        empty={{ icon: <Network className="w-8 h-8 text-muted/30" />, label: t('table.empty') }}
        footer={{
          mode: "paged",
          page: workflows.page,
          totalPages: workflows.totalPages,
          totalCount: workflows.loadedCount,
          pageSize: itemsPerPage,
          isLoading: workflows.isLoadingMore,
          onPageChange: workflows.goToPage,
          labels: { empty: t('table.empty') },
        }}
        columns={[
          {
            key: "name",
            header: t('table.name'),
            cell: (workflow) => (
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center border border-line text-foreground">
                  <Network className="w-4 h-4 text-brand" />
                </div>
                <div className="flex flex-col">
                  <span className="font-medium text-[13px] text-foreground leading-tight">
                    {workflow.name}
                  </span>
                  {workflow.description && (
                    <span className="text-[11px] text-secondary mt-0.5 line-clamp-1 max-w-[300px]">
                      {workflow.description}
                    </span>
                  )}
                </div>
              </div>
            ),
          },
          {
            key: "trigger",
            header: t('table.trigger'),
            cell: (workflow) => (
              <TagLabel>{workflow.triggerType}</TagLabel>
            ),
          },
          {
            key: "status",
            header: t('table.status'),
            cell: (workflow) => (
              <StatusLabel tone={workflow.isActive ? "success" : "neutral"}>
                {workflow.isActive ? t('table.active') : t('table.draft')}
              </StatusLabel>
            ),
          },
        ]}
      />

      {dialogsRequested ? (
        <WorkflowDialogs
          editorOpen={isAddModalOpen}
          formData={formData}
          setFormData={setFormData}
          submitError={submitError}
          isSubmitting={action.isBusy()}
          onEditorClose={() => setIsAddModalOpen(false)}
          onSubmit={handleSubmit}
        />
      ) : null}
    </div>
  );
}
