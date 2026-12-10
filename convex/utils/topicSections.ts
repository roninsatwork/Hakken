import { OTHER_GROUP } from "./topicCounts";
import { keyFor } from "./topicMap";
import { barePage, pageWords, type OwnForTopic, type OwnPageIndex } from "./topicOwnPages";
import { sentenceCase } from "./topicWords";

/**
 * A shop's topics grouped by the shop's own sections, such as Hinges, Locks and Lighting (Anthony, 9 December 2026, "Fix
 * it": grouped by the words topics share, 487 of More Handles' 1,161 topics were left in Other, and more groups made
 * "Lockable" and "Usb"). A section is the first part of its pages' addresses, "/hinges/", with three range pages
 * or more. A website with fewer than five, such as an agency's, is grouped by its topics' words as before
 * (`topicRules.groupByRules`).
 *
 * Free of Convex functions, so the build and the tests share one copy.
 */

/** Range pages a section holds at least, and sections a website has at least, to be grouped by them. */
export const SECTION_PAGES = 3;
export const SECTIONS_LEAST = 5;
/** The share of a topic's words that must point to one section for a topic with no page near it. */
const WORDS_POINT = 0.4;
/** How much a word on none of the shop's pages counts. */
const UNKNOWN_TELLS = 0.5;
/** First parts of addresses that hold everything the shop sells, so they're no subject: brands, sales, what's new. */
const NOT_SUBJECT = /^(?:shop|store|products?|collections?|categor(?:y|ies)|c|p|all|catalog(?:ue)?)$|brand|sale|clearance|offer|^new(?:-|$)|gift|outlet|shop-by/i;

/** "cupboard-handles-knobs" as a name: "Cupboard handles and knobs". Two plurals at the end were joined by "and". */
export function sectionName(slug: string): string {
  const words = slug.split(/[-_]+/).filter(Boolean);
  const [before, last] = words.slice(-2);
  const plural = (word: string | undefined) => !!word && /[^s]s$/.test(word);
  return sentenceCase(words.length >= 2 && plural(before) && plural(last) ? [...words.slice(0, -1), "and", last].join(" ") : words.join(" "));
}

const sectionOf = (page: string) => barePage(page).split("/")[1] ?? "";

/** The topics in the shop's own sections, the most searched first, or null where the website has too few sections. */
export function groupBySections(
  topics: readonly { key: string; keywords: readonly { keyword: string; volume: number }[]; own: OwnForTopic; page: string | null }[],
  index: OwnPageIndex,
): { key: string; name: string; topics: string[]; section?: string }[] | null {
  const held = new Map<string, number>();
  for (const { page, range } of index.pages) if (range) held.set(sectionOf(page.page), (held.get(sectionOf(page.page)) ?? 0) + 1);
  const sections = new Set([...held].filter(([slug, count]) => count >= SECTION_PAGES && slug && !NOT_SUBJECT.test(slug)).map(([slug]) => slug));
  if (sections.size < SECTIONS_LEAST) return null;

  // Where each word points: the share of the pages holding it that sit in each section, each section counted by its size.
  const pagesIn = new Map<string, number>();
  const wordIn = new Map<string, Map<string, number>>();
  for (const { page, phrases } of index.pages) {
    const section = sectionOf(page.page);
    if (!sections.has(section) || barePage(page.page).split("/").length < 2) continue;
    pagesIn.set(section, (pagesIn.get(section) ?? 0) + 1);
    for (const word of new Set([...phrases.flat(), ...pageWords(section.replaceAll("-", " "))])) {
      const counts = wordIn.get(word) ?? new Map<string, number>();
      counts.set(section, (counts.get(section) ?? 0) + 1);
      wordIn.set(word, counts);
    }
  }
  // A word found all over the shop ("brass", "door") says little, and one found in one section ("hinge") says a lot.
  const points = new Map<string, { sections: Map<string, number>; tells: number }>();
  for (const [word, counts] of wordIn) {
    const shares = [...counts].map(([section, count]) => [section, count / (pagesIn.get(section) ?? 1)] as const);
    const total = shares.reduce((sum, [, share]) => sum + share, 0);
    const told = new Map(shares.map(([section, share]) => [section, share / total]));
    points.set(word, { sections: told, tells: Math.max(...told.values()) ** 2 });
  }

  const placed = new Map<string, { topics: string[]; volume: number }>();
  const other: string[] = [];
  for (const topic of topics) {
    const score = new Map<string, number>();
    const add = (section: string, value: number) => { if (sections.has(section)) score.set(section, (score.get(section) ?? 0) + value); };
    let told = 0;
    for (const row of topic.keywords) {
      for (const word of pageWords(row.keyword)) {
        const point = points.get(word);
        // A word on none of the shop's pages ("spotlight" where it sells none) pulls nowhere, and counts against a match.
        const weight = Math.max(row.volume, 1) * (point?.tells ?? UNKNOWN_TELLS);
        told += weight;
        for (const [section, share] of point?.sections ?? []) add(section, weight * share);
      }
    }
    for (const [section, value] of score) score.set(section, value / Math.max(told, 0.001));
    // A page for the topic settles it. A page near it, or the page that ranks, counts beside the words.
    topic.own.pages.forEach((page, at) => add(sectionOf(page.page), page.same ? 1 : 0.3 / (at + 1)));
    if (topic.page) add(sectionOf(topic.page), 0.3);
    const [best] = [...score].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!best || best[1] < WORDS_POINT) {
      other.push(topic.key);
      continue;
    }
    const group = placed.get(best[0]) ?? { topics: [], volume: 0 };
    group.topics.push(topic.key);
    group.volume += topic.keywords.reduce((sum, row) => sum + row.volume, 0);
    placed.set(best[0], group);
  }
  const taken = new Set<string>();
  const groups: { key: string; name: string; topics: string[]; section?: string }[] = [...placed].sort((a, b) => b[1].volume - a[1].volume || a[0].localeCompare(b[0])).map(([slug, group]) => {
    const name = sectionName(slug);
    return { key: keyFor(name, taken), name, topics: group.topics, section: slug };
  });
  if (other.length) groups.push({ key: keyFor(OTHER_GROUP, taken), name: OTHER_GROUP, topics: other });
  return groups;
}
