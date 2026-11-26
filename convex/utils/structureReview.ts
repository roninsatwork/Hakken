import { v, type Infer } from "convex/values";
import { isHome, pathOfPage, splitPagesOf } from "./cannibalisationRule";
import { variantOf } from "./insightCompeting";

/**
 * The site structure review's facts (docs/plans/active/site-structure-review-plan-2026-11-26.md): every figure the
 * review shows, worked out by rule from what the sections saved, the same way for every website. Anthony, 26 November
 * 2026: "are you building a replica of the document i gave you or a generic tool that we can run on any website". The
 * Site structure reviewer only writes words about these facts; it never works out a number.
 *
 * Plain code, no reads: the run reads the saved lists a part at a time (`structureReviewSteps.ts`) and hands the rows
 * here, so the tests and the run agree.
 */

// ---------------------------------------------------------------------------------------------------------------------
// Limits, each said (AGENTS.md: say every limit)

/** A Classification needs at least 1 in 100 of the clicks for a section of its own; the rest share the last section. */
export const LEAST_SECTION_SHARE = 1;
/** The most Classifications with a section of their own, biggest by clicks first. */
export const MOST_SECTIONS = 12;
/** The most pages a section reviews one by one. */
export const MOST_PAGES_A_SECTION = 15;
/** The most pages the whole review reviews one by one. */
export const MOST_PAGES = 150;
/** A section reviews at least this many pages where it has them. */
export const LEAST_PAGES_A_SECTION = 5;
/** A shared keyword counts towards picking its pages once Google showed it this often. */
export const LEAST_SHARED_SHOWN = 1_000;
/** A category page is picked once Google showed it this often. */
export const LEAST_CATEGORY_SHOWN = 100;
/** The biggest keywords a section lists. */
export const MOST_SECTION_KEYWORDS = 8;
/** The pages a section's map draws, by how often Google showed them. */
export const MOST_MAP_PAGES = 24;
/** The rises and the falls a section's moves chart draws, each. */
export const MOST_MOVES = 4;
/** A page moves onto the moves chart once its clicks in the two spans add up to this. */
export const LEAST_MOVE_CLICKS = 15;
/** A keyword can be a page to add once it has this many searches a month. */
export const LEAST_GAP_SEARCHES = 1_000;
/** The most pages to add the review lists. */
export const MOST_GAPS = 12;
/** A head keyword needs this many others adding a word to it before it reads as a family of choices. */
export const LEAST_FAMILY = 3;
/** The best posts, the pages that sell and the filters listed. */
export const MOST_BEST_POSTS = 10;
export const MOST_SELLING = 8;
export const MOST_FILTER_KINDS = 5;
/** The pairs of posts that cover the same ground listed. */
export const MOST_SAME_GROUND = 6;

// ---------------------------------------------------------------------------------------------------------------------
// What the run hands in

/** A saved Search Console row: a page's or a keyword's figures, with its top keyword or page and searches a month. */
export type ListRow = { key: string; clicks: number; impressions: number; positionSum: number; top?: string; volume?: number; brand?: boolean };
/** A keyword two or more pages were shown for, as the saved competing list holds it. */
export type PairRow = { keyword: string; page: string; clicks: number; impressions: number };
/** A landing page's visits and conversions in Google Analytics, worth in hundredths. */
export type LandingRow = { path: string; visits: number; sales: number; worth: number };
/** Hakken's own page types, as Sites judges them, plus what the review can't tell. */
export type PageType = "HOME" | "CATEGORY" | "PRODUCT" | "ARTICLE" | "SERVICE" | "OTHER";

export type ReviewInput = {
  span: { from: string; to: string };
  recent: { from: string; to: string } | null;
  before: { from: string; to: string } | null;
  analytics: { from: string; to: string } | null;
  /** Sales when the website counts purchases, else its Conversions. */
  saleWord: SaleWord;
  /** Google Analytics' currency, for what sales were worth; null without it. */
  currency: string | null;
  pages: readonly ListRow[];
  recentPages: readonly ListRow[];
  beforePages: readonly ListRow[];
  keywords: readonly ListRow[];
  pairs: readonly PairRow[];
  landing: readonly LandingRow[];
  /** A page's Classification, or null for none. */
  kindOf: (path: string) => { id: string; name: string } | null;
  typeOf: (path: string) => PageType;
  titleOf: (path: string) => string | null;
  /** Page decisions' verdict on a page, where it has one. */
  verdictOf?: (path: string) => string | null;
};

