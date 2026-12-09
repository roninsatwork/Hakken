/**
 * The writing guide's machine-checkable rules for words an agent writes at run time
 * (docs/developer/writing-guide.md; memory "plain words for every agent": the rule binds every agent's client-facing
 * text, in its instructions and its pre-save check). The same rules `npm run check:words` and `npm run check:reading`
 * hold the screens to (`scripts/word-style.mjs`, `scripts/reading-age.mjs`), which Convex code can't import while it
 * runs; `writingRules.test.ts` holds this copy to those two over every line of `messages/en.json`, so they never drift.
 */

/** The hardest a line may be (`MOST_READING_AGE`), and the shortest judged (`FEWEST_WORDS`). */
export const MOST_READING_AGE = 14;
export const FEWEST_WORDS = 8;
const FEWEST_WORDS_FOR_HAKKEN = 6;
const WORDS_EACH_SIDE = 3;
const WORDS_BEFORE_COLON = 2;

const KNOWN_NAMES = /\b(?:Google Analytics|Search Console|Microsoft Clarity|Bing Webmaster(?: Tools)?)\b/g;
const NOT_READ = /\S*[./@_]\S*[a-z0-9/]\S*/g;

function syllables(word: string): number {
  let letters = word.toLowerCase().replace(/[^a-z]/g, "");
  if (letters.length <= 3) return 1;
  letters = letters.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, (letters.match(/[aeiouy]{1,2}/g) ?? []).length);
}

const readWords = (text: string) => text.replace(KNOWN_NAMES, "Google").replace(NOT_READ, "").match(/[A-Za-z0-9'’-]+/g) ?? [];

/** The Flesch-Kincaid grade plus five, or null when there are no words. */
export function readingAge(text: string): number | null {
  const words = readWords(text);
  // An address that ends a sentence leaves its full stop, or the two sentences would count as one long one.
  const plain = text.replace(KNOWN_NAMES, "Google").replace(NOT_READ, (address) => /[.!?]$/.exec(address)?.[0] ?? "");
  const sentences = plain.split(/[.!?]+(?:\s|$)/).filter((part) => /[A-Za-z]/.test(part));
  if (words.length === 0 || sentences.length === 0) return null;
  const sounds = words.reduce((sum, word) => sum + syllables(word), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (sounds / words.length) - 15.59 + 5;
}

/** Long enough to judge, and over the age. */
export function tooHard(text: string): boolean {
  if (readWords(text).length < FEWEST_WORDS) return false;
  const age = readingAge(text);
  return age !== null && age > MOST_READING_AGE;
}

const UNNAMED_PERIOD = /\bthe\s+(?:month|week|year|days|span|period)\s+before\b|\bthe\s+last\s+days\b/i;
const HAKKEN_NAMES = /\bAsk Hakken\b|\bHakken tasks\b/gi;
const QUOTED = /"[^"]*"|“[^”]*”|‘[^’]*’/g;
const NOT_WORDS = /\S*(?::\/\/|[./@_])\S*/g;
const EM_DASH = /\S\s*—\s*\S/;
const LIST_WORD = "[A-Za-z0-9’'%]+";
const OXFORD_COMMA = new RegExp(`(?:^|[^\\w,]\\s)${LIST_WORD}(?: ${LIST_WORD})?, ${LIST_WORD}(?: ${LIST_WORD})?, (?:and|or) ${LIST_WORD}`);

const wordsOf = (text: string) => text.match(/[A-Za-z0-9'’]+/g) ?? [];
const letterWordsOf = (text: string) => text.match(/[A-Za-z][A-Za-z'’]+/g) ?? [];
const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);

function colonJoins(sentence: string): boolean {
  const plain = sentence.replace(NOT_WORDS, " ").replace(/\d:\d/g, " ");
  const at = plain.indexOf(":");
  if (at < 0) return false;
  return wordsOf(plain.slice(0, at)).length >= WORDS_BEFORE_COLON && letterWordsOf(plain.slice(at + 1)).length >= WORDS_EACH_SIDE;
}

function dashJoins(sentence: string): boolean {
  const plain = sentence.replace(NOT_WORDS, " ");
  return [...plain.matchAll(/\s[-–—]\s/g)].some((dash) => {
    const at = dash.index ?? 0;
    if (/^\d/.test(plain.slice(at + dash[0].length))) return false;
    return letterWordsOf(plain.slice(0, at)).length >= WORDS_EACH_SIDE && letterWordsOf(plain.slice(at + dash[0].length)).length >= WORDS_EACH_SIDE;
  });
}

export type WritingRule = "named-month" | "colon" | "dash" | "em-dash" | "oxford-comma" | "hakken" | "reading-age";

/** The rules a line breaks, each with what to do in plain words: the screens' own checks, and the reading age. */
export function writingFaults(text: string): Array<{ rule: WritingRule; fix: string }> {
  const line = text.replace(QUOTED, "“…”");
  const faults: Array<{ rule: WritingRule; fix: string }> = [];
  const unnamed = UNNAMED_PERIOD.exec(line);
  if (unnamed) faults.push({ rule: "named-month", fix: `"${unnamed[0]}" leaves the period unnamed. Name the month or the dates.` });
  const sentences = sentencesOf(line);
  if (sentences.some(colonJoins)) faults.push({ rule: "colon", fix: "A colon joins two ideas. Write two sentences." });
  if (sentences.some(dashJoins)) faults.push({ rule: "dash", fix: "A dash joins two ideas. Write two sentences." });
  if (EM_DASH.test(line.replace(NOT_WORDS, " "))) faults.push({ rule: "em-dash", fix: "No em dashes. Write two sentences, or use a comma." });
  if (OXFORD_COMMA.test(line)) faults.push({ rule: "oxford-comma", fix: "No comma before the \"and\" or \"or\" that ends a list." });
  if (wordsOf(line).length >= FEWEST_WORDS_FOR_HAKKEN && /\bHakken\b/.test(line.replace(HAKKEN_NAMES, ""))) {
    faults.push({ rule: "hakken", fix: "Never talk about the software itself. Say what happened to the pages and on Google." });
  }
  if (tooHard(text)) faults.push({ rule: "reading-age", fix: `Reading age ${readingAge(text)?.toFixed(1)}, and the most is ${MOST_READING_AGE}. Use shorter words and sentences.` });
  return faults;
}
