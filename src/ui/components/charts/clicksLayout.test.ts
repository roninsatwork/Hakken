import { describe, expect, it } from "vitest";
import { placeByClicks, type ClicksNode } from "./clicksLayout";

const out = ([x, y, z]: readonly number[]) => Math.hypot(x, y, z);

describe("placeByClicks", () => {
  const nodes: ClicksNode[] = [
    { id: "/", depth: 0, from: -1 }, { id: "/services/", depth: 1, from: 0 }, { id: "/blog/", depth: 1, from: 0 },
    { id: "/apps/", depth: 2, from: 1 }, { id: "/deep/", depth: 7, from: 3 }, { id: "/lost/", depth: null, from: -1 },
  ];

  it("puts home in the middle and every page further out the more clicks it takes", () => {
    const [home, services, blog, apps, deep, lost] = placeByClicks(nodes).map(out);
    expect(home).toBe(0);
    expect(services).toBeCloseTo(150, 0);
    expect(blog).toBeCloseTo(150, 0);
    expect(apps).toBeCloseTo(235, 0);
    expect(deep).toBeCloseTo(372, 0);
    expect(lost).toBeCloseTo(372, 0);
  });

  it("draws a website the same way every visit, and keeps the pages of a shell apart", () => {
    const many: ClicksNode[] = [{ id: "/", depth: 0, from: -1 }, ...Array.from({ length: 40 }, (_, at) => ({ id: `/p${at}/`, depth: 1, from: 0 }))];
    const places = placeByClicks(many);
    expect(placeByClicks(many)).toEqual(places);
    const gaps = places.slice(1).flatMap((one, at) => places.slice(at + 2).map((other) => out([one[0] - other[0], one[1] - other[1], one[2] - other[2]])));
    expect(Math.min(...gaps)).toBeGreaterThan(25);
  });

  it("places 1,000 pages without holding the screen up", () => {
    const big: ClicksNode[] = Array.from({ length: 1_000 }, (_, at) => ({ id: `/p${at}/`, depth: at === 0 ? 0 : 1 + (at % 4), from: at === 0 ? -1 : 0 }));
    expect(placeByClicks(big)).toHaveLength(1_000);
  });
});
