import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { searchesOnce } from "@/convex/utils/searchFamilies";

/**
 * A measured topic's own screens' figures (the Topics canvas, `docs/plans/assets/insights-topics/main.tsx.txt`, boards
 * "topic", "links", "questions" and "ai"), worked out from what the monthly build saved: `topicScreens.topicDetail`,
 * its keyword rows and Google's pages (`topicSerpScreens.ts`). Kept free of React so the tests read the same sums.
 */

export type TopicDetail = NonNullable<FunctionReturnType<typeof api.topicScreens.topicDetail>>;
export type KeywordRow = FunctionReturnType<typeof api.topicScreens.topicKeywordRows>[number];
export type TopicPart = TopicDetail["parts"][number];
export type Subtopic = TopicDetail["subtopics"][number];

/** The seven parts of topical authority, in the canvas's order. "outside" is Links in. */
export const PART_KEYS = ["coverage", "keywords", "depth", "proof", "outside", "fresh", "ai"] as const;
export type PartKey = (typeof PART_KEYS)[number];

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

/**
 * A count of a total as a whole percentage, or null for a part that isn't measured: none saved, or nothing to count
 * yet, such as AI Overviews before Google's results for the topic are in (8 December 2026: "0 of 0" was drawn as 0%).
 */
export function partShare(part: readonly number[] | undefined): number | null {
  if (!part || part.length < 2) return null;
  const [count, of] = part;
  return of ? Math.round((count / of) * 100) : null;
}

/** The company's own website's parts: the first of the build's websites. */
export function ownPart(detail: TopicDetail): TopicPart | null {
  const own = detail.build.sites[0]?.websiteId;
  return detail.parts.find((part) => part.websiteId === own) ?? null;
}

/** Whether a subtopic is left out of the topic: something the business shouldn't answer. */
export const leftOut = (subtopic: Subtopic) => subtopic.page?.kind === "LEAVE";

// ── Who covers each subtopic ────────────────────────────────────────────────

export type SubtopicCover = { key: string; name: string; keywords: number; volume: number; top10: number[]; page: Array<string | null> };

/**
 * The subtopics the business should answer and that have keywords, most searched first: for each website, by its place
 * in the build's websites, the keywords it's on Google's page one for and the page that's there for the most of them.
 */
