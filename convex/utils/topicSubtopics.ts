/**
 * A measured topic mapped into subtopics by rules (topical-authority-cheap-plan-2026-12-08.md, "Subtopics by the same
 * rules", agreed 8 December 2026). It replaces the specialist's map, about 28 cents a topic, with the same shape
 * (`TopicMap`, checked by `checkMap`), so the advice, the briefs and every screen read it as before. Pure: the same
 * facts give the same map.
 *
 * - **Subtopics**: keywords with the same main words are one (`topicWords.ts`), a dozen at most, the most searched
 *   first. A smaller family joins the subtopic it shares most words with, or a ranking page, else the main one.
 * - **Pages**: the main page is the website's page ranking for most of the topic's keywords. Each subtopic gets the
 *   website's page ranking best for its keywords. A page already given joins that subtopic. A subtopic the website
 *   has no page for gets a new one when it holds enough searches, and joins the main page when it doesn't.
 * - **Words**: what the searcher wants and why each page, in plain words from the figures.
 */

import { searchesOnce } from "./searchFamilies";
import { checkMap, keywordId, MOST_SUBTOPICS, pagesOf, samePage, sitePages, type Subtopic, type TopicFacts, type TopicMap } from "./topicalAuthority";
import { familyOf, isQuestion, mainWords, placeWords, tokensOf, wordShare } from "./topicWords";
import { mainKeyword, topicName } from "./topicRules";

/** Subtopics a map holds at most: "a map has about a dozen" (`MOST_SUBTOPICS` is what any screen reads). */
export const SUBTOPICS_MOST = Math.min(12, MOST_SUBTOPICS);
/** A family is a subtopic of its own from this share of the topic's searches, or this many keywords. */
const SEED_SHARE = 0.03;
const SEED_KEYWORDS = 3;
/** A subtopic with no page of the website's gets a new one from this many searches a month, or this share of the topic's. */
const NEW_PAGE_SEARCHES = 100;
const NEW_PAGE_SHARE = 0.05;

/** An address made of a name's words: "/app-development-cost/". */
export function addressFor(name: string): string {
  const words = tokensOf(name).filter((word) => /^[a-z0-9]+$/.test(word)).slice(0, 6);
  return `/${words.length ? words.join("-") : "topic"}/`;
}

type Draft = { keywords: number[]; head: number; words: string[]; pages: Set<string>; volume: number };

/** The topic's keywords put into subtopics: each by its index in the facts. */
function subtopicDrafts(facts: TopicFacts): Draft[] {
  const searches = facts.keywords.map((row) => row.search);
  const places = placeWords(searches, 2);
  const volume = new Map(facts.keywords.map((row) => [row.search, row.volume ?? 0]));
  const words = new Map(searches.map((search) => [search, mainWords(search, places)]));
  const pagesOfKeyword = (at: number) => {
    const row = facts.keywords[at];
    if (!row) return [];
    return [...(row.you ? [`you ${samePage(row.you.page)}`] : []), ...row.sites.map((site) => `${site.host} ${samePage(site.page)}`)].filter((page) => !page.endsWith(" /"));
  };
  const families = new Map<string, number[]>();
  facts.keywords.forEach((row, at) => families.set(familyOf(row.search, places), [...(families.get(familyOf(row.search, places)) ?? []), at]));
  const total = facts.keywords.reduce((sum, row) => sum + (row.volume ?? 0), 0);
  const drafts = [...families.values()].map((list) => {
    const head = searches.indexOf(mainKeyword(list.map((at) => searches[at] as string), volume, words) as string);
    return { keywords: list, head, words: words.get(searches[head] as string) ?? [], pages: new Set(list.flatMap(pagesOfKeyword)), volume: list.reduce((sum, at) => sum + (facts.keywords[at]?.volume ?? 0), 0) };
  }).sort((a, b) => b.volume - a.volume || b.keywords.length - a.keywords.length || (searches[a.head] as string).localeCompare(searches[b.head] as string));
  const seeds = drafts.filter((draft) => draft.volume >= total * SEED_SHARE || draft.keywords.length >= SEED_KEYWORDS).slice(0, SUBTOPICS_MOST);
  if (!seeds.length && drafts[0]) seeds.push(drafts[0]);
  for (const draft of drafts) {
    if (seeds.includes(draft)) continue;
    const [best] = seeds
      .map((seed, at) => ({ seed, at, score: wordShare(draft.words, seed.words) + ([...draft.pages].some((page) => seed.pages.has(page)) ? 0.5 : 0) }))
      .sort((a, b) => b.score - a.score || a.at - b.at);
    const home = best && best.score > 0 ? best.seed : (seeds[0] as Draft);
    home.keywords.push(...draft.keywords);
    for (const page of draft.pages) home.pages.add(page);
    home.volume += draft.volume;
  }
  return seeds.sort((a, b) => b.volume - a.volume || a.head - b.head);
}

/** The page of the website's that ranks for the most of some keywords, best placed on a tie. */
function ownPage(facts: TopicFacts, keywords: readonly number[]): { page: string; ranked: number; best: number } | null {
  const counts = new Map<string, { page: string; ranked: number; best: number }>();
  for (const at of keywords) {
    const you = facts.keywords[at]?.you;
    if (!you) continue;
    const page = samePage(you.page);
    const held = counts.get(page) ?? { page, ranked: 0, best: Infinity };
    counts.set(page, { page, ranked: held.ranked + 1, best: Math.min(held.best, you.place) });
  }
  return [...counts.values()].sort((a, b) => b.ranked - a.ranked || a.best - b.best || a.page.localeCompare(b.page))[0] ?? null;
}

