"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { ContentDeleteDialog } from "./ContentDialogs";
import { useContentDelete } from "./useContentDelete";

/**
 * Delete on a Content record's own page: the one red icon in its header, asked yes or no first, then back to the list.
 *
 * Delete left the lists' rows on 17 December 2026: a row opens its page or carries buttons, never both
 * (docs/design-system/components/RowActions). A Google update, a Knowledge article and a person to follow each had
 * Delete only on their row, so it moved here, as the topic page already had it.
 */
export function ContentRecordDelete({
  scope,
  remove,
  deleteFailed,
  backHref,
  label,
  title,
  warning,
  children,
}: {
  scope: string;
  /** Deletes this record; only ever called inside the house runner. */
  remove: () => Promise<unknown>;
  deleteFailed: string;
  /** The list the page goes back to once the record is gone. */
  backHref: string;
  /** The button's name, read out to a screen reader. */
  label: string;
  title: string;
  warning: string;
  /** The question itself, naming what goes. */
  children: ReactNode;
}) {
  const router = useRouter();
  const remover = useContentDelete({
    scope,
    remove,
    argsFor: () => undefined,
    deleteFailed,
    onDeleted: () => router.push(backHref),
  });

  return (
    <>
      <RowIconButton label={label} tone="danger" onClick={() => remover.askDelete(true)}>
        <Trash2 className="h-4 w-4" />
      </RowIconButton>
      <ContentDeleteDialog
        isOpen={remover.deleting !== null}
        title={title}
        warning={warning}
        error={remover.error}
        isSubmitting={remover.isBusy}
        onClose={remover.closeDelete}
        onConfirm={remover.confirmDelete}
      >
        {children}
      </ContentDeleteDialog>
    </>
  );
}
