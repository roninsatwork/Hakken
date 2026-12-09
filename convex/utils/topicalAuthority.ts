import { v, type Infer } from "convex/values";
import { classifyProviderError } from "../aiProviderRetryService";
import { fillFacts, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import { readingAge, writingFaults } from "./writingRules";

/**
 * The Topical Authority specialist (topical-authority-agent-2026-12-06.md; Anthony, 2026-12-06: "its obvious that you
 * dont understand topical authority and we need to train a special topical authority agent"). Kept free of Convex
 * functions, so the run and the tests share one copy: what it reads from the global wiki, how it writes and the checks
 * each line must pass. Since 9 December 2026 it writes only each group's What to do (`topicGroupAdvice.ts`): a topic's
 * map, advice and brief went with the topic pages. A topic's facts (`topicFactsValidator`) stay, as old plans hold them.
 */

/** Hakken's reading age (AGENTS.md): every paragraph the specialist writes is measured against it. */
export const MOST_AGE = 12;

// ── What it knows ──────────────────────────────────────────────────────────

/**
 * What it knows of topical authority comes from the global wiki's short pages, learnt once from the Reading room
 * articles ticked "Teaches the agents" (topical-authority-cheap-plan-2026-12-08.md: "the writer reads the wiki's short
 * pages, never the articles in full"). Until 8 December 2026 every map, advice and brief call read every article whole,
 * up to 150,000 characters, about 43,000 of a What to do call's 49,000 tokens. The most of the wiki it reads at once:
 * about 3,000 tokens, a few of its pages.
 */
export const WIKI_KNOWLEDGE_CHARS = 12_000;

/** What it asks the global wiki for: the method, never a website's figures. */
export const WIKI_KNOWLEDGE_QUESTION = "Topical authority: how to cover a topic, topic clusters, main pages and subtopic pages, internal links between them, proof and freshness, and what a page brief should say.";

// ── The topic's figures it is handed ───────────────────────────────────────

export const topicKeywordValidator = v.object({
  search: v.string(),
  /** Searches a month, from the monthly collection; null where it isn't known. */
  volume: v.union(v.number(), v.null()),
  /** Hakken's reading of what the person searching wants. */
  intent: v.union(v.literal("BUYING"), v.literal("RESEARCHING"), v.literal("UNJUDGED")),
  /** The website's own place and page, from Visibility's monthly collection; null where it doesn't rank. */
  you: v.union(v.null(), v.object({ place: v.number(), page: v.string() })),
  /** Each tracked website that ranks for it, with its place and page. */
  sites: v.array(v.object({ host: v.string(), place: v.number(), page: v.string() })),
  /** Search Console's average place over its span, how often it was shown and the page it showed most. */
  sc: v.union(v.null(), v.object({ shown: v.number(), position: v.number(), page: v.string() })),
  /** Two of the website's pages Search Console shows for it, when they share it. */
  shared: v.optional(v.union(v.null(), v.object({ top: v.string(), next: v.string() }))),
});

export const topicFactsValidator = v.object({
  /** The website the advice is for. */
  host: v.string(),
  /** The topic's name, as the Topics report shows it. */
  topic: v.string(),
  /** The company's tracked websites. */
  tracked: v.array(v.string()),
  /** The day of Visibility's monthly collection the places are from. */
  rankedOn: v.string(),
  /** The span Search Console's figures cover. */
  searchConsole: v.object({ from: v.string(), to: v.string() }),
  /** The day of the site audit the pages are from. */
  crawledOn: v.string(),
  keywords: v.array(topicKeywordValidator),
  /** The website's pages in the topic, from the site audit. */
  pages: v.array(v.object({ page: v.string(), words: v.number(), depth: v.union(v.number(), v.null()), linksIn: v.number() })),
  /**
   * Every other page in the site audit, by address: so a page the website has is never planned as a new one. The first
   * monthly maps planned a website's /web-application-development/ as new when the website has it (6 December 2026).
   */
  otherPages: v.optional(v.array(v.string())),
});

export type TopicKeyword = Infer<typeof topicKeywordValidator>;
export type TopicFacts = Infer<typeof topicFactsValidator>;

/** A page's address with one closing slash, so "/a" and "/a/" are one page. */
export const samePage = (page: string) => `${page.replace(/\/+$/, "")}/`;

/** A figure the words may name by its key. */
export const fact = (key: string, value: number, label: string, source: Fact["source"] = "market", unit: Fact["unit"] = "count"): Fact => ({ key, value, unit, source, label });

// ── How it writes ──────────────────────────────────────────────────────────

/** How every paragraph the specialist writes is written, in a group's What to do. */
export const WRITING_RULES = [
  "Every paragraph is 4 to 6 sentences at a reading age of 12 or under: short sentences and plain words.",
  "Name figures only by their keys in double square brackets, such as [[p1.missing]]: never type a number. Places on Google are said in words, such as \"4th to 15th\" or \"the top 3\". Name a page by its address and a keyword in quotation marks as people search it.",
  "No dashes between ideas, no colon joining two ideas, no semicolons and no comma before the \"and\" that ends a list.",
  // The first run's loose lines (6 December 2026): "wins 19 of these keywords" where the page ranked for 19 and was first
  // for 2, "ranks for 0 of them" and "all 24 of the 24", and "grow from 102 toward 144 and 163" with no website named.
  "Say a page ranks for a keyword, never that it wins it, unless it is first. Where a figure is 0, say none or no instead of naming it, and never write \"all 3 of the 3\". Name the website or page every figure belongs to.",
  // The fresh reader's faults in the first run (6 December 2026): "It covers 148 keywords" of a page that ranked for 16,
  // "also wins many national searches on its main page" of the page first for the most, "has city pages for them" where
  // one city showed a Leeds page, "this space is open to win" when only the tracked websites' places are known, guides
  // called 1 click from the home page with the service pages, and brand searches to watch that Hakken doesn't hold here.
  "A page's keywords are the ones it is for: say \"is for\", and say \"covers\" or \"ranks for\" only of keywords it ranks for. Call a tracked website's page by its address, never its main page. Where a tracked page is first for the most, say so before any page that only ranks for more.",
  "Say only what the facts and the keyword lines show. Where one keyword or page differs from the rest, say so rather than speak of them all. You know only the tracked websites' places, so never say what other websites do. Advise watching only what these facts measure.",
  // The advice of 8 December 2026 said pixelfield.co.uk "make separate city pages for places like Manchester", where it
  // had no Manchester page and its other city addresses all sent people on to its London page.
  "Say a website has a page only when its address is in the facts or the keyword lines, and name it by that address. Never say a website has pages for places or kinds of things unless each one is listed.",
  "Use one name for each thing: \"your website\", \"the main page\", \"tracked websites\". Search Console's place is an average, so say \"4th to 15th on average\". Call a page a child page only when its address sits beneath the main page's. Don't say the same figure twice in one paragraph.",
];

/** Places on Google said as words, which name a band, never a figure the writer made up. */
const PLACE_WORDS = /\b(?:the\s+)?top\s+(?:3|10)\b|\b\d{1,2}(?:st|nd|rd|th)\b/gi;

/** A sentence count, as the canvas's paragraphs were measured. */
export const sentences = (paragraph: string) => paragraph.trim().split(/(?<=[.?!])\s+/).filter(Boolean).length;

/**
 * A line with its names taken out: a page's address ("/blog/10-tips/") and a keyword quoted as people search it ("app
 * developers 2026"). Their digits are part of the name, never a figure the writer typed.
 */
export function withoutNames(line: string, searches: ReadonlySet<string>): string {
  return line
    .replace(/"([^"]*)"|\u201c([^\u201d]*)\u201d/g, (whole, plainQuote: string | undefined, curly: string | undefined) => (searches.has((plainQuote ?? curly ?? "").toLowerCase().trim()) ? " " : whole))
    .replace(/\S*\/\S*/g, " ")
    .replace(PLACE_WORDS, " ");
}

