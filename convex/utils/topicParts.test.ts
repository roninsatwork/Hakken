import { describe, expect, test } from "vitest";
import { hasCaseStudy, questionsBySubtopic, topicLinks, topicParts, type ReadPage } from "./topicParts";

const page = (landedUrl: string, extra: Partial<ReadPage> = {}): ReadPage => ({ landedUrl, author: false, caseStudy: false, updated: [], links: [], ...extra });

describe("the seven parts, as the canvas counts them", () => {
  const ranks = [
    { site: 0, keyword: "app cost", url: "https://ronins.co.uk/cost/", position: 4 },
    { site: 0, keyword: "app price", url: "https://ronins.co.uk/cost/", position: 15 },
    { site: 0, keyword: "flutter app", url: "https://ronins.co.uk/flutter/", position: 18 },
    { site: 0, keyword: "react native", url: "https://ronins.co.uk/old-rn/", position: 9 },
    { site: 0, keyword: "cheap flights", url: "https://ronins.co.uk/x/", position: 1 },
    { site: 1, keyword: "app cost", url: "https://kyan.com/cost/", position: 2 },
  ];
  const reads = new Map([
    ["ronins.co.uk/cost", page("https://ronins.co.uk/cost/", { caseStudy: true, updated: ["2026"] })],
    ["ronins.co.uk/flutter", page("https://ronins.co.uk/flutter/")],
    // An old address that now lands on another page counts once, as where it lands.
    ["ronins.co.uk/old-rn", page("https://ronins.co.uk/cost/", { caseStudy: true, updated: ["2026"] })],
  ]);
  const parts = topicParts({
    site: 0,
    host: "www.ronins.co.uk",
    keywords: ["app cost", "app price", "flutter app", "react native"],
    subtopics: [{ keywords: ["app cost", "app price"] }, { keywords: ["flutter app"] }, { keywords: ["react native"] }],
    ranks,
    serps: [
      { keyword: "app cost", aiOverview: true, aiOverviewDomains: ["ronins.co.uk", "kyan.com"] },
      { keyword: "app price", aiOverview: true, aiOverviewDomains: ["kyan.com"] },
      { keyword: "flutter app", aiOverview: false, aiOverviewDomains: [] },
      { keyword: "cheap flights", aiOverview: true, aiOverviewDomains: ["ronins.co.uk"] },
    ],
    reads,
    year: "2026",
  });

  test("coverage and keywords count Google's page one", () => {
    expect(parts.coverage).toEqual([2, 3]);
    expect(parts.keywords).toEqual([2, 4]);
  });

  test("proof and up to date count its top 20 pages read, each once by where it lands", () => {
    // The old address ranks, but lands on the cost page, so it is that page (8 December 2026: pixelfield.co.uk's five
    // old city addresses were five pages).
    expect(parts.pages).toEqual(["https://ronins.co.uk/cost/", "https://ronins.co.uk/flutter/"]);
    expect(parts.proof).toEqual([1, 2]);
    expect(parts.fresh).toEqual([1, 2]);
    expect(parts.mainPage).toBe("https://ronins.co.uk/cost/");
  });

  test("its pages are every page that ranks, past the top 20 too, each once by where it lands (8 December 2026)", () => {
    const deep = topicParts({
      site: 0,
      host: "ronins.co.uk",
      keywords: ["app cost", "wordpress agency", "old flutter"],
      subtopics: [],
      ranks: [
        { site: 0, keyword: "app cost", url: "https://ronins.co.uk/cost/", position: 4 },
        { site: 0, keyword: "wordpress agency", url: "https://ronins.co.uk/wordpress/", position: 52 },
        { site: 0, keyword: "old flutter", url: "https://ronins.co.uk/old-flutter/", position: 30 },
      ],
      serps: [],
      reads: new Map(),
      year: "2026",
      // The landing check found the old address sends people on to the cost page.
      landed: (url) => (url === "https://ronins.co.uk/old-flutter/" ? "https://ronins.co.uk/cost/" : url),
    });
    expect(deep.pages).toEqual(["https://ronins.co.uk/cost/", "https://ronins.co.uk/wordpress/"]);
    expect(deep.top20).toEqual(["https://ronins.co.uk/cost/"]);
  });

  test("AI Overviews count only the topic's keywords with one", () => {
    expect(parts.ai).toEqual([1, 2]);
  });

  test("a case study shows in a heading or the words", () => {
    expect(hasCaseStudy(["Our case studies"], "")).toBe(true);
    expect(hasCaseStudy([], "Read the case study")).toBe(true);
    expect(hasCaseStudy(["Studies"], "a case for apps")).toBe(false);
  });
});

describe("links between a topic's own pages", () => {
  test("who links to whom in the page's words, and the pages none link to", () => {
    const reads = new Map([
      ["ronins.co.uk/main", page("https://ronins.co.uk/main/", { links: [{ to: "https://ronins.co.uk/cost/", words: "app cost" }, { to: "https://ronins.co.uk/blog/", words: "blog" }] })],
      ["ronins.co.uk/cost", page("https://ronins.co.uk/cost/", { links: [{ to: "https://www.ronins.co.uk/main", words: "apps" }] })],
      ["ronins.co.uk/flutter", page("https://ronins.co.uk/flutter/")],
    ]);
    expect(topicLinks(["https://ronins.co.uk/main/", "https://ronins.co.uk/cost/", "https://ronins.co.uk/flutter/"], reads)).toEqual({
      links: [
        { from: "https://ronins.co.uk/main/", to: "https://ronins.co.uk/cost/", words: "app cost" },
        { from: "https://ronins.co.uk/cost/", to: "https://ronins.co.uk/main/", words: "apps" },
      ],
      cutOff: ["https://ronins.co.uk/flutter/"],
    });
  });
});

describe("Google's questions in subtopics", () => {
  test("a question goes where Google showed it most, the most searched first on a tie", () => {
    const filed = questionsBySubtopic(
      [
        { keyword: "app cost", questions: ["How much does an app cost?", "Is Flutter free?"] },
        { keyword: "app price", questions: ["how much does an app cost?"] },
        { keyword: "flutter app", questions: ["Is Flutter free?"] },
        { keyword: "cheap flights", questions: ["Where to fly?"] },
      ],
      new Map([["app cost", "cost"], ["app price", "cost"], ["flutter app", "flutter"]]),
      new Map([["app cost", 100], ["app price", 50], ["flutter app", 500]]),
    );
    expect(filed).toEqual(new Map([["cost", ["How much does an app cost?"]], ["flutter", ["Is Flutter free?"]]]));
  });
});