// ---------------------------------------------------------------------------------------------------------------------
// What is saved

export const saleWordValidator = v.union(v.literal("SALES"), v.literal("CONVERSIONS"));
export type SaleWord = Infer<typeof saleWordValidator>;
const spanValidator = v.object({ from: v.string(), to: v.string() });
const position = v.union(v.number(), v.null());

export const PAIR_KINDS = ["PARENT_CHILD", "ACROSS_SECTIONS", "SIDE_BY_SIDE", "CATEGORY_PRODUCT", "TWO_PRODUCTS", "TWO_POSTS", "POST_AND_PAGE", "OTHER"] as const;
export type PairKind = (typeof PAIR_KINDS)[number];
const pairKindValidator = v.union(...PAIR_KINDS.map((kind) => v.literal(kind)));
export const MIRROR_BANDS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11-20", "21-30", "31+"] as const;

export const pageFactsValidator = v.object({
  path: v.string(),
  name: v.string(),
  section: v.union(v.string(), v.null()),
  type: v.string(),
  clicks: v.number(),
  impressions: v.number(),
  position,
  /** Clicks in the last 3 months and the 3 months before; null where that span isn't held. */
  recent: v.union(v.number(), v.null()),
  before: v.union(v.number(), v.null()),
  visits: v.number(),
  sales: v.number(),
  worth: v.number(),
  keyword: v.union(v.string(), v.null()),
  searches: v.union(v.number(), v.null()),
  keywordPosition: position,
  /** The keywords it shares, each with its share of the keyword's impressions out of 100 and the other pages. */
  shares: v.array(v.object({ keyword: v.string(), share: v.number(), searches: v.union(v.number(), v.null()), others: v.array(v.string()) })),
  verdict: v.union(v.string(), v.null()),
});
export type PageFacts = Infer<typeof pageFactsValidator>;

const keywordFactsValidator = v.object({ keyword: v.string(), searches: v.union(v.number(), v.null()), position, impressions: v.number(), pages: v.array(v.string()) });
export type KeywordFacts = Infer<typeof keywordFactsValidator>;

export const sectionFactsValidator = v.object({
  id: v.string(),
  name: v.string(),
  /** Its clicks out of every 100, to one place. */
  share: v.number(),
  clicks: v.number(),
  position,
  pagesShown: v.number(),
  shared: v.number(),
  reviewed: v.array(v.string()),
  keywords: v.array(keywordFactsValidator),
  mirror: v.array(v.object({ band: v.string(), keywords: v.number(), clicks: v.number() })),
  map: v.array(v.string()),
  moves: v.array(v.string()),
});
export type SectionFacts = Infer<typeof sectionFactsValidator>;

export const structureFactsValidator = v.object({
  span: spanValidator,
  recent: v.union(spanValidator, v.null()),
  before: v.union(spanValidator, v.null()),
  analytics: v.union(spanValidator, v.null()),
  saleWord: saleWordValidator,
  currency: v.union(v.string(), v.null()),
  totals: v.object({ clicks: v.number(), impressions: v.number(), pagesShown: v.number(), shared: v.number(), visits: v.number(), sales: v.number(), worth: v.number() }),
  types: v.array(v.object({ type: v.string(), pages: v.number(), clicks: v.number(), position })),
  classes: v.array(v.object({ id: v.string(), name: v.string(), pages: v.number(), clicks: v.number(), position })),
  topKeywords: v.array(keywordFactsValidator),
  /** Whether the biggest keywords are the category pages' or, for a website Hakken can tell none of, every page's. */
  topFor: v.union(v.literal("CATEGORY"), v.literal("ALL")),
  /** The section the home page would sit in: every section leaves it out, and this one says so. */
  homeSection: v.string(),
  pairs: v.array(v.object({ kind: pairKindValidator, share: v.number(), keywords: v.number(), keyword: v.string() })),
  sections: v.array(sectionFactsValidator),
  gaps: v.array(v.object({ keyword: v.string(), head: v.string(), searches: v.number(), position, pages: v.array(v.string()) })),
  blog: v.union(v.null(), v.object({
    share: v.number(), position, posts: v.number(), clicks: v.number(), best: v.array(v.string()),
    sameGround: v.array(v.object({ paths: v.array(v.string()), keywords: v.number(), impressions: v.number(), keyword: v.string() })),
    noSale: v.number(), visits: v.number(), sales: v.number(),
  })),
  filters: v.object({ pages: v.number(), clicks: v.number(), impressions: v.number(), kinds: v.array(v.object({ name: v.string(), pages: v.number() })) }),
  sells: v.object({ usual: v.union(v.number(), v.null()), pages: v.array(v.string()) }),
  pages: v.array(pageFactsValidator),
});
export type StructureFacts = Infer<typeof structureFactsValidator>;

