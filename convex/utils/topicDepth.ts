import type { TopicMap } from "./topicalAuthority";
import { mainWords, placeWords, tokensOf, wordOf } from "./topicWords";

/**
 * Depth, one of the seven parts (topical-authority-plan-2026-12-06.md, "The measure"): the subtopics each website's
 * main page for a topic covers, of those the business should answer. Worked out in code from the page's own headings
 * and words, read this month, against the topic's map (`depthByWords`). A count of a total, never a score. Until 8
 * December 2026 the AI judged it, about 3 cents a topic every month (topical-authority-cheap-plan-2026-12-08.md).
 */

/** Of a page's own words, what Depth reads: its headings whole, and the start of its words. Its words are counted in
 * code now, so it reads twice what the AI was given. */
export const DEPTH_TEXT_CHARS = 12_000;

/** A block of a page's words longer than this is the page's own, whatever it says about cookies. */
const NOTICE_MOST = 1_500;
/** A block this short inside a cookie notice is part of it: a cookie's name, how long it lasts, a button. */
const NOTICE_SCRAP = 60;
const NOTICE_TOPIC = /\b(?:cookies?|consent)\b/i;
const NOTICE_ASKS = /\b(?:accept|reject|decline|allow|preferences|manage|necessary|privacy|we use|settings|opt)\b/i;

/**
 * A page's words without its cookie or consent notices: the judge read only a cookie notice for the first website
 * built's /ai-agency/ and /web-design-surrey/, which open with one (8 December 2026), and found they answered nothing. A notice
 * starts at a block about cookies that asks something of the reader and runs on through blocks about cookies and short
 * scraps, until the page's own words: a heading, or a longer block that isn't about cookies.
 */
export function withoutNotices(text: string): string {
  const kept: string[] = [];
  let inNotice = false;
  for (const block of text.split(/\n\s*\n/)) {
    const trimmed = block.trim();
    const aboutCookies = trimmed.length < NOTICE_MOST && NOTICE_TOPIC.test(trimmed);
    if (aboutCookies && (inNotice || NOTICE_ASKS.test(trimmed))) {
      inNotice = true;
      continue;
    }
    if (inNotice && trimmed.length < NOTICE_SCRAP && !trimmed.startsWith("#")) continue;
    inNotice = false;
    kept.push(block);
  }
  return kept.join("\n\n");
}

export type DepthPage = { id: string; host: string; url: string; headings: string[]; text: string };

/** The subtopics a page could cover: every one in the map but those left out. */
export const depthSubtopics = (map: TopicMap) => map.subtopics.filter((sub) => sub.page.kind !== "LEAVE");

/** Blocks of a page's own words that must each name a subtopic, where no heading does: a word in passing doesn't count. */
const DEPTH_BLOCKS = 2;

/** A text's words as the rules compare them: endings off, short forms as one ("websites" is "web"). */
const wordsIn = (text: string): Set<string> => new Set(tokensOf(text).map(wordOf));

/**
 * The subtopics each page answers, by its words: a subtopic is answered when one of the page's headings holds every main
 * word of the subtopic's name or one of its searches ("What an app costs" answers "App cost"), or when two blocks of its
 * own words each do. Place and kind words don't count, as a page needn't say "London" to answer "app cost london".
 * Cookie notices are left out first. `keywords` are the topic's searches, as the map's subtopics count them.
 */
export function depthByWords(map: TopicMap, keywords: readonly string[], pages: readonly DepthPage[]): Map<string, string[]> {
  const places = placeWords(keywords);
  const subtopics = depthSubtopics(map).map((sub) => ({
    id: sub.id,
    asks: [sub.name, ...sub.keywords.map((at) => keywords[at] ?? "")].map((text) => mainWords(text, places)).filter((words) => words.length > 0),
  }));
  const holds = (words: ReadonlySet<string>, ask: readonly string[]) => ask.every((word) => words.has(word));
  const out = new Map<string, string[]>();
  for (const page of pages) {
    const headings = page.headings.map(wordsIn);
    const blocks = withoutNotices(page.text).split(/\n\s*\n/).map(wordsIn);
    out.set(page.id, subtopics.filter((sub) => {
      if (headings.some((heading) => sub.asks.some((ask) => holds(heading, ask)))) return true;
      return blocks.filter((block) => sub.asks.some((ask) => holds(block, ask))).length >= DEPTH_BLOCKS;
    }).map((sub) => sub.id));
  }
  return out;
}

/** A website's standing in a topic, as the advice depends on it: its parts and the map's shape. */
export type Standing = {
  parts: Record<"coverage" | "keywords" | "proof" | "fresh" | "ai", number[]> & { depth?: number[] };
  map: TopicMap;
};

const shapeOf = (map: TopicMap) => JSON.stringify([map.main, map.subtopics.map((sub) => [sub.name.toLowerCase(), sub.page.kind, sub.page.path ?? "", sub.page.joins ?? "", sub.keywords.length])]);

/**
 * Whether the advice can be carried on from last month unchanged: every part the same count of the same total, and
 * the same map. Anything that moved has the advice written again.
 */
export function sameStanding(before: Standing, now: Standing): boolean {
  for (const part of ["coverage", "keywords", "proof", "fresh", "ai", "depth"] as const) {
    if (JSON.stringify(before.parts[part] ?? null) !== JSON.stringify(now.parts[part] ?? null)) return false;
  }
  return shapeOf(before.map) === shapeOf(now.map);
}

/**
 * The rules the advice and briefs are written to, saved on each topic's advice: change it when a rule comes in that
 * advice already written may break, so the next build writes it again rather than carry it on. 8 December 2026: pages
 * named only as the facts hold them, missing keywords counted as the screens count them, the home page counted.
 */
export const ADVICE_RULES = "2026-12-08";

/** Whether last month's advice is carried on: written to today's rules, and nothing moved (`sameStanding`). */
export function carriesOn(before: Standing & { rules?: string }, now: Standing): boolean {
  return before.rules === ADVICE_RULES && sameStanding(before, now);
}
