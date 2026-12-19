import { middle } from "../../harmonicCentrality";

/**
 * Harmonic centrality as its screens hand it to their eye (internal-links-build-plan-2026-12-19.md, phase 7; findings in
 * `own/insightsCentrality.ts`): a whole website's pages, or one group of them, on Insights → Harmonic Centrality, and one
 * page's on Site audit → a page and Insights → Pages → a page. Each figure is the one its screen shows.
 */

/** One page's part, from `readPageReach`'s answer, or null while there's nothing to say. */
type ReachRead = {
  shown: { pages: number; read: number; typicalLinks: number | null; typicalDepth: number | null } | null;
  page: { page: string; rank: number; links: number; depth: number | null; clicks: number[]; menuOnly: number; noLinks: string | null } | null;
  near: ReadonlyArray<{ page: string; clicks: number; words: string | null }>;
};
/** The pages linking to a page the eye is handed, as they're listed. */
export const LINKERS_HANDED = 15;

const WHY_NONE: Readonly<Record<string, string>> = {
  MENU: "only the menu or footer links to it", OTHER: "only a page outside the sitemap links to it", NONE: "Site audit found no link to it", UNKNOWN: "some pages couldn't be read, so it can't be said",
};

export function pageCentralityEye(read: ReachRead | null | undefined) {
  const { shown, page } = read ?? { shown: null, page: null };
  if (!read || !shown || !page) return null;
  return {
    page: page.page,
    centralityPlace: page.rank,
    pagesCounted: shown.pages,
    pagesNotRead: shown.pages - shown.read,
    internalLinks: page.links,
    typicalInternalLinks: shown.typicalLinks,
    clicksFromHome: page.depth,
    typicalClicksFromHome: shown.typicalDepth,
    // Only said where the menu does lead to it: with no link anywhere, nothing gets there through the menu either.
    pagesOnlyByMenu: page.noLinks === null || page.noLinks === "MENU" ? page.menuOnly : null,
    whyNoInternalLinks: page.noLinks ? WHY_NONE[page.noLinks] ?? null : null,
    linkedFrom: read.near.filter((each) => each.clicks === 1).slice(0, LINKERS_HANDED).map((each) => ({ name: each.page, linkWords: each.words })),
  };
}

type EyePage = { page: string; rank: number; links: number; depth: number | null; noLinks: string | null; kind: string; clicks: number | null };
/** The easiest pages to get to, looked at for what Google sends them. */
export const EASIEST_LOOKED_AT = 20;
/** Google clicks a page needs in the month before how hard it is to get to is worth saying. */
export const WANTED_CLICKS_LEAST = 5;
/** Rows of each list the eye is handed. */
export const CENTRALITY_ROWS_HANDED = 10;

/** A whole website's, or a group's: its boxes, the pages people want that are hard to get to, and the easiest with no clicks. */
export function siteCentralityEye(pages: readonly EyePage[], words: { website: string; group: string | null; month: string; clicksKept: boolean; nameOf: (kind: string) => string; /** Pages counted whose words couldn't be read. */ notRead: number }) {
  if (pages.length === 0) return null;
  const order = [...pages].sort((left, right) => left.rank - right.rank || left.page.localeCompare(right.page));
  const typical = middle(pages.map((page) => page.links));
  const count = (keep: (page: EyePage) => boolean) => pages.filter(keep).length;
  const row = (page: EyePage) => ({ name: page.page, internalLinks: page.links, centralityPlace: page.rank, clicksFromHome: page.depth, googleClicks: words.clicksKept ? page.clicks : null });
  const harder = new Set(order.slice(Math.ceil(order.length / 2)).map((page) => page.page));
  const wanted = words.clicksKept ? [...pages].sort((left, right) => (right.clicks ?? 0) - (left.clicks ?? 0) || left.rank - right.rank).filter((page) => (page.clicks ?? 0) >= WANTED_CLICKS_LEAST) : [];
  const easiest = order.slice(0, EASIEST_LOOKED_AT);
  const unwanted = words.clicksKept ? easiest.filter((page) => (page.clicks ?? 0) === 0) : [];
  const kinds = new Map<string, EyePage[]>();
  for (const page of pages) kinds.set(page.kind, [...(kinds.get(page.kind) ?? []), page]);
  return {
    website: words.website,
    group: words.group,
    googleClicksMonth: words.clicksKept ? words.month : null,
    pagesCounted: pages.length,
    pagesNotRead: words.notRead,
    typicalInternalLinks: typical,
    oneClick: count((page) => page.depth === 1),
    twoOrThreeClicks: count((page) => page.depth === 2 || page.depth === 3),
    fourOrMoreClicks: count((page) => page.depth !== null && page.depth >= 4),
    // Never a page whose links can't be told yet.
    noInternalLinks: count((page) => page.links === 0 && page.noLinks !== "UNKNOWN"),
    noLinksFound: count((page) => page.noLinks === "NONE"),
    googleClicks: words.clicksKept ? { all: pages.reduce((sum, page) => sum + (page.clicks ?? 0), 0), harderHalf: pages.filter((page) => harder.has(page.page)).reduce((sum, page) => sum + (page.clicks ?? 0), 0) } : null,
    easiestLookedAt: easiest.length,
    easiestWithNoClicks: words.clicksKept ? unwanted.length : null,
    mostLinked: [...pages].sort((left, right) => right.links - left.links || left.rank - right.rank).slice(0, 3).map(row),
    wantedButHardToReach: wanted.filter((page) => harder.has(page.page)).slice(0, CENTRALITY_ROWS_HANDED).map(row),
    wantedMost: wanted.slice(0, CENTRALITY_ROWS_HANDED).map(row),
    easiestNoClicks: unwanted.slice(0, CENTRALITY_ROWS_HANDED).map(row),
    nothingLinksTo: order.filter((page) => page.links === 0 && page.noLinks !== "UNKNOWN").sort((left, right) => (right.clicks ?? 0) - (left.clicks ?? 0)).slice(0, CENTRALITY_ROWS_HANDED).map((page) => ({ ...row(page), why: page.noLinks ? WHY_NONE[page.noLinks] ?? null : null })),
    classifications: words.group ? [] : [...kinds].map(([kind, own]) => ({ name: words.nameOf(kind), pageCount: own.length, typicalInternalLinks: middle(own.map((page) => page.links)) }))
      .sort((left, right) => right.pageCount - left.pageCount).slice(0, CENTRALITY_ROWS_HANDED),
  };
}

