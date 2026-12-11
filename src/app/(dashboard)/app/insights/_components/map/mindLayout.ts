/**
 * The layout both mind maps share (topical-maps-build-plan-2026-12-10.md, step 1): Topics' `MindMap`, signed off on 6 December
 * 2026, and Topical Maps' `PageMindMap`. Something in the middle, branches on either side of it, each opening its leaves out
 * from it, joined by curves. Each map keeps its own sizes and its own boxes. What's here is where things go.
 */

/** A leaf's row on either map. */
export const ROW = 30;
/** The room between the middle, a branch and its leaves. */
export const GAP = 28;

/** A branch as placed: its top, and the rows it takes, at least its closed box's. */
export type PlacedBranch = { top: number; rows: number };

/**
 * The branches shared between the two sides: each goes on the side with less on it so far, so the map stays even. `rowsOf`
 * is a branch's rows as drawn, and `after` the room below it.
 */
export function placeSides<T>(branches: readonly T[], rowsOf: (branch: T) => number, after: (branch: T) => number): [Array<T & PlacedBranch>, Array<T & PlacedBranch>, number] {
  const sides: [Array<T & PlacedBranch>, Array<T & PlacedBranch>] = [[], []];
  const heights = [0, 0];
  for (const branch of branches) {
    const at = heights[0]! <= heights[1]! ? 0 : 1;
    const rows = rowsOf(branch);
    sides[at].push({ ...branch, top: heights[at]!, rows });
    heights[at]! += rows * ROW + after(branch);
  }
  return [sides[0], sides[1], Math.max(heights[0]!, heights[1]!)];
}

/** The middle of a leaf's row, the leaves centred on their branch. `count` is how many leaves the branch shows. */
export const leafTop = (branch: PlacedBranch, count: number, row: number) => branch.top + row * ROW + ROW / 2 + ((branch.rows - count) * ROW) / 2;

/** A curve from one point to another, leaving and arriving level. */
export const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = (x1 + x2) / 2;
  return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
};

/** A set with a key added, or taken out where it was in it: a branch opened or closed. */
export const toggled = (now: ReadonlySet<string>, key: string) => {
  const next = new Set(now);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
};
