import { describe, expect, test } from "vitest";
import { convexTest } from "convex-test";

import schema from "./schema";
import { fillTopicTop3 } from "./topicTop3Migration";

/** Saved topic builds get each website's top 3 counted from the places saved with their keywords. */

const modules = import.meta.glob("./**/*.*s");

describe("filling top 3 on saved topics", () => {
  test("counts each website's places from 1 to 3, and leaves a topic whose places were never saved", async () => {
    const t = convexTest(schema, modules);
    const sites = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Shop", createdAt: 1 });
      const you = await ctx.db.insert("websites", { host: "shop.example", displayHost: "shop.example", firstSeenAt: 1 });
      const them = await ctx.db.insert("websites", { host: "other.example", displayHost: "other.example", firstSeenAt: 1 });
      const companyWebsiteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: you, createdAt: 1 });
      const buildId = await ctx.db.insert("insightTopicBuilds", {
        companyId, companyWebsiteId, websiteId: you, locationCode: 2826, month: "2026-11", status: "DONE",
        sites: [{ websiteId: you, host: "shop.example" }, { websiteId: them, host: "other.example" }],
        keywords: 3, topics: 2, groups: 1, brand: 0, unrelated: 0, byPages: 3, byAi: 0, startedAt: 1, finishedAt: 1,
      });
      const figures = (ranked: number) => [you, them].map((websiteId, at) => ({ websiteId, host: at ? "other.example" : "shop.example", ranked, top10: ranked, best: 1, page: "/a/", pages: 1, traffic: 0 }));
      for (const key of ["lamps", "old"]) {
        await ctx.db.insert("insightTopics", { buildId, key, name: key, groupKey: "g", inBusiness: true, from: "PAGES", keywords: 2, volume: 10, sites: figures(2) });
      }
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "lamp", topicKey: "lamps", volume: 5, places: [{ site: 1, position: 1, page: "/a/" }, { site: 0, position: 4, page: "/a/" }] });
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "oak lamp", topicKey: "lamps", volume: 5, places: [{ site: 0, position: 3, page: "/a/" }, { site: 1, position: 2, page: "/a/" }] });
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "old lamp", topicKey: "old", volume: 5 });
      const result = await fillTopicTop3(ctx, null, 100);
      const rows = await ctx.db.query("insightTopics").collect();
      return { result, lamps: rows.find((row) => row.key === "lamps")?.sites.map((site) => site.top3), old: rows.find((row) => row.key === "old")?.sites.map((site) => site.top3 ?? null) };
    });
    expect(sites.result).toMatchObject({ processed: 2, updated: 1 });
    expect(sites.lamps).toEqual([1, 2]);
    expect(sites.old).toEqual([null, null]);
  });
});
