import { describe, expect, test } from "vitest";
import {
  brandWords, carryOn, checkDaysOf, checkGrouping, checkNames, checkPlacement, figuresFor, isBrandSearch, keyFor, oneTopicPerSearch, pageClusters, placesOf, screenFigures,
  shownPage, volumesOf, type PageOf, type RankRow,
} from "./topicMap";

const row = (site: number, keyword: string, page: string, position: number | null = 5, volume = 100, traffic = 1): RankRow => ({ site, keyword, page, position, volume, traffic });

describe("brand searches", () => {
  test("a website's own name, from its host or the names the company gave it, is a brand search", () => {
    const words = brandWords(["ronins.co.uk", "www.chilliapple.co.uk", "ai.co"], ["Plug and Play Design"]);
    expect(words).toEqual(["ronins", "chilliapple", "plugandplaydesign"]);
    expect(isBrandSearch("ronins london", words)).toBe(true);
    expect(isBrandSearch("chilli apple reviews", words)).toBe(true);
    expect(isBrandSearch("app developers london", words)).toBe(false);
  });
});

describe("pages first", () => {
  test("two keywords join when two websites rank for both with the same page of theirs", () => {
    const rows = [
      row(0, "app developers london", "/app-developers-london/"), row(0, "app development company london", "/app-developers-london/"),
      row(1, "app developers london", "/london/"), row(1, "app development company london", "/london/"),
      // One website alone isn't enough.
      row(0, "flutter app", "/apps/"), row(0, "flutter developer", "/apps/"),
    ];
    expect(pageClusters(rows, new Set())).toEqual([["app developers london", "app development company london"]]);
  });

  test("home pages and left-out keywords never join anything", () => {
    const rows = [row(0, "a", "/"), row(0, "b", "/"), row(1, "a", ""), row(1, "b", ""), row(0, "c", "/x/"), row(0, "d", "/x/"), row(1, "c", "/y/"), row(1, "d", "/y/")];
    expect(pageClusters(rows, new Set())).toEqual([["c", "d"]]);
    expect(pageClusters(rows, new Set(["c"]))).toEqual([]);
  });

  test("groups chain through shared keywords", () => {
    const rows = [
      row(0, "a", "/p/"), row(0, "b", "/p/"), row(1, "a", "/q/"), row(1, "b", "/q/"),
      row(0, "c", "/p/"), row(2, "b", "/r/"), row(2, "c", "/r/"),
    ];
    expect(pageClusters(rows, new Set())).toEqual([["a", "b", "c"]]);
  });
});

describe("kept month to month", () => {
  test("a keyword keeps last month's topic, and a page group mostly in one topic joins it", () => {
    const previous = new Map([["a", "apps"], ["b", "apps"], ["x", "gone"]]);
    const result = carryOn(["a", "b", "c", "d", "e", "f"], [["a", "c"], ["d", "e"]], previous);
    expect([...result.placed]).toEqual([["a", "apps"], ["b", "apps"], ["c", "apps"]]);
    expect(result.newClusters).toEqual([["d", "e"]]);
    expect(result.rest).toEqual(["f"]);
    expect([...result.fromPages].sort()).toEqual(["c", "d", "e"]);
  });

  test("a key is made from the name, unique among those taken", () => {
    const taken = new Set(["app-development"]);
    expect(keyFor("App development", taken)).toBe("app-development-2");
    expect(keyFor("UI & UX design", taken)).toBe("ui-and-ux-design");
  });
});

describe("the AI's answers are checked", () => {
  test("every group needs a short name", () => {
    expect(checkNames({ names: [{ group: 1, name: "App development companies" }, { group: 2, name: "" }] }, 2).faults).toEqual(["Group 2 needs a name of at most five words.", "Group 2 has no name."]);
    expect(checkNames({ names: [{ group: 1, name: "AI consultancy" }] }, 1)).toEqual({ value: ["AI consultancy"], faults: [] });
  });

  test("each search is placed once, in a real topic, a new one or as unrelated", () => {
    const checked = checkPlacement({
      placed: { apps: ["App Developers"], nowhere: ["flutter app"] },
      new: [{ name: "Flutter apps", searches: ["flutter app"] }],
      unrelated: ["cheap flights", "app developers"],
    }, ["app developers", "flutter app", "cheap flights", "react native"], new Set(["apps"]));
    expect(checked.value?.placed).toEqual(new Map([["app developers", "apps"]]));
    expect(checked.value?.created).toEqual([{ name: "Flutter apps", searches: ["flutter app"] }]);
    expect(checked.value?.unrelated).toEqual(["cheap flights"]);
    expect(checked.faults).toEqual([
      "\"nowhere\" isn't a topic key, so its 1 searches weren't placed.",
      "\"app developers\" is answered twice.",
      "1 searches have no answer: react native.",
    ]);
  });

  test("every topic sits in one group", () => {
    const checked = checkGrouping({ groups: [{ name: "Apps", topics: ["a", "b"] }, { name: "AI", topics: ["b", "z"] }], outside: ["b", "z"] }, ["a", "b", "c"]);
    expect(checked.value?.groups).toEqual([{ name: "Apps", topics: ["a", "b"] }]);
    expect([...(checked.value?.outside ?? [])]).toEqual(["b"]);
    expect(checked.faults).toEqual(["\"b\" is in two groups.", "\"z\" isn't a topic key.", "1 topics are in no group: c."]);
  });
});

