import { describe, expect, test } from "vitest";
import {
  LEAST_PAGES_A_SECTION, MOST_PAGES_A_SECTION, OTHER_SECTION, gapsOf, mirrorOf, movesOf, pageKey, pageName, pairKindOf, structureFacts,
  type ListRow, type PageType, type ReviewInput,
} from "./structureReview";

// A small shop drawn like More Handles: two departments, a blog, a filtered page, and pages that share keywords.
const SITE = "https://www.shop.test";
const row = (key: string, clicks: number, impressions: number, position: number, extra: Partial<ListRow> = {}): ListRow => ({
  key, clicks, impressions, positionSum: position * impressions, ...extra,
});

const TYPES: Record<string, PageType> = {
  "/": "HOME",
  "/door-handles": "CATEGORY",
  "/door-handles/on-a-rose": "CATEGORY",
  "/door-handles/on-a-backplate": "CATEGORY",
  "/door-handles/black-lever.html": "PRODUCT",
  "/cupboard": "CATEGORY",
  "/cupboard/knobs": "CATEGORY",
  "/blog/fit-a-latch": "ARTICLE",
  "/blog/choose-a-latch": "ARTICLE",
};
const KINDS: Record<string, { id: string; name: string }> = {
  "/door-handles": { id: "door", name: "Door handles" },
  "/door-handles/on-a-rose": { id: "door", name: "Door handles" },
  "/door-handles/on-a-backplate": { id: "door", name: "Door handles" },
  "/door-handles/black-lever.html": { id: "door", name: "Door handles" },
  "/cupboard": { id: "cupboard", name: "Cupboard handles" },
  "/cupboard/knobs": { id: "cupboard", name: "Cupboard handles" },
  "/blog/fit-a-latch": { id: "blog", name: "Blog" },
  "/blog/choose-a-latch": { id: "blog", name: "Blog" },
};

function input(over: Partial<ReviewInput> = {}): ReviewInput {
  return {
    span: { from: "2025-11-26", to: "2026-11-25" },
    recent: { from: "2026-08-27", to: "2026-11-25" },
    before: { from: "2026-05-28", to: "2026-08-26" },
    analytics: { from: "2025-11-26", to: "2026-11-25" },
    saleWord: "SALES",
    currency: "GBP",
    pages: [
      row(`${SITE}/`, 900, 40_000, 3),
      row(`${SITE}/door-handles/`, 300, 60_000, 14, { top: "door handles" }),
      row(`${SITE}/door-handles`, 20, 1_000, 14),
      row(`${SITE}/door-handles/on-a-rose`, 120, 9_000, 9, { top: "door handles on a rose" }),
      row(`${SITE}/door-handles/on-a-backplate`, 110, 8_000, 10, { top: "black door handles" }),
      row(`${SITE}/door-handles/black-lever.html`, 30, 3_000, 12, { top: "black door handles" }),
      row(`${SITE}/cupboard`, 200, 20_000, 8, { top: "cupboard handles" }),
      row(`${SITE}/cupboard/knobs`, 90, 7_000, 9, { top: "cupboard knobs" }),
      row(`${SITE}/blog/fit-a-latch`, 250, 30_000, 6, { top: "tubular latch" }),
      row(`${SITE}/blog/choose-a-latch`, 80, 10_000, 7, { top: "tubular latch" }),
      row(`${SITE}/door-handles?colour=black`, 5, 900, 20),
      row(`${SITE}/door-handles?colour=brass&size=large`, 2, 400, 25),
    ],
    recentPages: [row(`${SITE}/door-handles/on-a-rose`, 50, 3_000, 9), row(`${SITE}/cupboard`, 30, 5_000, 8)],
    beforePages: [row(`${SITE}/door-handles/on-a-rose`, 20, 2_000, 10), row(`${SITE}/cupboard`, 60, 6_000, 8)],
    keywords: [
      row("door handles", 200, 50_000, 14, { top: `${SITE}/door-handles/`, volume: 49_500 }),
      row("black door handles", 40, 8_000, 18, { top: `${SITE}/door-handles/on-a-backplate`, volume: 13_000 }),
      row("brass door handles", 20, 6_000, 11, { top: `${SITE}/door-handles/on-a-rose`, volume: 9_900 }),
      row("chrome door handles", 15, 3_000, 9, { top: `${SITE}/door-handles/on-a-rose`, volume: 3_600 }),
      row("door handles on a rose", 60, 4_000, 6, { top: `${SITE}/door-handles/on-a-rose`, volume: 1_300 }),
      row("cupboard handles", 150, 15_000, 8, { top: `${SITE}/cupboard`, volume: 22_000 }),
      row("cupboard knobs", 70, 5_000, 9, { top: `${SITE}/cupboard/knobs`, volume: 8_100 }),
      row("tubular latch", 90, 9_000, 6, { top: `${SITE}/blog/fit-a-latch`, volume: 1_900 }),
      row("shop handles", 500, 5_000, 1, { top: `${SITE}/`, volume: 400, brand: true }),
    ],
    pairs: [
      { keyword: "black door handles", page: `${SITE}/door-handles/on-a-backplate`, clicks: 25, impressions: 5_000 },
      { keyword: "black door handles", page: `${SITE}/door-handles/black-lever.html`, clicks: 15, impressions: 3_000 },
      { keyword: "door handles", page: `${SITE}/door-handles/`, clicks: 150, impressions: 40_000 },
      { keyword: "door handles", page: `${SITE}/door-handles/on-a-rose`, clicks: 50, impressions: 10_000 },
      { keyword: "door handles", page: `${SITE}/`, clicks: 10, impressions: 30_000 },
      { keyword: "tubular latch", page: `${SITE}/blog/fit-a-latch`, clicks: 60, impressions: 6_000 },
      { keyword: "tubular latch", page: `${SITE}/blog/choose-a-latch`, clicks: 30, impressions: 3_000 },
      { keyword: "shop handles", page: `${SITE}/`, clicks: 400, impressions: 4_000 },
      { keyword: "shop handles", page: `${SITE}/cupboard`, clicks: 100, impressions: 1_000 },
    ],
    landing: [
      { path: "/door-handles/on-a-rose", visits: 2_400, sales: 24, worth: 609_700 },
      { path: "/cupboard", visits: 1_000, sales: 10, worth: 120_000 },
      { path: "/blog/fit-a-latch", visits: 3_000, sales: 6, worth: 40_000 },
      { path: "/blog/choose-a-latch", visits: 500, sales: 0, worth: 0 },
    ],
    kindOf: (path) => KINDS[path] ?? null,
    typeOf: (path) => TYPES[path.split("?")[0]] ?? "OTHER",
    titleOf: (path) => (path === "/door-handles/on-a-rose" ? "Door handles on a rose | Shop" : null),
    ...over,
  };
}

