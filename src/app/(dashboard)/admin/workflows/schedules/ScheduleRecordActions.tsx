"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { Play, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { ScheduleDialogs } from "./ScheduleDialogs";

/**
 * Run now and Delete on a schedule's own page, beside its on or paused switch.
 *
 * Both left the Schedules list's rows on 17 December 2026: a row opens its page or carries buttons, never both
 * (docs/design-system/components/RowActions). Delete asks yes or no first, then goes back to the list.
 */
export function ScheduleRecordActions({ scheduleId, name, target }: {
  scheduleId: Id<"schedules">;
  name: string;
  target: { workflowId?: Id<"workflows">; agentId?: Id<"agents"> };
}) {
  const t = useTranslations("admin.workflows.schedules");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const deleteSchedule = useMutation(api.scheduler.deleteSchedule);
  const manualRunSchedule = useMutation(api.scheduler.manualRunSchedule);
  const action = useAdminAction({ scope: "admin-schedule-record" });
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{ title: string; body: string } | null>(null);

  const runNow = async () => {
    const outcome = await action.run(() => manualRunSchedule(target), {
      key: "run",
      suppressErrorToast: true,
      fallbackMessage: tCommon("errors.default"),
    });
    if (outcome.ok) setMessage({ title: t("modals.execution.title"), body: t("modals.execution.body") });
    else if (outcome.message) setMessage({ title: t("modals.error.executionFailed"), body: outcome.message });
  };

  const confirmDelete = async () => {
    const outcome = await action.run(() => deleteSchedule({ scheduleId }), {
      key: "delete",
      suppressErrorToast: true,
      fallbackMessage: tCommon("errors.default"),
    });
    if (outcome.ok) {
      router.push("/admin/workflows/schedules");
      return;
    }
    setDeleting(false);
    if (outcome.message) setMessage({ title: t("modals.error.deleteFailed"), body: outcome.message });
  };

  return (
    <>
      <RowIconButton label={t("actions.forceRun")} onClick={() => void runNow()}>
        <Play className="h-4 w-4 fill-current" />
      </RowIconButton>
      <RowIconButton label={t("actions.delete")} tone="danger" onClick={() => setDeleting(true)}>
        <Trash2 className="h-4 w-4" />
      </RowIconButton>
      <ScheduleDialogs
        deletingSchedule={deleting ? { name } : null}
        isSubmitting={action.isBusy("delete")}
        onCloseDelete={() => setDeleting(false)}
        onConfirmDelete={() => void confirmDelete()}
        messageModal={message}
        onCloseMessage={() => setMessage(null)}
      />
    </>
  );
}
