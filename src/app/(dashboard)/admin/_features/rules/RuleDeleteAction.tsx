"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { RuleDeleteDialog } from "@/src/app/(dashboard)/admin/ai/rules/RuleDeleteDialog";

/**
 * Delete on a rule's own page, for the platform's, a company's and an agent's rules alike: asked yes or no first, then
 * back to its list.
 *
 * It left the three rules lists' rows on 17 December 2026: a row opens its page or carries buttons, never both
 * (docs/design-system/components/RowActions). Switching a rule on or off is the page's own tick, saved with it.
 */
export function RuleDeleteAction({ ruleId, backHref, labels }: {
  ruleId: Id<"aiRules">;
  backHref: string;
  labels: { button: string; title: string; description: string; warning: string; abort: string; confirm: string; failed: string };
}) {
  const router = useRouter();
  const deleteRule = useMutation(api.aiRules.deleteRule);
  const action = useAdminAction({ scope: "admin-rule-delete" });
  const [asking, setAsking] = useState(false);

  const confirm = async () => {
    const outcome = await action.run(() => deleteRule({ id: ruleId }), { fallbackMessage: labels.failed });
    if (outcome.ok) router.push(backHref);
  };

  return (
    <>
      <RowIconButton label={labels.button} tone="danger" onClick={() => setAsking(true)}>
        <Trash2 className="h-4 w-4" />
      </RowIconButton>
      {asking ? (
        <RuleDeleteDialog
          isDeleting={action.isBusy()}
          onClose={() => setAsking(false)}
          onConfirm={confirm}
          labels={labels}
        />
      ) : null}
    </>
  );
}
