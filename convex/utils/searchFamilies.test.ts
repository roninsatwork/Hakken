import { describe, expect, it } from "vitest";
import { searchFamily, searchesOnce } from "./searchFamilies";

describe("searchFamily", () => {
  it("puts the spellings Google counts as one search in one family", () => {
    // Seven spellings Ronins' topics held on 8 December 2026, each at 8,100 a month.
    const spellings = ["dev websites", "development web", "development website", "development websites", "web development", "website dev", "website development"];
    expect(new Set(spellings.map((keyword) => searchFamily(keyword, 8100))).size).toBe(1);
    expect(searchFamily("web design agency in london", 2400)).toBe(searchFamily("london web design agency", 2400));
    expect(searchFamily("web app", 60500)).toBe(searchFamily("website applications", 60500));
    expect(searchFamily("web design companies", 3600)).toBe(searchFamily("web design company", 3600));
  });

  it("keeps searches apart when Google's figures differ or the words do", () => {
    expect(searchFamily("web application", 74000)).not.toBe(searchFamily("web applications", 60500));
    expect(searchFamily("web designer", 3600)).not.toBe(searchFamily("web design", 3600));
    expect(searchFamily("mvp meaning", 14800)).not.toBe(searchFamily("mvp", 14800));
    expect(searchFamily("business", 100)).not.toBe(searchFamily("busines", 200));
  });

  it("never joins keywords with no searches", () => {
    expect(searchFamily("web dev", 0)).not.toBe(searchFamily("dev web", 0));
  });
});

describe("searchesOnce", () => {
  it("counts each search once, however many ways it's spelled", () => {
    const rows = [
      { keyword: "web development", volume: 8100 },
      { keyword: "development web", volume: 8100 },
      { keyword: "website development", volume: 8100 },
      { keyword: "web design", volume: 12100 },
      { keyword: "web designer", volume: 12100 },
      { keyword: "no figure", volume: null },
    ];
    expect(searchesOnce(rows)).toBe(8100 + 12100 + 12100);
  });

  it("is zero for no keywords", () => {
    expect(searchesOnce([])).toBe(0);
  });
});