/** One written line's faults: a figure typed or not held, a writing rule broken, too hard to read. */
export function lineFaults(where: string, line: string, facts: ReadonlyMap<string, Fact>, paragraph: boolean, searches: ReadonlySet<string> = new Set()): string[] {
  const faults: string[] = [];
  const typed = typedNumbers(withoutNames(line, searches));
  const words = line.trim().split(/\s+/).length;
  if (typed.length > 0) faults.push(`${where} types ${typed.join(", ")}: name each figure by its key.`);
  const filled = fillFacts(line, facts);
  if (filled.missing.length > 0) faults.push(`${where} names figures that aren't held: ${filled.missing.join(", ")}.`);
  for (const fault of writingFaults(filled.text)) if (fault.rule !== "reading-age") faults.push(`${where}: ${fault.fix}`);
  if (/;/.test(filled.text)) faults.push(`${where} has a semicolon: make it two sentences.`);
  if (paragraph) {
    const count = sentences(filled.text);
    if (count < 4 || count > 6) faults.push(`${where} has ${count} sentences: write 4 to 6.`);
  }
  // A page's "why" is read too: six of the first run's eight read over 14, unmeasured. The checks measure a line of 8 words
  // or more (scripts/reading-age.mjs), as here.
  if (paragraph || words >= 8) {
    // A search in quotation marks is Google's words, which the writer can't make plainer: each counts as one short name.
    const age = readingAge(filled.text.replace(/"([^"]*)"|\u201c([^\u201d]*)\u201d/g, (whole, plain: string | undefined, curly: string | undefined) => (searches.has((plain ?? curly ?? "").toLowerCase().trim().replace(/[.,]+$/, "")) ? "it" : whole)));
    if (age !== null && age > MOST_AGE) faults.push(`${where} reads at age ${age.toFixed(1)}: make it 12 or under with shorter sentences and plainer words.`);
  }
  return faults;
}