describe("a page's key and name", () => {
  test("the same page with and without its last slash is one page, and a filter stays on", () => {
    expect(pageKey(`${SITE}/door-handles/`)).toBe("/door-handles");
    expect(pageKey(`${SITE}/door-handles`)).toBe("/door-handles");
    expect(pageKey(`${SITE}/`)).toBe("/");
    expect(pageKey(`${SITE}/door-handles?colour=black`)).toBe("/door-handles?colour=black");
  });
  test("a page is named by its title without the website's name, else by its link", () => {
    expect(pageName("/door-handles/on-a-rose", "Door handles on a rose | Shop")).toBe("Door handles on a rose");
    expect(pageName("/door-handles/black-lever.html", null)).toBe("Black lever");
    expect(pageName("/", null)).toBe("Home page");
  });
});

describe("the review's facts", () => {
  const facts = structureFacts(input());

  test("adds up clicks and impressions once each, filtered pages included", () => {
    expect(facts.totals.clicks).toBe(900 + 300 + 20 + 120 + 110 + 30 + 200 + 90 + 250 + 80 + 5 + 2);
    expect(facts.totals.sales).toBe(40);
    expect(facts.totals.worth).toBe(609_700 + 120_000 + 40_000);
  });

  test("counts a keyword as shared only when two pages each get 1 in 10 of it, home page and the website's name left out", () => {
    // "door handles": the home page is left out, so the two others split it. "shop handles" is the website's own name.
    expect(facts.totals.shared).toBe(3);
  });

  test("gives each Classification with 1 in 100 clicks its own section, biggest first", () => {
    expect(facts.sections.map((section) => section.id)).toEqual(["door", "blog", "cupboard"]);
    const door = facts.sections[0];
    expect(door.name).toBe("Door handles");
    expect(door.shared).toBe(2);
  });

  test("reviews the pages that lead or come second for a big shared keyword, and category pages Google showed", () => {
    const door = facts.sections.find((section) => section.id === "door")!;
    expect(door.reviewed).toContain("/door-handles");
    expect(door.reviewed).toContain("/door-handles/black-lever.html");
    expect(door.reviewed.length).toBeLessThanOrEqual(MOST_PAGES_A_SECTION);
    expect(door.reviewed.length).toBeGreaterThanOrEqual(Math.min(LEAST_PAGES_A_SECTION, 4));
  });

  test("lists a section's biggest keywords by searches, with the pages that share them", () => {
    const door = facts.sections.find((section) => section.id === "door")!;
    expect(door.keywords[0]).toMatchObject({ keyword: "door handles", searches: 49_500, position: 14, pages: ["/door-handles", "/door-handles/on-a-rose"] });
  });

  test("gives each page its own figures, its sales and the keywords it shares", () => {
    const rose = facts.pages.find((page) => page.path === "/door-handles/on-a-rose")!;
    expect(rose).toMatchObject({ name: "Door handles on a rose", clicks: 120, visits: 2_400, sales: 24, worth: 609_700, recent: 50, before: 20 });
    expect(rose.shares[0]).toMatchObject({ keyword: "door handles", share: 20, others: ["/door-handles"] });
  });

  test("tells what kind of pair shares each keyword", () => {
    expect(facts.pairs.map((pair) => pair.kind).sort()).toEqual(["CATEGORY_PRODUCT", "PARENT_CHILD", "TWO_POSTS"]);
    expect(facts.pairs.reduce((total, pair) => total + pair.share, 0)).toBeCloseTo(100, 0);
  });

  test("finds the blog's share, its best posts and posts that cover the same ground", () => {
    expect(facts.blog).toMatchObject({ posts: 2, clicks: 330, noSale: 1, visits: 3_500, sales: 6 });
    expect(facts.blog!.sameGround).toEqual([{ paths: ["/blog/choose-a-latch", "/blog/fit-a-latch"], keywords: 1, impressions: 9_000, keyword: "tubular latch" }]);
  });

  test("counts the filtered and option pages and what's on the end of their links", () => {
    expect(facts.filters).toEqual({ pages: 2, clicks: 7, impressions: 1_300, kinds: [{ name: "colour", pages: 2 }, { name: "size", pages: 1 }] });
  });

  test("works out the usual visits for a sale and the pages that sell most", () => {
    expect(facts.sells.usual).toBe(Math.round(6_900 / 40));
    expect(facts.sells.pages[0]).toBe("/door-handles/on-a-rose");
  });

  test("names every page any part of the review points at", () => {
    const named = new Set(facts.pages.map((page) => page.path));
    for (const section of facts.sections) for (const path of [...section.reviewed, ...section.map, ...section.moves]) expect(named.has(path)).toBe(true);
  });

  test("leaves the moves out when the 3 months before aren't held", () => {
    const none = structureFacts(input({ before: null, beforePages: [] }));
    expect(none.sections.every((section) => section.moves.length === 0)).toBe(true);
    expect(none.pages.every((page) => page.before === null)).toBe(true);
  });

  test("a website with no Classifications is one section", () => {
    const plain = structureFacts(input({ kindOf: () => null }));
    expect(plain.classes).toEqual([]);
    expect(plain.sections.map((section) => section.id)).toEqual([OTHER_SECTION]);
  });
});

