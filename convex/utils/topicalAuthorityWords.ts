import { formatFact, namedFacts, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import { WRITING_RULES, adviceFacts, briefFacts, type LineFault, type PageRow, type TopicFacts, type TopicMap } from "./topicalAuthority";

/**
 * The Topical Authority specialist's words written the eye's way (topical-authority-cheap-plan-2026-12-08.md, items 4
 * and 5): the figures a brief may name, and the lines at fault asked for again on their own.
 * Kept apart from `topicalAuthority.ts`, whose map, checks and brief outlines they read, so neither grows past the
 * module ceiling. Free of Convex functions, so the run and the tests share one copy.
 */

/** Every figure a brief may name, whatever its outline showed: what its words are checked against. */
export function adviceHeld(map: TopicMap, rows: readonly PageRow[], facts: TopicFacts): Fact[] {
  return [...adviceFacts(map, rows, facts), ...briefFacts(facts)];
}

// ── Asking again for only the lines at fault ───────────────────────────────

/**
 * How lines at fault are asked for again: only those lines, each with its faults and the figures it may name, never the
 * knowledge or the topic's facts again in full (topical-authority-cheap-plan-2026-12-08.md). Until 8 December 2026 a
 * brief with one line over age 12 was asked for again whole, articles and all: 3 tries at about 60 cents each.
 */
export const MEND_FORMAT = [
  "Some lines of your last answer broke the rules. Write each one again so it says the same thing and breaks none of them.",
  "Each line comes with its id, where it goes, its words now and its faults. Name a figure only by a key given here.",
  "A paragraph stays a paragraph of 4 to 6 sentences. A title stays a title of at most 10 words.",
  "Reply with only JSON: {\"lines\": [{\"id\": \"L1\", \"text\": the line written again}]}, one for each line.",
  ...WRITING_RULES,
].join("\n");

/** Lines asked for again at once, at most: the rest wait for the next ask. */
export const MEND_MOST_LINES = 40;
/** Figures a mend may hand the writer, at most. */
const MEND_MOST_FACTS = 60;

/**
 * The prompt for the lines at fault, each with an id ("L1"), and the figures they may name: the keys each line names
 * and those beside them (a page's other figures), the topic's own, and any whose figure a line typed.
 */
export function mendPrompt(lines: readonly LineFault[], given: readonly Fact[], held: ReadonlyMap<string, Fact>): { prompt: string; ids: Map<string, LineFault> } {
  const asked = lines.slice(0, MEND_MOST_LINES);
  const ids = new Map(asked.map((line, at) => [`L${at + 1}`, line]));
  const named = new Set(asked.flatMap((line) => namedFacts(line.text)));
  const prefixes = new Set([...named].map((key) => key.split(".")[0]));
  const typed = new Set(asked.flatMap((line) => typedNumbers(line.text)).map((value) => value.replace(/,/g, "")));
  const facts: Fact[] = [];
  const add = (entry: Fact | undefined) => {
    if (entry && !facts.includes(entry) && facts.length < MEND_MOST_FACTS) facts.push(entry);
  };
  for (const key of named) add(held.get(key));
  for (const entry of given) if (!/^[psk]\d+\./.test(entry.key) || prefixes.has(entry.key.split(".")[0]) || typed.has(String(entry.value))) add(entry);
  return {
    ids,
    prompt: [
      "The figures these lines may name, each by its key:",
      ...facts.map((entry) => `[[${entry.key}]] = ${formatFact(entry)}: ${entry.label}`),
      "The lines:",
      ...[...ids].map(([id, line]) => `${id} (${line.paragraph ? "a paragraph" : "a line"}, ${line.where}): ${line.text}\n  its faults: ${line.faults.join(" ")}`),
    ].join("\n"),
  };
}

/** The lines written again, by where they go: a line not asked for, or left empty, is left out. */
export function checkMend(answer: unknown, ids: ReadonlyMap<string, LineFault>): Map<string, string> {
  const list = (answer as { lines?: unknown } | null)?.lines;
  const out = new Map<string, string>();
  for (const item of Array.isArray(list) ? (list as Array<{ id?: unknown; text?: unknown }>) : []) {
    const line = typeof item?.id === "string" ? ids.get(item.id) : undefined;
    const words = typeof item?.text === "string" ? item.text.trim() : "";
    if (line && words && !out.has(line.where)) out.set(line.where, words);
  }
  return out;
}

/** The lines written again worth keeping: each with fewer faults than the line it replaces. */
export function betterLines(before: readonly LineFault[], after: readonly LineFault[], fixes: ReadonlyMap<string, string>): Map<string, string> {
  const was = new Map(before.map((line) => [line.where, line.faults.length]));
  const now = new Map(after.map((line) => [line.where, line.faults.length]));
  return new Map([...fixes].filter(([where]) => (now.get(where) ?? 0) < (was.get(where) ?? 0)));
}
