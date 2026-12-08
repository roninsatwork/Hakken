import { MOST_AGE, sentences, type Advice, type Brief } from "./topicalAuthority";
import { readingAge, writingFaults } from "./writingRules";

/**
 * Plainer words for the advice and briefs' lines still too hard to read once the specialist was asked again
 * (topical-authority-plan-2026-12-06.md). The first monthly build's advice left lines at ages 12.2 to 16.5, against
 * Hakken's 12 (6 December 2026). One small ask a topic rewrites only those lines, each with its figures already filled
 * in, and code keeps a rewrite only when it says the same figures, pages and searches and reads at 12 or under.
 */

/** A line too hard to read, named as the advice and brief checks name it ("Step 2, paragraph 1"). */
export type HardLine = { id: string; where: string; text: string; paragraph: boolean };

/** Whether a line is measured, as `lineFaults` measures it: a paragraph, or a line of 8 words or more. */
const measured = (text: string, paragraph: boolean) => paragraph || text.trim().split(/\s+/).length >= 8;
const tooHard = (text: string, paragraph: boolean) => {
  if (!measured(text, paragraph)) return false;
  const age = readingAge(text);
  return age !== null && age > MOST_AGE;
};

/** Every line of a topic's advice and briefs, labelled as their checks label it. */
function linesOf(advice: Advice | undefined, briefs: readonly Brief[]): Omit<HardLine, "id">[] {
  const out: Omit<HardLine, "id">[] = [];
  if (advice) {
    advice.stand.forEach((text, at) => out.push({ where: `Where you stand, paragraph ${at + 1}`, text, paragraph: true }));
    advice.steps.forEach((step, at) => {
      out.push({ where: `Step ${at + 1}'s title`, text: step.title, paragraph: false });
      step.paragraphs.forEach((text, line) => out.push({ where: `Step ${at + 1}, paragraph ${line + 1}`, text, paragraph: true }));
    });
    for (const page of advice.pages) if (page.why) out.push({ where: `${page.page}'s why`, text: page.why, paragraph: false });
  }
  for (const brief of briefs) {
    brief.steps.forEach((step, at) => {
      out.push({ where: `${brief.for}, step ${at + 1}'s title`, text: step.title, paragraph: false });
      step.paragraphs.forEach((text, line) => out.push({ where: `${brief.for}, step ${at + 1}, paragraph ${line + 1}`, text, paragraph: true }));
    });
  }
  return out;
}

/** The lines over age 12, each with an id for the ask ("L1"). */
export function hardLines(advice: Advice | undefined, briefs: readonly Brief[]): HardLine[] {
  return linesOf(advice, briefs).filter((line) => tooHard(line.text, line.paragraph)).map((line, at) => ({ id: `L${at + 1}`, ...line }));
}

export const PLAIN_SYSTEM = "You rewrite lines of advice so a 12 year old can read them. You answer in JSON only.";

export function plainPrompt(lines: readonly HardLine[]): string {
  return [
    "Each line below reads above age 12. Write each one again so a 12 year old can read it, with shorter sentences and plainer words.",
    "Say the same thing. Keep every figure, every page address and every search in quote marks exactly as it is. Never add a fact, a figure or a name.",
    "A paragraph stays a paragraph of 4 to 6 sentences. A title stays a title of at most 10 words.",
    // The specialist's own rules on how to write (`WRITING_RULES`), but for naming figures by their keys: these lines
    // have their figures filled in already.
    "No dashes between ideas, no colon joining two ideas, no semicolons and no comma before the \"and\" that ends a list.",
    "Keep one name for each thing, as the line has it: \"your website\", \"the main page\", \"tracked websites\".",
    "The lines:",
    ...lines.map((line) => `${line.id} (${line.paragraph ? "paragraph" : "line"}): ${line.text}`),
    'Reply with only JSON on one line: {"lines":[{"id":"L1","text":"the line written again"}]}, one for each line.',
  ].join("\n\n");
}

const numbersOf = (text: string) => [...text.matchAll(/\d(?:[\d,.]*\d)?%?/g)].map((match) => match[0].replace(/,/g, "")).sort();
const addressesOf = (text: string) => [...text.matchAll(/\S*\/\S*/g)].map((match) => match[0].replace(/[.,:!?)]+$/, "")).sort();
const quotesOf = (text: string) => [...text.matchAll(/"([^"]*)"|“([^”]*)”/g)].map((match) => (match[1] ?? match[2] ?? "").toLowerCase().trim()).sort();
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((value, at) => value === b[at]);

