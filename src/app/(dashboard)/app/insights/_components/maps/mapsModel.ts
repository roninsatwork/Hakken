import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import type { MapKind, MapNode } from "../map/PageMindMap";
import { mapPageHref, mapPagesHref, mapSearchHref, mapTopicHref } from "./mapHrefs";

/**
 * A website's map as its screens read it (Topical Maps; `topicalMapScreens.mapHome`): each key topic with its counts, and
 * every page with its key topic's name. Worked out once for every page under the website, so a figure is the same wherever
 * it's shown. A page has one of three statuses (the full map, 11 December 2026): you have it and Google shows it on its first
 * page (HAVE), you have it and it needs work (IMPROVE), or it's to write (WRITE). "You have" counts the first two.
 */

export type MapsHome = FunctionReturnType<typeof api.topicalMapScreens.mapHome>;
export type MapStatusKey = MapsHome["pages"][number]["status"];
export type MapPageRow = MapsHome["pages"][number] & { topic: string };
export type KeyTopicRow = {
  key: string; name: string; covers: string; failed: string | null;
  pages: number; have: number; improve: number; write: number; writeSearches: number; searches: number;
  /** The share of its searches a month where Google shows the website on its first page, 0 to 1, or null where none was checked. */
  cover: number | null;
};
export type MapsModel = {
  host: string;
  finishedAt: number;
  /** The month the map was made in, "2026-12": its plan starts the month after. */
  month: string;
  cover: number | null;
  /** The pages a month the plan is at, for the whole website. */
  pace: number;
  /** A full map, with a plan and links: a map made before 11 December 2026 has neither. */
  full: boolean;
  topics: KeyTopicRow[];
  pages: MapPageRow[];
  covers: MapsHome["covers"];
  making: MapsHome["making"];
  stopped: string | null;
};

/**
 * Searches a month across pages, each search counted once: two pages can be for the same search, and a total that added
 * both would count it twice. A page's own figure (`volume`) still counts each of its searches.
 */
function sumOf(rows: readonly MapPageRow[]): number {
  const held = new Map<string, number>();
  for (const row of rows) for (const { search, volume } of row.searches) if (volume !== null && !held.has(search)) held.set(search, volume);
  let sum = 0;
  for (const volume of held.values()) sum += volume;
  return sum;
}
export const toWrite = (rows: readonly MapPageRow[]) => rows.filter((row) => row.status === "WRITE");
export const toImprove = (rows: readonly MapPageRow[]) => rows.filter((row) => row.status === "IMPROVE");
/** The pages the website has: those Google shows well and those that need work. */
export const youHave = (rows: readonly MapPageRow[]) => rows.filter((row) => row.status !== "WRITE");

export function mapsModel(home: MapsHome): MapsModel | null {
  if (!home.build) return null;
  const names = new Map(home.topics.map((topic) => [topic.key, topic.name]));
  const pages = home.pages.map((row) => ({ ...row, topic: names.get(row.groupKey) ?? row.groupKey }));
  const topics = home.topics.map((topic) => {
    const own = pages.filter((row) => row.groupKey === topic.key);
    const write = toWrite(own);
    return {
      key: topic.key, name: topic.name, covers: topic.covers, failed: topic.failed, cover: topic.cover,
      pages: own.length, have: own.length - write.length, improve: toImprove(own).length, write: write.length, writeSearches: sumOf(write), searches: sumOf(own),
    };
  });
  return {
    host: home.host, finishedAt: home.build.finishedAt, month: home.build.month, cover: home.build.cover, pace: home.build.pace, full: home.build.full,
    topics, pages, covers: home.covers, making: home.making, stopped: home.stopped,
  };
}

/** Searches a month across some pages. */
export const searchesOf = sumOf;

/** A share as a whole percent, 26, or null where there's none. */
export const percentOf = (share: number | null) => (share === null ? null : Math.round(share * 100));

const mostSearched = (a: MapPageRow, b: MapPageRow) => (b.volume ?? -1) - (a.volume ?? -1) || a.order - b.order;

/** A page on the map, opening to every search it's for, the most searched first, each opening its own page. */
function leafOf(siteId: string, row: MapPageRow): MapNode {
  const key = `${row.groupKey}/${row.key}`;
  const seen = new Set<string>();
  const searches = row.searches.filter((each) => !seen.has(each.search) && Boolean(seen.add(each.search)));
  return {
    key, name: row.name, href: mapPageHref(siteId, row.groupKey, row.key), status: row.status, kind: row.kind as MapKind,
    searches: row.volume, month: row.month,
    children: [...searches].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1)).map((each) => ({
      key: `${key}?${each.search}`, name: each.search, href: mapSearchHref(siteId, row.groupKey, row.key, each.search), status: null,
      searches: each.volume, search: { page: row.name }, children: [],
    })),
  };
}

/** What a page's group is called on the map: its own, or for a page with none, its kind's. */
const groupOf = (row: MapPageRow, kinds: (kind: MapKind) => string) => row.group ?? kinds(row.kind as MapKind);
const sideOf = (row: MapPageRow): 0 | 1 => (row.side ? (row.side === "SELLS" ? 0 : 1) : row.kind === "SELLS" ? 0 : 1);

