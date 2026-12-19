import { describe, expect, it } from "vitest";

import { brandOutOf100, brandShareMove } from "./BrandParts";

describe("the brand share's move", () => {
  it("is worked out from the two shares as they are, never from the boxes' rounded ones", () => {
    // More Handles, Last 3 months against the 3 months before (data audit, 17 December 2026).
    expect(brandOutOf100(632, 19_040)).toBe(3.3);
    expect(brandOutOf100(637, 23_903)).toBe(2.7);
    // 3.32 less 2.66 is 0.65 more: 0.7, where 3.3 less 2.7 said 0.6.
    expect(brandShareMove(632, 19_040, 637, 23_903)).toBe(0.7);
  });

  it("goes down as well as up, and is nothing when either period had no clicks", () => {
    expect(brandShareMove(637, 23_903, 632, 19_040)).toBe(-0.7);
    expect(brandShareMove(10, 100, 10, 100)).toBe(0);
    expect(brandShareMove(10, 100, 0, 0)).toBeNull();
    expect(brandShareMove(0, 0, 10, 100)).toBeNull();
  });
});
