/**
 * The other businesses one AI answer named, beside a company's own website and its rivals (a question's page in
 * Generative Search, docs/plans/active/generative-search-question-plan-2026-11-25.md, Q3).
 *
 * The collection keeps only the businesses some company watches (`aiAnswers.named`), so a shop nobody watches, such as
 * Screwfix, isn't saved for an answer. Its name is in the answer's words: assistants write each business they list in
 * bold, or as a bold link. Those are read here, in the order the answer gives them, with the business cards ChatGPT's app
 * and Google AI Mode showed beside it (`aiAnswerExtras.businesses`). Nothing is bought or asked for.
 */

/** The most names kept for one answer: more than any answer lists. */
export const MOST_BUSINESSES = 40;

/** Words that make a bold line a heading over a list, such as "Specialist door handle retailers:". */
const HEADING = /\b(retailers|suppliers|options|brands|stores|shops|websites|marketplaces|choices|alternatives|tips)\b/i;

/** The longest a business's name runs, in words and letters: a longer bold line is a sentence. */
const MOST_WORDS = 5;
const MOST_LETTERS = 60;

/** A name or an address as it is compared: lower case, no "the", no "www." or ending, letters and numbers only. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\.(co\.uk|org\.uk|ac\.uk|com|co|uk|net|org|io|shop|store)(\/.*)?$/, "")
    .replace(/^the\s+/, "")
    .replace(/\s*\(.*\)$/, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** The bold names in an answer's words, in order: the linked ones where it links them, else every bold one. */
function boldNames(text: string): string[] {
  const linked = [...text.matchAll(/\*\*\[([^\]]{2,80})\]\([^)]*\)\*\*/g)].map((match) => match[1]);
  const bold = linked.length > 0 ? linked : [...text.matchAll(/\*\*([^*[\]\n]{2,80})\*\*/g)].map((match) => match[1]);
  return bold
    .map((name) => name.replace(/[:.,]+$/, "").trim())
    .filter((name) => name.length <= MOST_LETTERS && name.split(/\s+/).length <= MOST_WORDS && !HEADING.test(name) && !/^\d/.test(name));
}

/**
 * The businesses an answer named that aren't yours or a rival's: each once, as the answer wrote it, in its order, then
 * the cards beside it. `ours` holds the names and addresses of the company's website and its rivals.
 */
export function otherBusinesses(text: string | null, cards: readonly string[], ours: readonly string[]): string[] {
  const own = ours.map(nameKey).filter((key) => key.length > 0);
  // "The Door Handle Company Ltd" is The Door Handle Company: one name starting the other counts, once it's long enough
  // not to catch every name starting with the same word.
  const isOurs = (key: string) => own.some((known) => key === known || (Math.min(key.length, known.length) >= 6 && (key.startsWith(known) || known.startsWith(key))));
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const name of [...(text ? boldNames(text) : []), ...cards]) {
    const key = nameKey(name);
    if (key.length < 2 || seen.has(key) || isOurs(key)) continue;
    seen.add(key);
    kept.push(name.trim());
    if (kept.length === MOST_BUSINESSES) break;
  }
  return kept;
}
