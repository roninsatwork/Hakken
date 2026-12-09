import { describe, expect, test } from "vitest";
import { fittedFacts, topicKeywordFacts, topicPagePaths } from "./topicFacts";

describe("a topic's facts for the specialist", () => {
  const rows = topicKeywordFacts({
    keywords: [{ keyword: "app price", volume: 50 }, { keyword: "app cost", volume: 100 }, { keyword: "app agency", volume: 0 }],
    hosts: ["ronins.co.uk", "kyan.com", "lightflows.co.uk"],
    ranks: [
      { site: 0, keyword: "app cost", page: "/cost", position: 4 },
      { site: 2, keyword: "app cost", page: "/apps/", position: 9 },
      { site: 1, keyword: "app cost", page: "/cost/", position: 2 },
      { site: 1, keyword: "app price", page: "/price/", position: null },
    ],
    searchConsole: new Map([["app cost", { shown: 900, position: 5.2, page: "/cost/", shared: { top: "/cost/", next: "/blog/cost/" } }]]),
    intents: new Map([["app cost", "BUYING" as const]]),
  });

  test("the most searched first, as the specialist's ids follow them", () => {
    expect(rows.map((row) => row.search)).toEqual(["app cost", "app price", "app agency"]);
  });

  test("the website's place, each tracked website's best first, and Search Console's figures", () => {
    expect(rows[0]).toEqual({
      search: "app cost", volume: 100, intent: "BUYING",
      you: { place: 4, page: "/cost" },
      sites: [{ host: "kyan.com", place: 2, page: "/cost/" }, { host: "lightflows.co.uk", place: 9, page: "/apps/" }],
      sc: { shown: 900, position: 5.2, page: "/cost/" },
      shared: { top: "/cost/", next: "/blog/cost/" },
    });
  });

  test("a keyword nobody ranks for, and an unknown volume", () => {
    expect(rows[1]).toEqual({ search: "app price", volume: 50, intent: "UNJUDGED", you: null, sites: [], sc: null });
    expect(rows[2]?.volume).toBeNull();
  });

  test("the website's pages named once each, with one closing slash", () => {
    expect(topicPagePaths(rows)).toEqual(["/cost/"]);
  });

  test("facts too big for a row keep each keyword's best tracked websites", () => {
    const facts = {
      host: "ronins.co.uk", topic: "Apps", tracked: ["a", "b", "c", "d"], rankedOn: "2026-11-27", searchConsole: { from: "2026-09-01", to: "2026-11-30" }, crawledOn: "2026-12-02", pages: [],
      keywords: [{ search: "x", volume: 1, intent: "UNJUDGED" as const, you: null, sc: null, sites: ["a", "b", "c", "d"].map((host, at) => ({ host, place: at + 1, page: "/" })) }],
    };
    expect(fittedFacts(facts).cut).toBe(false);
    const fitted = fittedFacts(facts, 100);
    expect(fitted.cut).toBe(true);
    expect(fitted.facts.keywords[0]?.sites.map((site) => site.host)).toEqual(["a", "b", "c"]);
  });
});
