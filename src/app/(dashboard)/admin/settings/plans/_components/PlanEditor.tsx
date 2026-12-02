"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { CreditCard, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { COMPANY_MODULES } from "@/convex/utils/companyModules";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatExactGBP } from "@/src/lib/currency";
import { Button } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { Field } from "@/src/ui/components/screens/Field";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";

export type EditablePlan = {
  planId: Id<"plans">;
  name: string;
  priceGBP: number;
  grantedModules: string[];
  isActive: boolean;
  companies: number;
};

/**
 * A plan's own page (plans-and-credit-packs-plan-2026-12-02.md, the A plan board): its name, its price a month and the
 * features it switches on, where a pop-up on the Plans list used to be. Used for a new plan too, with nothing in it.
 */
export function PlanEditor({ plan }: { plan: EditablePlan | null }) {
  const t = useTranslations("admin.plansPage");
  const tModules = useTranslations("admin.companies.modules");
  const router = useRouter();
  const createPlan = useMutation(api.plans.createPlan);
  const updatePlan = useMutation(api.plans.updatePlan);
  const deletePlan = useMutation(api.plans.deletePlan);
  const action = useAdminAction({ scope: "admin-plan" });

  const [name, setName] = useState(plan?.name ?? "");
  const [price, setPrice] = useState(plan ? String(plan.priceGBP) : "");
  const [modules, setModules] = useState<string[]>(plan?.grantedModules ?? []);
  const [inUse, setInUse] = useState(plan?.isActive ?? true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  const save = async () => {
    const priceGBP = Number(price.replace(/[£,\s]/g, ""));
    if (!name.trim()) return setError(t("editor.errors.name"));
    if (!Number.isFinite(priceGBP) || priceGBP < 0) return setError(t("editor.errors.price"));
    setError("");
    const outcome = await action.run(async () => {
      if (plan) {
        await updatePlan({ id: plan.planId, name: name.trim(), priceGBP, grantedModules: modules, isActive: inUse });
        return plan.planId;
      }
      return await createPlan({ name: name.trim(), messageLimit: -1, priceGBP, grantedModules: modules, isActive: inUse });
    }, { suppressErrorToast: true, fallbackMessage: t("editor.errors.saveFailed") });
    if (!outcome.ok) return setError(outcome.message ?? t("editor.errors.saveFailed"));
    if (!plan && outcome.data) router.push(`/admin/settings/plans/${outcome.data}`);
    else setSaved(true);
  };

  const remove = async () => {
    if (!plan) return;
    const outcome = await action.run(() => deletePlan({ id: plan.planId }), { suppressErrorToast: true, fallbackMessage: t("editor.errors.deleteFailed") });
    if (outcome.ok) router.push("/admin/settings/plans");
    else setError(outcome.message ?? t("editor.errors.deleteFailed"));
    setDeleting(false);
  };

  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={{ href: "/admin/settings/plans", label: t("title") }}
        icon={<CreditCard className="h-6 w-6 text-brand" />}
        title={plan ? plan.name : t("editor.newTitle")}
        description={plan ? t("editor.description", { price: formatExactGBP(plan.priceGBP) }) : t("description")}
      />
      <SettingsCard title={t("editor.planCard")}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={t("editor.name")} value={name} onChange={(event) => setName(event.target.value)} />
          <Field label={t("editor.price")} hint={t("editor.priceHint")} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} />
        </div>
        <Checkbox label={t("inUse")} checked={inUse} onChange={setInUse} />
      </SettingsCard>
      <SettingsCard title={t("editor.featuresCard")}>
        <p className="text-[12px] leading-relaxed text-secondary">{t("editor.featuresHint")}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {COMPANY_MODULES.map((module) => (
            <Checkbox
              key={module.key}
              label={tModules(`${module.key}.name`)}
              checked={modules.includes(module.key)}
              onChange={(on) => setModules((before) => (on ? [...before, module.key] : before.filter((key) => key !== module.key)))}
            />
          ))}
        </div>
      </SettingsCard>
      <SaveError>{error}</SaveError>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          {plan ? (
            <Button variant="quiet" onClick={() => setDeleting(true)} className="flex items-center gap-2 px-3 py-2 text-[12px]">
              <Trash2 className="h-3.5 w-3.5" />
              {t("editor.delete")}
            </Button>
          ) : null}
          {plan ? <Link href={`/admin/settings/plans/${plan.planId}/billing`} className="text-[12px] text-secondary underline underline-offset-4">{t("editor.stripe")}</Link> : null}
        </div>
        <div className="flex items-center gap-3">
          <Button variant="quiet" onClick={() => router.push("/admin/settings/plans")} className="px-5 py-2.5 text-[13px]">{t("editor.cancel")}</Button>
          <SaveAction isSaving={action.isBusy()} label={t("editor.save")} savingLabel={t("editor.saving")} successLabel={t("editor.saved")} showSuccess={saved} onClick={() => void save()} />
        </div>
      </div>
      {plan ? (
        <ConfirmationModal
          isOpen={deleting}
          onClose={() => setDeleting(false)}
          title={t("editor.deleteTitle", { name: plan.name })}
          cancelLabel={t("editor.cancel")}
          confirmLabel={t("editor.delete")}
          isSubmitting={action.isBusy()}
          onConfirm={() => void remove()}
        >
          <p className="text-[13px] text-secondary">{plan.companies > 0 ? t("editor.deleteBlocked", { count: plan.companies }) : t("editor.deleteBody")}</p>
        </ConfirmationModal>
      ) : null}
    </div>
  );
}
