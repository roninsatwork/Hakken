import { describe, expect, it } from "vitest";
import { chartMonths, firstToDo, mapsModel, planMonths, searchesOf, topicBranches, websiteBranches, type MapsHome } from "./mapsModel";

/** A map's totals count each search once, though two pages can be for the same search (the fresh reader, 11 December 2026). */
describe("mapsModel", () => {
  type Status = "HAVE" | "IMPROVE" | "WRITE";
  const page = (key: string, status: Status, searches: { search: string; volume: number | null }[], more: Partial<MapsHome["pages"][number]> = {}) => ({
    key, groupKey: "ai", parentKey: key === "ai-agency" ? null : "ai-agency", depth: key === "ai-agency" ? 1 : 2, kind: "SELLS" as const, name: key,
    status, volume: searches.some((each) => each.volume !== null) ? searches.reduce((sum, each) => sum + (each.volume ?? 0), 0) : null,
    page: null, from: "HAKKEN" as const, order: 0, searches,
    group: key === "ai-agency" ? null : "Services", side: key === "ai-agency" ? null : ("SELLS" as const), feeds: null, mainSearch: searches[0]?.search ?? null, month: null, shown: 0, place: null,
    ...more,
  });
  const home: MapsHome = {
    host: "ours.example", build: { finishedAt: 0, month: "2026-12", full: true, cover: 0.25, pace: 6 }, making: null, stopped: null,
    topics: [{ key: "ai", name: "AI", covers: "", failed: null, cover: 0.25 }],
    pages: [
      page("ai-agency", "IMPROVE", [{ search: "ai agency", volume: 500 }, { search: "ai agency london", volume: 100 }], { month: "2027-01", place: 14 }),
      page("ai-agency-london", "WRITE", [{ search: "ai agency london", volume: 100 }, { search: "london ai", volume: 30 }], { month: "2027-03" }),
      page("ai-chatbots", "WRITE", [{ search: "ai chatbot", volume: null }], { month: "2027-01" }),
      page("ai-cost", "HAVE", [{ search: "ai cost", volume: 40 }], { kind: "GUIDE", group: "Costs", side: "AROUND", feeds: "ai-agency", order: 1 }),
    ],
    covers: [{ groupKey: "ai", month: "2026-12", share: 0.25 }],
  };
  const model = mapsModel(home)!;

  it("counts a search two pages share once", () => {
    expect(searchesOf(model.pages)).toBe(670);
    expect(model.topics[0].searches).toBe(670);
  });

  it("leaves out a search with no figure yet, and keeps each page's own figure whole", () => {
    expect(model.topics[0].writeSearches).toBe(130);
    expect(model.pages.find((row) => row.key === "ai-agency-london")?.volume).toBe(130);
  });

  it("counts a page to improve among the pages you have", () => {
    expect(model.topics[0]).toMatchObject({ pages: 4, have: 2, improve: 1, write: 2, cover: 0.25 });
  });

  // The whole map (11 December 2026: "i want a full and complete topiocal map in thje mindmap"): the main page is on it, first
  // in its first group of pages that sell ("why is software developmetn outsode of the boxes"), and every page opens to each
  // search it's for, the most searched first, each opening its own page.
  it("puts the main page first in its first group of pages that sell, and every page and search under the key topic", () => {
    const groups = topicBranches(model, "site", "ai", (kind) => kind);
    expect(groups.map((group) => [group.name, group.side, group.children.length, group.pages])).toEqual([["Services", 0, 3, 3], ["Costs", 1, 1, 1]]);
    const main = groups[0].children[0];
    expect(main.name).toBe("ai-agency");
    expect(main.children.map((search) => [search.name, search.searches, search.search?.page])).toEqual([["ai agency", 500, "ai-agency"], ["ai agency london", 100, "ai-agency"]]);
    expect(main.children[0].href).toBe("/app/insights/site/topical-maps/topic/ai/page/ai-agency/search?q=ai%20agency");
    const [topic] = websiteBranches(model, "site", (kind) => kind);
    expect(topic.children.map((child) => child.key)).toEqual(["ai::Services", "ai::Costs"]);
    expect(topic.children[0].children.map((page) => page.name)).toEqual(["ai-agency", "ai-agency-london", "ai-chatbots"]);
    expect(topic.children[0].children[1]).toMatchObject({ status: "WRITE", month: "2027-03" });
    expect(topic.children[0].children[1].children.map((search) => search.name)).toEqual(["ai agency london", "london ai"]);
  });

  it("fills every month of a plan, and puts a page to improve first in its month", () => {
    expect(planMonths(model.pages)).toEqual(["2027-01", "2027-02", "2027-03"]);
    expect(firstToDo(model.pages, 2).map((row) => row.key)).toEqual(["ai-agency", "ai-chatbots"]);
    // A map made before plans has no months, and its pages to write still come first, the most searched before the rest.
    const noPlan = model.pages.map((row) => ({ ...row, month: null }));
    const first = firstToDo(noPlan, 3);
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((row) => row.status !== "HAVE")).toBe(true);
    expect(chartMonths("2026-12")).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  });
});