/** A written line and its own faults: where its checks name it, and its words as written, each figure still a key. */
export type LineFault = { where: string; text: string; paragraph: boolean; faults: string[] };

/** Every address a line names: a path such as "/web-design-london/", on its own or after a website such as pixelfield.co.uk. */
export function namedAddresses(line: string): Array<{ host: string | null; path: string }> {
  const out: Array<{ host: string | null; path: string }> = [];
  for (const match of line.matchAll(/(?:^|[\s(\["'\u201c\u2018])((?:[a-z0-9-]+\.)+[a-z]{2,})?(\/[^\s"'\u201d\u2019),;\]]*)/gi)) {
    const path = (match[2] as string).replace(/[.:!?]+$/, "");
    if (path === "/" || /[a-z]/i.test(path)) out.push({ host: match[1]?.toLowerCase().replace(/^www\./, "") ?? null, path });
  }
  return out;
}

/** A prompt asked again, with what broke the rules. */
export function askedAgain(prompt: string, faults: readonly string[]): string {
  return `${prompt}\n\nYour last answer broke these rules. Write it again, fixing each:\n${faults.slice(0, 40).join("\n")}`;
}

/**
 * The AI said "not now" rather than "no": too busy, out of its allowance for the minute (a 429 from Google's Vertex
 * on 6 December 2026, which failed a topic's map) or slower than the time it was given. The monthly build's step waits
 * and asks again, `BUSY_WAITS` times a topic at most, rather than counting it as an answer that broke the rules.
 */
export const isBusy = (error: unknown) => classifyProviderError(error).retryable === true;
/** How long a step waits for a busy AI, and how many times a topic is asked in all before it's failed for it. */
export const BUSY_WAIT_MS = 10 * 60 * 1000;
export const BUSY_WAITS = 3;
