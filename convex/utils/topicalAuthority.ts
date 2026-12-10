import { v, type Infer } from "convex/values";
import { classifyProviderError } from "../aiProviderRetryService";

/**
 * The Topical Authority specialist (topical-authority-agent-2026-12-06.md; Anthony, 2026-12-06: "its obvious that you
 * dont understand topical authority and we need to train a special topical authority agent"). Kept free of Convex
 * functions, so the run and the tests share one copy: what it reads from the global wiki, and when it waits. Since 10
 * December 2026 it writes only the checks made on a page (`topicPageChecks.ts`). A topic's facts (`topicFactsValidator`)
 * stay, as old plans hold them.
 */

/** Hakken's reading age (AGENTS.md): every line of What to do is measured against it. */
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

/**
 * The AI said "not now" rather than "no": too busy, out of its allowance for the minute (a 429 from Google's Vertex
 * on 6 December 2026, which failed a topic's map) or slower than the time it was given. The monthly build's step waits
 * and asks again, `BUSY_WAITS` times a topic at most, rather than counting it as an answer that broke the rules.
 */
export const isBusy = (error: unknown) => classifyProviderError(error).retryable === true;
/** How long a step waits for a busy AI, and how many times a topic is asked in all before it's failed for it. */
export const BUSY_WAIT_MS = 10 * 60 * 1000;
export const BUSY_WAITS = 3;
