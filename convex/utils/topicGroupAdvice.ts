import { searchFamily } from "./searchFamilies";
import type { TopicFit } from "./topicFit";
import { barePage, type NearPage, type OwnForTopic } from "./topicOwnPages";

/**
 * A group of topics as its What to do reads it, such as Web design (Anthony, 9 December 2026: the groups are the main topics, and
 * "only create what to do for the main topics pages"). The steps are planned and worded in `topicSteps.ts`.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

/** A topic of the group as the build saved it: your website's figures first in `sites`, then each tracked website's. */
export type GroupTopic = {
  key: string;
  name: string;
  keywords: number;
  searches: number;
  /** Keywords a tracked website ranks for and your website doesn't, and the searches a month on them. */
  missing: number;
  missed: number;
  /** Whether the business sells it: absent where nothing was asked. */
  fit?: TopicFit;
  /** The most searched keywords a tracked website ranks for and your website doesn't. */
  missedSearches?: string[];
  /** The pages of your website nearest it, whether or not they rank, and how many products are it (`topicOwnPages.ts`). */
  own?: OwnForTopic;
  sites: { host: string; ranked: number; top3: number; page: string | null }[];
};

export type GroupFacts = { host: string; group: string; tracked: string[]; topics: GroupTopic[] };

/** Missed searches kept for each topic, at most. */
export const MISSED_SEARCHES = 6;

/** The most searched keywords a tracked website ranks for and your website (site 0) doesn't, each search once however it's spelled. */
export function missedSearches(rows: readonly { keyword: string; volume: number; places?: readonly { site: number }[] }[]): string[] {
  const seen = new Set<string>();
  return rows
    .filter((row) => !!row.places?.length && !row.places.some((place) => place.site === 0))
    .sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword))
    .filter((row) => { const family = searchFamily(row.keyword, row.volume); return !seen.has(family) && !!seen.add(family); })
    .slice(0, MISSED_SEARCHES)
    .map((row) => row.keyword);
}

/** The page your website already has for a topic, the one that ranks first where there are two. Null where none is the topic's outright. */
export function settledPage(topic: GroupTopic): NearPage | null {
  const ranking = topic.sites[0]?.page ?? null;
  const same = (topic.own?.pages ?? []).filter((page) => page.same);
  return same.find((page) => ranking && barePage(page.page) === barePage(ranking)) ?? same[0] ?? null;
}