/** The tracked website's page placed best for the most of some keywords. */
function leaderPage(facts: TopicFacts, keywords: readonly number[]): { host: string; page: string; place: number } | null {
  const counts = new Map<string, { host: string; page: string; top10: number; place: number }>();
  for (const at of keywords) {
    for (const site of facts.keywords[at]?.sites ?? []) {
      const key = `${site.host} ${samePage(site.page)}`;
      const held = counts.get(key) ?? { host: site.host, page: site.page, top10: 0, place: Infinity };
      counts.set(key, { ...held, top10: held.top10 + (site.place <= 10 ? 1 : 0), place: Math.min(held.place, site.place) });
    }
  }
  const [best] = [...counts.values()].sort((a, b) => b.top10 - a.top10 || a.place - b.place || `${a.host}${a.page}`.localeCompare(`${b.host}${b.page}`));
  return best ? { host: best.host, page: best.page, place: best.place } : null;
}

/** What the person searching wants, in at most 12 words, from the search and Hakken's reading of it. */
function wantsOf(facts: TopicFacts, keywords: readonly number[], name: string): string {
  const head = facts.keywords[keywords[0] as number];
  const buying = keywords.filter((at) => facts.keywords[at]?.intent === "BUYING").length;
  const researching = keywords.filter((at) => facts.keywords[at]?.intent === "RESEARCHING").length;
  const subject = name.toLowerCase();
  const said = head && isQuestion(head.search)
    ? `An answer to "${head.search}"`
    : buying > researching ? `A business to hire for ${subject}` : researching > 0 ? `To learn about ${subject}` : `To find ${subject}`;
  return said.split(" ").slice(0, 12).join(" ");
}

/**
 * One measured topic's map by rules: its subtopics, the main page and each subtopic's page, as the specialist's map
 * was (`MAP_FORMAT`), so it passes `checkMap`.
 */
export function mapByRules(facts: TopicFacts): TopicMap {
  const drafts = subtopicDrafts(facts);
  const has = sitePages(facts);
  const total = searchesOnce(facts.keywords.map((row) => ({ keyword: row.search, volume: row.volume })));
  const ownMain = pagesOf(facts, facts.host)[0];
  const main = ownMain ? samePage(ownMain.page) : addressFor(facts.topic);
  const named = drafts.map((draft, at) => {
    const keywords = [...draft.keywords].sort((a, b) => (facts.keywords[b]?.volume ?? 0) - (facts.keywords[a]?.volume ?? 0) || a - b);
    return { id: `s${at + 1}`, draft, keywords, name: topicName(facts.keywords[draft.head]?.search ?? facts.topic), own: ownPage(facts, keywords) };
  });
  // The main subtopic: the one the main page ranks best for, else the most searched.
  const mainAt = Math.max(0, named.findIndex((sub) => sub.own?.page === main));
  const used = new Map<string, string>([[main, named[mainAt]?.id as string]]);
  const subtopics: Subtopic[] = named.map((sub, at) => {
    const ranked = sub.own ? `Your page ${sub.own.page} ranks for ${sub.own.ranked} of its ${sub.keywords.length} keywords, at best ${sub.own.best}.` : "No page of yours ranks for it yet.";
    const leader = leaderPage(facts, sub.keywords);
    const against = leader ? ` ${leader.host}${leader.page} does best, at ${leader.place}.` : "";
    const base = { id: sub.id, name: sub.name, wants: wantsOf(facts, sub.keywords, sub.name), keywords: sub.keywords };
    if (at === mainAt) return { ...base, page: { kind: "MAIN" as const, path: main }, why: `It's the topic's main search, so the main page answers it. ${ranked}${against}` };
    const joins = (path: string, why: string) => ({ ...base, page: { kind: "JOIN" as const, joins: used.get(path) as string }, why });
    if (sub.own) {
      if (used.has(sub.own.page)) return joins(sub.own.page, `${sub.own.page} answers another subtopic already, so it answers this one too. ${ranked}`);
      used.set(sub.own.page, sub.id);
      return { ...base, page: { kind: "OWN" as const, path: sub.own.page }, why: `${ranked}${against}` };
    }
    if (sub.draft.volume < Math.max(NEW_PAGE_SEARCHES, total * NEW_PAGE_SHARE)) return joins(main, `Too few searches for a page of its own, so the main page answers it.${against}`);
    const path = addressFor(sub.name);
    if (used.has(path)) return joins(path, `${path} answers another subtopic already, so it answers this one too.${against}`);
    used.set(path, sub.id);
    return has.has(path)
      ? { ...base, page: { kind: "OWN" as const, path }, why: `Your page ${path} is about it, though it doesn't rank for its keywords yet.${against}` }
      : { ...base, page: { kind: "NEW" as const, path }, why: `No page of yours ranks for it, and it gets enough searches for a page of its own.${against}` };
  });
  return { main, subtopics };
}

/**
 * A saved map's faults, by the checks the specialist's answers met (`checkMap`), which read keywords by their ids ("k1")
 * where a saved map holds their places in the facts.
 */
export function mapFaults(map: TopicMap, facts: TopicFacts): string[] {
  return checkMap({ main: map.main, subtopics: map.subtopics.map((subtopic) => ({ ...subtopic, keywords: subtopic.keywords.map(keywordId) })) }, facts).faults;
}