export function subtopicCover(detail: TopicDetail, rows: readonly KeywordRow[]): SubtopicCover[] {
  const sites = detail.build.sites.length;
  return detail.subtopics
    .filter((subtopic) => !leftOut(subtopic) && subtopic.keywords > 0)
    .sort((a, b) => b.volume - a.volume || a.name.localeCompare(b.name))
    .map((subtopic) => {
      const own = rows.filter((row) => row.subtopicKey === subtopic.key);
      const top10 = Array.from({ length: sites }, () => 0);
      const pages = Array.from({ length: sites }, () => new Map<string, number>());
      for (const row of own) {
        for (const place of row.places) {
          if (place.position > 10 || place.site >= sites) continue;
          top10[place.site] += 1;
          pages[place.site].set(place.page, (pages[place.site].get(place.page) ?? 0) + 1);
        }
      }
      const page = pages.map((counts) => [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null);
      return { key: subtopic.key, name: subtopic.name, keywords: subtopic.keywords, volume: subtopic.volume, top10, page };
    });
}

// ── The pages you need ─────────────────────────────────────────────────────

export type Priority = TopicDetail["plan"][number]["priority"];
export const PRIORITIES: Priority[] = ["HIGH", "MEDIUM", "LOW"];
export const PRIORITY_TONE = { HIGH: "warning", MEDIUM: "info", LOW: "neutral" } as const;

export type PlanRow = {
  id: string;
  kind: TopicDetail["plan"][number]["kind"];
  path: string;
  /** The keyword the page is built round: the specialist's pick, else its subtopic's most searched. */
  target: string;
  /** The subtopic whose page it is first, whose brief it opens. */
  subtopicKey: string | null;
  theirs: { host: string; page: string } | null;
  /** Searches a month for its keywords the website doesn't rank for, as its priority counts them. */
  missed: number;
  priority: Priority;
};

/** The plan's pages in the order the build saved them, each with its target, its subtopic and the searches it misses. */
export function planRows(detail: TopicDetail, rows: readonly KeywordRow[]): PlanRow[] {
  const byMapId = new Map(detail.subtopics.map((subtopic) => [subtopic.mapId ?? subtopic.key, subtopic]));
  return detail.plan.map((row) => {
    const subtopics = row.subtopics.map((id) => byMapId.get(id)).filter((subtopic): subtopic is Subtopic => !!subtopic);
    const keys = new Set(subtopics.map((subtopic) => subtopic.key));
    const missed = searchesOnce(rows.filter((keyword) => keyword.subtopicKey !== null && keys.has(keyword.subtopicKey) && !keyword.places.some((place) => place.site === 0)));
    const target = detail.advice?.pages.find((page) => page.page === row.id)?.target || subtopics[0]?.target || row.path;
    return { id: row.id, kind: row.kind, path: row.path, target, subtopicKey: subtopics[0]?.key ?? null, theirs: row.theirs, missed, priority: row.priority };
  });
}

// ── Links between your pages ───────────────────────────────────────────────

export type LinkRow = { page: string; path: string; linksIn: number; linksOut: number };

/** Your pages in the topic, each with the others linking to it and those it links to in its own words, most linked first. */
export function linkRows(part: TopicPart): LinkRow[] {
  const links = part.links ?? [];
  return part.pages
    .map((page) => ({
      page,
      path: pathOf(page),
      linksIn: new Set(links.filter((link) => link.to === page && link.from !== page).map((link) => link.from)).size,
      linksOut: new Set(links.filter((link) => link.from === page && link.to !== page).map((link) => link.to)).size,
    }))
    .sort((a, b) => b.linksIn - a.linksIn || a.path.localeCompare(b.path));
}

/** A page's name under a chart's bar: the last words of its address, so none breaks mid-word. Whole in the hover. */
export function shortPage(path: string): string {
  const last = path.replace(/\/+$/, "").split("/").at(-1) ?? "";
  const words = decodeURIComponent(last).replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : path;
}

/** A name short enough to sit under a bar, cut at a word with "…" when it's long. Whole in the hover. */
export function shortName(name: string, most = 16): string {
  if (name.length <= most) return name;
  const words = name.split(/\s+/);
  let kept = "";
  for (const word of words) {
    if (`${kept} ${word}`.trim().length > most) break;
    kept = `${kept} ${word}`.trim();
  }
  return `${kept || name.slice(0, most)}…`;
}

// ── Google's questions ─────────────────────────────────────────────────────

/** A question about what something costs: its price, a fee or how much it is. */
export const ABOUT_COST = /\b(?:cost|costs|costing|price|prices|pricing|priced|how much|cheap|cheaper|cheapest|expensive|fee|fees|budget|afford|affordable)\b/i;

// ── Pages named in the advice ──────────────────────────────────────────────

/** A page named in the specialist's words: a website's address with its path, or a path alone. */
const ADDRESS = /((?:[a-z0-9-]+\.)+[a-z]{2,}\/[a-z0-9\-/]*|(?<![\w.])\/[a-z0-9][a-z0-9\-/]*)/gi;

/** Words with the pages named in them picked out, so each opens its page: nothing hidden. */
export function splitAddresses(text: string): Array<{ text: string; address: boolean }> {
  return text.split(ADDRESS).map((part, at) => ({ text: part, address: at % 2 === 1 })).filter((part) => part.text !== "");
}

/** Where a page named in the advice is: a tracked website's, a new page of the plan, or one of yours. */
export type NamedPage = { host: string; path: string } | { brief: string };

export function namedPage(name: string, args: { own: string; tracked: readonly string[]; plan: readonly PlanRow[]; yours: ReadonlySet<string>; theirs: ReadonlyMap<string, string> }): NamedPage {
  const slash = name.indexOf("/");
  if (slash > 0) {
    const host = bare(name.slice(0, slash));
    const path = name.slice(slash) || "/";
    const tracked = args.tracked.find((each) => bare(each) === host);
    return { host: tracked ?? (bare(args.own) === host ? args.own : host), path };
  }
  const page = samePage(name);
  const fresh = args.plan.find((row) => row.kind === "NEW" && samePage(row.path) === page && row.subtopicKey);
  if (fresh?.subtopicKey) return { brief: fresh.subtopicKey };
  if (!args.yours.has(page) && args.theirs.has(page)) return { host: args.theirs.get(page) as string, path: name };
  return { host: args.own, path: name };
}

/** Each page a website ranks with in the topic, by its path: yours, and the tracked websites' with their host. */
export function knownPages(detail: TopicDetail, rows: readonly KeywordRow[]): { yours: Set<string>; theirs: Map<string, string> } {
  const yours = new Set<string>([...(ownPart(detail)?.pages ?? []), ...detail.plan.filter((row) => row.kind !== "NEW").map((row) => row.path)].map(samePage));
  const theirs = new Map<string, string>();
  for (const row of rows) {
    for (const place of row.places) {
      if (place.site === 0) yours.add(samePage(place.page));
      else {
        const host = detail.build.sites[place.site]?.host;
        if (host && !theirs.has(samePage(place.page))) theirs.set(samePage(place.page), host);
      }
    }
  }
  return { yours, theirs };
}
