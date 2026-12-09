import { CONVERSIONS_RULE, conversionsFault } from "./answerRules";
import { MONTHS, type ReportPoint } from "./seoReportPoints";
import { MOST_READING_AGE, readingAge, writingFaults } from "./writingRules";

/**
 * The SEO Report's summary, written up from the points picked for it and nothing else (Anthony, 9 December 2026). Hakken
 * makes the points from the saved report (`seoReportPoints.ts`), Jev picks the few worth the owner's time and the Head
 * of Strategy puts them into words. Each paragraph says which points it is from, so code can hold it to them: every
 * number and every search in it must be theirs. A paragraph that fails to the end is shown as its points' own sentences,
 * so a summary is never wrong and a report never waits for one. No database here.
 */

/**
 * Hakken's reading age (AGENTS.md): every paragraph is aimed at 12 or under and sent back over it. After the last try one
 * between 12 and the checks' line of 14 (`MOST_READING_AGE`) is kept. Measured by `summaryAge`.
 */
export const SUMMARY_READING_AGE = 12;
const MOST_PARAGRAPH_CHARS = 420;
const MOST_STEPS = 3;

/** The summary's job, as the Head of Strategy is told it when it writes for Ask Hakken. */
export const SEO_REPORT_TASK = [
  "You are writing the executive summary of the month's SEO report, for a business owner to read in a minute.",
  "The points have been picked and checked for you. Your job is only to write them up so they read well together, as a person would say them.",
].join("\n");

/** What the Head of Strategy's Instructions page shows as always added for the summary, read-only. */
export const SEO_REPORT_FIXED = [
  "Answer in JSON only: {\"paragraphs\": [{\"from\": [\"opening\"], \"text\": \"…\"}]}. \"from\" lists the ids a paragraph is written from.",
  "Use every id once and only once. Start with \"opening\". Then write up the points, one or two that belong together in each paragraph. End with one paragraph from all the \"next\" ids.",
  "Say only what a paragraph's own points say. Add no reason, no link between two points, no advice and no opinion of your own. Two things in the same days are not cause and effect.",
  "Keep every number exactly as it is given, with what it counts and what it is set against. Keep a search or a question in quotes, word for word.",
  "Say \"the 30 days before\" in the opening only. After that, \"down from 513\" is enough. \"The check before\" and \"the audit before\" are other times, so keep those.",
  "Vary how sentences start, as a person would. Never open two in a row the same way.",
  "Name a page as people say it, from its address: /web-design-london/ is \"your London web design page\". Never write the address itself.",
  "Write at a reading age of 12: one to three short sentences in each paragraph, in everyday words. No dashes or colons joining two ideas, and no comma before the \"and\" that ends a list.",
  CONVERSIONS_RULE,
].join("\n");

/** One thing the summary must say: the opening, a point or a step, by the id the writer names it by. */
export type SummaryItem = { id: string; says: string; page?: string };

/**
 * The points whose steps end the summary: the highest of each kind, then the highest left. By score alone, kordatackle.com's
 * three all said to look at a page, and left out two faults with a clear fix (9 December 2026).
 */
function stepPoints(points: readonly ReportPoint[]): ReportPoint[] {
  const ranked = points.filter((point) => point.next).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  const first = ranked.filter((point, at) => ranked.findIndex((other) => other.group === point.group) === at);
  return [...first, ...ranked.filter((point) => !first.includes(point))].slice(0, MOST_STEPS);
}

/** What the summary says, in order: the opening, the points picked, then what to do next (`stepPoints`). */
export function summaryItems(opening: string, points: readonly ReportPoint[]): SummaryItem[] {
  return [
    { id: "opening", says: opening },
    ...points.map((point) => ({ id: point.id, says: point.says, ...(point.page ? { page: point.page } : {}) })),
    ...stepPoints(points).map((point, at) => ({ id: `next${at + 1}`, says: point.next!, ...(point.page ? { page: point.page } : {}) })),
  ];
}

/** What the writer is sent. A step for an audit problem only makes sense beside the problem, so it comes with it. */
export function summaryPrompt(host: string, items: readonly SummaryItem[], points: readonly ReportPoint[]): string {
  const about = (item: SummaryItem) => (item.id.startsWith("next") ? points.find((point) => point.next === item.says)?.says : undefined);
  return JSON.stringify({ website: host, writeUp: items.map((item) => ({ id: item.id, says: item.says, ...(about(item) ? { thisIsAbout: about(item) } : {}) })) }, null, 1);
}

