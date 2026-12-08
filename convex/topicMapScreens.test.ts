import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

/**
 * The topic map on Insights' Topics screen reads each measured topic's subtopics, with each website's figures in them
 * (`topicMapScreens.ts`), for the company's own website only. Insights isn't one of the menu's features until it's
 * switched on, so it's switched on here.
 */
vi.mock("./topicResults", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicResults")>()), insightsOn: async () => true }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

async function seed(t: ReturnType<typeof harness>) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const otherId = await ctx.db.insert("companies", { name: "Korda", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const rivalId = await ctx.db.insert("websites", { host: "rival.co.uk", displayHost: "rival.co.uk", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const memberId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "USER", companyId, createdAt: now });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "stranger@test.com", role: "USER", companyId: otherId, createdAt: now });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId: siteId, websiteId, locationCode: 2826, month: "2026-12", status: "DONE",
      sites: [{ websiteId, host: "ronins.co.uk" }, { websiteId: rivalId, host: "rival.co.uk" }],
      keywords: 3, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 3, byAi: 0, startedAt: now, finishedAt: now,
    });
    const figures = (id: typeof websiteId, host: string, ranked: number, pages: number) => ({ websiteId: id, host, ranked, top10: ranked, best: ranked ? 3 : null, page: ranked ? "/apps/" : null, pages, traffic: 0 });
    await ctx.db.insert("insightSubtopics", {
      buildId, topicKey: "apps", key: "hire", name: "Hiring app developers", target: "app developers", keywords: 2, volume: 1500, questions: [],
      sites: [figures(websiteId, "ronins.co.uk", 1, 1), figures(rivalId, "rival.co.uk", 2, 2)],
    });
    // Still waiting for its figures: nothing to draw yet.
    await ctx.db.insert("insightSubtopics", { buildId, topicKey: "apps", key: "cost", name: "App costs", target: "app cost", keywords: 1, volume: 300, questions: [] });
    return { siteId, memberId, strangerId, companyId, websiteId, buildId };
  });
}

describe("the topic map's subtopics", () => {
  test("lists each measured subtopic with each website's keywords and pages in it, and leaves out one still waiting", async () => {
    const t = harness();
    const { siteId, memberId } = await seed(t);
    expect(await t.withIdentity({ subject: memberId }).query(api.topicMapScreens.topicMapSubtopics, { siteId })).toEqual([{
      topicKey: "apps", key: "hire", name: "Hiring app developers", keywords: 2, volume: 1500,
      sites: [{ host: "ronins.co.uk", ranked: 1, pages: 1 }, { host: "rival.co.uk", ranked: 2, pages: 2 }],
    }]);
  });

  test("refuses another company's website", async () => {
    const t = harness();
    const { siteId, strangerId } = await seed(t);
    await expect(t.withIdentity({ subject: strangerId }).query(api.topicMapScreens.topicMapSubtopics, { siteId })).rejects.toThrow();
  });
});

describe("the tracked websites Topics leaves out", () => {
  test("waits for one not in the last check, and never promises the next one to a website that ranks for none of it", async () => {
    const t = harness();
    const { siteId, memberId, companyId, websiteId, buildId } = await seed(t);
    await t.run(async (ctx) => {
      const now = Date.now();
      const track = async (host: string) => {
        const id = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now });
        await ctx.db.insert("companyWebsites", { companyId, websiteId: id, relationship: "TRACKED", againstWebsiteId: websiteId, createdAt: now });
        return id;
      };
      // Added after the check: not in it at all.
      await track("kyan.com");
      // In the check, ranking for none of its keywords, with rankings filed before it.
      const quiet = await track("quiet.co.uk");
      await ctx.db.insert("siteDaySummaries", { websiteId: quiet, locationCode: 2826, day: "2026-12-02", updatedAt: now, estimatedTraffic: 10 } as never);
      // In the check with nothing filed: it joins the next one.
      const fresh = await track("fresh.co.uk");
      const build = await ctx.db.get(buildId);
      await ctx.db.patch(buildId, {
        rankedOn: "2026-12-02",
        sites: [...(build?.sites ?? []), { websiteId: quiet, host: "quiet.co.uk" }, { websiteId: fresh, host: "fresh.co.uk" }],
        notChecked: ["quiet.co.uk", "fresh.co.uk"],
      });
    });
    const home = await t.withIdentity({ subject: memberId }).query(api.topicScreens.topicsHome, { siteId });
    expect(home.waiting.hosts).toEqual(["kyan.com", "fresh.co.uk"]);
    expect(home.waiting.cut).toEqual([]);
  });
});
