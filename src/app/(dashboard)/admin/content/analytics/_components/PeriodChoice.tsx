"use client";

import { Select } from "@/src/ui/components/screens/Select";

import { useTranslations } from "next-intl";

import { PERIODS, usePeriod } from "./usePeriod";

/** Last 7, 30 or 90 days, or 12 months: the period every Analytics screen reads. */
export function PeriodChoice() {
  const t = useTranslations("admin.contentAnalytics.periods");
  const [period, choose] = usePeriod();
  return (
    <Select
      chip={{ label: t("label"), choice: (PERIODS.map((value) => ({ value, label: t(value) }))).find((option) => option.value === period)?.label, changed: false }}
      value={period}
      onChange={(next) => (choose)(next as typeof period)}
    >
      {(PERIODS.map((value) => ({ value, label: t(value) }))).map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </Select>
  );
}
