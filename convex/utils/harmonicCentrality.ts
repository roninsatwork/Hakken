/**
 * How easy each page of a website is to get to from its other pages (internal-links-build-plan-2026-12-19.md): which pages
 * link to it in their own words, how many clicks it is from each, and its harmonic centrality, which adds up 1 ÷ clicks over
 * every page that can get there. The menu and footer are left out, as they link every page to every other.
 *
 * Nothing here reads or saves. `sitePageLinksRun.ts` hands it the pages read and keeps what it answers.
 */

/** A website's page as the run knows it: from its sitemap, its site audit and whether its words were read this month. */
export type LinkPageIn = {
  /** Its path as the sitemap writes it, "/ai-agency/". */
  page: string;
  /** Clicks from the home page as the site audit counts them, menu included; null where it didn't reach the page. */
  depth: number | null;
  /** How many of the website's pages the site audit found linking to it, the menu's links included; null where it can't say. */
  inbound: number | null;
  read: boolean;
  /** The links in its words, as paths, when it was read. */
  links: readonly { to: string; words: string }[];
};

/**
 * Why a page has no internal links. MENU: only the menu or footer goes to it. OTHER: only pages outside the sitemap do, such
 * as page 2 of a list of case studies, which aren't read. NONE: nothing does. UNKNOWN: it can't be said, because some pages
 * weren't read or the site audit stopped early.
 */
export const NO_LINK_REASONS = ["MENU", "OTHER", "NONE", "UNKNOWN"] as const;
export type NoLinkReason = (typeof NO_LINK_REASONS)[number];

export type PageReach = {
  page: string;
  depth: number | null;
  read: boolean;
  /** How many other pages link to it in their words, each page once. */
  links: number;
  /** Its place among the website's pages, 1 the easiest to get to. Pages that score the same share a place. */
  rank: number;
  score: number;
  /** How many of the other pages read are 1, 2, 3 and 4 or more clicks away. */
  clicks: [number, number, number, number];
  /** Other pages read that can only get here through the menu or footer. */
  menuOnly: number;
  noLinks: NoLinkReason | null;
  /** The page that links to it one click nearer home, for the map's line; null where none is known. */
  via: string | null;
  from: { page: string; words: string }[];
};

/**
 * A page linked from this share of the pages the audit opened is in the menu or footer. On every website measured on 19
 * December 2026 a page was linked from over half of them or well under a third, with almost nothing between.
 */
export const MENU_SHARE = 0.5;
/** Clicks shown one by one; a page further away is in the last, "4 or more". */
export const CLICKS_SHOWN = 3;
/** A website with more pages than this opens its map on its groups (Anthony, 19 December 2026: "Happy"). */
export const MAP_GROUPS_OVER = 400;
/** Pages drawn on a map of pages, and round one page on its rings, at most: the easiest to get to, or the nearest, first. */
export const MAP_PAGES_MOST = 400;
/** The most of a link's words kept. */
export const LINK_WORDS_KEPT = 80;
/** Old addresses followed from one to the next before a link is given up on. */
const REDIRECTS_FOLLOWED = 5;
/** Two scores closer than this are the same place: adding fractions up in another order isn't a difference. */
const SAME_SCORE = 1e-9;

/** A path with its closing slash, query, anchor and capitals off, so two ways of writing one page meet. */
export function pathKey(page: string): string {
  const path = page.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  try {
    return decodeURI(path).toLowerCase();
  } catch {
    return path.toLowerCase();
  }
}

