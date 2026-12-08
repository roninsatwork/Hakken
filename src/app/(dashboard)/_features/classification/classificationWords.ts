"use client";

import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";
import type { Doc } from "@/convex/_generated/dataModel";

/**
 * What the Classification screens share (docs/plans/active/page-groups-plan.md, decision 6): the types and kinds of
 * rule in the order they are offered, and their words. Shared by Admin's Page classification and a company admin's own
 * Classifications in Settings (clients-mix-build-plan-2026-12-05.md), each in its own words: `words` is the place in the
 * catalogue, with the same keys in each.
 */

export type ClassificationType = Doc<"pageClassifications">["type"];
export type LineKind = Doc<"pageClassificationLines">["kind"];

export const LINE_KINDS: readonly LineKind[] = ["STARTS_WITH", "CONTAINS", "EXACT", "SITEMAP_FILE"];

/**
 * The types a classification picks from, in the order they are offered and
 * the reader's language: the one list of System Settings → Classification
 * (docs/plans/active/classification-types-plan.md). `choices` is undefined
 * while it loads.
 */
export function useClassificationTypes() {
  const language = useLocale();
  const choices = useQuery(api.classificationTypes.classificationTypeChoices, { language });
  const byKey = new Map((choices ?? []).map((choice) => [choice.key, choice]));
  return {
    choices,
    /** A type's name; "…" while the list loads. */
    nameOf: (type: ClassificationType) => byKey.get(type)?.name ?? (choices === undefined ? "…" : "–"),
  };
}

export function useClassificationWords(words: string) {
  const t = useTranslations(words);
  return {
    kind: (kind: LineKind) => t(`kinds.${kind}`),
    /** A rule as a sentence reads it: "starts with /hub/". */
    line: (line: { kind: LineKind; value: string }) => `${t(`kindsInline.${line.kind}`)} ${line.value}`,
  };
}
