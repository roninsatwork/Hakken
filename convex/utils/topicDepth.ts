import type { TopicMap } from "./topicalAuthority";

/**
 * Depth, one of the seven parts (topical-authority-plan-2026-12-06.md, "The measure"): the subtopics each website's
 * main page for a topic covers, of those the business should answer. Judged by the AI from the page's own headings and
 * opening words, read this month, against the specialist's map. A count of a total, never a score.
 */

/** Of a page's own words, what the judge reads: its headings whole, and its opening, cookie notices left out. */
export const DEPTH_TEXT_CHARS = 6_000;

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

export const DEPTH_SYSTEM = "You judge which subtopics a web page answers. You answer in JSON only.";

export function depthPrompt(topic: string, map: TopicMap, pages: readonly DepthPage[]): string {
  return [
    `The topic: ${topic}. Its subtopics, each with what the person searching wants:`,
    ...depthSubtopics(map).map((sub) => `${sub.id} ${sub.name}: ${sub.wants}`),
    "A page answers a subtopic when a heading or a few sentences of its own words answer what that person wants. A word in passing doesn't count.",
    "The pages, each website's main page for the topic, with its headings and the start of its words:",
    ...pages.map((page) => [`${page.id} ${page.url}`, `Headings: ${page.headings.join(" | ") || "none"}`, `Words: ${withoutNotices(page.text).slice(0, DEPTH_TEXT_CHARS).replace(/\s+/g, " ")}`].join("\n")),
    'Reply with only JSON on one line: {"pages":[{"page":"w1","covers":["s1","s4"]}]}, one for every page, with an empty list for a page that answers none.',
  ].join("\n\n");
}

export function checkDepth(answer: unknown, map: TopicMap, pages: readonly DepthPage[]): { value: Map<string, string[]> | null; faults: string[] } {
  const list = (answer as { pages?: unknown } | null)?.pages;
  if (!Array.isArray(list)) return { value: null, faults: ["The answer has no pages list."] };
  const known = new Set(depthSubtopics(map).map((sub) => sub.id));
  const ids = new Set(pages.map((page) => page.id));
  const out = new Map<string, string[]>();
  const faults: string[] = [];
  for (const item of list as { page?: unknown; covers?: unknown }[]) {
    const id = typeof item?.page === "string" ? item.page : "";
    if (!ids.has(id) || out.has(id)) {
      faults.push(`"${String(item?.page)}" isn't one of the pages, or comes twice.`);
      continue;
    }
    const covers: string[] = [];
    for (const raw of Array.isArray(item.covers) ? item.covers : []) {
      if (typeof raw !== "string" || !known.has(raw)) faults.push(`${id} names "${String(raw)}", which isn't one of the subtopics.`);
      else if (!covers.includes(raw)) covers.push(raw);
    }
    out.set(id, covers);
  }
  const missed = pages.filter((page) => !out.has(page.id)).map((page) => page.id);
  if (missed.length) faults.push(`These pages have no answer: ${missed.join(", ")}.`);
  return { value: out.size ? out : null, faults };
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