describe("each website's figures in a topic", () => {
  test("ranked, page one, best place, its main page and visits", () => {
    const rows = [row(0, "a", "/p/", 3, 100, 10), row(0, "b", "/p/", 15, 50, 1), row(0, "c", "/q/", null), row(1, "a", "/x/", 1, 100, 30)];
    const byKeyword = new Map<string, RankRow[]>();
    for (const each of rows) byKeyword.set(each.keyword, [...(byKeyword.get(each.keyword) ?? []), each]);
    expect(figuresFor(["a", "b", "c"], byKeyword, 3)).toEqual([
      { ranked: 2, top10: 1, best: 3, page: "/p/", pages: 1, traffic: 11 },
      { ranked: 1, top10: 1, best: 1, page: "/x/", pages: 1, traffic: 30 },
      { ranked: 0, top10: 0, best: null, page: null, pages: 0, traffic: 0 },
    ]);
    expect(volumesOf([row(0, "a", "/", 1, 90), row(1, "a", "/", 1, 110)]).get("a")).toBe(110);
  });
});

describe("what the Topics screens read beside each topic", () => {
  const byKeyword = new Map<string, RankRow[]>([
    ["app cost", [row(1, "app cost", "/apps/", 2), row(0, "app cost", "/apps/", 6), row(2, "app cost", "/", 9)]],
    ["app price", [row(1, "app price", "/apps/", 4)]],
    ["flutter app", [row(1, "flutter app", "/apps/", 7), row(0, "flutter app", "/flutter/", null)]],
    ["web design", [row(0, "web design", "/web/", 3), row(2, "web design", "/", 1)]],
  ]);
  const volumes = new Map([["app cost", 100], ["app price", 50], ["flutter app", 30], ["web design", 500]]);
  const out = screenFigures({
    topics: [
      { key: "apps", groupKey: "build", keywords: ["app cost", "app price"] },
      { key: "flutter", groupKey: "build", keywords: ["flutter app"] },
      { key: "web", groupKey: "design", keywords: ["web design"] },
    ],
    rowsByKeyword: byKeyword,
    volumeOf: (keyword) => volumes.get(keyword) ?? 0,
    siteCount: 3,
  });

  test("each keyword's places, best first, with no place left out", () => {
    expect(placesOf("app cost", byKeyword)).toEqual([{ site: 1, position: 2, page: "/apps/" }, { site: 0, position: 6, page: "/apps/" }, { site: 2, position: 9, page: "/" }]);
    expect(placesOf("flutter app", byKeyword)).toEqual([{ site: 1, position: 7, page: "/apps/" }]);
  });

  test("the keywords you're missing in a topic, and the searches they bring", () => {
    expect(out.topics.get("apps")).toMatchObject({ missing: 1, missingVolume: 50 });
    expect(out.topics.get("flutter")).toMatchObject({ missing: 1, missingVolume: 30 });
    expect(out.topics.get("web")).toMatchObject({ missing: 0, missingVolume: 0 });
  });

  test("topics linked by the ranking pages they share, the home page left out", () => {
    expect(out.topics.get("apps")?.links).toEqual([{ key: "flutter", shared: 1 }]);
    expect(out.topics.get("web")?.links).toEqual([]);
  });

  test("each website's ranking pages counted once in each group and in all, the home page as any other", () => {
    expect(out.groups.get("build")).toEqual([1, 1, 1]);
    expect(out.groups.get("design")).toEqual([1, 0, 1]);
    // The third website ranks only with its home page, which counts like any page (8 December 2026: "home in").
    expect(out.all).toEqual([2, 1, 1]);
  });

  test("a topic outside the business keeps its own figures, but its pages count in no total", () => {
    const left = screenFigures({
      topics: [
        { key: "apps", groupKey: "build", keywords: ["app cost", "app price"] },
        { key: "web", groupKey: "design", keywords: ["web design"], inBusiness: false },
      ],
      rowsByKeyword: byKeyword,
      volumeOf: (keyword) => volumes.get(keyword) ?? 0,
      siteCount: 3,
    });
    expect(left.topics.get("web")).toMatchObject({ missing: 0 });
    expect(left.groups.get("design")).toEqual([0, 0, 0]);
    expect(left.all).toEqual([1, 1, 1]);
  });
});

