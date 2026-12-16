import { describe, expect, test } from "vitest";
import { daysSwapped, pagePairsOf, pairTotals, shownMost, type CompetingColumns } from "./cannibalisationPairs";

/** The competing list as columns, from rows of keyword place, page place, clicks, impressions and the keyword's swaps. */
function columns(rows: Array<[number, number, number, number, number?]>, counted = true): CompetingColumns {
  return {
    length: rows.length,
    key: Int32Array.from(rows, (row) => row[0]),
    page: Int32Array.from(rows, (row) => row[1]),
    clicks: Float64Array.from(rows, (row) => row[2]),
    impressions: Float64Array.from(rows, (row) => row[3]),
    swaps: counted ? Float64Array.from(rows, (row) => row[4] ?? 0) : null,
  };
}

const HOME = 0;
const rules = { home: (page: number) => page === HOME, keep: () => true, order: (left: number, right: number) => left - right };

describe("pairs of pages Google showed for the same keywords", () => {
  test("a keyword two pages split is one pair, the page shown more first", () => {
    // Keyword 1: page 2 shown 300 times, page 1 shown 100. Keyword 2: page 2 shown 50, page 1 shown 40.
    const pairs = pagePairsOf(columns([[1, 1, 2, 100, 3], [1, 2, 5, 300, 3], [2, 1, 1, 40, 1], [2, 2, 0, 50, 1]]), rules);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ a: 2, b: 1 });
    expect(pairTotals(pairs[0])).toEqual({ keywords: 2, clicks: 8, impressions: 490, swaps: 4 });
  });

  test("a keyword split three ways belongs to three pairs", () => {
    const pairs = pagePairsOf(columns([[1, 1, 0, 100], [1, 2, 0, 100], [1, 3, 0, 100]]), rules);
    expect(pairs.map((pair) => [pair.a, pair.b].sort().join("+")).sort()).toEqual(["1+2", "1+3", "2+3"]);
  });

  test("the home page is left out, and a page under 1 in 10 of a keyword's impressions doesn't count", () => {
    // Keyword 1: the home page and page 1 only, so no pair. Keyword 2: page 3 takes 5 of 105, under 1 in 10.
    const pairs = pagePairsOf(columns([[1, HOME, 0, 500], [1, 1, 0, 100], [2, 1, 0, 50], [2, 2, 0, 50], [2, 3, 0, 5]]), rules);
    expect(pairs).toHaveLength(1);
    expect([pairs[0].a, pairs[0].b].sort()).toEqual([1, 2]);
  });

  test("a keyword not kept, such as a search for the website's name, makes no pair", () => {
    const pairs = pagePairsOf(columns([[1, 1, 0, 100], [1, 2, 0, 100]]), { ...rules, keep: (key) => key !== 1 });
    expect(pairs).toEqual([]);
  });

  test("swaps are unknown when the period wasn't counted day by day", () => {
    const pairs = pagePairsOf(columns([[1, 1, 0, 100], [1, 2, 0, 90]], false), rules);
    expect(pairTotals(pairs[0]).swaps).toBeNull();
  });

  test("two pages shown just as often are in A to Z order", () => {
    const pairs = pagePairsOf(columns([[1, 5, 0, 100], [1, 4, 0, 100]]), rules);
    expect(pairs[0]).toMatchObject({ a: 4, b: 5 });
    expect(shownMost(pairs[0].keywords[0])).toBe("both");
  });
});

describe("days Google swapped the page it showed most", () => {
  test("a swap is a day the other page was shown more than on the last day either was shown", () => {
    expect(daysSwapped([{ a: 10, b: 2 }, { a: 1, b: 5 }, { a: 0, b: 0 }, { a: 0, b: 3 }, { a: 8, b: 1 }])).toBe(2);
  });

  test("a day both were shown just as often swaps nothing", () => {
    expect(daysSwapped([{ a: 3, b: 1 }, { a: 2, b: 2 }, { a: 4, b: 1 }])).toBe(0);
  });
});
