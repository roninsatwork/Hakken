import { factsByKey, formatFact, namedFacts, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import {
  KIND_WORDS, NOT_PLACED, WRITING_RULES, adviceFacts, briefFacts, fact, firstPage, isMissing, keywordId, pagesOf,
  type LineFault, type PageRow, type TopicFacts, type TopicMap,
} from "./topicalAuthority";

/**
 * The Topical Authority specialist's words written the eye's way (topical-authority-cheap-plan-2026-12-08.md, items 4
 * and 5): the short list code finds for a topic's What to do, and the lines at fault asked for again on their own.
 * Kept apart from `topicalAuthority.ts`, whose map, checks and brief outlines they read, so neither grows past the
 * module ceiling. Free of Convex functions, so the run and the tests share one copy.
 */

// ── What to do, the eye's way ──────────────────────────────────────────────

/** A website's parts in a topic as the build saves them, each a count of a total (`utils/topicParts.ts`). */
export type PartCounts = { host: string; coverage: readonly number[]; keywords: readonly number[]; proof: readonly number[]; fresh: readonly number[]; ai: readonly number[]; depth?: readonly number[] };

/** The parts measured for every website, in the screens' order. Links in is held for your website alone, so it's left out. */
const PART_NAMES = ["coverage", "keywords", "depth", "proof", "fresh", "ai"] as const;
type PartName = (typeof PART_NAMES)[number];

/** Each part's name on the screens, and what its count and total count, for a website. */
const PART_WORDS: Record<PartName, { name: string; counts: (host: string) => string; of: (host: string) => string }> = {
  coverage: { name: "Coverage", counts: (host) => `subtopics where ${host} is on Google's page one for at least one keyword`, of: () => "subtopics in the topic" },
  keywords: { name: "Page one", counts: (host) => `of the topic's keywords ${host} is on Google's page one for`, of: () => "keywords in the topic" },
  depth: { name: "Depth", counts: (host) => `of the topic's subtopics ${host}'s main page answers`, of: () => "subtopics a main page can answer" },
  proof: { name: "Proof", counts: (host) => `of ${host}'s pages in Google's top 20 with a case study or a named writer`, of: (host) => `of ${host}'s pages in Google's top 20 that were read` },
  fresh: { name: "Up to date", counts: (host) => `of ${host}'s pages in Google's top 20 that say they were updated this year`, of: (host) => `of ${host}'s pages in Google's top 20 that were read` },
  ai: { name: "AI Overviews", counts: (host) => `of Google's AI Overviews for the topic's keywords that quote ${host}`, of: () => "of the topic's keywords with an AI Overview" },
};

/** One part: your count beside the tracked website best at it, and how far behind you are (below 0, ahead). */
export type PartGap = { part: PartName; name: string; you: [number, number]; best: { host: string; count: [number, number] } | null; gap: number };

const shareOf = (part: readonly number[] | undefined) => (part && part.length >= 2 && part[1] > 0 ? part[0] / part[1] : null);

/** Each part with something to count for your website, beside the tracked website best at it, the furthest behind first. */
export function partGaps(parts: readonly PartCounts[], host: string): PartGap[] {
  const own = parts.find((part) => part.host === host);
  if (!own) return [];
  const out: PartGap[] = [];
  for (const part of PART_NAMES) {
    const yours = own[part];
    const share = shareOf(yours);
    if (!yours || share === null) continue;
    const best = parts
      .filter((other) => other.host !== host)
      .map((other) => ({ host: other.host, count: other[part], share: shareOf(other[part]) }))
      .filter((other): other is { host: string; count: readonly number[]; share: number } => other.share !== null)
      .sort((a, b) => b.share - a.share || a.host.localeCompare(b.host))[0];
    out.push({ part, name: PART_WORDS[part].name, you: [yours[0], yours[1]], best: best ? { host: best.host, count: [best.count[0], best.count[1]] } : null, gap: best ? best.share - share : 0 });
  }
  return out.sort((a, b) => b.gap - a.gap);
}

/** Each part's figures by key: `part.coverage.you` of `part.coverage.of`, beside `part.coverage.best` of `part.coverage.bestOf`. */
export function partFacts(gaps: readonly PartGap[], host: string): Fact[] {
  return gaps.flatMap((gap) => {
    const words = PART_WORDS[gap.part];
    const source: Fact["source"] = gap.part === "keywords" || gap.part === "coverage" || gap.part === "ai" ? "market" : "crawl";
    return [
      fact(`part.${gap.part}.you`, gap.you[0], words.counts(host), source),
      fact(`part.${gap.part}.of`, gap.you[1], words.of(host), source),
      ...(gap.best ? [fact(`part.${gap.part}.best`, gap.best.count[0], words.counts(gap.best.host), source), fact(`part.${gap.part}.bestOf`, gap.best.count[1], words.of(gap.best.host), source)] : []),
    ];
  });
}

/** Parts of covering a topic the short list names: those you're furthest behind on, then the one you lead most. */
const PARTS_BEHIND = 3;
/** Keywords each page's list names: those it could be built round, and the most searched it misses. */
const PAGE_TARGETS = 4;
const PAGE_MISSED = 3;

/** Short words for a page's figures in the short list, by the end of the key: the full label stays on the fact. */
const PAGE_WORDS: Array<[string, (theirs: string, leader: string) => string]> = [
  ["keywords", () => "keywords it is for"],
  ["searches", () => "searches a month on them"],
  ["you", () => "of them your website ranks for, with any page"],
  ["page", () => "of them this page itself ranks for"],
  ["top3", () => "of them your website is in the top 3 for"],
  ["missing", () => "of them a tracked website ranks for and your website doesn't"],
  ["missed", () => "searches a month on those"],
  ["near", () => "of them Search Console has your website 4th to 15th for on average"],
  ["seen", () => "of them Search Console has this page 4th to 15th for on average"],
  ["words", () => "words on the page in the site audit"],
  ["linksIn", () => "links to it from your website's other pages"],
  ["depth", () => "clicks from the home page to it"],
  ["theirs.ranked", (theirs) => `of them ${theirs} ranks for`],
  ["theirs.first", (theirs) => `of them ${theirs} is first for`],
  ["both", (theirs) => `of them both ${theirs} and your website rank for`],
  ["above", (theirs) => `of those ${theirs} is above your website for`],
  ["leader.first", (_, leader) => `of them ${leader} is first for, more than any other tracked page`],
];
/** A page's figures left out of its short list when they're none: they'd say only what isn't there. */
const LEFT_AT_NONE = new Set(["near", "seen", "both"]);

/** The short list the advice is written from: its figures by key, and the lines that set them out. */
export type AdviceBrief = { facts: Fact[]; text: string };

/**
 * What to do, the eye's way (topical-authority-cheap-plan-2026-12-08.md, item 4): code finds each topic's facts, and
 * the writer gets only that short list. Where the website stands beside the tracked website that ranks for the most;
 * the parts of covering a topic it's furthest behind on; then each page of the plan with its own figures, the
 * keywords it could be built round and the most searched it misses; and the subtopics left out. Never every keyword or
 * every tracked website's figures, which the advice's prompt held until 8 December 2026.
 */
export function adviceBrief(map: TopicMap, rows: readonly PageRow[], facts: TopicFacts, parts: readonly PartCounts[] = []): AdviceBrief {
  const gaps = partGaps(parts, facts.host);
  const byKey = factsByKey([...adviceFacts(map, rows, facts), ...partFacts(gaps, facts.host), ...briefFacts(facts)]);
  const given: Fact[] = [];
  const take = (key: string): Fact | null => {
    const found = byKey.get(key);
    if (!found) return null;
    if (!given.includes(found)) given.push(found);
    return found;
  };
  const said = (keys: readonly string[], indent = "") => keys.map(take).filter((entry): entry is Fact => !!entry).map((entry) => `${indent}[[${entry.key}]] = ${formatFact(entry)}: ${entry.label}`);
  const keyword = (at: number) => {
    const searches = take(`${keywordId(at)}.searches`);
    return `${keywordId(at)} "${facts.keywords[at].search}"${searches ? ` [[${searches.key}]] = ${formatFact(searches)}` : ""}`;
  };
  const value = (key: string) => byKey.get(key)?.value ?? 0;
  const lines: string[] = [`The website: ${facts.host}. The topic: ${facts.topic}. Its tracked websites: ${facts.tracked.join(", ")}.`, "Where it stands, each figure by its key:"];
  lines.push(...said(["topic.keywords", "topic.searches", "you.ranked", "you.first", "you.top3", "you.missing", "you.missed", "you.near"]));
  // Who leads: the tracked website ranking for the most of the topic's keywords, and the one first for the most where it's another.
  const leaders = [...facts.tracked].sort((a, b) => value(`${b}.ranked`) - value(`${a}.ranked`) || value(`${b}.first`) - value(`${a}.first`));
  const leader = leaders[0] && value(`${leaders[0]}.ranked`) > 0 ? leaders[0] : null;
  const firstMost = [...facts.tracked].sort((a, b) => value(`${b}.first`) - value(`${a}.first`))[0];
  for (const host of [leader, firstMost !== leader && firstMost && value(`${firstMost}.first`) > 0 ? firstMost : null]) {
    if (!host) continue;
    const top = pagesOf(facts, host)[0];
    lines.push(`${host}, ${host === leader ? "the tracked website that ranks for the most of them" : "the tracked website first for the most of them"}${top ? `, its strongest page ${host}${top.page}` : ""}:`);
    lines.push(...said([`${host}.ranked`, `${host}.first`, `${host}.top3`, `${host}.top.ranked`, `${host}.top.first`], "  "));
  }
  const behind = gaps.filter((gap) => gap.gap > 0 && gap.best).slice(0, PARTS_BEHIND);
  const ahead = gaps.filter((gap) => gap.gap < 0).sort((a, b) => a.gap - b.gap).slice(0, 1);
  if (behind.length || ahead.length) {
    lines.push("The parts of covering a topic it's furthest behind on, then the one it leads most, beside the tracked website best at each:");
    for (const gap of [...behind, ...ahead]) {
      const keys = [`part.${gap.part}.you`, `part.${gap.part}.of`, `part.${gap.part}.best`, `part.${gap.part}.bestOf`];
      lines.push(`${gap.name}${gap.best ? `, ${gap.best.host} best:` : ":"}`, ...said(keys, "  "));
    }
  }
  const subs = new Map(map.subtopics.map((sub) => [sub.id, sub]));
  lines.push(`The main page: ${map.main}`, "The pages, most at stake first. Every page but the main page needs a step of its own:");
  for (const row of rows) {
    const theirs = row.theirs ? `${row.theirs.host}${row.theirs.page}` : "";
    const leaderPage = firstPage(row.keywords, facts);
    const leaderName = leaderPage ? `${leaderPage.host}${leaderPage.page}` : "";
    lines.push(`${row.id} ${row.path} | ${KIND_WORDS[row.kind]} | ${row.priority.toLowerCase()} priority`);
    lines.push(`  set against: ${theirs ? `${theirs}, the tracked website's page that ranks for the most of them` : "no tracked website ranks for these"}`);
    if (leaderPage && leaderName !== theirs) lines.push(`  first for the most of them: ${leaderName}`);
    for (const [end, words] of PAGE_WORDS) {
      const entry = take(`${row.id}.${end}`);
      if (!entry || (LEFT_AT_NONE.has(end) && entry.value === 0)) continue;
      lines.push(`  [[${entry.key}]] = ${formatFact(entry)}: ${words(theirs, leaderName)}`);
    }
    for (const id of row.subtopics) {
      const sub = subs.get(id);
      if (sub) lines.push(`  ${sub.id} ${sub.name} (${sub.page.kind === "JOIN" ? "joins this page" : "its own"}) | wants: ${sub.wants}`);
    }
    const volume = (at: number) => facts.keywords[at].volume ?? -1;
    const targets = [...row.keywords].sort((a, b) => volume(b) - volume(a) || a - b).slice(0, PAGE_TARGETS);
    lines.push(`  keywords it could be built round: ${targets.map(keyword).join(", ")}`);
    const missed = row.keywords.filter((at) => isMissing(facts.keywords[at])).sort((a, b) => volume(b) - volume(a) || a - b).slice(0, PAGE_MISSED);
    if (missed.length) lines.push(`  the most searched it misses: ${missed.map(keyword).join(", ")}`);
  }
  const left = map.subtopics.filter((sub) => sub.page.kind === "LEAVE" && sub.name !== NOT_PLACED);
  if (left.length) {
    lines.push("Left out:");
    for (const sub of left) lines.push(`${sub.id} ${sub.name} | why: ${sub.why}`, ...said([`${sub.id}.keywords`, `${sub.id}.searches`], "  "));
  }
  return { facts: given, text: lines.join("\n") };
}

/** Every figure the advice may name, whatever the short list showed: what its words are checked against. */
export function adviceHeld(map: TopicMap, rows: readonly PageRow[], facts: TopicFacts, parts: readonly PartCounts[] = []): Fact[] {
  return [...adviceFacts(map, rows, facts), ...partFacts(partGaps(parts, facts.host), facts.host), ...briefFacts(facts)];
}

/** The advice's prompt: the short list code found, never the whole map's keywords or the articles. */
export function advicePrompt(brief: AdviceBrief): string {
  return brief.text;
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
