"use client";

import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Coins, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Button } from "@/src/ui/components/screens/Button";
import { Field } from "@/src/ui/components/screens/Field";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";

type PackRow = { key: string; packId: Id<"creditPacks"> | null; price: string; credits: string; companies: number };

const pounds = (text: string) => Number(text.replace(/[£,\s]/g, ""));
const whole = (text: string) => Number(text.replace(/[,\s]/g, ""));

/**
 * Admin → Settings → Credit packs (plans-and-credit-packs-plan-2026-12-02.md, the Credit packs board): what a company
 * pays for each pack and the credits in it, with what a credit comes to. A pack taken off stays with the companies on
 * it until they're moved.
 */
export default function CreditPacksPage() {
  const t = useTranslations("admin.creditPacks");
  const report = useQuery(api.creditPacks.creditPacksAdmin, {});
  const save = useMutation(api.creditPacks.saveCreditPacks);
  const action = useAdminAction({ scope: "admin-credit-packs" });
  const [rows, setRows] = useState<PackRow[] | null>(null);
  // What the rows were filled from, as words: the saved packs, or "" to fill them again after a save or Cancel.
  const [filledFrom, setFilledFrom] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Adopted during render rather than in an effect, as the company profile does, keyed on the packs as words: the saved
  // packs fill the rows the first time they come, and again after a save or Cancel.
  const savedKey = report ? report.packs.map((pack) => `${pack.packId}:${pack.priceGBP}:${pack.credits}:${pack.companies}`).join("|") : null;
  if (savedKey !== null && savedKey !== filledFrom) {
    setFilledFrom(savedKey);
    setRows(report!.packs.map((pack, index) => ({ key: pack.packId ?? `new-${index}`, packId: pack.packId, price: String(pack.priceGBP), credits: String(pack.credits), companies: pack.companies })));
  }
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  const change = (key: string, field: "price" | "credits", value: string) =>
    setRows((before) => before?.map((row) => (row.key === key ? { ...row, [field]: value } : row)) ?? before);

  const submit = async () => {
    if (!rows) return;
    setError("");
    const packs = rows.map((row) => ({ packId: row.packId, priceGBP: pounds(row.price), credits: whole(row.credits) }));
    const outcome = await action.run(() => save({ packs }), { suppressErrorToast: true, fallbackMessage: t("saveFailed") });
    if (!outcome.ok) return setError(outcome.message ?? t("saveFailed"));
    setFilledFrom(null);
    setSaved(true);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader divider icon={<Coins className="w-6 h-6 text-brand" />} title={t("title")} description={t("description")} />
      <SettingsCard title={t("card")}>
        <p className="text-[12px] leading-relaxed text-secondary">{t("hint")}</p>
        {rows === null ? (
          <LoadingBlock className="h-32" />
        ) : (
          rows.map((row) => {
            const price = pounds(row.price);
            const credits = whole(row.credits);
            const perCredit = price > 0 && credits > 0 ? Math.round((price * 10_000) / credits) / 100 : null;
            return (
              <div key={row.key} className="grid grid-cols-1 items-end gap-4 border-b border-line-faint pb-4 md:grid-cols-3">
                <Field label={t("price")} inputMode="decimal" value={row.price} onChange={(event) => change(row.key, "price", event.target.value)} />
                <Field label={t("credits")} inputMode="numeric" value={row.credits} onChange={(event) => change(row.key, "credits", event.target.value)} />
                <div className="flex items-center justify-between gap-3 pb-3">
                  <span className="text-[13px] text-secondary">
                    {perCredit === null ? "" : t("perCredit", { pence: perCredit })}
                    {row.companies > 0 ? ` · ${t("companies", { count: row.companies })}` : ""}
                  </span>
                  {rows.length > 1 ? (
                    <RowIconButton label={t("remove")} tone="danger" onClick={() => setRows((before) => before?.filter((one) => one.key !== row.key) ?? before)}>
                      <Trash2 className="h-4 w-4" />
                    </RowIconButton>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
        <div>
          <Button
            variant="quiet"
            className="flex items-center gap-2 px-3 py-2 text-[12px]"
            disabled={!rows || rows.length >= 10}
            onClick={() => setRows((before) => [...(before ?? []), { key: `new-${Date.now()}`, packId: null, price: "", credits: "", companies: 0 }])}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("add")}
          </Button>
        </div>
      </SettingsCard>
      <SaveError>{error}</SaveError>
      <div className="flex items-center justify-end gap-3">
        <Button variant="quiet" onClick={() => setFilledFrom(null)} className="px-5 py-2.5 text-[13px]">{t("cancel")}</Button>
        <SaveAction isSaving={action.isBusy()} label={t("save")} savingLabel={t("saving")} successLabel={t("saved")} showSuccess={saved} onClick={() => void submit()} disabled={!rows} />
      </div>
    </div>
  );
}
