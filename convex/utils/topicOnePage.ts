/**
 * A topic's one page (Anthony, 9 December 2026: the groups are the main topics, and "we delete the sub sub topics
 * altogether"). Every topic is one page: the website's page that ranks for the most of its keywords, or a new address
 * made of the topic's name where none ranks. It's kept in the map's shape (`TopicMap`, one entry holding every keyword)
 * so the brief's outline, its checks and its figures read it as they read the maps made before. Pure: the same facts
 * give the same page, so nothing is carried on from last month and no model is asked.
 */

import { pagesOf, samePage, sitePages, type TopicFacts, type TopicMap } from "./topicalAuthority";
import { isQuestion, tokensOf } from "./topicWords";

/** The one brief a topic has: for its one page, the only row of its plan. */
export const TOPIC_BRIEF = "p1";

/** An address made of a name's words: "/app-development-cost/". */
export function addressFor(name: string): string {
  const words = tokensOf(name).filter((word) => /^[a-z0-9]+$/.test(word)).slice(0, 6);
  return `/${words.length ? words.join("-") : "topic"}/`;
}

/** The tracked website's page placed best for the most of the topic's keywords. */
function leaderPage(facts: TopicFacts): { host: string; page: string; place: number } | null {
  const counts = new Map<string, { host: string; page: string; top10: number; place: number }>();
  for (const row of facts.keywords) {
    for (const site of row.sites) {
      const key = `${site.host} ${samePage(site.page)}`;
      const held = counts.get(key) ?? { host: site.host, page: site.page, top10: 0, place: Infinity };
      counts.set(key, { ...held, top10: held.top10 + (site.place <= 10 ? 1 : 0), place: Math.min(held.place, site.place) });
    }
  }
  const [best] = [...counts.values()].sort((a, b) => b.top10 - a.top10 || a.place - b.place || `${a.host}${a.page}`.localeCompare(`${b.host}${b.page}`));
  return best ? { host: best.host, page: best.page, place: best.place } : null;
}

/** What the person searching wants, in at most 12 words, from the most searched keyword and Hakken's reading of each. */
function wantsOf(facts: TopicFacts, keywords: readonly number[]): string {
  const head = facts.keywords[keywords[0] as number];
  const buying = facts.keywords.filter((row) => row.intent === "BUYING").length;
  const researching = facts.keywords.filter((row) => row.intent === "RESEARCHING").length;
  const subject = facts.topic.toLowerCase();
  const said = head && isQuestion(head.search)
    ? `An answer to "${head.search}"`
    : buying > researching ? `A business to hire for ${subject}` : researching > 0 ? `To learn about ${subject}` : `To find ${subject}`;
  return said.split(" ").slice(0, 12).join(" ");
}

/**
 * The topic's one page as a map with one entry: every keyword, most searched first, on the website's page that ranks
 * for the most of them (kind MAIN), or on a new address where none ranks (kind NEW).
 */
export function onePageMap(facts: TopicFacts): TopicMap {
  const keywords = facts.keywords.map((_, at) => at).sort((a, b) => (facts.keywords[b]?.volume ?? 0) - (facts.keywords[a]?.volume ?? 0) || a - b);
  const own = pagesOf(facts, facts.host)[0];
  const path = own ? samePage(own.page) : addressFor(facts.topic);
  const has = !!own || sitePages(facts).has(path);
  const leader = leaderPage(facts);
  const against = leader ? ` ${leader.host}${leader.page} does best, at ${leader.place}.` : "";
  const why = own
    ? `Your page ${path} ranks for ${own.ranked} of its ${keywords.length} keywords.${against}`
    : has ? `Your page ${path} is about it, though it doesn't rank for its keywords yet.${against}` : `No page of yours ranks for it yet.${against}`;
  return { main: path, subtopics: [{ id: "s1", name: facts.topic, wants: wantsOf(facts, keywords), keywords, page: { kind: has ? "MAIN" : "NEW", path }, why }] };
}

/**
 * Google's questions on a topic's keywords, for its brief: the ones Google showed for the most keywords first, then the
 * most searched keyword's. Each counted once, however it's spelled.
 */
export function topQuestions(serps: readonly { keyword: string; questions: readonly string[] }[], volumeOf: ReadonlyMap<string, number>, most: number): string[] {
  const tally = new Map<string, { text: string; times: number; volume: number }>();
  for (const serp of serps) {
    for (const question of new Set(serp.questions.map((each) => each.trim()).filter(Boolean))) {
      const key = question.toLowerCase();
      const held = tally.get(key) ?? { text: question, times: 0, volume: 0 };
      tally.set(key, { ...held, times: held.times + 1, volume: Math.max(held.volume, volumeOf.get(serp.keyword) ?? 0) });
    }
  }
  return [...tally.values()].sort((a, b) => b.times - a.times || b.volume - a.volume || a.text.localeCompare(b.text)).slice(0, most).map((entry) => entry.text);
}
