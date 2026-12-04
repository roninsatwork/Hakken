import { describe, expect, test } from "vitest";
import { isHome } from "./cannibalisationRule";

/** Kept from Insights' Keyword cannibalisation tests when the section went (insights-removal-2026-12-04.md). */
describe("Search Console's Keyword cannibalisation", () => {
  test("the home page is never in a group", () => {
    expect(isHome("/")).toBe(true);
    expect(isHome("/index.html")).toBe(true);
    expect(isHome("/home-improvements/")).toBe(false);
  });
});