const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
const numbersIn = (text: string) => (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((number) => number.replace(/,/g, ""));
const quotesIn = (text: string) => [...text.matchAll(/["“]([^"”]+)["”]/g)].map((match) => match[1].replace(/[.,?!]+$/, "").toLowerCase());
/** Numbers a paragraph may leave out: an address, which 30 days, and an update's year. */
const MAY_GO = /\/\S*|\b30 days\b|\b20\d\d\b/g;
/** The words of an address, which a page's name is made from: "your London web design page". */
const pageWords = (pages: readonly string[]) => new Set(pages.flatMap((page) => page.toLowerCase().replace(/^https?:\/\/[^/]+/, "").split(/[^a-z0-9]+/)).filter(Boolean));

/**
 * The reading age of a paragraph, less the long words its writer can't change: a search in quotes, a month, "conversions"
 * (the platform's word) and a page's own name each count as one short word. With them in, plain paragraphs went back
 * until good lines were cut short and wrong (Anthony, 9 December 2026: "are the rules too tightt").
 */
export function summaryAge(text: string, pages: readonly string[] = []): number | null {
  const names = pageWords(pages);
  const plain = text
    .replace(/"[^"]+"|“[^”]+”/g, "this")
    .replace(new RegExp(`\\b(?:${MONTHS.join("|")})\\b`, "g"), "May")
    .replace(/\bconversion(s?)\b/gi, "sale$1")
    .replace(/((?:[\w'’-]+\s+){1,8})(pages?|guide)\b/gi, (_whole, before: string, page: string) => {
      const words = before.trim().split(/\s+/);
      while (words.length && names.has(words.at(-1)!.toLowerCase())) words.pop();
      return [...words, page].join(" ");
    });
  return readingAge(plain);
}

/** A paragraph as written: the items it is from, and what broke a rule. `soft` is an age between 12 and 14 alone. */
export type CheckedParagraph = { from: SummaryItem[]; text: string; faults: string[]; soft: boolean };
/** A checked summary: its paragraphs, and the items no paragraph was written from. */
export type CheckedSummary = { paragraphs: CheckedParagraph[]; missing: SummaryItem[]; faults: string[] };

/** The writer's answer held to its points, with every rule it broke in words it can be sent back. */
export function checkSummary(answer: unknown, items: readonly SummaryItem[]): CheckedSummary {
  const list = answer && typeof answer === "object" ? (answer as { paragraphs?: unknown }).paragraphs : null;
  if (!Array.isArray(list)) return { paragraphs: [], missing: [...items], faults: ["The answer had no paragraphs list."] };
  const left = new Map(items.map((item) => [item.id, item]));
  const faults: string[] = [];
  const paragraphs: CheckedParagraph[] = [];
  for (const entry of list as unknown[]) {
    const { from, text } = (entry ?? {}) as { from?: unknown; text?: unknown };
    const ids = Array.isArray(from) ? from.filter((id): id is string => typeof id === "string") : [];
    const mine = ids.flatMap((id) => { const item = left.get(id); left.delete(id); return item ? [item] : []; });
    const where = `The paragraph from ${ids.join(", ") || "no ids"}`;
    if (typeof text !== "string" || !text.trim() || mine.length === 0) {
      faults.push(`${where} was left out: it names no id that was given and not used already.`);
      continue;
    }
    const words = text.trim();
    const hard: string[] = [];
    const given = mine.map((item) => `${item.says} ${item.page ?? ""}`).join(" ");
    const numbers = new Set(numbersIn(given));
    const added = numbersIn(words).filter((number) => !numbers.has(number));
    if (added.length) hard.push(`has ${added.join(", ")}, which its points don't.`);
    const said = new Set(numbersIn(words));
    const lost = mine.flatMap((item) => numbersIn(item.says.replace(MAY_GO, ""))).filter((number) => !said.has(number));
    if (lost.length) hard.push(`leaves out ${[...new Set(lost)].join(", ")}. Keep every number its points give.`);
    const quotes = quotesIn(given);
    const madeUp = quotesIn(words).filter((quote) => !quotes.includes(quote));
    if (madeUp.length) hard.push(`quotes "${madeUp.join("\", \"")}", which its points don't.`);
    if (/(?:^|\s)\/[\w-]+|https?:/.test(words)) hard.push("writes a page's address. Name the page as people say it.");
    if (words.length > MOST_PARAGRAPH_CHARS) hard.push("is too long. Keep it to three short sentences.");
    const conversions = conversionsFault(words);
    if (conversions) hard.push(conversions);
    // The writing rules' own reading age stops at 14; the summary is held to 12 just below, so only that one is said.
    for (const fault of writingFaults(words)) if (fault.rule !== "reading-age") hard.push(`breaks a rule. ${fault.fix}`);
    const pages = mine.flatMap((item) => item.page ?? []);
    const age = summaryAge(words, pages);
    const old = age !== null && age > SUMMARY_READING_AGE;
    if (old) {
      const hardest = sentencesOf(words).map((sentence) => ({ sentence, age: summaryAge(sentence, pages) ?? 0 })).sort((a, b) => b.age - a.age)[0];
      hard.push(`reads at age ${(Math.ceil(age * 10) / 10).toFixed(1)}. Its hardest sentence is "${hardest.sentence}". Split it or use plainer words, for age ${SUMMARY_READING_AGE}.`);
    }
    faults.push(...hard.map((fault) => `${where} ${fault}`));
    paragraphs.push({ from: mine, text: words, faults: hard, soft: old && hard.length === 1 && age <= MOST_READING_AGE });
  }
  const missing = [...left.values()];
  if (missing.length) faults.push(`Nothing was written from ${missing.map((item) => item.id).join(", ")}.`);
  return { paragraphs, missing, faults };
}

/**
 * The summary as it is shown: each paragraph that passed (or is a little over 12), and the points' own sentences for one
 * that didn't or was never written. In the points' order, the steps last.
 */
export function shownSummary(checked: CheckedSummary, items: readonly SummaryItem[]): { paragraphs: string[]; stoodIn: string[] } {
  const own = (held: readonly SummaryItem[]) => held.map((item) => item.says).join(" ");
  const at = (item: SummaryItem) => items.findIndex((one) => one.id === item.id);
  const steps = checked.missing.filter((item) => item.id.startsWith("next"));
  const blocks = [
    ...checked.paragraphs.map((paragraph) => ({ at: at(paragraph.from[0]), text: paragraph.faults.length && !paragraph.soft ? null : paragraph.text, from: paragraph.from })),
    ...checked.missing.filter((item) => !item.id.startsWith("next")).map((item) => ({ at: at(item), text: null, from: [item] })),
    ...(steps.length ? [{ at: at(steps[0]), text: null, from: steps }] : []),
  ].sort((a, b) => a.at - b.at);
  return { paragraphs: blocks.map((block) => block.text ?? own(block.from)), stoodIn: blocks.flatMap((block) => (block.text === null ? block.from.map((item) => item.id) : [])) };
}
