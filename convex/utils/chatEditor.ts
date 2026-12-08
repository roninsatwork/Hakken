import { plainWordFaults } from "./answerRules";
import { typedNumbers } from "./insightEditor";

/**
 * The Editor's check on a chat answer (ask-hakken-one-team-plan-2026-12-08.md, steps 3 and 4). The eye's writers name
 * every figure by a key, so the Editor checks each key. The chat streams its words as they're written (A2), so it types
 * its figures, and the Editor checks each number it typed against every figure its tools read in the run, the page the
 * conversation started on and what was said before. A number found nowhere goes back to be put right. No database here.
 */

/** Most figures read kept to check against, and most of the answer's own figures tried in pairs for a difference or a change. */
const MOST_FIGURES = 4000;
const MOST_PAIRED = 300;

/** Every number in what a tool read, a page held or a person said: numbers in JSON, and numbers written in words. */
export function figuresIn(value: unknown, into: number[] = []): number[] {
  if (into.length >= MOST_FIGURES) return into;
  if (typeof value === "number") {
    if (Number.isFinite(value)) into.push(value);
  } else if (typeof value === "string") {
    for (const match of value.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)) {
      const parsed = Number(match[0].replace(/,/g, ""));
      if (Number.isFinite(parsed)) into.push(parsed);
      if (into.length >= MOST_FIGURES) break;
    }
  } else if (Array.isArray(value)) {
    for (const entry of value) figuresIn(entry, into);
  } else if (value && typeof value === "object") {
    for (const entry of Object.values(value)) figuresIn(entry, into);
  }
  return into;
}

/** A typed number's value, read as a person reads it: "1,234", "12.5%", "70k", "1.2 million". */
function valueOf(typed: string, after: string): { value: number; decimals: number; percent: boolean; scaled: boolean } | null {
  const percent = typed.endsWith("%");
  const bare = typed.replace(/%$/, "").replace(/,/g, "");
  const value = Number(bare.replace(/[a-z]+$/i, ""));
  if (!Number.isFinite(value)) return null;
  const decimals = bare.includes(".") ? bare.split(".")[1].replace(/[a-z]+$/i, "").length : 0;
  const scale = /k$/i.test(bare) || /^k\b/i.test(after) ? 1_000
    : /m$/i.test(bare) || /^m\b/i.test(after) || /^\s*million\b/i.test(after) ? 1_000_000
    : /^\s*billion\b/i.test(after) ? 1_000_000_000
    : 1;
  return { value: value * scale, decimals, percent, scaled: scale > 1 };
}

/** Whether a typed number is close enough to a figure to be it, rounded as typed. */
function near(said: number, figure: number, decimals: number, scaled: boolean): boolean {
  const step = 10 ** -decimals;
  if (Math.abs(said - figure) <= step / 2 + 1e-9) return true;
  // "1.2 million" or "70k" stands for a rounded figure.
  if (scaled && figure !== 0 && Math.abs(said - figure) / Math.abs(figure) < 0.05) return true;
  // A whole number may be a figure rounded to it.
  return decimals === 0 && Math.round(figure) === said;
}

/**
 * A typed number that isn't a figure: a year, a day of a month, a time, a list's number, "top 10", "the last 30 days",
 * and the small counts prose is full of ("1 page", "2 ways").
 */
