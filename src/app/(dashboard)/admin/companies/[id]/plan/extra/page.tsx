"use client";

import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Coins, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Button } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { dayName, monthOnly, pounds } from "@/src/lib/creditWords";

/** 12 months on from a moment, as the pack's credits end: the same day next year. */
function yearOn(at: number): number {
  const date = new Date(at);
  return Date.UTC(date.getUTCFullYear() + 1, date.getUTCMonth(), date.getUTCDate(), 12);
}

/** The 1st of the month after a moment: the month an extra pack's invoice is for. */
function nextMonth(at: number): number {
  const date = new Date(at);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 15);
}

/**
 * Add an extra pack (plans-and-credit-packs-plan-2026-12-02.md, the Add an extra pack board): a one-off pack on top of
 * a company's monthly one, for when it runs out before the 1st. It goes on the next month's invoice.
 */
export default function AddExtraPackPage() {
  const t = useTranslations("admin.companyCredits");
  const locale = useLocale();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const companyId = params.id as Id<"companies">;
  const data = useQuery(api.creditPacks.companyPlanAndCredits, { companyId });
  const add = useMutation(api.creditPacks.addCompanyExtraPack);
  const action = useAdminAction({ scope: "company-extra-pack" });
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState("");
  // The moment the page opened: when the pack's credits would end, and the invoice it goes on.
  const [now] = useState(() => Date.now());
  const back = `/admin/companies/${companyId}/plan`;

  if (data === null) return <Notice tone="warning">{t("gone")}</Notice>;
  const company = data?.companyName ?? "";
  const asked = data?.requests.find((request) => request.ask === "extra");
  const packId = chosen ?? data?.packs.find((one) => one.priceGBP === asked?.priceGBP)?.packId ?? data?.packs[0]?.packId ?? "";
  const pack = data?.packs.find((one) => one.packId === packId);

  const onAdd = async () => {
    if (!pack) return;
    setError("");
    const outcome = await action.run(() => add({ companyId, packId: pack.packId }), { suppressErrorToast: true, fallbackMessage: t("extra.failed") });
    if (!outcome.ok) return setError(outcome.message ?? t("extra.failed"));
    router.push(back);
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <DetailHeader
        back={{ href: back, label: t("title") }}
        icon={<Coins className="h-6 w-6 text-brand" />}
        title={t("extra.title")}
        description={t("extra.description", { company })}
      />
      {data && !data.planId ? <Notice tone="warning">{t("extra.noPlan", { company })}</Notice> : null}
      <SettingsCard title={t("extra.card")}>
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="extra-pack">{t("extra.pack")}</FieldLabel>
          <Select id="extra-pack" value={packId} onChange={setChosen} disabled={!data} className="w-[320px]">
            {data?.packs.map((one) => <option key={one.packId} value={one.packId}>{t("packOption", { price: pounds(one.priceGBP), credits: one.credits.toLocaleString(locale) })}</option>)}
          </Select>
          <FieldHint>
            {asked
              ? t("extra.asked", { company, price: pounds(asked.priceGBP) })
              : t("extra.invoice", { company, month: monthOnly(nextMonth(now), locale) })}
          </FieldHint>
        </div>
      </SettingsCard>
      {data && pack ? (
        <Notice>
          {t("extra.total", {
            company,
            total: (data.leftNow + pack.credits).toLocaleString(locale),
            credits: pack.credits.toLocaleString(locale),
            date: dayName(yearOn(now), locale),
          })}
        </Notice>
      ) : null}
      <SaveError>{error}</SaveError>
      <div className="flex items-center justify-end gap-3">
        <Button variant="quiet" onClick={() => router.push(back)} className="px-5 py-2.5 text-[13px]">{t("cancel")}</Button>
        <PagePrimaryAction variant="brand" icon={<Plus className="h-4 w-4" />} onClick={() => void onAdd()} disabled={!pack || !data?.planId || action.isBusy()}>
          {t("extra.add")}
        </PagePrimaryAction>
      </div>
    </div>
  );
}