/**
 * A key topic's groups, each with its pages, the pages that sell on the left and the guides and case studies on the right.
 * Its main page comes first in its first group of pages that sell, inside a box like every other page (11 December 2026,
 * "why is software developmetn outsode of the boxes"). Groups keep the order the specialist gave them.
 */
function groupsOf(siteId: string, rows: readonly MapPageRow[], keyOf: (group: string) => string, href: string, kinds: (kind: MapKind) => string): MapNode[] {
  const groups = new Map<string, { side: 0 | 1; rows: MapPageRow[]; first: number }>();
  const main = rows.find((row) => row.depth === 1);
  for (const row of rows) {
    if (row.depth === 1) continue;
    const name = groupOf(row, kinds);
    const held = groups.get(name) ?? { side: sideOf(row), rows: [], first: row.order };
    held.rows.push(row);
    held.first = Math.min(held.first, row.order);
    groups.set(name, held);
  }
  const ordered = [...groups].sort((a, b) => a[1].side - b[1].side || a[1].first - b[1].first);
  const home = ordered.find(([, held]) => held.side === 0)?.[0];
  if (main && !home) ordered.unshift([groupOf(main, kinds), { side: 0, rows: [], first: main.order }]);
  const homeName = home ?? (main ? groupOf(main, kinds) : null);
  return ordered.map(([name, held]) => {
    const pages = main && name === homeName ? [main, ...held.rows] : held.rows;
    return {
      key: keyOf(name), name, href, status: null, side: held.side, searches: sumOf(pages), pages: pages.length, haveCount: youHave(pages).length,
      children: [...(main && name === homeName ? [main] : []), ...[...held.rows].sort(mostSearched)].map((row) => leafOf(siteId, row)),
    };
  });
}

/**
 * The website's whole map (11 December 2026: "i want a full and complete topiocal map in thje mindmap"): each key topic, its
 * main page, its groups, every page in them and every search each page is for, every level opening where it sits.
 */
export function websiteBranches(model: MapsModel, siteId: string, kinds: (kind: MapKind) => string): MapNode[] {
  return model.topics.filter((topic) => topic.pages > 0).map((topic) => {
    const href = mapTopicHref(siteId, topic.key);
    const own = model.pages.filter((row) => row.groupKey === topic.key);
    return {
      key: topic.key, name: topic.name, href, status: null, searches: topic.searches, pages: topic.pages, haveCount: topic.have, topic: true,
      children: groupsOf(siteId, own, (group) => `${topic.key}::${group}`, href, kinds),
    };
  });
}

/** A key topic's main page, the middle of its map. */
export const mainPageOf = (model: MapsModel, groupKey: string) => model.pages.find((row) => row.groupKey === groupKey && row.depth === 1) ?? null;

/** A key topic's whole map: its groups, each opening its pages, the main page first, and each page every search it's for. */
export function topicBranches(model: MapsModel, siteId: string, groupKey: string, kinds: (kind: MapKind) => string): MapNode[] {
  return groupsOf(siteId, model.pages.filter((row) => row.groupKey === groupKey), (group) => group, `${mapTopicHref(siteId, groupKey)}#pages`, kinds);
}

/** The pages a person changed on "Is this right?". */
export const changedPages = (rows: readonly MapPageRow[]) => rows.filter((row) => row.from === "PERSON");

/** Where Changed by you opens: the one page a person set, or the list of those they set. */
export function changedHref(siteId: string, rows: readonly MapPageRow[]): string {
  const changed = changedPages(rows);
  return changed.length === 1 ? mapPageHref(siteId, changed[0].groupKey, changed[0].key) : mapPagesHref(siteId, "changed");
}

/** The month after one, "2026-12" to "2027-01". */
export function monthAfter(month: string): string {
  const [year, at] = month.split("-").map(Number);
  return new Date(Date.UTC(year, at, 1)).toISOString().slice(0, 7);
}

/** The months of the plan, "2027-01", from the first page's to the last's, every month between them too. */
export function planMonths(rows: readonly MapPageRow[]): string[] {
  const months = rows.flatMap((row) => (row.month ? [row.month] : [])).sort();
  if (!months.length) return [];
  const out = [months[0]];
  while (out[out.length - 1] < months[months.length - 1] && out.length < 240) out.push(monthAfter(out[out.length - 1]));
  return out;
}

/** The 12 months to the map's month, "2026-01" to "2026-12", for the charts of how much you cover and a page's place. */
export function chartMonths(month: string): string[] {
  const [year, at] = month.split("-").map(Number);
  return Array.from({ length: 12 }, (_, back) => new Date(Date.UTC(year, at - 12 + back, 1)).toISOString().slice(0, 7));
}

/** The pages to do first on a key topic's map: the first in its plan, the earliest month first, pages to improve first in a month. */
export function firstToDo(rows: readonly MapPageRow[], count: number): MapPageRow[] {
  // A page to write or improve with no month (a map made before plans, 11 December 2026) still has something to do: it
  // comes after the pages in the plan, so "What to do first" never says there's nothing while pages are still to write.
  const monthOf = (row: MapPageRow) => row.month ?? "9999-12";
  return rows.filter((row) => row.month || row.status !== "HAVE")
    .sort((a, b) => monthOf(a).localeCompare(monthOf(b)) || Number(b.status === "IMPROVE") - Number(a.status === "IMPROVE") || mostSearched(a, b))
    .slice(0, count);
}
