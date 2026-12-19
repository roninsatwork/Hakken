import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { CHART_SERIES_MORE, CHART_SERIES_PALETTE, CHART_SERIES_BLUE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import type { DepthList } from "./centralityHrefs";

/**
 * The figures behind Insights → Harmonic Centrality (internal-links-build-plan-2026-12-19.md, phases 4 and 5), worked out
 * from the two reads its screens share: every page's place and links, and its classification and Google clicks.
 */
export type CentralityRead = FunctionReturnType<typeof api.insightsCentrality.centralityPages>;
export type CentralityFigures = FunctionReturnType<typeof api.insightsCentrality.centralityFigures>;
export type NoLinks = NonNullable<CentralityRead["pages"][number]["noLinks"]>;
export type CentralityPage = CentralityRead["pages"][number] & { /** Its classification's id, or its page type. */ kind: string; /** Null when Search Console holds none for it. */ clicks: number | null };

/** The kinds a page with none of the website's classifications has, on either setup. */
const UNSORTED = new Set(["none", "UNJUDGED"]);
export const isUnsorted = (kind: string) => UNSORTED.has(kind);

/** Every page with its classification and clicks beside its place. */
export function joinedPages(read: CentralityRead, figures: CentralityFigures): CentralityPage[] {
  const held = new Map((figures?.pages ?? []).map((page) => [page.key, page]));
  return read.pages.map((page) => ({ ...page, kind: held.get(page.key)?.kind ?? "none", clicks: held.get(page.key)?.clicks ?? null }));
}

/** The Click depth menu's choices, and the one a page falls under. */
export const DEPTHS = ["0", "1", "2", "3", "4", "unknown"] as const;
export type Depth = (typeof DEPTHS)[number];
export const depthOf = (page: { depth: number | null }): Depth => (page.depth === null ? "unknown" : (String(Math.min(page.depth, 4)) as Depth));
/** The Internal links menu's choices: pages with some, and each kind of page with none. */
export const LINKED = ["LINKED", "MENU", "OTHER", "NONE", "UNKNOWN"] as const;
export type Linked = (typeof LINKED)[number];
export const linkedOf = (page: { noLinks: NoLinks | null }): Linked => page.noLinks ?? "LINKED";

/** The pages a box on a big website opens. */
export const IN_LIST: Record<DepthList, (page: { depth: number | null }) => boolean> = {
  every: () => true,
  one: (page) => page.depth === 1,
  some: (page) => page.depth === 2 || page.depth === 3,
  many: (page) => page.depth !== null && page.depth >= 4,
};

const COLOURS = [CHART_SERIES_BLUE, ...CHART_SERIES_PALETTE.filter((colour) => colour !== CHART_SERIES_BLUE && colour !== CHART_SERIES_SLATE), ...CHART_SERIES_MORE];
/** Each classification's colour, the biggest first, the same on the map, its groups and its lists. Pages in none are grey. */
export function kindColours(pages: readonly CentralityPage[]): Map<string, string> {
  const counts = new Map<string, number>();
  for (const page of pages) counts.set(page.kind, (counts.get(page.kind) ?? 0) + 1);
  const order = [...counts.keys()].filter((kind) => !isUnsorted(kind)).sort((left, right) => counts.get(right)! - counts.get(left)! || left.localeCompare(right));
  return new Map([...order.map((kind, at) => [kind, COLOURS[at % COLOURS.length]] as const), ...[...counts.keys()].filter(isUnsorted).map((kind) => [kind, CHART_SERIES_SLATE] as const)]);
}

const middleOf = (values: number[]) => (values.length === 0 ? null : values.sort((left, right) => left - right)[Math.floor((values.length - 1) / 2)]);
export type CentralityGroup = { kind: string; pages: number; depth: number | null; links: number; clicks: number | null; /** The groups with a page on the way to one of its own, the most first. */ from: string[]; /** One of its pages is 1 click from home. */ nearHome: boolean };

/** A big website's pages by classification, the most pages first. The home page stands alone in the middle of the map. */
export function groupsOf(pages: readonly CentralityPage[]): CentralityGroup[] {
  const kindOf = new Map(pages.map((page) => [page.page, page.depth === 0 ? null : page.kind]));
  const groups = new Map<string, CentralityPage[]>();
  for (const page of pages) if (page.depth !== 0) groups.set(page.kind, [...(groups.get(page.kind) ?? []), page]);
  return [...groups].map(([kind, own]) => {
    const ways = new Map<string, number>();
    for (const page of own) {
      const from = page.via ? kindOf.get(page.via) : null;
      if (from && from !== kind) ways.set(from, (ways.get(from) ?? 0) + 1);
    }
    return {
      kind,
      pages: own.length,
      depth: middleOf(own.flatMap((page) => (page.depth === null ? [] : [page.depth]))),
      links: own.reduce((sum, page) => sum + page.links, 0),
      clicks: own.some((page) => page.clicks !== null) ? own.reduce((sum, page) => sum + (page.clicks ?? 0), 0) : null,
      from: [...ways].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).map(([name]) => name),
      nearHome: own.some((page) => page.depth === 1),
    };
  }).sort((left, right) => right.pages - left.pages || left.kind.localeCompare(right.kind));
}

/** The pages a map draws: the home page, the one it opens on, then the easiest to get to, `most` in all. */
export function drawnPages(pages: readonly CentralityPage[], home: CentralityPage | undefined, most: number, opening: string | null = null): CentralityPage[] {
  const rest = pages.filter((page) => page.page !== home?.page).sort((left, right) => Number(right.page === opening) - Number(left.page === opening) || left.rank - right.rank || left.page.localeCompare(right.page));
  return [...(home ? [home] : []), ...rest].slice(0, most);
}

/** Each drawn page's line: the place of the page before it on its way from home, past any the map leaves off. */
export function waysFromHome(drawn: readonly CentralityPage[], every: readonly CentralityPage[]): number[] {
  const at = new Map(drawn.map((page, index) => [page.page, index]));
  const via = new Map(every.map((page) => [page.page, page.via]));
  return drawn.map((page) => {
    let from = page.via;
    // Each step is one click nearer home, so it ends.
    for (let step = 0; from && !at.has(from) && step <= (page.depth ?? 0); step += 1) from = via.get(from) ?? null;
    return from && from !== page.page ? at.get(from) ?? -1 : -1;
  });
}
