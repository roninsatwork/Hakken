import { describe, expect, test } from "vitest";
import { formatFact } from "./insightFacts";

/**
 * A held figure as the eye's words show it (`insightFacts.ts`). Kept from the Insights reading's tests when the
 * Insights run went (insights-removal-2026-12-04.md).
 */
describe("a figure in words", () => {
  test("seconds as minutes, a place to one decimal, a count with its thousands", () => {
    expect(formatFact({ value: 72, unit: "seconds" })).toBe("1m 12s");
    expect(formatFact({ value: 13.84, unit: "position" })).toBe("13.8");
    expect(formatFact({ value: 1070, unit: "count" })).toBe("1,070");
  });
});