/** The middle of a list, or null for none. */
export function middle(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * Every page's links, its clicks from the other pages and its place. `redirects` sends an old path to where it lands, and
 * `audit` is how many pages the site audit opened and whether that was the whole website, without which "no links found"
 * can't be said.
 */
export function reachOfPages(pages: readonly LinkPageIn[], redirects: ReadonlyMap<string, string>, audit: { opened: number; whole: boolean }): PageReach[] {
  const at = new Map<string, number>();
  pages.forEach((page, index) => {
    const key = pathKey(page.page);
    if (!at.has(key)) at.set(key, index);
  });
  const landsOn = (path: string): number | undefined => {
    let key = pathKey(path);
    for (let step = 0; step < REDIRECTS_FOLLOWED && !at.has(key); step += 1) {
      const next = redirects.get(key);
      if (next === undefined) return undefined;
      key = pathKey(next);
    }
    return at.get(key);
  };

  // Each page's links in, one a page, with the first words used.
  const from: Map<number, string>[] = pages.map(() => new Map());
  pages.forEach((page, index) => {
    if (!page.read) return;
    for (const link of page.links) {
      const to = landsOn(link.to);
      if (to === undefined || to === index) continue;
      const words = link.words.trim().slice(0, LINK_WORDS_KEPT);
      const held = from[to].get(index);
      if (held === undefined || (held === "" && words !== "")) from[to].set(index, words);
    }
  });
  const sources = from.map((each) => [...each.keys()]);
  const readCount = pages.filter((page) => page.read).length;
  const everyPageRead = readCount === pages.length;

  // The fewest clicks from every other page to this one, working back along the links.
  const seen = new Int32Array(pages.length).fill(-1);
  const reached = pages.map((page, index) => {
    const clicks: [number, number, number, number] = [0, 0, 0, 0];
    let score = 0;
    let edge = [index];
    seen[index] = index;
    for (let distance = 1; edge.length > 0; distance += 1) {
      const next: number[] = [];
      for (const each of edge) for (const source of sources[each]) {
        if (seen[source] === index) continue;
        seen[source] = index;
        next.push(source);
      }
      score += next.length / distance;
      clicks[Math.min(distance, CLICKS_SHOWN + 1) - 1] += next.length;
      edge = next;
    }
    const others = readCount - (page.read ? 1 : 0);
    return { score, clicks, menuOnly: others - clicks.reduce((sum, count) => sum + count, 0) };
  });

  const places = reached.map((each) => each.score).sort((left, right) => right - left);
  const placeOf = (score: number) => {
    let low = 0;
    let high = places.length;
    while (low < high) {
      const half = (low + high) >> 1;
      if (places[half] > score + SAME_SCORE) low = half + 1;
      else high = half;
    }
    return low + 1;
  };

  // A page the audit didn't reach is one click past the nearest page that links to it.
  const depth = pages.map((page) => page.depth);
  for (let moved = true; moved;) {
    moved = false;
    pages.forEach((page, index) => {
      if (page.depth !== null) return;
      for (const source of sources[index]) {
        const near = depth[source];
        if (near !== null && (depth[index] === null || near + 1 < (depth[index] as number))) {
          depth[index] = near + 1;
          moved = true;
        }
      }
    });
  }
  const home = at.get("/");

  return pages.map((page, index) => {
    const own = depth[index];
    const nearer = own === null || own === 0 ? [] : sources[index].filter((source) => depth[source] === own - 1).sort((left, right) => reached[right].score - reached[left].score || pages[left].page.localeCompare(pages[right].page));
    const via = own === 1 && home !== undefined && home !== index ? pages[home].page : nearer.length > 0 ? pages[nearer[0]].page : null;
    const links = sources[index].length;
    const noLinks = links > 0 ? null : reasonFor(page.inbound, audit, everyPageRead);
    return {
      page: page.page,
      depth: own,
      read: page.read,
      links,
      rank: placeOf(reached[index].score),
      score: Math.round(reached[index].score * 1000) / 1000,
      clicks: reached[index].clicks,
      menuOnly: reached[index].menuOnly,
      noLinks,
      via,
      from: [...from[index]].map(([source, words]) => ({ page: pages[source].page, words })).sort((left, right) => left.page.localeCompare(right.page)),
    };
  });
}

function reasonFor(inbound: number | null, audit: { opened: number; whole: boolean }, everyPageRead: boolean): NoLinkReason {
  if (inbound === 0 && audit.whole) return "NONE";
  if (inbound === null || inbound === 0 || !everyPageRead) return "UNKNOWN";
  return inbound >= audit.opened * MENU_SHARE ? "MENU" : "OTHER";
}

/** Every way one page's address is written, so a page already read for another part of Insights isn't read again. */
export function addressesOf(host: string, path: string, audited: string | null): string[] {
  const bare = host.replace(/^www\./, "").toLowerCase();
  return [...new Set([...(audited ? [audited] : []), `https://${bare}${path}`, `https://www.${bare}${path}`])];
}
