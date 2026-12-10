import { describe, expect, it } from "vitest";
import { missedSearches, settledPage, type GroupTopic } from "./topicGroupAdvice";

describe("the searches a topic misses most", () => {
  it("are ranked for by a tracked website and not by yours, each once however it's spelled", () => {
    expect(missedSearches([
      { keyword: "web design agency", volume: 900, places: [{ site: 0 }, { site: 1 }] },
      { keyword: "web designer near me", volume: 500, places: [{ site: 2 }] },
      { keyword: "website designers near me", volume: 500, places: [{ site: 1 }] },
      { keyword: "cheap web design", volume: 700, places: [{ site: 1 }] },
      { keyword: "nobody ranks", volume: 999, places: [] },
    ])).toEqual(["cheap web design", "web designer near me"]);
  });
});

describe("the page your website has for a topic", () => {
  const topic = (ranking: string | null, pages: { page: string; same: boolean }[]): GroupTopic => ({
    key: "apps", name: "Apps", keywords: 4, searches: 900, missing: 2, missed: 400,
    own: { pages, products: 0, mayBeNew: true } as GroupTopic["own"],
    sites: [{ host: "ronins.co.uk", ranked: 2, top3: 1, page: ranking }],
  });

  it("is the topic's own, the one that ranks first where there are two", () => {
    const two = [{ page: "/apps/", same: true }, { page: "/app-developers/", same: true }];
    expect(settledPage(topic(null, two))?.page).toBe("/apps/");
    expect(settledPage(topic("/app-developers", two))?.page).toBe("/app-developers/");
  });

  it("is none where a page is only near it, even one that ranks", () => {
    expect(settledPage(topic("/design/", [{ page: "/design/", same: false }]))).toBeNull();
  });
});