describe("one search, one topic (8 December 2026)", () => {
  test("every spelling Google counts as one search joins the topic holding most of them", () => {
    const moves = oneTopicPerSearch([
      { keyword: "web development company", volume: 8100, topicKey: "web" },
      { keyword: "website development company", volume: 8100, topicKey: "web" },
      { keyword: "web development companies", volume: 8100, topicKey: "apps" },
      { keyword: "app developers", volume: 8100, topicKey: "apps" },
    ]);
    expect([...moves]).toEqual([["web development companies", "web"]]);
  });

  test("a tie goes to the topic of the first spelling, and a keyword with no searches never moves", () => {
    const moves = oneTopicPerSearch([
      { keyword: "web design agency london", volume: 2400, topicKey: "london" },
      { keyword: "london web design agency", volume: 2400, topicKey: "agency" },
      { keyword: "app cost", volume: 0, topicKey: "apps" },
      { keyword: "apps cost", volume: 0, topicKey: "cost" },
    ]);
    expect([...moves]).toEqual([["web design agency london", "agency"]]);
  });
});

describe("pages counted where they land (8 December 2026)", () => {
  // The rival's old city addresses all send people on to its London page.
  const lands: PageOf = (site, page) => (site === 1 && page.startsWith("/locations/") ? "/london/" : `${page.replace(/\/+$/, "")}/`);
  const byKeyword = new Map<string, RankRow[]>([
    ["app developers leeds", [row(1, "app developers leeds", "/locations/leeds", 3)]],
    ["app developers york", [row(1, "app developers york", "/locations/york/", 5)]],
    ["app developers london", [row(1, "app developers london", "/london/", 2), row(0, "app developers london", "/apps", 8)]],
  ]);

  test("addresses that land on one page are that page, counted once and shown where they land", () => {
    const [you, rival] = figuresFor([...byKeyword.keys()], byKeyword, 2, lands);
    expect(rival).toMatchObject({ ranked: 3, pages: 1, page: "/london/" });
    expect(you).toMatchObject({ ranked: 1, pages: 1, page: "/apps" });
    expect(shownPage(lands, 1, "/locations/leeds")).toBe("/london/");
    expect(shownPage(lands, 0, "/apps")).toBe("/apps");
  });

  test("Missing needs a tracked website that ranks, and counts each search once however it's spelled", () => {
    const rows = new Map<string, RankRow[]>([
      ["web development company", [row(1, "web development company", "/web/", 4)]],
      ["web development companies", [row(1, "web development companies", "/web/", 6)]],
      ["web dev jobs", []],
    ]);
    const volumes = new Map([["web development company", 8100], ["web development companies", 8100], ["web dev jobs", 500]]);
    const figures = screenFigures({
      topics: [{ key: "web", groupKey: "build", keywords: [...rows.keys()] }],
      rowsByKeyword: rows,
      volumeOf: (keyword) => volumes.get(keyword) ?? 0,
      siteCount: 2,
    });
    // Nobody compared ranks for web dev jobs, so it isn't missing. The two spellings are one search of 8,100.
    expect(figures.topics.get("web")).toMatchObject({ missing: 2, missingVolume: 8100 });
  });
});

describe("the days each website's places come from", () => {
  const dated = (site: number, keyword: string, day: string, position: number | null = 5): RankRow => ({ ...row(site, keyword, "/", position), day });
  const byKeyword = new Map<string, RankRow[]>([
    ["web design", [dated(0, "web design", "2026-11-27"), dated(1, "web design", "2026-09-26"), dated(2, "web design", "2026-12-06")]],
    ["web agency", [dated(0, "web agency", "2026-11-27"), dated(1, "web agency", "2026-11-27"), dated(2, "web agency", "2026-12-01", null)]],
    ["cheap flights", [dated(0, "cheap flights", "2026-08-01")]],
  ]);

  test("the oldest and newest check among the keywords shown, a lost place left out", () => {
    // pixelfield.co.uk's places run from 26 September to 27 November: a keyword left out of its latest check keeps
    // its place from an earlier one. Its lost place on 1 December has no position, so it isn't counted.
    expect(checkDaysOf(["web design", "web agency"], byKeyword, 3)).toEqual([
      { from: "2026-11-27", to: "2026-11-27" },
      { from: "2026-09-26", to: "2026-11-27" },
      { from: "2026-12-06", to: "2026-12-06" },
    ]);
  });

  test("a keyword left off the screens, or a website with no place, adds no day", () => {
    expect(checkDaysOf(["web agency"], byKeyword, 4)).toEqual([{ from: "2026-11-27", to: "2026-11-27" }, { from: "2026-11-27", to: "2026-11-27" }, null, null]);
  });
});