// ---------------------------------------------------------------------------------------------------------------------
// Pages

/** A link's path, query kept, without its section; the same page with or without its last slash is one page. */
export function pageKey(address: string): string {
  const path = pathOfPage(address);
  const [bare, query] = path.split("?");
  const trimmed = bare.length > 1 ? bare.replace(/\/+$/, "") : bare;
  return query === undefined ? trimmed : `${trimmed}?${query}`;
}

/** A link that ends in a filter or a product option: a query after its path. */
export const isFiltered = (path: string) => path.includes("?");

/** A page someone lands on to buy or read, not the basket, the checkout, the website's own search or an account page. */
const NOT_CONTENT = /(^|\/)(cart|basket|checkout|catalogsearch|search|account|customer|login|wishlist|order|orders)(\/|$|\.)/i;
export const isContentPage = (path: string) => !isFiltered(path) && !NOT_CONTENT.test(path) && !isHome(path);

/** A page's own name: its title without the website's name after it, else made from its link. */
export function pageName(path: string, title: string | null): string {
  const own = (title ?? "").split(/\s+[|–—-]\s+/)[0]?.trim();
  if (own) return own;
  const last = path.split("?")[0].split("/").filter(Boolean).pop() ?? "";
  const words = last.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Home page";
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const positionOf = (row: { impressions: number; positionSum: number }) => (row.impressions > 0 ? round1(row.positionSum / row.impressions) : null);
/** Out of every 100, to one place. */
export const outOf100 = (part: number, whole: number) => (whole > 0 ? round1((100 * part) / whole) : 0);

type Summed = { clicks: number; impressions: number; positionSum: number; top: string | undefined; topShown: number };

function addUpPages(rows: readonly ListRow[]): Map<string, Summed> {
  const out = new Map<string, Summed>();
  for (const row of rows) {
    const key = pageKey(row.key);
    const held = out.get(key) ?? { clicks: 0, impressions: 0, positionSum: 0, top: undefined, topShown: -1 };
    held.clicks += row.clicks;
    held.impressions += row.impressions;
    held.positionSum += row.positionSum;
    if (row.impressions > held.topShown && row.top) { held.top = row.top; held.topShown = row.impressions; }
    out.set(key, held);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// The whole review

/** Every fact the review shows, from the rows the run read. */
export function structureFacts(input: ReviewInput): StructureFacts {
  const all = addUpPages(input.pages);
  const recent = input.recent ? addUpPages(input.recentPages) : null;
  const before = input.before ? addUpPages(input.beforePages) : null;
  const landing = new Map<string, { visits: number; sales: number; worth: number }>();
  for (const row of input.landing) {
    const key = pageKey(row.path);
    const held = landing.get(key) ?? { visits: 0, sales: 0, worth: 0 };
    held.visits += row.visits; held.sales += row.sales; held.worth += row.worth;
    landing.set(key, held);
  }

  const own = [...all].filter(([path]) => !isFiltered(path));
  const filtered = [...all].filter(([path]) => isFiltered(path));
  const kindOf = cached(input.kindOf);
  const typeOf = cached(input.typeOf);

  // Keywords: figures, top page and searches a month; the website's own name left out, as cannibalisation does.
  const keywords = new Map<string, ListRow>();
  const brandKeywords = new Set<string>();
  for (const row of input.keywords) {
    if (row.brand) brandKeywords.add(row.key);
    else keywords.set(row.key, row);
  }
  const searchesOf = (keyword: string) => {
    const volume = keywords.get(keyword)?.volume;
    return volume !== undefined && volume >= 0 ? volume : null;
  };

  // Keywords two or more pages share, by the rule Search Console uses.
  const byKeyword = new Map<string, PairRow[]>();
  for (const pair of input.pairs) {
    if (brandKeywords.has(pair.keyword)) continue;
    const list = byKeyword.get(pair.keyword) ?? [];
    list.push({ ...pair, page: pageKey(pair.page) });
    byKeyword.set(pair.keyword, list);
  }
  type Shared = { keyword: string; pages: PairRow[]; shown: number };
  const shared: Shared[] = [];
  for (const [keyword, pages] of byKeyword) {
    const split = splitPagesOf(pages);
    if (split.pages.length >= 2) shared.push({ keyword, pages: split.pages, shown: split.shown });
  }
  shared.sort((left, right) => right.shown - left.shown || (left.keyword < right.keyword ? -1 : 1));
  const sharesOf = new Map<string, Array<{ keyword: string; share: number; shown: number; rank: number; others: string[] }>>();
  for (const entry of shared) {
    entry.pages.forEach((page, rank) => {
      const list = sharesOf.get(page.page) ?? [];
      list.push({ keyword: entry.keyword, share: outOf100(page.impressions, entry.shown), shown: entry.shown, rank, others: entry.pages.filter((other) => other.page !== page.page).map((other) => other.page) });
      sharesOf.set(page.page, list);
    });
  }

  const totals = {
    clicks: sum(own.map(([, row]) => row.clicks)) + sum(filtered.map(([, row]) => row.clicks)),
    impressions: sum(own.map(([, row]) => row.impressions)) + sum(filtered.map(([, row]) => row.impressions)),
    pagesShown: own.filter(([, row]) => row.impressions > 0).length,
    shared: shared.length,
    visits: sum([...landing.values()].map((row) => row.visits)),
    sales: sum([...landing.values()].map((row) => row.sales)),
    worth: sum([...landing.values()].map((row) => row.worth)),
  };

  // By page type, then by Classification.
  const types = groupBy(own, ([path]) => typeOf(path)).map(([type, rows]) => ({ type, ...figuresOf(rows.map(([, row]) => row)) }))
    .sort((left, right) => right.clicks - left.clicks);
  const classGroups = groupBy(own.filter(([path]) => kindOf(path) !== null), ([path]) => kindOf(path)!.id);
  const classes = classGroups.map(([id, rows]) => ({ id, name: kindOf(rows[0][0])!.name, ...figuresOf(rows.map(([, row]) => row)) }))
    .sort((left, right) => right.clicks - left.clicks || left.name.localeCompare(right.name));

  // Sections: the biggest Classifications, then the rest together. A website without any is one section by type.
  const sectionOf = sectionsFor(classes, totals.clicks);
  const sectionIdOf = (path: string) => {
    const kind = kindOf(path);
    return kind ? sectionOf.get(kind.id) ?? OTHER_SECTION : OTHER_SECTION;
  };

  const pairs = pairKinds(shared.map((entry) => ({ keyword: entry.keyword, shown: entry.shown, first: entry.pages[0].page, second: entry.pages[1].page })), typeOf, sectionIdOf);

  // Each section: its keywords, where they sit on Google, its pages to review, its map and its moves.
  const picked = new Set<string>();
  const sections: SectionFacts[] = [];
  const sectionIds = [...new Set([...sectionOf.values()]), ...(own.some(([path]) => sectionIdOf(path) === OTHER_SECTION) ? [OTHER_SECTION] : [])];
  for (const id of sectionIds) {
    const rows = own.filter(([path]) => sectionIdOf(path) === id && !isHome(path));
    if (rows.length === 0) continue;
    const paths = new Set(rows.map(([path]) => path));
    const name = id === OTHER_SECTION ? null : classes.find((entry) => entry.id === id)?.name ?? null;
    const sectionKeywords = [...keywords.values()].filter((row) => row.top !== undefined && paths.has(pageKey(row.top)));
    const figures = figuresOf(rows.map(([, row]) => row));
    const sharedHere = shared.filter((entry) => entry.pages.filter((page) => paths.has(page.page)).length >= 2);
    const left = MOST_PAGES - picked.size;
    const reviewed = pickPages(rows, sharesOf, typeOf, Math.min(MOST_PAGES_A_SECTION, Math.max(0, left)));
    for (const path of reviewed) picked.add(path);
    const map = rows.filter(([, row]) => row.impressions > 0).sort(([, left2], [, right]) => right.impressions - left2.impressions).slice(0, MOST_MAP_PAGES).map(([path]) => path);
    sections.push({
      id, name: name ?? "", share: outOf100(figures.clicks, totals.clicks), clicks: figures.clicks, position: figures.position, pagesShown: figures.pages,
      shared: sharedHere.length,
      reviewed,
      keywords: biggestKeywords(sectionKeywords, shared, searchesOf, MOST_SECTION_KEYWORDS),
      mirror: mirrorOf(sectionKeywords),
      map,
      moves: recent && before ? movesOf(rows.map(([path]) => path), recent, before) : [],
    });
  }

  // The biggest keywords for category pages; a website with none Hakken can tell gets its biggest keywords of all.
  const forCategories = [...keywords.values()].filter((row) => row.top !== undefined && typeOf(pageKey(row.top)) === "CATEGORY");
  const topKeywords = biggestKeywords(forCategories.length > 0 ? forCategories : [...keywords.values()], shared, searchesOf, MOST_SECTION_KEYWORDS);
  const gaps = gapsOf([...keywords.values()], byKeyword, searchesOf);
  const blog = blogOf(own, typeOf, totals.clicks, shared, landing);
  const filters = filtersOf(filtered);
  const usual = totals.sales > 0 ? Math.round(totals.visits / totals.sales) : null;
  const selling = [...landing].filter(([path, row]) => row.sales > 0 && isContentPage(path) && typeOf(path) !== "HOME").sort(([, left], [, right]) => right.worth - left.worth || right.sales - left.sales).slice(0, MOST_SELLING).map(([path]) => path);

  // Every page the review names, each with its figures once.
  const named = new Set<string>([
    ...sections.flatMap((section) => [...section.reviewed, ...section.map, ...section.moves, ...section.keywords.flatMap((entry) => entry.pages)]),
    ...topKeywords.flatMap((entry) => entry.pages), ...gaps.flatMap((entry) => entry.pages),
    ...(blog ? [...blog.best, ...blog.sameGround.flatMap((entry) => entry.paths)] : []), ...selling,
  ]);
  const pages: PageFacts[] = [...named].sort().map((path) => {
    const row = all.get(path);
    const money = landing.get(path) ?? { visits: 0, sales: 0, worth: 0 };
    const keyword = row?.top ?? null;
    const shares = (sharesOf.get(path) ?? []).slice().sort((left, right) => right.shown - left.shown).slice(0, 3)
      .map((entry) => ({ keyword: entry.keyword, share: entry.share, searches: searchesOf(entry.keyword), others: entry.others }));
    return {
      path, name: pageName(path, input.titleOf(path)), section: sectionIdOf(path), type: typeOf(path),
      clicks: row?.clicks ?? 0, impressions: row?.impressions ?? 0, position: row ? positionOf(row) : null,
      recent: recent ? recent.get(path)?.clicks ?? 0 : null, before: before ? before.get(path)?.clicks ?? 0 : null,
      visits: money.visits, sales: money.sales, worth: money.worth,
      keyword, searches: keyword ? searchesOf(keyword) : null,
      keywordPosition: keyword && keywords.get(keyword) ? positionOf(keywords.get(keyword)!) : null,
      shares, verdict: input.verdictOf?.(path) ?? null,
    };
  });

  return {
    span: input.span, recent: input.recent, before: input.before, analytics: input.analytics, saleWord: input.saleWord, currency: input.currency,
    totals, types, classes, topKeywords, topFor: forCategories.length > 0 ? "CATEGORY" : "ALL", homeSection: sectionIdOf("/"), pairs, sections, gaps, blog, filters, sells: { usual, pages: selling }, pages,
  };
}

/** The last section's id: the smaller Classifications, and pages with none. */
export const OTHER_SECTION = "OTHER";

function cached<T>(read: (path: string) => T): (path: string) => T {
  const seen = new Map<string, T>();
  return (path) => {
    if (!seen.has(path)) seen.set(path, read(path));
    return seen.get(path)!;
  };
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Array<[string, T[]]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const list = out.get(key) ?? [];
    list.push(item);
    out.set(key, list);
  }
  return [...out];
}

function figuresOf(rows: readonly Summed[]) {
  const clicks = sum(rows.map((row) => row.clicks));
  const impressions = sum(rows.map((row) => row.impressions));
  const positionSum = sum(rows.map((row) => row.positionSum));
  return { pages: rows.filter((row) => row.impressions > 0).length, clicks, position: positionOf({ impressions, positionSum }) };
}

/** The Classifications with a section of their own: at least 1 in 100 clicks, the biggest 12. */
export function sectionsFor(classes: ReadonlyArray<{ id: string; clicks: number }>, clicks: number): Map<string, string> {
  const out = new Map<string, string>();
  for (const entry of classes) {
    if (out.size < MOST_SECTIONS && outOf100(entry.clicks, clicks) >= LEAST_SECTION_SHARE) out.set(entry.id, entry.id);
  }
  return out;
}

/**
 * A section's pages to review: those that lead or come second for a shared keyword Google showed 1,000 times or more,
 * and its category pages Google showed 100 times or more, biggest first. Its biggest pages fill a section with fewer
 * than five.
 */
export function pickPages(
  rows: ReadonlyArray<[string, Summed]>,
  sharesOf: ReadonlyMap<string, ReadonlyArray<{ shown: number; rank: number }>>,
  typeOf: (path: string) => PageType,
  most: number,
): string[] {
  if (most <= 0) return [];
  const scored = rows.map(([path, row]) => {
    const lead = (sharesOf.get(path) ?? []).filter((entry) => entry.rank <= 1 && entry.shown >= LEAST_SHARED_SHOWN);
    const wanted = lead.length > 0 || (typeOf(path) === "CATEGORY" && row.impressions >= LEAST_CATEGORY_SHOWN);
    return { path, wanted, score: row.impressions + Math.max(0, ...lead.map((entry) => entry.shown)) };
  }).sort((left, right) => right.score - left.score || (left.path < right.path ? -1 : 1));
  const chosen = scored.filter((entry) => entry.wanted).slice(0, most).map((entry) => entry.path);
  for (const entry of scored) {
    if (chosen.length >= Math.min(LEAST_PAGES_A_SECTION, most)) break;
    if (!chosen.includes(entry.path)) chosen.push(entry.path);
  }
  return chosen;
}

/**
 * A section's or the website's biggest keywords, by how often Google showed them, one of each close variant ("door
 * handles" and "door handle" once), each with the pages that share it. By impressions, not searches a month: a saved
 * volume is shared by a keyword's whole cluster, so "why" carried 74,000 searches on More Handles (26 November 2026).
 */
export function biggestKeywords(
  rows: readonly ListRow[],
  shared: ReadonlyArray<{ keyword: string; pages: readonly PairRow[] }>,
  searchesOf: (keyword: string) => number | null,
  most: number,
): KeywordFacts[] {
  const splitBy = new Map(shared.map((entry) => [entry.keyword, entry.pages.map((page) => page.page)]));
  const seen = new Set<string>();
  return [...rows]
    .sort((left, right) => right.impressions - left.impressions || right.clicks - left.clicks || (left.key < right.key ? -1 : 1))
    .filter((row) => {
      const variant = variantOf(row.key);
      if (seen.has(variant)) return false;
      seen.add(variant);
      return true;
    })
    .slice(0, most)
    .map((row) => ({
      keyword: row.key, searches: searchesOf(row.key), position: positionOf(row), impressions: row.impressions,
      pages: splitBy.get(row.key) ?? (row.top ? [pageKey(row.top)] : []),
    }));
}

/** How many of a section's keywords sit at each position on Google, and their clicks. */
export function mirrorOf(rows: readonly ListRow[]): SectionFacts["mirror"] {
  const bands = new Map<string, { keywords: number; clicks: number }>(MIRROR_BANDS.map((band) => [band, { keywords: 0, clicks: 0 }]));
  for (const row of rows) {
    const at = positionOf(row);
    if (at === null) continue;
    const place = Math.max(1, Math.round(at));
    const band = place <= 10 ? String(place) : place <= 20 ? "11-20" : place <= 30 ? "21-30" : "31+";
    const held = bands.get(band)!;
    held.keywords += 1;
    held.clicks += row.clicks;
  }
  return MIRROR_BANDS.map((band) => ({ band, ...bands.get(band)! }));
}

/** A section's pages whose clicks moved most from the 3 months before to the last 3 months: the biggest rises, then falls. */
export function movesOf(paths: readonly string[], recent: ReadonlyMap<string, Summed>, before: ReadonlyMap<string, Summed>): string[] {
  const moved = paths.map((path) => ({ path, now: recent.get(path)?.clicks ?? 0, was: before.get(path)?.clicks ?? 0 }))
    .filter((entry) => entry.now + entry.was >= LEAST_MOVE_CLICKS && entry.now !== entry.was);
  const order = (left: { path: string }, right: { path: string }) => (left.path < right.path ? -1 : 1);
  const rises = moved.filter((entry) => entry.now > entry.was).sort((left, right) => right.now - right.was - (left.now - left.was) || order(left, right)).slice(0, MOST_MOVES);
  const falls = moved.filter((entry) => entry.now < entry.was).sort((left, right) => left.now - left.was - (right.now - right.was) || order(left, right)).slice(0, MOST_MOVES);
  return [...rises, ...falls].map((entry) => entry.path);
}

/** Folder depth and parent, for telling a category from its own sub-category. */
const folderOf = (path: string) => path.split("?")[0].replace(/\.(html?|php|aspx?)$/i, "").split("/").filter(Boolean);
function isUnder(child: string, parent: string): boolean {
  const kid = folderOf(child), mum = folderOf(parent);
  return mum.length > 0 && kid.length > mum.length && mum.every((part, at) => kid[at] === part);
}
function sameParent(left: string, right: string): boolean {
  const one = folderOf(left), two = folderOf(right);
  return one.length > 1 && one.length === two.length && one.slice(0, -1).join("/") === two.slice(0, -1).join("/");
}

/** What kind of pair shares each keyword, as a share out of 100 of all shared keywords' impressions. */
export function pairKinds(
  entries: ReadonlyArray<{ keyword: string; shown: number; first: string; second: string }>,
  typeOf: (path: string) => PageType,
  sectionOf: (path: string) => string,
): StructureFacts["pairs"] {
  const total = sum(entries.map((entry) => entry.shown));
  const kinds = new Map<PairKind, { shown: number; keywords: number; keyword: string; biggest: number }>();
  for (const entry of entries) {
    const kind = pairKindOf(entry.first, entry.second, typeOf, sectionOf);
    const held = kinds.get(kind) ?? { shown: 0, keywords: 0, keyword: entry.keyword, biggest: -1 };
    held.shown += entry.shown;
    held.keywords += 1;
    if (entry.shown > held.biggest) { held.biggest = entry.shown; held.keyword = entry.keyword; }
    kinds.set(kind, held);
  }
  return [...kinds].map(([kind, held]) => ({ kind, share: outOf100(held.shown, total), keywords: held.keywords, keyword: held.keyword }))
    .sort((left, right) => right.share - left.share || PAIR_KINDS.indexOf(left.kind) - PAIR_KINDS.indexOf(right.kind));
}

export function pairKindOf(first: string, second: string, typeOf: (path: string) => PageType, sectionOf: (path: string) => string): PairKind {
  const one = typeOf(first), two = typeOf(second);
  const posts = [one, two].filter((type) => type === "ARTICLE").length;
  if (posts === 2) return "TWO_POSTS";
  if (posts === 1) return "POST_AND_PAGE";
  if (one === "PRODUCT" && two === "PRODUCT") return "TWO_PRODUCTS";
  if ((one === "PRODUCT") !== (two === "PRODUCT")) return "CATEGORY_PRODUCT";
  if (isUnder(first, second) || isUnder(second, first)) return "PARENT_CHILD";
  if (sameParent(first, second)) return "SIDE_BY_SIDE";
  if (sectionOf(first) !== sectionOf(second)) return "ACROSS_SECTIONS";
  return "OTHER";
}

/** Words that join or fill a keyword rather than name a choice. */
const JOINING = new Set(["a", "an", "and", "&", "the", "for", "of", "on", "to", "in", "with", "by", "or", "my", "your", "near", "me", "uk"]);

/**
 * Pages you could add: a keyword that adds a word or two to one of your keywords of two words or more ("black" to
 * "door handles") that Google shows the website for 1,000 times or more, with 1,000 or more searches a month but fewer
 * than the keyword it adds to, when at least three others add a different word to the same keyword. It's listed when
 * no page is made for it (the page Google shows most doesn't carry the added words in its link), when Google splits it
 * between pages, or when the page made for it sits past position 10. A word that joins ("and", "for") or repeats one
 * of the keyword's own is no choice, and close variants count once.
 */
export function gapsOf(rows: readonly ListRow[], byKeyword: ReadonlyMap<string, readonly PairRow[]>, searchesOf: (keyword: string) => number | null): StructureFacts["gaps"] {
  // A keyword to add a choice to: two words or more, none of them joining, and one Google shows the website for often.
  const heads = new Set(rows.filter((row) => row.impressions >= LEAST_SHARED_SHOWN && row.key.split(/\s+/).length >= 2 && !row.key.split(/\s+/).some((word) => JOINING.has(word.toLowerCase()))).map((row) => row.key.toLowerCase()));
  const families = new Map<string, Array<{ row: ListRow; added: string[] }>>();
  for (const row of rows) {
    const words = row.key.toLowerCase().split(/\s+/).filter(Boolean);
    for (let cut = 1; cut < words.length - 1; cut += 1) {
      const head = words.slice(cut).join(" ");
      if (!heads.has(head)) continue;
      const added = words.slice(0, cut);
      const headWords = new Set(head.split(" ").map((word) => word.slice(0, 3)));
      if (added.some((word) => JOINING.has(word) || headWords.has(word.slice(0, 3)))) break;
      const list = families.get(head) ?? [];
      list.push({ row, added });
      families.set(head, list);
      break;
    }
  }
  const gaps: StructureFacts["gaps"] = [];
  const seen = new Set<string>();
  for (const [head, family] of families) {
    if (new Set(family.map((entry) => entry.added.join(" "))).size < LEAST_FAMILY) continue;
    const headSearches = searchesOf(head);
    for (const { row, added } of family) {
      const searches = searchesOf(row.key);
      if (searches === null || searches < LEAST_GAP_SEARCHES) continue;
      if (headSearches !== null && searches >= headSearches) continue;
      const variant = variantOf(row.key);
      if (seen.has(variant)) continue;
      const top = row.top ? pageKey(row.top) : null;
      const split = splitPagesOf(byKeyword.get(row.key) ?? []).pages.map((page) => pageKey(page.page));
      const made = top !== null && added.every((word) => top.toLowerCase().includes(word.toLowerCase()));
      const at = positionOf(row);
      if (made && split.length < 2 && at !== null && at <= 10) continue;
      seen.add(variant);
      gaps.push({ keyword: row.key, head, searches, position: positionOf(row), pages: split.length >= 2 ? split : top ? [top] : [] });
    }
  }
  return gaps.sort((left, right) => right.searches - left.searches || (left.keyword < right.keyword ? -1 : 1)).slice(0, MOST_GAPS);
}

function blogOf(
  own: ReadonlyArray<[string, Summed]>,
  typeOf: (path: string) => PageType,
  clicks: number,
  shared: ReadonlyArray<{ keyword: string; pages: readonly PairRow[]; shown: number }>,
  landing: ReadonlyMap<string, { visits: number; sales: number; worth: number }>,
): StructureFacts["blog"] {
  const posts = own.filter(([path]) => typeOf(path) === "ARTICLE");
  if (posts.length === 0) return null;
  const figures = figuresOf(posts.map(([, row]) => row));
  const isPost = (path: string) => typeOf(path) === "ARTICLE";
  const grounds = new Map<string, { paths: string[]; keywords: number; impressions: number; keyword: string; biggest: number }>();
  for (const entry of shared) {
    const both = entry.pages.slice(0, 2).map((page) => page.page);
    if (both.length < 2 || !both.every(isPost)) continue;
    const key = [...both].sort().join(" ");
    const held = grounds.get(key) ?? { paths: [...both].sort(), keywords: 0, impressions: 0, keyword: entry.keyword, biggest: -1 };
    held.keywords += 1;
    held.impressions += entry.shown;
    if (entry.shown > held.biggest) { held.biggest = entry.shown; held.keyword = entry.keyword; }
    grounds.set(key, held);
  }
  const postPaths = new Set(posts.map(([path]) => path));
  const money = [...landing].filter(([path]) => postPaths.has(path));
  return {
    share: outOf100(figures.clicks, clicks), position: figures.position, posts: figures.pages, clicks: figures.clicks,
    best: [...posts].sort(([, left], [, right]) => right.clicks - left.clicks).slice(0, MOST_BEST_POSTS).map(([path]) => path),
    sameGround: [...grounds.values()].sort((left, right) => right.impressions - left.impressions).slice(0, MOST_SAME_GROUND)
      .map(({ paths, keywords, impressions, keyword }) => ({ paths, keywords, impressions, keyword })),
    noSale: money.filter(([, row]) => row.visits > 0 && row.sales === 0).length,
    visits: sum(money.map(([, row]) => row.visits)),
    sales: sum(money.map(([, row]) => row.sales)),
  };
}

/** Filtered and option pages: how many Google showed, their clicks, and what's on the end of their links most. */
function filtersOf(filtered: ReadonlyArray<[string, Summed]>): StructureFacts["filters"] {
  const kinds = new Map<string, number>();
  for (const [path] of filtered) {
    const names = new Set((path.split("?")[1] ?? "").split("&").map((pair) => decodeName(pair.split("=")[0])).filter(Boolean));
    for (const name of names) kinds.set(name, (kinds.get(name) ?? 0) + 1);
  }
  const shown = filtered.filter(([, row]) => row.impressions > 0);
  return {
    pages: shown.length,
    clicks: sum(shown.map(([, row]) => row.clicks)),
    impressions: sum(shown.map(([, row]) => row.impressions)),
    kinds: [...kinds].sort((left, right) => right[1] - left[1] || (left[0] < right[0] ? -1 : 1)).slice(0, MOST_FILTER_KINDS).map(([name, pages]) => ({ name, pages })),
  };
}

function decodeName(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}
