"use client";

import { useTranslations } from "next-intl";
import { Select } from "@/src/ui/components/screens/Select";

/**
 * Two or three views of one chart, card or table: the Performance card's Metrics, Competitors and Years, the
 * Competitors card's Searches and Traffic. A drop-down whose face says what it shows ("Show: Traffic"), never a row of
 * buttons (Anthony, 2026-12-01: "we dont do switches in charts or tables - we do drop downs", and 17 December 2026,
 * the design system's plan, step 8). The name stays, so every page that drew the switch draws the drop-down.
 */
export function SiteViewSwitch<Value extends string>({
  label,
  face,
  options,
  value,
  onChange,
}: {
  /** What the views are views of, for a screen reader. */
  label: string;
  /** What the face says before the view. "Show" unless the drop-down picks something else, as Where it was asked. */
  face?: string;
  options: ReadonlyArray<{ value: Value; label: string }>;
  value: Value;
  onChange: (value: Value) => void;
}) {
  const t = useTranslations("ui.table");
  const chosen = options.find((option) => option.value === value)?.label ?? null;
  return (
    <Select chip={{ label: face ?? t("show"), choice: chosen, changed: false }} aria-label={label} value={value} onChange={(next) => onChange(next as Value)}>
      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </Select>
  );
}
