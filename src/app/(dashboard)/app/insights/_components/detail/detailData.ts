import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";

/**
 * The figures Topical Authority's detail screens draw (the Topics canvas, `docs/plans/assets/insights-topics/main.tsx.txt`,
 * boards "keys", "missing", "pages", "keyword", "page", "yourpages" and
 * "yourpage"), worked out from what the monthly build saved. Kept free of React so the tests read the same sums.
 */

export type TopicDetail = NonNullable<FunctionReturnType<typeof api.topicScreens.topicDetail>>;
export type SavedKeywordRow = FunctionReturnType<typeof api.topicScreens.topicKeywordRows>[number];

/** A keyword as the canvas's tables read it: each website's place and page, by host, and yours and the best tracked one's apart. */
export type KeyRow = {
  search: string;
  volume: number;
  /** Your place and page, or null where you don't rank. */
  you: number | null;
  yourPage: string | null;
  /** The tracked website in the best place, its place and page. */
  leader: string | null;
  leaderPosition: number | null;
  leaderPage: string | null;
  at: Record<string, { position: number; page: string }>;
  /** Its topic's key, when the rows come from more than one topic. */
  topicKey: string | null;
  /** Search Console's figures for you, and the two pages of yours that compete for it. */
  sc: { shown: number; position: number; page: string } | null;
  shared: { top: string; next: string } | null;
};

type Placed = { keyword: string; volume: number; places: ReadonlyArray<{ site: number; position: number; page: string }>; topicKey?: string; sc?: KeyRow["sc"] };

/**
 * Saved keyword rows in the canvas's shape. `hosts` are the build's websites in order, the company's own first, as each
 * place's `site` counts them; `shares` the keywords two of your pages compete for.
 */
export function keyRowsOf(rows: readonly Placed[], hosts: readonly string[], shares: ReadonlyMap<string, { top: string; next: string }> = new Map()): KeyRow[] {
  return rows.map((row) => {
    const at: KeyRow["at"] = {};
    let you: { position: number; page: string } | null = null;
    let leader: { host: string; position: number; page: string } | null = null;
    for (const place of row.places) {
      const host = hosts[place.site];
      if (!host) continue;
      if (place.site === 0) you = { position: place.position, page: place.page };
      else if (!leader || place.position < leader.position) leader = { host, position: place.position, page: place.page };
      if (!at[host] || place.position < at[host].position) at[host] = { position: place.position, page: place.page };
    }
    return {
      search: row.keyword,
      volume: row.volume,
      you: you?.position ?? null,
      yourPage: you?.page ?? null,
      leader: leader?.host ?? null,
      leaderPosition: leader?.position ?? null,
      leaderPage: leader?.page ?? null,
      at,
      topicKey: row.topicKey ?? null,
      sc: row.sc ?? null,
      shared: shares.get(row.keyword) ?? null,
    };
  });
}

/** A website's place for a keyword, or null where it doesn't rank. */
export const placeOf = (row: KeyRow, host: string): number | null => row.at[host]?.position ?? null;

/** The page a website ranks with for a keyword, the home page too, as every Topics page counts it (8 December 2026). */
export const pageOf = (row: KeyRow, host: string): string | null => row.at[host]?.page || null;

/** A page's path from its full address, or the address as it is when it isn't one. */
export function pathOf(address: string): string {
  try {
    return new URL(address).pathname;
  } catch {
    return address;
  }
}

/** A path with one closing slash, so "/a" and "/a/" are one page. */
export const samePage = (page: string) => `${pathOf(page).replace(/\/+$/, "")}/`.toLowerCase();

const bare = (host: string) => host.replace(/^www\./, "").toLowerCase();
export const sameHost = (a: string, b: string) => bare(a) === bare(b);

// ── Places on Google ───────────────────────────────────────────────────────

export type Band = "top" | "one" | "two" | "further" | "none";
export const BANDS: Band[] = ["top", "one", "two", "further", "none"];
export const bandOf = (place: number | null): Band => (place === null ? "none" : place <= 3 ? "top" : place <= 10 ? "one" : place <= 20 ? "two" : "further");

// ── Where you stand on each keyword ────────────────────────────────────────

/** A near miss: a search Search Console has you 4th to 15th for, on average over its months. */
export const isNear = (row: KeyRow) => !!row.sc && row.sc.position >= 4 && row.sc.position <= 15;

/**
 * Where you stand on a keyword: two of your pages compete for it, a near miss, missing, or the rest. A keyword can be
 * more than one, so each choice of the Show filter holds every keyword it names: a near miss you're missing is under
 * both (8 December 2026: "Keywords you're missing" alone showed 320 of the 415 missing, the rest kept under near misses).
 */
export type Standing = "shared" | "near" | "missing" | "rest";
export const STANDINGS: Standing[] = ["shared", "near", "missing", "rest"];
export function standingsOf(row: KeyRow): Standing[] {
  const out: Standing[] = [];
  if (row.shared) out.push("shared");
  if (isNear(row)) out.push("near");
  if (row.you === null) out.push("missing");
  return out.length ? out : ["rest"];
}

export type Todo = "add" | "lift" | "keep";
export const todoOf = (row: KeyRow): Todo => (row.you === null ? "add" : row.you > 3 ? "lift" : "keep");
export const TODO_TONE = { add: "warning", lift: "info", keep: "success" } as const;

/** The value something has most often among some rows, and how often: the first met wins a tie. */
export function mostOften<T>(rows: readonly T[], key: (row: T) => string | null): { value: string; count: number } | null {
  const count = new Map<string, number>();
  for (const row of rows) {
    const found = key(row);
    if (found) count.set(found, (count.get(found) ?? 0) + 1);
  }
  let top: { value: string; count: number } | null = null;
  for (const [value, times] of count) if (!top || times > top.count) top = { value, count: times };
  return top;
}

/**
 * The tracked website ranking for the most of some keywords, and whether another ties with it. Null when none ranks
 * for any of them.
 */
export function topTracked(rows: readonly KeyRow[], tracked: readonly string[]): { host: string; tied: boolean } | null {
  const counts = tracked.map((host) => ({ host, ranked: rows.filter((row) => placeOf(row, host) !== null).length }));
  const most = Math.max(0, ...counts.map((entry) => entry.ranked));
  if (most === 0) return null;
  const top = counts.filter((entry) => entry.ranked === most);
  return { host: top[0].host, tied: top.length > 1 };
}
