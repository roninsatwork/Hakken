"use client";

import type { FormEvent, ReactNode } from "react";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";

/**
 * A page with fields for what a website tracks: add or change a search or a question in Generative Search
 * (docs/plans/active/clients-make-their-own-changes-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-their-own/FanOutAdd.dc.html` and the three beside it), and add a search, track a website
 * or compare one with another of yours in Visibility (clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/MixSearchAdd.dc.html` and the two Rival boards). Each is its own page, never a
 * pop-up (Anthony, 2026-10-01), opened on top of its list as a record is, so its own header leads back. Keyword research's
 * `ListForm` is the pattern: the fields in one card, a note under them, why a save failed, then Save. Someone who can only
 * read is told so in place of the form, and a page whose search, question or website has gone says that instead.
 */
export function TrackingForm({
  back,
  icon,
  title,
  description,
  card,
  notice,
  save,
  savingLabel,
  isSaving,
  canSave,
  error,
  readOnly,
  gone,
  onSave,
  children,
}: {
  back: { label: string; href: string };
  icon: ReactNode;
  title: string;
  description: string;
  /** The card's title: "The search", "The question", "The website". */
  card: string;
  /** A line under the fields: how many are tracked, and what one costs. */
  notice?: ReactNode;
  save: string;
  savingLabel: string;
  isSaving: boolean;
  /** False while a field is empty, or the page is still loading. */
  canSave: boolean;
  error: string | null;
  /** Said in place of the form to someone who can only read. */
  readOnly: string;
  /** Said in place of the form when what it changes isn't there any more, or isn't the reader's to change. */
  gone?: string | null;
  onSave: () => void | Promise<void>;
  children: ReactNode;
}) {
  const canChange = useCanWriteHere();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave || isSaving) return;
    void onSave();
  };

  return (
    <div className="flex w-full flex-col gap-5">
      <DetailHeader back={back} icon={icon} title={title} description={description} />
      {!canChange ? (
        <Notice>{readOnly}</Notice>
      ) : gone ? (
        <Notice>{gone}</Notice>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <SettingsCard title={card}>{children}</SettingsCard>
          {notice ? <Notice>{notice}</Notice> : null}
          <SaveError>{error}</SaveError>
          <div className="flex items-center justify-end gap-4 border-t border-border-dim pt-5">
            <SaveAction type="submit" isSaving={isSaving} label={save} savingLabel={savingLabel} disabled={!canSave} />
          </div>
        </form>
      )}
    </div>
  );
}
