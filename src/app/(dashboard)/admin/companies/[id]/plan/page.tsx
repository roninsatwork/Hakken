"use client";

import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Coins, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { dayName, monthName, pounds, shortDay, weekdayName } from "@/src/lib/creditWords";

const NONE = "";

/**
 * A company's Plan and credits tab (plans-and-credit-packs-plan-2026-12-02.md, the Plan and credits board): what it
 * asked for, the credits it has, its plan and monthly pack, and each pack it was given. Super admin only.
 */
export default function CompanyPlanAndCreditsPage() {
  const t = useTranslations("admin.companyCredits");
  const locale = useLocale();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const companyId = params.id as Id<"companies">;
  const data = useQuery(api.creditPacks.companyPlanAndCredits, { companyId });
  const save = useMutation(api.creditPacks.saveCompanyPlanAndPack);
  const action = useAdminAction({ scope: "company-plan" });
  const [plan, setPlan] = useState<string | null>(null);
  const [pack, setPack] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  const planValue = plan ?? data?.planId ?? NONE;
  const packValue = pack ?? data?.packId ?? NONE;
  const packLabel = (one: { priceGBP: number; credits: number }) => t("packOption", { price: pounds(one.priceGBP), credits: one.credits.toLocaleString(locale) });
  const rowName = (row: { source: string; month: string | null; day: string }) =>
    row.source === "pack" && row.month ? monthName(row.month, locale) : t("extraRow", { date: shortDay(Date.parse(`${row.day}T12:00:00Z`), locale) });
  const term = search.trim().toLowerCase();
  const rows = data?.batches.filter((row) => !term || rowName(row).toLowerCase().includes(term));

  if (data === null) return <Notice tone="warning">{t("gone")}</Notice>;
  const company = data?.companyName ?? "";

  const onSave = async () => {
    setError("");
    const outcome = await action.run(
      () => save({ companyId, planId: planValue ? (planValue as Id<"plans">) : null, packId: planValue && packValue ? (packValue as Id<"creditPacks">) : null }),
      { suppressErrorToast: true, fallbackMessage: t("saveFailed") },
    );
    if (!outcome.ok) return setError(outcome.message ?? t("saveFailed"));
    setPlan(null);
    setPack(null);
    setSaved(true);
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      <PageHeader
        icon={<Coins className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description", { company })}
        action={
          data?.planId ? (
            <PagePrimaryAction variant="brand" icon={<Plus className="w-4 h-4" />} onClick={() => router.push(`/admin/companies/${companyId}/plan/extra`)}>
              {t("addExtra")}
            </PagePrimaryAction>
          ) : null
        }
      />
      {data?.requests.map((request) => (
        <Notice key={request.requestId}>
          {request.ask === "monthly"
            ? t("askedMonthly", { company, price: pounds(request.priceGBP), date: weekdayName(request.at, locale) })
            : t("askedExtra", { company, price: pounds(request.priceGBP), date: weekdayName(request.at, locale) })}
        </Notice>
      ))}
      <FigureRow columns={3}>
        <Figure
          emphasis
          label={t("leftNow")}
          value={data ? data.leftNow.toLocaleString(locale) : "…"}
          detail={data?.soonest ? t("leftDetail", { left: data.soonest.left.toLocaleString(locale), date: dayName(data.soonest.endsAt, locale) }) : null}
        />
        <Figure
          label={data ? t("usedIn", { month: monthName(data.lastMonth.month, locale) }) : t("used")}
          value={data ? data.lastMonth.used.toLocaleString(locale) : "…"}
          detail={data ? t("usedBefore", { credits: data.monthBefore.used.toLocaleString(locale), month: monthName(data.monthBefore.month, locale) }) : null}
        />
        <Figure
          label={t("monthlyPack")}
          value={data ? (data.monthlyPack ? data.monthlyPack.credits.toLocaleString(locale) : t("noPack")) : "…"}
          named={Boolean(data && !data.monthlyPack)}
          detail={data?.monthlyPack ? t("packDetail", { price: pounds(data.monthlyPack.priceGBP) }) : null}
        />
      </FigureRow>
      <SettingsCard title={t("card")}>
        <p className="text-[12px] leading-relaxed text-secondary">{data?.stripeManaged ? t("stripe") : t("hint", { company })}</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="company-plan">{t("plan")}</FieldLabel>
            <Select id="company-plan" value={planValue} onChange={(next) => setPlan(next)} disabled={!data || data.stripeManaged} className="w-[320px]">
              <option value={NONE}>{t("noPlan")}</option>
              {data?.plans.map((one) => <option key={one.planId} value={one.planId}>{t("planOption", { name: one.name, price: pounds(one.priceGBP) })}</option>)}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="company-pack">{t("pack")}</FieldLabel>
            <Select id="company-pack" value={planValue ? packValue : NONE} onChange={(next) => setPack(next)} disabled={!data || !planValue} className="w-[320px]">
              <option value={NONE}>{t("noPack")}</option>
              {data?.packs.map((one) => <option key={one.packId} value={one.packId}>{packLabel(one)}</option>)}
            </Select>
          </div>
        </div>
        <SaveError>{error}</SaveError>
        <div>
          <SaveAction isSaving={action.isBusy()} label={t("save")} savingLabel={t("saving")} successLabel={t("saved")} showSuccess={saved} onClick={() => void onSave()} disabled={!data} />
        </div>
      </SettingsCard>
      <DataTable
        rows={rows}
        rowKey={(row) => row.batchId}
        empty={{ icon: <Coins className="w-8 h-8 text-muted/30" />, label: t("empty") }}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={<TableBar footer={{ isLoading: rows === undefined, totalCount: rows?.length ?? 0 }} noun="months" />}
        columns={[
          { key: "month", header: t("columns.month"), className: "min-w-[160px]", cell: (row) => <span className="block truncate text-[13px] text-foreground" title={rowName(row)}>{rowName(row)}</span> },
          { key: "pack", header: t("columns.pack"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.priceGBP === null ? "–" : pounds(row.priceGBP)}</span> },
          { key: "credits", header: t("columns.credits"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.granted.toLocaleString(locale)}</span> },
          { key: "left", header: t("columns.left"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.left.toLocaleString(locale)}</span> },
          { key: "ends", header: t("columns.ends"), cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{shortDay(row.endsAt, locale)}</span> },
        ]}
      />
    </div>
  );
}
