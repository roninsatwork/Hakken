"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ConversionsCount, ConversionsMapWords } from "@/src/ui/components/screens/ConversionsMap";
import { useMapWordsAgainst } from "./ConversionsMapWords";
import { periodWord, usePeriod } from "./useAnalytics";

export { COMPARES, COUNTS, Choice, type Compare } from "./ConversionsMapWords";

/**
 * What every Conversions map on a screen shares (conversion-charts-plan.md,
 * 2026-10-29): the Count and Compare choices, the span before's name, and
 * the words a square says. Conversions' own map and a page's conversions by
 * channel both take them from here, so the two maps read the same. The parts
 * that read nothing of Google Analytics' own are in `ConversionsMapWords.tsx`,
 * which an SEO Report shares too.
 */

/** The span before, named as the period's figures name it, at a sentence's start. */
export function useBeforeName(): string {
  const tf = useTranslations("googleAnalytics.filters");
  const locale = useLocale();
  const [period] = usePeriod();
  const before = tf(`before.${periodWord(period)}`);
  return before.charAt(0).toLocaleUpperCase(locale) + before.slice(1);
}

/** The words a Conversions map says, for the unit shown: a row's total, a square's hover and the key. */
export function useMapWords(count: ConversionsCount): ConversionsMapWords {
  return useMapWordsAgainst(count, useBeforeName().toLowerCase());
}
