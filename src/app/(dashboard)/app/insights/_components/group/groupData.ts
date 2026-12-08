import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { searchesOnce } from "@/convex/utils/searchFamilies";
import { bandOf, samePage, type Band } from "../detail/detailData";

/**
 * The figures a group's websites draw (the Topics canvas's boards "sites", "site", "sitepages" and "sitepage", drawn
 * and built on 7 December 2026): each website's keywords in the group, its pages and its places, worked out from what
 * the monthly build saved. Kept free of React so the tests read the same sums.
 */

export type GroupRead = NonNullable<FunctionReturnType<typeof api.topicGroupScreens.groupKeywords>>;
export type CheckDays = { from: string; to: string } | null;

/** One of a website's keywords in the group: its place and page, and yours for the same keyword. */
export type ItsKeyword = {
  search: string;
  topic: { key: string; name: string };
  volume: number;
  place: number;
  page: string;
  you: number | null;
  yourPage: string | null;
};

/** A keyword as one search: its spellings Google counts together are counted once (`searchFamilies`, 8 December 2026). */
export const asSearch = (row: { search: string; volume: number }) => ({ keyword: row.search, volume: row.volume });

/** Every keyword a website ranks for in the group, the most searched first, as the build saved them. */
export function keywordsOf(read: GroupRead, host: string): ItsKeyword[] {
  const hosts = read.build.sites.map((site) => site.host);
  const site = hosts.indexOf(host);
  if (site < 0) return [];
  const topics = new Map(read.topics.map((topic) => [topic.key, topic]));
  return read.keywords.flatMap((row) => {
    const its = bestPlace(row.places, site);
    const topic = topics.get(row.topicKey);
    if (!its || !topic) return [];
    const you = bestPlace(row.places, 0);
    return [{ search: row.keyword, topic, volume: row.volume, place: its.position, page: its.page, you: you?.position ?? null, yourPage: you?.page ?? null }];
  });
}

const bestPlace = (places: GroupRead["keywords"][number]["places"], site: number) =>
  places.filter((place) => place.site === site).sort((a, b) => a.position - b.position)[0] ?? null;

/** A page a website ranks with in the group: its keywords, the topic it has most of them in, its best place. */
export type ItsPage = { page: string; rows: ItsKeyword[]; topic: { key: string; name: string }; best: number; volume: number };

/** A website's pages in the group, the one with the most keywords first. "/a" and "/a/" are one page. */
export function pagesOf(rows: readonly ItsKeyword[]): ItsPage[] {
  const by = new Map<string, ItsKeyword[]>();
  for (const row of rows) {
    const key = samePage(row.page);
    by.set(key, [...(by.get(key) ?? []), row]);
  }
  return [...by.values()].map((list) => {
    const counts = new Map<string, { topic: ItsKeyword["topic"]; count: number }>();
    for (const row of list) counts.set(row.topic.key, { topic: row.topic, count: (counts.get(row.topic.key)?.count ?? 0) + 1 });
    const topic = [...counts.values()].sort((a, b) => b.count - a.count || a.topic.name.localeCompare(b.topic.name))[0].topic;
    return { page: list[0].page, rows: list, topic, best: Math.min(...list.map((row) => row.place)), volume: searchesOnce(list.map(asSearch)) };
  }).sort((a, b) => b.rows.length - a.rows.length || a.page.localeCompare(b.page));
}

/** A page's keywords in the group, found by its path whichever way its closing slash is written. */
export const pageRows = (rows: readonly ItsKeyword[], path: string) => rows.filter((row) => samePage(row.page) === samePage(path));

/** Each website's figures in the group: its keywords, how many in the top 3, its pages, topics and the searches they bring. */
export type SiteRow = { host: string; keywords: number; top3: number; pages: number; topics: number; volume: number };

export function siteRowOf(read: GroupRead, host: string): SiteRow {
  const rows = keywordsOf(read, host);
  return {
    host,
    keywords: rows.length,
    top3: rows.filter((row) => row.place <= 3).length,
    pages: new Set(rows.map((row) => samePage(row.page))).size,
    topics: new Set(rows.map((row) => row.topic.key)).size,
    volume: searchesOnce(rows.map(asSearch)),
  };
}

/** Keywords a page, rounded: how many keywords each of a website's pages ranks for, on average. */
export const perPage = (row: SiteRow) => (row.pages > 0 ? Math.round(row.keywords / row.pages) : 0);

/** The places on Google a ranked keyword can have, best first. */
export const RANKED_BANDS: Band[] = ["top", "one", "two", "further"];

/** How many of some keywords are in each place on Google. */
export const countIn = (rows: readonly ItsKeyword[], band: Band, place: (row: ItsKeyword) => number | null) =>
  rows.filter((row) => { const at = place(row); return at !== null && bandOf(at) === band; }).length;

/**
 * The oldest and newest check among some websites' places, or null when the build didn't save them (one made before
 * 7 December 2026) or none of them ranks. Since 8 December 2026 a build reads only each website's latest check, so a
 * page's places come from more than one day only when the websites were checked on different days.
 */
export function checkedSpan(days: ReadonlyArray<CheckDays> | undefined, sites: readonly number[]): { from: string; to: string } | null {
  if (!days) return null;
  const found = sites.flatMap((site) => (days[site] ? [days[site]] : []));
  if (found.length === 0) return null;
  return { from: found.map((day) => day.from).sort()[0], to: found.map((day) => day.to).sort().at(-1) as string };
}
