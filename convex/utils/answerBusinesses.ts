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

/**
 * A name or an address as it is compared: lower case, no "the", no "www." or ending, no "and", letters and numbers only,
 * so "Founder and Lightning" is "Founder + Lightning".
 */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\.(co\.uk|org\.uk|ac\.uk|com|co|uk|net|org|io|shop|store)(\/.*)?$/, "")
    .replace(/^the\s+/, "")
    .replace(/\s*\(.*\)$/, "")
    .replace(/\band\b/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** Small words a business's name may keep in lower case, such as "World of Brass", "Phorm x Morph" or "Make it Clear". */
const JOINING = new Set(["a", "an", "and", "at", "by", "de", "du", "for", "in", "it", "la", "le", "n", "of", "on", "or", "the", "to", "van", "via", "von", "with", "x"]);

/** A bold phrase without markdown's escapes: "Why I'd recommend them\:" reads "Why I'd recommend them:". */
function unescaped(phrase: string): string {
  return phrase.replace(/\\(?=[^\p{L}\p{N}\s])/gu, "").replace(/[\s\\]+$/, "").trim();
}

/**
 * A phrase worded as a sentence, not a name: a plain lower-case word after its first, as in "Why I'd recommend them", or
 * a small word at its end, as in "Best for". A name capitalises its words, bar small ones such as "of". Only the part
 * before a note is read, so "Vanilla Circus — near Woking" is a name, and so is one styled in lower case, "hedgehog lab".
 */
function readsAsSentence(phrase: string): boolean {
  const words = phrase
    .split(/\s+[-–—/]\s+|\s*\(/)[0]
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter((word) => word.length > 0);
  if (words.length < 2 || !/^\p{Lu}/u.test(words[0])) return false;
  return words.slice(1).some((word) => /^\p{Ll}[\p{Ll}'’-]*$/u.test(word) && !JOINING.has(word)) || JOINING.has(words[words.length - 1]);
}

/**
 * The bold names in an answer's words, in order: the linked ones where it links them, else every bold one, without the
 * number of a numbered list ("**3\. Founders Factory**"). A bold label ending in a colon is left out when the answer
 * repeats it, as "Best for:" under each business, or words it as a sentence, as "Why I'd recommend them:"; a name
 * written "**Screwfix:**" stays. A numbered one ending in a colon heads a list, as "**2. Builders Merchants:**".
 */
function boldNames(text: string): string[] {
  const linked = [...text.matchAll(/\*\*\[([^\]]{2,80})\]\([^)]*\)\*\*/g)].map((match) => ({ numbered: false, phrase: unescaped(match[1]) }));
  const bold = linked.length > 0 ? linked : [...text.matchAll(/\*\*(\d{1,2}\\?[.)]\s+)?([^*[\]\n]{2,80})\*\*/g)].map((match) => ({ numbered: match[1] !== undefined, phrase: unescaped(match[2]) }));
  const labels = new Map<string, number>();
  for (const { phrase } of bold) if (phrase.endsWith(":")) labels.set(phrase.toLowerCase(), (labels.get(phrase.toLowerCase()) ?? 0) + 1);
  const isLabel = ({ numbered, phrase }: { numbered: boolean; phrase: string }) =>
    (phrase.endsWith(":") && (numbered || (labels.get(phrase.toLowerCase()) ?? 0) > 1)) || ((numbered || phrase.endsWith(":")) && readsAsSentence(phrase));
  return bold
    .filter((entry) => !isLabel(entry))
    .map(({ phrase }) => phrase.replace(/[:.,]+$/, "").trim())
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
