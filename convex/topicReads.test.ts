import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { auditPages, buildKeywords, buildTopics, topicKeywords } from "./topicReads";

/**
 * Insights' Topics read their long lists a part at a time (`topicReads.ts`), so a list longer than one part is read
 * whole, never cut at a row count nobody sees.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

/** More rows than two parts hold. */
const MANY = 1_050;
const word = (at: number) => `keyword ${String(at).padStart(4, "0")}`;

describe("the Topics' part-at-a-time reads", () => {
  test("read every topic, every keyword of a topic and every keyword of a build, past each part's end", async () => {
    const t = harness();
    const counts = await t.run(async (ctx) => {
      const now = Date.now();
      const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
      const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
      const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
      const buildId = await ctx.db.insert("insightTopicBuilds", {
        companyId, companyWebsiteId: siteId, websiteId, locationCode: 2826, month: "2026-12", status: "DONE", sites: [{ websiteId, host: "ronins.co.uk" }],
        keywords: MANY + 1, topics: 2, groups: 1, brand: 0, unrelated: 0, byPages: MANY + 1, byAi: 0, startedAt: now, finishedAt: now,
      });
      for (let at = 0; at < 600; at += 1) {
        await ctx.db.insert("insightTopics", { buildId, key: `topic-${String(at).padStart(3, "0")}`, name: `Topic ${at}`, groupKey: "g1", inBusiness: true, from: "PAGES", keywords: 0, volume: 0, sites: [] });
      }
      for (let at = 0; at < MANY; at += 1) await ctx.db.insert("insightTopicKeywords", { buildId, keyword: word(at), topicKey: "topic-000", volume: 10 });
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app developers", topicKey: "topic-001", volume: 10 });
      return {
        topics: (await buildTopics(ctx, buildId)).length,
        inTopic: (await topicKeywords(ctx, buildId, "topic-000")).map((row) => row.keyword),
        other: (await topicKeywords(ctx, buildId, "topic-001")).length,
        all: (await buildKeywords(ctx, buildId)).length,
      };
    });
    expect(counts.topics).toBe(600);
    expect(counts.inTopic).toHaveLength(MANY);
    expect(new Set(counts.inTopic).size).toBe(MANY);
    expect(counts.other).toBe(1);
    expect(counts.all).toBe(MANY + 1);
  });

  test("read every page of one site audit, and none of another", async () => {
    const t = harness();
    const pages = await t.run(async (ctx) => {
      const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: Date.now() });
      const pull = async () => await ctx.db.insert("seoDataPulls", {
        operationId: "site_crawl", family: "On-Page", mode: "QUEUED", websiteId, taskArgsJson: "{}", status: "READY",
        tag: `crawl-${Math.random()}`, attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
      } as never);
      const newest = await pull();
      const older = await pull();
      for (let at = 0; at < 520; at += 1) {
        const page = `/page-${String(at).padStart(3, "0")}/`;
        await ctx.db.insert("siteCrawlPages", { websiteId, pullId: newest, day: "2026-12-02", url: `https://ronins.co.uk${page}`, page, problems: [] });
      }
      await ctx.db.insert("siteCrawlPages", { websiteId, pullId: older, day: "2026-11-02", url: "https://ronins.co.uk/old/", page: "/old/", problems: [] });
      return (await auditPages(ctx, newest)).map((row) => row.page);
    });
    expect(pages).toHaveLength(520);
    expect(pages).not.toContain("/old/");
  });
});
