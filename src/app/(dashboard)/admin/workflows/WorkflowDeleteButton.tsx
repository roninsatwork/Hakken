"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { RowIconButton } from "@/src/ui/components/screens/Table";

/**
 * Delete on a workflow's own page, in its toolbar: asked yes or no first, then back to the list.
 *
 * It left the Workflows list's rows on 17 December 2026: a row opens its page or carries buttons, never both
 * (docs/design-system/components/RowActions).
 */
export function WorkflowDeleteButton({ workflowId, name }: { workflowId: Id<"workflows">; name: string }) {
  const t = useTranslations("admin.workflows");
  const router = useRouter();
  const deleteWorkflow = useMutation(api.workflows.deleteWorkflow);
  const action = useAdminAction({ scope: "admin-workflow-delete" });
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setError("");
    const outcome = await action.run(() => deleteWorkflow({ id: workflowId }), {
      suppressErrorToast: true,
      fallbackMessage: t("errors.delete"),
    });
    if (outcome.ok) router.push("/admin/workflows");
    else setError(outcome.message);
  };

  return (
    <>
      <RowIconButton label={t("buttons.delete")} tone="danger" onClick={() => setAsking(true)}>
        <Trash2 className="h-4 w-4" />
      </RowIconButton>
      <ConfirmationModal
        isOpen={asking}
        onClose={() => {
          setAsking(false);
          setError("");
        }}
        title={t("modal.deleteTitle")}
        cancelLabel={t("buttons.cancel")}
        confirmLabel={action.isBusy() ? t("buttons.deleting") : t("buttons.delete")}
        isSubmitting={action.isBusy()}
        onConfirm={confirm}
        error={error}
      >
        <p>{t("modal.deleteConfirm", { name })}</p>
        <p className="text-[13px] text-muted">{t("modal.undone")}</p>
      </ConfirmationModal>
    </>
  );
}
