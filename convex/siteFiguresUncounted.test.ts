import { describe, expect, test } from "vitest";
import { listNotCounted } from "./siteFigures";

/**
 * A check whose list was never counted saves 0 searches held beside Google's own total. More Handles' first check, on
 * 5 October 2026, saved 0 searches and 0 pages beside a total of 6,355, and Top pages' chart drew 0 ranking pages that
 * day. Its held counts are left out of every chart, never drawn as 0.
 */
describe("a check whose list was never counted", () => {
  test("is one that held no searches while Google's total says there are some", () => {
    expect(listNotCounted({ keywords: 0, rankedKeywordsTotal: 6_355 })).toBe(true);
  });

  test("is not a website that truly ranks for nothing, nor a check that counted its list", () => {
    expect(listNotCounted({ keywords: 0, rankedKeywordsTotal: 0 })).toBe(false);
    expect(listNotCounted({ keywords: 5_397, rankedKeywordsTotal: 5_397 })).toBe(false);
    expect(listNotCounted({})).toBe(false);
  });
});
