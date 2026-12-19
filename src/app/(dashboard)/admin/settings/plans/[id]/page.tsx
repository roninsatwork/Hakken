"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PlanEditor } from "../_components/PlanEditor";

/** A plan's own page (plans-and-credit-packs-plan-2026-12-02.md, the A plan board). */
export default function PlanPage() {
  const t = useTranslations("admin.plansPage");
  const params = useParams<{ id: string }>();
  const plan = useQuery(api.plans.planForEdit, { id: params.id as Id<"plans"> });
  if (plan === undefined) return <LoadingBlock className="h-40" />;
  if (plan === null) return <Notice tone="warning">{t("editor.gone")}</Notice>;
  return <PlanEditor key={plan.planId} plan={plan} />;
}