/** Why a rewrite can't be kept: a figure, page or search changed, a writing rule broken, or still too hard. */
export function plainFaults(line: HardLine, rewrite: string): string[] {
  const faults: string[] = [];
  if (!same(numbersOf(line.text), numbersOf(rewrite))) faults.push(`${line.id} changed its figures.`);
  if (!same(addressesOf(line.text), addressesOf(rewrite))) faults.push(`${line.id} changed its page addresses.`);
  if (!same(quotesOf(line.text), quotesOf(rewrite))) faults.push(`${line.id} changed its searches in quote marks.`);
  for (const fault of writingFaults(rewrite)) if (fault.rule !== "reading-age") faults.push(`${line.id}: ${fault.fix}`);
  if (/;/.test(rewrite)) faults.push(`${line.id} has a semicolon.`);
  if (line.paragraph) {
    const count = sentences(rewrite);
    if (count < 4 || count > 6) faults.push(`${line.id} has ${count} sentences.`);
  } else if (rewrite.trim().split(/\s+/).length > Math.max(10, line.text.trim().split(/\s+/).length)) {
    faults.push(`${line.id} got longer.`);
  }
  if (tooHard(rewrite, line.paragraph)) faults.push(`${line.id} still reads at age ${readingAge(rewrite)?.toFixed(1)}.`);
  return faults;
}

/** The rewrites kept, by line id, and why the rest weren't. */
export function checkPlain(answer: unknown, lines: readonly HardLine[]): { kept: Map<string, string>; faults: string[] } {
  const list = (answer as { lines?: unknown } | null)?.lines;
  const kept = new Map<string, string>();
  const faults: string[] = [];
  if (!Array.isArray(list)) return { kept, faults: ["The answer has no lines list."] };
  const byId = new Map(lines.map((line) => [line.id, line]));
  for (const item of list as { id?: unknown; text?: unknown }[]) {
    const line = typeof item?.id === "string" ? byId.get(item.id) : undefined;
    const text = typeof item?.text === "string" ? item.text.trim() : "";
    if (!line || !text || kept.has(line.id)) continue;
    const wrong = plainFaults(line, text);
    if (wrong.length) faults.push(...wrong);
    else kept.set(line.id, text);
  }
  return { kept, faults };
}

/**
 * The advice and briefs with each kept rewrite in place, and their faults without the reading ages the rewrites put
 * right. A line's place is found by its label, so nothing else moves.
 */
export function applyPlain(
  input: { advice: Advice | undefined; briefs: readonly Brief[]; adviceFaults: readonly string[]; briefFaults: readonly string[] },
  lines: readonly HardLine[],
  kept: ReadonlyMap<string, string>,
): { advice: Advice | undefined; briefs: Brief[]; adviceFaults: string[]; briefFaults: string[]; fixed: number } {
  const byWhere = new Map(lines.filter((line) => kept.has(line.id)).map((line) => [line.where, kept.get(line.id) as string]));
  const put = (where: string, text: string) => byWhere.get(where) ?? text;
  const advice = input.advice && {
    stand: input.advice.stand.map((text, at) => put(`Where you stand, paragraph ${at + 1}`, text)),
    steps: input.advice.steps.map((step, at) => ({
      ...step,
      title: put(`Step ${at + 1}'s title`, step.title),
      paragraphs: step.paragraphs.map((text, line) => put(`Step ${at + 1}, paragraph ${line + 1}`, text)),
    })),
    pages: input.advice.pages.map((page) => ({ ...page, why: page.why ? put(`${page.page}'s why`, page.why) : page.why })),
  };
  const briefs = input.briefs.map((brief) => ({
    ...brief,
    steps: brief.steps.map((step, at) => ({
      title: put(`${brief.for}, step ${at + 1}'s title`, step.title),
      paragraphs: step.paragraphs.map((text, line) => put(`${brief.for}, step ${at + 1}, paragraph ${line + 1}`, text)),
    })),
  }));
  const fixedAge = (fault: string) => [...byWhere.keys()].some((where) => fault.startsWith(`${where} reads at age `));
  return {
    advice,
    briefs,
    adviceFaults: input.adviceFaults.filter((fault) => !fixedAge(fault)),
    briefFaults: input.briefFaults.filter((fault) => !fixedAge(fault)),
    fixed: byWhere.size,
  };
}
