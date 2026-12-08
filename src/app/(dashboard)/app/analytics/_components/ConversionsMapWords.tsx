"use client";

import { useTranslations } from "next-intl";
import { Select } from "@/src/ui/components/screens/Select";
import type { ConversionsCount, ConversionsMapWords } from "@/src/ui/components/screens/ConversionsMap";

/**
 * The Conversions map's choices and words that read nothing from Google Analytics: the Count and Compare choices, the
 * dropdown they wear, and what a square says. Google Analytics' maps (`ConversionsMapChoices.tsx`) and the SEO Report's
 * (`ReportConversions.tsx`, 8 December 2026) both take them from here, so the maps read the same.
 */

export const COUNTS = ["visits", "rate", "events"] as const;
export const COMPARES = ["none", "before"] as const;
export type Compare = (typeof COMPARES)[number];

/** The dropdowns a card wears: a label, its choices, and the words for each. */
export function Choice<T extends string>({ label, value, choices, word, onChange }: { label: string; value: T; choices: readonly T[]; word: (choice: T) => string; onChange: (next: T) => void }) {
  return (
    <Select chip={{ label, choice: word(value), changed: false }} value={value} onChange={(next) => onChange(next as T)} aria-label={label}>
      {choices.map((choice) => <option key={choice} value={choice}>{word(choice)}</option>)}
    </Select>
  );
}

/**
 * The words a Conversions map says, for the unit shown: a row's total, a square's hover and the key. `before` is the span
 * before as it reads inside a sentence: "the month before" on Google Analytics, "8 Oct to 6 Nov" on a report.
 */
export function useMapWordsAgainst(count: ConversionsCount, before: string): ConversionsMapWords {
  const t = useTranslations("googleAnalytics.conversionsMap");
  return {
    rowTotal: (row, total) => `${count === "rate" ? t("rowRate", { rate: `${(100 * total.rate).toFixed(1)}%` }) : count === "events" ? t("rowTimes", { count: total.times }) : t("rowVisits", { count: total.visits })}${row.counted ? "" : t("notCounted")}`,
    hover: (row, column, value, cell) => count === "rate"
      ? t("hoverRate", { event: row.name, kind: column.name, value, did: cell.visits, visits: column.visits })
      : t("hover", { event: row.name, kind: column.name, value }),
    hoverBefore: (value, change) => t("hoverBefore", { before, value, change: change ?? "–" }),
    shades: count === "rate" ? t("shadesRate") : t("shadesCount"),
    empty: t("empty"),
  };
}