function notAFigure(text: string, at: number, typed: string): boolean {
  const before = text.slice(Math.max(0, at - 14), at).toLowerCase();
  const after = text.slice(at + typed.length, at + typed.length + 14).toLowerCase();
  const plain = Number(typed.replace(/,/g, ""));
  if (/^\d$/.test(typed) || (/^\d+$/.test(typed) && plain <= 2)) return true;
  if (/^\s*(?:st|nd|rd|th)?\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(after)) return true;
  if (/(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*$/.test(before)) return true;
  if (/\b(?:top|first|last|past|next|every|per|step|page|week|day|month|q|position)\s*$/.test(before) && /^\d+$/.test(typed) && plain <= 100) return true;
  if (/^\s*(?:day|days|week|weeks|month|months|year|years|hours?|minutes?|seconds?|am|pm)\b/.test(after)) return true;
  if (/^:\d/.test(after) || /:$/.test(before)) return true;
  // A score's scale: "4.3 out of 10".
  if (/\bout of\s*$/.test(before)) return true;
  if (/(?:^|\n)\s*$/.test(before) && /^\.\s/.test(after)) return true;
  return false;
}

/**
 * The numbers an answer typed that no figure read holds, in the order typed. A number may be a figure read, rounded as
 * typed, or a share of one in percent. It may also be worked out from two figures the answer itself gives: their
 * difference, the change between them in percent or one as a share of the other, as a person writes "288 visits, 17.6%
 * more than October's 245". Only figures the answer gives are paired: paired with every figure read, a run's thousands
 * of figures let almost any number through (8 December 2026: 72% of made-up numbers passed on a real answer's reads).
 */
export function unreadNumbers(answer: string, figures: readonly number[]): string[] {
  const text = answer.replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, " ");
  const read = [...new Set(figures)];
  const said: Array<{ number: string; value: number; decimals: number; percent: boolean; scaled: boolean; asRead: boolean }> = [];
  let from = 0;
  for (const number of typedNumbers(text)) {
    const at = text.indexOf(number, from);
    from = at >= 0 ? at + number.length : from;
    if (at >= 0 && notAFigure(text, at, number)) continue;
    const value = valueOf(number, text.slice(at + number.length, at + number.length + 10));
    if (!value) continue;
    const scaled = value.scaled || value.value >= 1_000_000;
    const asRead = read.some((figure) => near(value.value, figure, value.decimals, scaled) || (value.percent && near(value.value, figure * 100, value.decimals, false)));
    said.push({ number, ...value, scaled, asRead });
  }
  // The figures the answer gives that were read, as the answer gives them, to work the rest out from.
  const given = [...new Set(said.filter((entry) => entry.asRead && !entry.percent).map((entry) => entry.value))].slice(0, MOST_PAIRED);
  const missing = said.filter((entry) => !entry.asRead && !given.some((a) => given.some((b) => a !== b && (
    near(entry.value, Math.abs(a - b), entry.decimals, entry.scaled)
    || (b !== 0 && near(entry.value, Math.abs((a - b) / b) * 100, entry.decimals, false))
    || (b !== 0 && entry.percent && near(entry.value, (a / b) * 100, entry.decimals, false))
  ))));
  return [...new Set(missing.map((entry) => entry.number))];
}

/** What the Editor found wrong with a chat answer, in the words the rewrite is told. Empty when it stands. */
export function chatAnswerFaults(answer: string, figures: readonly number[]): string[] {
  const missing = unreadNumbers(answer, figures);
  return [
    ...(missing.length > 0 ? [`It gives ${missing.map((number) => `"${number}"`).join(", ")}, which no figure read in this conversation holds. Give each figure exactly as it was read, or leave it out.`] : []),
    ...plainWordFaults(answer).map((fault) => `It ${fault}`),
  ];
}

/** The sentences of a chat answer, as Jev reads them: what to do as steps, the rest as what the figures show. */
export function chatSentences(answer: string): { says: string[]; steps: string[] } {
  const says: string[] = [];
  const steps: string[] = [];
  const plain = answer.replace(/[*_`#>]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  for (const line of plain.split(/\n+/)) {
    for (const sentence of line.split(/(?<=[.!?])\s+/).map((part) => part.replace(/^\s*(?:[-•]|\d+\.)\s*/, "").trim()).filter((part) => part.split(/\s+/).length >= 4)) {
      (STEP.test(sentence) ? steps : says).push(sentence);
    }
  }
  return { says: says.slice(0, 12), steps: steps.slice(0, 8) };
}

const STEP = /^(?:next,?\s+|first,?\s+|then,?\s+)?(?:fix|update|improve|build|keep|focus|add|write|target|move|work|check|make|create|review|look|use|start|stop|grow|win|bring|aim|try|give|link|speed|cut|turn|put|rewrite|merge|redirect|remove)\b/i;

/** How far an answer is from standing: each number no read holds, and each plain-words fault. Zero when it stands. */
export function faultCount(answer: string, figures: readonly number[]): number {
  return unreadNumbers(answer, figures).length + plainWordFaults(answer).length;
}