type AuditRead = {
  day: string; score: number | null; loadMs: number | null; sizeBytes: number | null; words: number | null; textRate: number | null; pagesAnswered: number; redirectTo: string | null; duplicateMetaTags: string[];
  typical: { score: number | null; loadMs: number | null; sizeBytes: number | null; words: number | null };
  problems: ReadonlyArray<{ check: string; severity: string; pages: number }>;
  brokenLinks: ReadonlyArray<{ to: string }>; insecureLinks: ReadonlyArray<{ to: string }>;
  history: ReadonlyArray<{ day: string; errors: number; warnings: number; notices: number }>;
};
/** Links that are wrong on the page the eye is handed, of each kind. */
export const WRONG_LINKS_HANDED = 10;
const seconds = (ms: number | null) => (ms === null ? null : Math.round(ms / 100) / 10);
const kilobytes = (bytes: number | null) => (bytes === null ? null : Math.round(bytes / 1000));

/**
 * Site audit → a page, as the page shows it: seconds and KB, never the milliseconds and bytes it's saved in, and the one
 * number for internal links. The audit's own count, which has the menu's links in it, is never handed beside that.
 */
export function auditPageEye(page: string, audit: AuditRead, read: ReachRead | null | undefined, label: (check: string) => string) {
  return {
    page,
    auditedOn: audit.day,
    pagesAnswered: audit.pagesAnswered,
    figures: { pageScore: audit.score, loadSeconds: seconds(audit.loadMs), sizeKb: kilobytes(audit.sizeBytes), wordCount: audit.words },
    typicalPage: { pageScore: audit.typical.score, loadSeconds: seconds(audit.typical.loadMs), sizeKb: kilobytes(audit.typical.sizeBytes), wordCount: audit.typical.words },
    problems: audit.problems.map((problem) => ({ name: label(problem.check), severity: problem.severity, pagesWithIt: problem.pages })),
    problemCounts: audit.history.map((visit) => ({ day: visit.day, errors: visit.errors, warnings: visit.warnings, notices: visit.notices, problems: visit.errors + visit.warnings + visit.notices })),
    goesTo: audit.redirectTo,
    tagsTwice: audit.duplicateMetaTags,
    brokenLinks: audit.brokenLinks.slice(0, WRONG_LINKS_HANDED).map((link) => ({ name: link.to })),
    insecureLinks: audit.insecureLinks.slice(0, WRONG_LINKS_HANDED).map((link) => ({ name: link.to })),
    centrality: pageCentralityEye(read),
  };
}

/** Site audit → a page → Pages linking here: how many, the words they use most and how near home they are. */
export function pageLinkersEye(page: string, linkers: ReadonlyArray<{ page: string; words: string; rank: number; depth: number | null }>, read: ReachRead | null | undefined) {
  const shown = read?.shown;
  if (!shown || linkers.length === 0) return null;
  const words = new Map<string, number>();
  for (const link of linkers) { const said = link.words.trim().toLowerCase(); if (said) words.set(said, (words.get(said) ?? 0) + 1); }
  return {
    page,
    linkingPages: linkers.length,
    pagesCounted: shown.pages,
    typicalInternalLinks: shown.typicalLinks,
    oneClickFromHome: linkers.filter((link) => link.depth === 1).length,
    inHarderHalf: linkers.filter((link) => link.rank > shown.pages / 2).length,
    linkWords: [...words].map(([name, pageCount]) => ({ name, pageCount })).sort((left, right) => right.pageCount - left.pageCount || left.name.localeCompare(right.name)).slice(0, CENTRALITY_ROWS_HANDED),
    linkedFrom: linkers.slice(0, LINKERS_HANDED).map((link) => ({ name: link.page, linkWords: link.words, centralityPlace: link.rank, clicksFromHome: link.depth })),
  };
}
