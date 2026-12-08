"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { useAdminAction } from "@/src/hooks/useAdminAction";

/** What the business does, at most: as `MAX_BUSINESS_DESCRIPTION` on the server, which refuses more. */
const MAX_DESCRIPTION = 600;

export type Business = { sector: string | null; marketLabel: string | null; businessDescription: string | null };
type Box = keyof Business;

/**
 * What a website's business is and where it sells: the sector, the market and a sentence or two on what it does, which
 * the AI judgments read (company-level-website-facts-plan.md, CL7). Shared by Admin's Names and profile and a company
 * admin's own website page in Settings (clients-mix-build-plan-2026-12-05.md): each in its own words (`words`, the same
 * keys in each), saved through its own function (`save`). Empty clears a box.
 */
export function BusinessCard({
  words,
  scope,
  saved,
  save,
  hintFor,
}: {
  /** The words' place in the catalogue: Admin's, or Settings'. */
  words: string;
  scope: string;
  saved: Business;
  save: (business: { sector: string; marketLabel: string; description: string }) => Promise<unknown>;
  /** A line under a box, given what's in it now: Admin's says when Auto Setup wrote it (auto-setup-plan.md, AS5). */
  hintFor?: (box: Box, now: string) => string | undefined;
}) {
  const t = useTranslations(words);
  const tCommon = useTranslations("common");
  const action = useAdminAction({ scope });

  const [sector, setSector] = useState("");
  const [marketLabel, setMarketLabel] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [isSaved, setIsSaved] = useState(false);

  // Adopted during render, keyed on the saved values, rather than in an effect.
  const [seenKey, setSeenKey] = useState<string | null>(null);
  const savedKey = `${saved.sector ?? ""}|${saved.marketLabel ?? ""}|${saved.businessDescription ?? ""}`;
  if (savedKey !== seenKey) {
    setSeenKey(savedKey);
    setSector(saved.sector ?? "");
    setMarketLabel(saved.marketLabel ?? "");
    setDescription(saved.businessDescription ?? "");
  }

  const changed = (set: (value: string) => void) => (event: { target: { value: string } }) => {
    set(event.target.value);
    setIsSaved(false);
  };

  const handleSave = async () => {
    setError("");
    setIsSaved(false);
    const outcome = await action.run(
      () => save({ sector, marketLabel, description }),
      { suppressErrorToast: true, fallbackMessage: t("errors.saveFailed") },
    );
    if (outcome.ok) setIsSaved(true);
    else setError(outcome.message);
  };

  return (
    <SettingsCard title={t("title")}>
      <p className="max-w-2xl text-[12px] leading-relaxed text-secondary">{t("subtitle")}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="hold-sector"
          label={t("sectorLabel")}
          hint={hintFor?.("sector", sector)}
          value={sector}
          placeholder={t("sectorPlaceholder")}
          onChange={changed(setSector)}
        />
        <Field
          id="hold-market"
          label={t("marketLabel")}
          hint={hintFor?.("marketLabel", marketLabel)}
          value={marketLabel}
          placeholder={t("marketPlaceholder")}
          onChange={changed(setMarketLabel)}
        />
      </div>
      <TextAreaField
        id="hold-description"
        label={t("descriptionLabel")}
        hint={hintFor?.("businessDescription", description) ?? t("descriptionHint")}
        rows={3}
        maxLength={MAX_DESCRIPTION}
        value={description}
        placeholder={t("descriptionPlaceholder")}
        onChange={changed(setDescription)}
      />
      <SaveError>{error}</SaveError>
      <div className="flex justify-end">
        <SaveAction
          onClick={handleSave}
          isSaving={action.isBusy()}
          label={t("save")}
          savingLabel={tCommon("saving")}
          successLabel={t("saved")}
          showSuccess={isSaved}
        />
      </div>
    </SettingsCard>
  );
}
