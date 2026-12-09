import type { Fact } from "./insightFacts";

/**
 * The word rules every Ask Hakken answer keeps, whichever way it is reached: the eye's words (`seesFrom`), the SEO
 * Report's summary (`seoReportSummary.ts`) and the chat's answers (`chatEditor.ts`)
 * (ask-hakken-one-team-plan-2026-12-08.md, step 1). They were written for the summary on 8 December 2026, after
 * the agency's own website's report said "reaching 4.3", "Your 1 tracked page", "more enquiries" and "Keep building helpful
 * content". A rule fixed here holds in all three, never page by page (AGENTS.md). No database here.
 */

/** A figure's key as the writers name it, "[[pages.up]]". */
const FIGURE_KEY = /\[\[([^\]]+)\]\]/g;
const YOUR_FIGURE = /\byour\s+\[\[([^\]]+)\]\]/gi;

/** A score's scale, read from its label ("out of 10"); a change in points has none of its own. */
export function scaleOf(fact: Pick<Fact, "key" | "unit" | "label">): string | null {
  if (fact.unit !== "score" || fact.key.endsWith(".change")) return null;
  return /out of \d+/i.exec(fact.label)?.[0].toLowerCase() ?? null;
}

/** What to call conversions, as every writer is told it: the word Hakken uses everywhere. */
export const CONVERSIONS_RULE = "A conversion is each time someone gets in touch or buys, as \"you had fewer conversions\". Never write enquiries or inquiries.";

/** Conversions called enquiries, said after its subject; null when they aren't. */
export function conversionsFault(text: string): string | null {
  const found = /\b(?:enquir|inquir)(?:y|ies)\b/i.exec(text);
  return found ? `says "${found[0]}". Say conversions.` : null;
}

/** Advice that names no page, search or problem to work on, and fits any website. */
const GENERAL_ADVICE = /\b(?:helpful|quality|great|fresh|valuable|engaging) content\b|\bkeep up the good work\b|\bcontinue to monitor\b/i;

/**
 * Plain words that break a rule, each fault said after its subject: "A sentence" and these words. For the eye and the
 * chat; the summary has a second reader for advice of no use (`seoReportSummary.ts`).
 */
export function plainWordFaults(text: string): string[] {
  const conversions = conversionsFault(text);
  const general = GENERAL_ADVICE.exec(text);
  return [
    ...(conversions ? [conversions] : []),
    ...(general ? [`says "${general[0]}". Say which page or searches to work on, and what to change.`] : []),
  ];
}

/**
 * The rules on keyed words, as the eye's writers wrote them (keys and all): a score says its scale, and "your" never
 * comes before a count of one. Each fault is said after its subject, as `plainWordFaults` are. The summary's figures
 * carry their own words, so it needs neither.
 */
export function keyedFaults(keyed: string, facts: ReadonlyMap<string, Pick<Fact, "key" | "unit" | "label" | "value">>): string[] {
  const faults: string[] = [];
  for (const match of keyed.matchAll(FIGURE_KEY)) {
    const fact = facts.get(match[1]);
    const scale = fact ? scaleOf(fact) : null;
    if (scale && !keyed.slice((match.index ?? 0) + match[0].length).trimStart().toLowerCase().startsWith(scale)) {
      faults.push(`gives [[${match[1]}]] with no scale. Write "[[${match[1]}]] ${scale}".`);
    }
  }
  for (const match of keyed.matchAll(YOUR_FIGURE)) {
    if (facts.get(match[1])?.value === 1) faults.push(`writes "your [[${match[1]}]]", and it is 1. Write "your" and the thing, as "your tracked page".`);
  }
  return faults;
}

/** The rules on keyed figures every writer is told, as the summary's writer was told them on 8 December 2026. */
export const SCALE_RULE = "A score says its scale, as \"4.3 out of 10\" or \"96 out of 100\": write its key, then the scale.";
export const YOUR_ONE_RULE = "Never write a count of one after \"your\". Write \"your tracked page\", never \"your 1 tracked page\".";
