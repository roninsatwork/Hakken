"use client";

import { useTranslations } from "next-intl";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { changeOn } from "./measures";

/**
 * Views beside the period before: "▲ 12%" under the number, and "Compared with the 30 days before." in the box's (i)
 * (docs/design-system/components/Figure), or nothing to compare.
 */
export function ViewsChange({ now, before, days }: { now: number; before: number; days: number }) {
  const t = useTranslations("admin.contentAnalytics.overview");
  const tc = useTranslations("ui.change");
  const change = changeOn(now, before);
  if (change === null) return <ChangeLine by={null} against={t("nothingBefore")} />;
  const against = t("against", { days });
  if (change === 0) return <ChangeLine by={0} against={against}>{tc("noChange")}</ChangeLine>;
  return <ChangeLine by={change} against={against}>{tc(change > 0 ? "up" : "down", { change: `${Math.abs(change)}%` })}</ChangeLine>;
}