describe("the parts", () => {
  test("puts each keyword in its band of positions", () => {
    const bands = mirrorOf([row("a", 10, 100, 1.4), row("b", 5, 100, 12), row("c", 1, 100, 45)]);
    expect(bands.find((band) => band.band === "1")).toEqual({ band: "1", keywords: 1, clicks: 10 });
    expect(bands.find((band) => band.band === "11-20")).toEqual({ band: "11-20", keywords: 1, clicks: 5 });
    expect(bands.find((band) => band.band === "31+")).toEqual({ band: "31+", keywords: 1, clicks: 1 });
  });

  test("takes the biggest rises then the biggest falls, and leaves out small moves", () => {
    const summed = (clicks: number) => ({ clicks, impressions: 0, positionSum: 0, top: undefined, topShown: -1 });
    const recent = new Map([["/a", summed(40)], ["/b", summed(5)], ["/c", summed(4)]]);
    const before = new Map([["/a", summed(10)], ["/b", summed(30)], ["/c", summed(6)]]);
    expect(movesOf(["/a", "/b", "/c"], recent, before)).toEqual(["/a", "/b"]);
  });

  test("tells a category and its sub-category from two side by side", () => {
    const type = () => "CATEGORY" as const;
    expect(pairKindOf("/door-handles", "/door-handles/on-a-rose", type, () => "x")).toBe("PARENT_CHILD");
    expect(pairKindOf("/door-handles/on-a-rose", "/door-handles/on-a-backplate", type, () => "x")).toBe("SIDE_BY_SIDE");
    expect(pairKindOf("/door-handles", "/cupboard", type, (path) => path)).toBe("ACROSS_SECTIONS");
  });

  test("finds a choice with no page of its own, and leaves one a page is made for", () => {
    const keywords = input().keywords;
    const searches = (keyword: string) => keywords.find((entry) => entry.key === keyword)?.volume ?? null;
    const gaps = gapsOf(keywords, new Map(), searches);
    // "black door handles" leads on the backplate page; "brass" and "chrome" lead on the rose page. None has a page.
    expect(gaps.map((gap) => gap.keyword)).toEqual(["black door handles", "brass door handles", "chrome door handles"]);
    expect(gaps[0]).toMatchObject({ head: "door handles", searches: 13_000, pages: ["/door-handles/on-a-backplate"] });
  });
});
