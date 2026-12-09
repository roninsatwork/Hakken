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
const CHANGE_KEY = /\[\[[^\]]+\.change\]\]/;
const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const DATE_RANGE = new RegExp(`\\b\\d{1,2} (?:${MONTHS}) to \\d{1,2} (?:${MONTHS})\\b`, "i");

/** A score's scale, read from its label ("out of 10"); a change in points has none of its own. */
export function scaleOf(fact: Pick<Fact, "key" | "unit" | "label">): string | null {
  if (fact.unit !== "score" || fact.key.endsWith(".change")) return null;
  return /out of \d+/i.exec(fact.label)?.[0].toLowerCase() ?? null;
}

/** What to call conversions, as every writer is told it. `NEVER_WORDS` checks both halves. */
export const CONVERSIONS_RULE = "A conversion is someone getting in touch or buying. Never write enquiries or inquiries, and never say people became conversions. Write \"you had fewer conversions\".";

/**
 * Words no answer uses, whoever it's for. "Enquiries" is Conversions everywhere in Hakken; general advice names no
 * page, search or problem to work on, and fits any website.
 */
const NEVER_WORDS: ReadonlyArray<{ pattern: RegExp; fix: string }> = [
  { pattern: /\b(?:enquir|inquir)(?:y|ies)\b/i, fix: "Say conversions." },
  // The summary of 8 December 2026: "Fewer people became conversions". A conversion is what someone does, not who they are.
  { pattern: /\b(?:became|becom(?:e|es|ing)) (?:(?:more |fewer |[\d,.]+ )?conversions|a conversion)\b/i, fix: "People don't become conversions. Say there were more or fewer conversions." },
  { pattern: /\b(?:helpful|quality|great|fresh|valuable|engaging) content\b|\bkeep up the good work\b|\bcontinue to monitor\b/i, fix: "Say which page or searches to work on, and what to change." },
];

/**
 * A tool's own name for a figure, which a business owner doesn't know. Only where the reader isn't on the page that
 * uses the word: Search Console's Volatility screen is called Volatility, so its eye may say it.
 */
const TOOL_NAMES: ReadonlyArray<{ pattern: RegExp; fix: string }> = [
  { pattern: /\bvolatility\b/i, fix: "Say what it means in plain words, as \"Google's results moved most on 10 November\"." },
  { pattern: /\bdomain rank\b/i, fix: "Say what it means in plain words, as \"strength in Google's eyes\"." },
  // The summary of 9 December 2026. Only beside a word for visits, so a shop's own "organic tea" is left alone.
  { pattern: /\borganic (?:visit(?:or)?s?|traffic|search|clicks?|sessions?)\b/i, fix: "Say \"visits from Google and other search engines\"." },
  { pattern: /\bdead[ -]clicks?\b/i, fix: "Say \"a click that did nothing\"." },
];

/** Plain words that break a rule, each fault said after its subject: "A sentence" or "Paragraph 2" and these words. */
export function plainWordFaults(text: string, options: { toolNames?: boolean } = {}): string[] {
  const faults: string[] = [];
  for (const word of [...NEVER_WORDS, ...(options.toolNames ? TOOL_NAMES : [])]) {
    const found = word.pattern.exec(text);
    if (found) faults.push(`says "${found[0]}". ${word.fix}`);
  }
  return faults;
}

/** What the keyed rules need to know beyond the facts. */
export type KeyedRuleOptions = {
  /**
   * The days the earlier dates start on, as the words name them ("8 October"). A change said "from" one of them, with
   * no "than", reads as a change during those dates.
   */
  earlierStarts?: readonly string[];
  /** A fact with no dates is how things stand at the newest check, so a sentence of them never names dates. */
  datelessIsNewest?: boolean;
};

/**
 * The rules on keyed words, as the writer wrote them (keys and all): a score says its scale, "your" never comes before
 * a count of one, a change is said with "than", and a figure from the newest check is never given dates. Each fault is
 * said after its subject, as `plainWordFaults` are.
 */
export function keyedFaults(keyed: string, facts: ReadonlyMap<string, Pick<Fact, "key" | "unit" | "label" | "value" | "from">>, options: KeyedRuleOptions = {}): string[] {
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
  for (const sentence of keyed.split(/(?<=[.!?])\s+/)) {
    const named = [...sentence.matchAll(FIGURE_KEY)].map((match) => facts.get(match[1]));
    if (options.datelessIsNewest && named.length > 0 && named.every((fact) => fact && !fact.from) && DATE_RANGE.test(sentence)) {
      faults.push(`says "${sentence}" with dates, but its figures are from the newest check or audit. Say "at the newest check" or "at the newest audit".`);
    }
    if (!CHANGE_KEY.test(sentence) || /\bthan\b/i.test(sentence)) continue;
    const during = (options.earlierStarts ?? []).find((day) => new RegExp(`\\bfrom ${day}\\b`, "i").test(sentence));
    if (during) faults.push(`says "${sentence}", as if the change happened during the earlier dates. Write it with "than", as "more than from ${during} to …".`);
  }
  return faults;
}

/** The rules on keyed figures every writer is told, as the summary's writer was told them on 8 December 2026. */
export const SCALE_RULE = "A score says its scale, as \"4.3 out of 10\" or \"96 out of 100\": write its key, then the scale.";
export const YOUR_ONE_RULE = "Never write a count of one after \"your\". Write \"your tracked page\", never \"your 1 tracked page\".";
