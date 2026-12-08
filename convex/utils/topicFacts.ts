import { samePage, sitePages, type TopicFacts, type TopicKeyword, type TopicMap } from "./topicalAuthority";

/**
 * One measured topic's facts for the Topical Authority specialist (`TopicFacts`), put together from what the sections
 * saved, as the Topics canvas's were (6 December 2026): Visibility's places for the website and each tracked website,
 * Search Console's last three months, each keyword's intent and the site audit's pages. Places and pages only: no visits.
 */

export type RankFact = { site: number; keyword: string; page: string; position: number | null };
export type SearchConsoleFact = { shown: number; position: number; page: string; shared?: { top: string; next: string } };
export type AuditPage = { page: string; words: number; depth: number | null; linksIn: number };

/** What one row of a database holds, with room: a topic's facts past it keep each keyword's best tracked websites only. */
export const FACTS_MOST_CHARS = 900_000;
/** Tracked websites kept a keyword when the facts are too big to keep: the best placed. */
const SITES_WHEN_CUT = 3;

/** The website's pages the facts name for a topic: each one it ranks with, or Search Console shows, for its keywords. */
export function topicPagePaths(keywords: readonly Pick<TopicKeyword, "you" | "sc">[]): string[] {
  const paths = new Set<string>();
  for (const row of keywords) {
    if (row.you) paths.add(samePage(row.you.page));
    if (row.sc) paths.add(samePage(row.sc.page));
  }
  return [...paths].sort();
}

/** Each keyword's line of facts, the most searched first: the order the specialist's ids (k1, k2…) follow. */
export function topicKeywordFacts(args: {
  keywords: readonly { keyword: string; volume: number }[];
  hosts: readonly string[];
  ranks: readonly RankFact[];
  searchConsole: ReadonlyMap<string, SearchConsoleFact>;
  intents: ReadonlyMap<string, TopicKeyword["intent"]>;
}): TopicKeyword[] {
  const byKeyword = new Map<string, RankFact[]>();
  for (const rank of args.ranks) if (rank.position !== null) byKeyword.set(rank.keyword, [...(byKeyword.get(rank.keyword) ?? []), rank]);
  return [...args.keywords].sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).map(({ keyword, volume }) => {
    const ranks = byKeyword.get(keyword) ?? [];
    const own = ranks.find((rank) => rank.site === 0);
    const sc = args.searchConsole.get(keyword);
    return {
      search: keyword,
      volume: volume > 0 ? volume : null,
      intent: args.intents.get(keyword) ?? "UNJUDGED",
      you: own ? { place: own.position as number, page: own.page } : null,
      sites: ranks.filter((rank) => rank.site > 0 && args.hosts[rank.site]).sort((a, b) => (a.position as number) - (b.position as number) || a.site - b.site)
        .map((rank) => ({ host: args.hosts[rank.site] as string, place: rank.position as number, page: rank.page })),
      sc: sc ? { shown: sc.shown, position: sc.position, page: sc.page } : null,
      ...(sc?.shared ? { shared: sc.shared } : {}),
    };
  });
}

/** The facts whole, cut to what a row holds where a topic is too big: each keyword keeps its best tracked websites. */
export function fittedFacts(facts: TopicFacts, most = FACTS_MOST_CHARS): { facts: TopicFacts; cut: boolean } {
  if (JSON.stringify(facts).length <= most) return { facts, cut: false };
  return { facts: { ...facts, keywords: facts.keywords.map((row) => ({ ...row, sites: row.sites.slice(0, SITES_WHEN_CUT) })) }, cut: true };
}

/** A topic's map is carried on to the next month while at most this share of its keywords came or went. */
export const MAP_CARRY_SHARE = 0.1;

const wordsOf = (search: string) => new Set(search.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1));

/**
 * Last month's map carried on to this month's facts, so the subtopics, pages and advice stay steady while little
 * changed: each keyword keeps its subtopic, and a new one joins the subtopic of the kept keyword sharing most of its
 * words. Null when too much came or went, or a subtopic with a page of its own lost every keyword: the specialist
 * maps it afresh then. A new page the website has made since is its own page now.
 */
export function carryMap(previous: { map: TopicMap; searches: readonly string[] }, facts: TopicFacts): { map: TopicMap; added: number } | null {
  const now = new Map(facts.keywords.map((row, at) => [row.search, at]));
  const before = new Set(previous.searches);
  const added = facts.keywords.filter((row) => !before.has(row.search));
  const gone = previous.searches.filter((search) => !now.has(search));
  if (added.length > facts.keywords.length * MAP_CARRY_SHARE || gone.length > previous.searches.length * MAP_CARRY_SHARE) return null;
  const subtopicOf = new Map<number, string>();
  for (const sub of previous.map.subtopics) {
    for (const at of sub.keywords) {
      const search = previous.searches[at];
      const nowAt = search === undefined ? undefined : now.get(search);
      if (nowAt !== undefined) subtopicOf.set(nowAt, sub.id);
    }
  }
  const kept = [...subtopicOf].map(([at, id]) => ({ words: wordsOf(facts.keywords[at]?.search ?? ""), id }));
  for (const row of added) {
    const words = wordsOf(row.search);
    let best: { id: string; shared: number } | null = null;
    for (const each of kept) {
      const shared = [...words].filter((word) => each.words.has(word)).length;
      if (!best || shared > best.shared) best = { id: each.id, shared };
    }
    if (best) subtopicOf.set(now.get(row.search) as number, best.id);
  }
  const yours = sitePages(facts);
  const subtopics = previous.map.subtopics.map((sub) => ({
    ...sub,
    keywords: [...subtopicOf].filter(([, id]) => id === sub.id).map(([at]) => at).sort((a, b) => a - b),
    page: sub.page.kind === "NEW" && sub.page.path && yours.has(samePage(sub.page.path)) ? { ...sub.page, kind: "OWN" as const } : sub.page,
  }));
  if (subtopics.some((sub) => sub.keywords.length === 0 && sub.page.kind !== "JOIN" && sub.page.kind !== "LEAVE")) return null;
  const emptied = new Set(subtopics.filter((sub) => sub.keywords.length === 0).map((sub) => sub.id));
  return { map: { main: previous.map.main, subtopics: subtopics.filter((sub) => !emptied.has(sub.id)) }, added: added.length };
}
