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
 * Delete on a wiki page's own screen: asked yes or no first, then back to the wiki's pages.
 *
 * It left the pages list's rows on 17 December 2026: a row opens its page or carries buttons, never both
 * (docs/design-system/components/RowActions). A read-only viewer gets none, as the row's never offered one.
 */
export function WikiPageDelete({ pageId, companyId, title, basePath }: {
  pageId: Id<"wikiPages">;
  companyId?: Id<"companies">;
  title: string;
  basePath: string;
}) {
  const t = useTranslations("aiPages");
  const router = useRouter();
  const deletePageCompany = useMutation(api.wikiPages.deletePageForCompany);
  const deletePageGlobal = useMutation(api.wikiPages.deletePageForGlobal);
  const action = useAdminAction({ scope: "admin-wiki-page-delete" });
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  const deletePage = async () => {
    setError("");
    const outcome = await action.run(
      () => (companyId ? deletePageCompany({ companyId, pageId }) : deletePageGlobal({ pageId })),
      { suppressErrorToast: true, fallbackMessage: t("delete.failed") },
    );
    if (outcome.ok) router.push(basePath);
    else if (outcome.message) setError(outcome.message);
  };

  return (
    <>
      <RowIconButton label={t("delete.button")} tone="danger" onClick={() => setAsking(true)}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </RowIconButton>
      <ConfirmationModal
        isOpen={asking}
        onClose={() => {
          setAsking(false);
          setError("");
        }}
        title={t("delete.title")}
        size="sm"
        cancelLabel={t("delete.cancel")}
        confirmLabel={t("delete.action")}
        isSubmitting={action.isBusy()}
        onConfirm={() => void deletePage()}
        error={error || undefined}
      >
        <p>{t("delete.confirm", { title })}</p>
      </ConfirmationModal>
    </>
  );
}
