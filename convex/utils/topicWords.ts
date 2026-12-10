/**
 * A keyword's main words, as the rules that sort keywords into topics compare them
 * (topical-authority-cheap-plan-2026-12-08.md, "Sort by rules and Jev"). Pure, so the same keywords give the same
 * words every month.
 *
 * - **Small words go**: "a", "the", "for", "near me".
 * - **Endings go**: "developers", "developer" and "development" are one word, as are "apps" and "app".
 * - **Kind words go**: "agency", "company", "services", "firm". "web design agency" and "web design company" are one
 *   search to a buyer.
 * - **Place words go**: a word that ends several keywords which are keywords without it too ("app developers leeds"
 *   and "app developers"), found in the keywords themselves, so no list of towns is kept.
 * - **A question stays a question**: "what is a web application" is told apart from "web application companies" by a
 *   mark, so a guide and a page selling the service don't share a family by accident.
 */

/** Small words left out of every comparison. */
export const SMALL_WORDS: ReadonlySet<string> = new Set([
  "a", "an", "the", "and", "&", "or", "of", "for", "in", "on", "to", "with", "by", "at", "from", "near", "me", "my", "your", "you", "i",
  "best", "top", "vs", "versus", "2023", "2024", "2025", "2026", "2027",
]);

/** Words that start a question. */
const QUESTION = new Set(["what", "how", "why", "when", "where", "who", "which", "is", "are", "can", "does", "do", "should", "will", "define", "meaning"]);

/**
 * Words that say what kind of seller, not what is sold, stemmed (`stem`). Kept generic: no trade's own words, so the
 * rules work for any website.
 */
export const KIND_WORDS: ReadonlySet<string> = new Set([
  "agency", "agencies", "company", "companies", "firm", "studio", "service", "consultant", "consultancy", "consulting", "specialist", "expert",
  "provider", "partner", "freelance", "freelancer", "professional", "solution", "uk", "local", "cheap", "affordable", "list", "near",
].map((word) => stem(word)));

/** Short words written in capitals when a topic or group is named. */
const CAPITALS = new Set(["ai", "ui", "ux", "seo", "ppc", "crm", "cms", "mvp", "b2b", "b2c", "uk", "api", "erp", "sme", "it", "llm", "gpt", "aaa", "vr", "ar", "3d", "2d", "hr", "pr", "faq", "nhs"]);

/** Short words with capitals of their own, at the start of a name too. */
const OWN_CAPITALS: Record<string, string> = { ios: "iOS", saas: "SaaS" };

/** A word with its ending taken off, so "developers", "developer" and "development" compare as one. */
export function stem(raw: string): string {
  let word = raw.toLowerCase();
  if (word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ment") && word.length > 7) return word.slice(0, -4);
  if (word.endsWith("ers") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("er") && word.length > 5) return word.slice(0, -2);
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("s") && !/(ss|us|is)$/.test(word)) word = word.slice(0, -1);
  return word;
}

/** A keyword's words, lower case, in order, "e-commerce" and "e commerce" written as "ecommerce". */
export const tokensOf = (keyword: string): string[] => keyword.toLowerCase().replace(/\be[\s-]+commerce\b/g, "ecommerce").match(/[a-z0-9&]+/g) ?? [];

/**
 * Short forms counted as one word with the long, as Google counts them as one search (`searchFamilies.ts`): website
 * for web, app for application, develop for dev.
 */
const SAME_WORD: Record<string, string> = { website: "web", application: "app", dev: "develop", ecom: "ecommerce" };

/** A word as the rules compare it: its ending off, then its short form. */
export const wordOf = (token: string): string => {
  const stemmed = stem(token);
  return SAME_WORD[stemmed] ?? stemmed;
};

/** Whether a keyword asks a question: "what is a web application", "how much does an app cost". */
export const isQuestion = (keyword: string): boolean => QUESTION.has(tokensOf(keyword)[0] ?? "");

/**
 * The place words among some keywords: a word that ends at least `least` keywords which, without it, are keywords too,
 * and does so in at least a tenth of the keywords holding it. "leeds", "london" and "surrey" are, from "app developers
 * leeds" and "app developers"; "design" isn't, though "web design" and "web" are both keywords, as it sits inside
 * hundreds of others.
 */
export function placeWords(keywords: readonly string[], least = 3): Set<string> {
  const known = new Set(keywords.map((keyword) => tokensOf(keyword).join(" ")));
  const ends = new Map<string, number>();
  const holding = new Map<string, number>();
  for (const keyword of known) {
    const tokens = keyword.split(" ");
    for (const token of new Set(tokens)) holding.set(token, (holding.get(token) ?? 0) + 1);
    if (tokens.length < 2) continue;
    const last = tokens[tokens.length - 1] as string;
    if (known.has(tokens.slice(0, -1).join(" "))) ends.set(last, (ends.get(last) ?? 0) + 1);
  }
  return new Set([...ends]
    .filter(([word, count]) => count >= least && count * 10 >= (holding.get(word) ?? 0) && !QUESTION.has(word))
    .map(([word]) => wordOf(word)));
}

/** A keyword's main words: stemmed, once each, sorted, with small, kind and place words left out. */
export function mainWords(keyword: string, places: ReadonlySet<string>): string[] {
  const stems = tokensOf(keyword).filter((token) => !SMALL_WORDS.has(token) && !QUESTION.has(token)).map(wordOf);
  const main = stems.filter((word) => !KIND_WORDS.has(word) && !places.has(word));
  // "agency london" has no main word of its own: its kind word stands for it.
  return [...new Set(main.length ? main : stems)].sort();
}

/** The family a keyword's main words make: a question marked apart. */
export function familyOf(keyword: string, places: ReadonlySet<string>): string {
  return `${isQuestion(keyword) ? "? " : ""}${mainWords(keyword, places).join(" ")}`;
}

/** The share of words two lists have in common, of all the words in either: 0 to 1. */
export function wordShare(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  const left = new Set(a);
  const both = b.filter((word) => left.has(word)).length;
  return both / (left.size + b.length - both);
}

/** A name in sentence case, short forms in capitals: "Ai development agency" is "AI development agency". */
export function sentenceCase(text: string): string {
  const words = text.trim().replace(/\s+/g, " ").split(" ").map((word) => OWN_CAPITALS[word.toLowerCase()] ?? (CAPITALS.has(word.toLowerCase()) ? word.toUpperCase() : word.toLowerCase()));
  const first = words[0] ?? "";
  if (first && first === first.toLowerCase()) words[0] = `${first.charAt(0).toUpperCase()}${first.slice(1)}`;
  return words.join(" ");
}
