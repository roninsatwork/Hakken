"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { PageSection } from "../../_components/PageSection";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { PositionCell } from "../../sites/_components/SiteCells";
import { formatNumber } from "../../sites/_components/siteFormat";
import { COUNTRY_KEYS, VERDICT_TONES, isIntent, type Verdict } from "./researchWords";
import type { ResearchProblem } from "@/convex/utils/researchProblems";

/**
 * The cells Keyword research's tables share, so a difficulty, an intent, a
 * position and a verdict read the same on every one of its screens
 * (docs/plans/active/keyword-research-plan.md, boards 1, 2 and 7). Built on
 * the kit's labels and Sites' own cells.
 */

/**
 * A difficulty: its number alone, "64". No word beside it (Anthony, 3 December 2026: "for keyword difficulty we dont
 * need the descriptions just the numbers").
 */
export function DifficultyCell({ value }: { value: number | null }) {
  if (value === null) return <NoFigure />;
  return <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-foreground">{value}</span>;
}

/** What searchers want, as plain words: a kind, so the kit's `TagLabel`, as drawn. */
export function IntentWord({ intent }: { intent: string | null }) {
  const t = useTranslations("keywordResearch.intents");
  if (!isIntent(intent)) return <NoFigure />;
  return <TagLabel>{t(intent)}</TagLabel>;
}

/**
 * Where the website stands on Google for a keyword: its place, or a dash when it isn't in the top 100 or nothing was
 * measured (Anthony, 3 December 2026: "we dont need not in top 100 either we can just use a -").
 */
export function ResearchPositionCell({ position }: { position: number | null }) {
  return position === null ? <NoFigure /> : <PositionCell position={position} />;
}

/** One of the four answers, or "Not judged yet" where the figures it needs are missing. */
export function VerdictLabel({ verdict, size }: { verdict: Verdict | null; size?: "sm" | "md" }) {
  const t = useTranslations("keywordResearch.verdicts");
  if (!verdict) return <StatusLabel tone="neutral" size={size}>{t("NONE")}</StatusLabel>;
  return <StatusLabel tone={VERDICT_TONES[verdict]} size={size}>{t(verdict)}</StatusLabel>;
}

/**
 * A box's line under its figure on every Keyword research page: one line, never two (Anthony, 3 December 2026: "i only want 1
 * line in the hero boxes, nver 2"). A line too long for a narrow box is cut, and reads whole on hover.
 */
export function OneLine({ children }: { children: string }) {
  return <span className="block truncate text-secondary" title={children}>{children}</span>;
}

/** A plain number in a table, in the figures' type. */
export function FigureCell({ value, text }: { value: number | null; text?: string }) {
  if (value === null) return <NoFigure />;
  return <span className="font-mono text-[12px] tabular-nums text-foreground">{text ?? formatNumber(value)}</span>;
}

/** A section's title above what it holds: the app's shared `PageSection`, as drawn for Past lookups and Research lists. */
export function ResearchSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <PageSection title={title} description={description}>{children}</PageSection>;
}

/** The country a lookup is in, in the reader's language where we have its name. */
export function useCountryName(): (code: number, fallback: string) => string {
  const t = useTranslations("keywordResearch.countries");
  return (code, fallback) => {
    const key = COUNTRY_KEYS[code];
    return key && t.has(key) ? t(key) : fallback;
  };
}

/** "in the United Kingdom", "nel Regno Unito": a country as a sentence says where. */
/** Why a part of a lookup failed, in the screen's own words: the server sends a code, never a sentence of its own. */
export function useProblemWords(): (problem: ResearchProblem | null, fallback: string) => string {
  const t = useTranslations("keywordResearch.problems");
  return (problem, fallback) => (problem ? t(problem) : fallback);
}

export function usePlaceIn(): (code: number, fallback: string) => string {
  const t = useTranslations("keywordResearch");
  const countryName = useCountryName();
  return (code, fallback) => {
    const key = COUNTRY_KEYS[code];
    return key && t.has(`placeIn.${key}`) ? t(`placeIn.${key}`) : t("placeInOther", { country: countryName(code, fallback) });
  };
}
