import { hashToUnit, type Point } from "./constellationGeometry";

/**
 * Where each page of a website sits on a map of it in 3D (`ConstellationMap`): the home page in the middle, and a shell
 * round it for each click from home, so the further out a page is, the more clicks it takes to get there
 * (internal-links-build-plan-2026-12-19.md, phase 3). A page sits near the one it's reached from, and pages on a shell keep
 * apart. The same website draws the same way every visit.
 */
export type ClicksNode = {
  id: string;
  /** Clicks from the home page: 0 is the home page itself, null when nothing is known to lead there. */
  depth: number | null;
  /** The place in the list of the page it's reached from, or -1. */
  from: number;
};

/** How far out each shell is: home, 1, 2 and 3 clicks, then 4 or more and the pages nothing leads to. */
const SHELLS = [0, 150, 235, 315, 372] as const;
const OUTER = SHELLS.length - 1;
/** How many times the pages push each other apart. */
const STEPS = 160;
/** Pages on a shell further apart than this leave each other alone. */
const NEAR = 0.75;
const PUSH = 0.0045;
/** How strongly a page keeps to the one it's reached from, and how far from it a page may start. */
const PULL = 0.02;
const SPREAD = 0.9;

const unit = ([x, y, z]: Point): Point => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};

export function placeByClicks(nodes: readonly ClicksNode[]): Point[] {
  const shell = nodes.map((node) => (node.depth === null ? OUTER : Math.min(node.depth, OUTER)));
  const spot = (id: string, salt: number) => hashToUnit(id, salt) - 0.5;
  const towards: Point[] = nodes.map((node) => unit([spot(node.id, 1), spot(node.id, 2), spot(node.id, 3)]));
  const leads = (at: number) => nodes[at].from >= 0 && shell[nodes[at].from] > 0;
  // Nearest home first, so the page it's reached from has its place already.
  const order = nodes.map((_, at) => at).sort((left, right) => shell[left] - shell[right]);
  for (const at of order) {
    if (!leads(at)) continue;
    const from = towards[nodes[at].from];
    towards[at] = unit([from[0] + spot(nodes[at].id, 4) * SPREAD, from[1] + spot(nodes[at].id, 5) * SPREAD, from[2] + spot(nodes[at].id, 6) * SPREAD]);
  }
  const shells = SHELLS.map((_, level) => order.filter((at) => shell[at] === level));
  for (let step = 0; step < STEPS; step += 1) {
    const move: Point[] = nodes.map(() => [0, 0, 0]);
    for (const here of shells) {
      for (let a = 0; a < here.length; a += 1) {
        const one = towards[here[a]];
        for (let b = a + 1; b < here.length; b += 1) {
          const other = towards[here[b]];
          const x = one[0] - other[0], y = one[1] - other[1], z = one[2] - other[2];
          const apart = Math.max(0.05, Math.hypot(x, y, z));
          if (apart >= NEAR) continue;
          const push = PUSH / (apart * apart);
          const mine = move[here[a]], theirs = move[here[b]];
          mine[0] += x * push; mine[1] += y * push; mine[2] += z * push;
          theirs[0] -= x * push; theirs[1] -= y * push; theirs[2] -= z * push;
        }
      }
    }
    for (let at = 0; at < nodes.length; at += 1) {
      if (leads(at)) for (let axis = 0; axis < 3; axis += 1) move[at][axis] += (towards[nodes[at].from][axis] - towards[at][axis]) * PULL;
      towards[at] = unit([towards[at][0] + move[at][0], towards[at][1] + move[at][1], towards[at][2] + move[at][2]]);
    }
  }
  return towards.map((to, at) => to.map((axis) => Number((axis * SHELLS[shell[at]]).toFixed(1))) as Point);
}
