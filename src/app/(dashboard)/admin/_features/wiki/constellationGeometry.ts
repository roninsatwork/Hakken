import { MAP_DOT_BUDGET, MIN_DOTS_PER_PAGE, cloudOf, hashToUnit } from "@/src/ui/components/charts/constellationGeometry";
import type { WikiMapLayout } from "./wikiMapLayout";

export { DEFAULT_CAMERA, MAP_DOT_BUDGET, MAP_MOTION, MAX_DISTANCE, MIN_DISTANCE, clampDistance, projectPoint, wheelZoomFactor, type Camera } from "@/src/ui/components/charts/constellationGeometry";

/**
 * The wiki map as a constellation (Anthony, 2026-11-12, in the upstream
 * framework: "give it more of a particle feel … we can rotate it around, zoom
 * through it"; brought over on 2026-11-21, wiki-sonae-catch-up-plan-2026-11-21.md, S3). This file places every page in 3D. Turning a point of
 * that space onto the screen is every map's (`charts/constellationGeometry.ts`), and `WikiConstellation.tsx` draws it.
 *
 * The flat map's own layout (`wikiMapLayout.ts`) still decides where pages
 * sit across and down, so pages that link sit near each other. Depth comes
 * from the page's kind, so each kind is a loose layer you can turn round and
 * see apart. Everything is seeded from page ids, so the same wiki draws the
 * same constellation every visit.
 */

export const KIND_ORDER = ["CUSTOMER", "CLIENT", "PRODUCT", "POLICY", "ISSUE", "GOAL", "SOURCE"] as const;

export type ConstellationNode = {
  pageId: string;
  kind: string;
  title: string;
  degree: number;
  usage: number;
  /** Where the page's cloud sits. */
  p: [number, number, number];
  /** Each dot of the cloud: its offset from the centre and its twinkle phase. */
  dots: Array<[number, number, number, number]>;
  /** How big the cloud is drawn, from how linked and how used the page is. */
  size: number;
  /** How far the cloud's dots reach from its centre, before `size`. */
  radius: number;
  /** Its place in the order the wiki learned its pages, from 0. */
  rank: number;
};

export type Constellation = {
  nodes: ConstellationNode[];
  /** Pairs of node indexes, each with a phase for the dust that runs along it. */
  edges: Array<[number, number, number]>;
  /** For each node, the indexes of the nodes it is joined to. */
  neighbours: number[][];
};

/** How far the furthest page sits from the centre, across and down. */
const SPREAD = 340;

export function buildConstellation(
  layout: WikiMapLayout,
  extra: Map<string, { usage: number; learnedAt: number }>,
): Constellation {
  const index = new Map(layout.nodes.map((node, i) => [node.pageId, i]));
  const learnedOrder = [...layout.nodes]
    .map((node, i) => ({ i, at: extra.get(node.pageId)?.learnedAt ?? 0 }))
    .sort((a, b) => a.at - b.at || a.i - b.i);
  const rankOf = new Map(learnedOrder.map((entry, rank) => [entry.i, rank]));

  // The flat layout's middle becomes the centre the map turns round, and the
  // pages spread to the same reach whether the wiki has nine pages or four
  // hundred, so a small wiki fills the frame instead of huddling in it.
  const count = layout.nodes.length || 1;
  const midX = layout.nodes.reduce((sum, node) => sum + node.x, 0) / count;
  const midY = layout.nodes.reduce((sum, node) => sum + node.y, 0) / count;
  const reach = Math.max(1, ...layout.nodes.map((node) => Math.hypot(node.x - midX, node.y - midY)));
  const spread = layout.nodes.length > 1 ? SPREAD / reach : 1;
  const plainDots = layout.nodes.reduce((sum, node) => sum + 44 + Math.min(node.degree, 10) * 6 + Math.min(extra.get(node.pageId)?.usage ?? 0, 30), 0);
  const dotShare = plainDots > MAP_DOT_BUDGET ? MAP_DOT_BUDGET / plainDots : 1;

  const nodes: ConstellationNode[] = layout.nodes.map((node, i) => {
    const kindIndex = Math.max(0, KIND_ORDER.indexOf(node.kind as (typeof KIND_ORDER)[number]));
    const usage = extra.get(node.pageId)?.usage ?? 0;
    const z = (kindIndex - (KIND_ORDER.length - 1) / 2) * 110 + (hashToUnit(node.pageId, 3) - 0.5) * 160;
    // Fewer dots a page as the wiki grows (wiki-sonae-catch-up-plan-2026-11-21.md, S3): the whole map stays near
    // MAP_DOT_BUDGET however many pages it has, where 1,000 pages once moved about 134,000 dots every frame.
    const dotCount = Math.max(MIN_DOTS_PER_PAGE, Math.round((44 + Math.min(node.degree, 10) * 6 + Math.min(usage, 30)) * dotShare));
    // Big enough to see and point at without zooming (Anthony, 2026-11-12).
    const radius = 24 + Math.sqrt(node.degree) * 10;
    const dots = cloudOf(node.pageId, dotCount, radius);
    return {
      pageId: node.pageId,
      kind: node.kind,
      title: node.title,
      degree: node.degree,
      usage,
      p: [(node.x - midX) * spread, (node.y - midY) * spread, z],
      dots,
      size: 1 + Math.min(usage, 30) / 60,
      radius,
      rank: rankOf.get(i) ?? i,
    };
  });

  const edges: Constellation["edges"] = [];
  const neighbours: number[][] = nodes.map(() => []);
  for (const [from, to] of layout.edges) {
    const a = index.get(from.pageId);
    const b = index.get(to.pageId);
    if (a === undefined || b === undefined) continue;
    edges.push([a, b, hashToUnit(`${from.pageId}${to.pageId}`, 7)]);
    neighbours[a].push(b);
    neighbours[b].push(a);
  }
  return { nodes, edges, neighbours };
}

