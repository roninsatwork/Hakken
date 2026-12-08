import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";

/**
 * What a group's websites read (`topicGroupScreens.ts`; the Topics canvas's boards "sites", "site", "sitepages" and
 * "sitepage", 7 December 2026): every keyword in the group's topics about the business, each with every website's
 * place and page, as the newest finished build saved them, and the days each website's places come from.
 */

// Insights isn't one of the menu's features until it's back with its screens, so it's switched on here.
const insights = vi.hoisted(() => ({ on: true }));
vi.mock("./topicResults", async (original) => ({ ...(await original<typeof import("./topicResults")>()), insightsOn: async () => insights.on }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const YOU = "ronins.co.uk";
const RIVAL = "lightflows.co.uk";

beforeEach(() => {
  useFixedDay("2026-12-07");
  insights.on = true;
});
afterEach(() => vi.useRealTimers());

/** Ronins with a finished build: Web design holds two topics about the business and one outside it. */
async function seeded(t: Harness) {
  const held = await t.run(async (ctx) => {
    const you = await ctx.db.insert("websites", { host: YOU, displayHost: YOU, firstSeenAt: Date.now() });
    const rival = await ctx.db.insert("websites", { host: RIVAL, displayHost: RIVAL, firstSeenAt: Date.now() });
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: Date.now() });
    const userId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId, createdAt: Date.now() });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: you, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId: siteId, websiteId: you, locationCode: UK, month: "2026-12", status: "DONE",
      sites: [{ websiteId: you, host: YOU }, { websiteId: rival, host: RIVAL }], rankedOn: "2026-12-06",
      checkDays: [{ from: "2026-11-27", to: "2026-11-27" }, { from: "2026-09-26", to: "2026-11-27" }],
      keywords: 4, topics: 3, groups: 2, brand: 0, unrelated: 0, byPages: 4, byAi: 0, startedAt: Date.now(), finishedAt: Date.now(),
    });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "web", name: "Web design", topics: 2, pages: [1, 2] });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "apps", name: "App development", topics: 1, pages: [1, 0] });
    const topic = (key: string, name: string, groupKey: string, inBusiness = true, keywords = 1) =>
      ctx.db.insert("insightTopics", { buildId, key, name, groupKey, inBusiness, from: "PAGES", keywords, volume: 100, sites: [] });
    await topic("agency", "Web design agency", "web", true, 2);
    await topic("ecommerce", "Ecommerce websites", "web");
    await topic("flights", "Cheap flights", "web", false);
    await topic("flutter", "Flutter apps", "apps");
    const keyword = (word: string, topicKey: string, volume: number, places: { site: number; position: number; page: string }[]) =>
      ctx.db.insert("insightTopicKeywords", { buildId, keyword: word, topicKey, volume, places });
    await keyword("web design agency", "agency", 900, [{ site: 0, position: 8, page: "/web-design/" }, { site: 1, position: 2, page: "/web-design-agency/" }]);
    await keyword("web design company", "agency", 300, [{ site: 1, position: 14, page: "/web-design-agency" }]);
    await keyword("shopify agency", "ecommerce", 500, [{ site: 1, position: 3, page: "/shopify/" }]);
    await keyword("cheap flights to rome", "flights", 4000, [{ site: 0, position: 1, page: "/" }]);
    await keyword("flutter developers", "flutter", 700, [{ site: 0, position: 4, page: "/flutter/" }]);
    return { siteId, userId };
  });
  return { ...held, member: t.withIdentity({ subject: held.userId }) };
}

describe("a group's keywords with every website's place", () => {
  test("its topics about the business and their keywords, the most searched first", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    const read = await member.query(api.topicGroupScreens.groupKeywords, { siteId, groupKey: "web" });
    expect(read?.host).toBe(YOU);
    expect(read?.group).toEqual({ key: "web", name: "Web design" });
    // Cheap flights is outside the business, and Flutter apps is in another group: both left out.
    expect(read?.topics.map((topic) => topic.key).sort()).toEqual(["agency", "ecommerce"]);
    expect(read?.keywords.map((row) => [row.keyword, row.topicKey, row.volume])).toEqual([
      ["web design agency", "agency", 900],
      ["shopify agency", "ecommerce", 500],
      ["web design company", "agency", 300],
    ]);
    expect(read?.keywords[0].places).toEqual([{ site: 0, position: 8, page: "/web-design/" }, { site: 1, position: 2, page: "/web-design-agency/" }]);
    // The days each website's places come from, so a screen says "Checked between" rather than one day.
    expect(read?.build.checkDays).toEqual([{ from: "2026-11-27", to: "2026-11-27" }, { from: "2026-09-26", to: "2026-11-27" }]);
  });

  test("a group not in the newest build reads nothing", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    expect(await member.query(api.topicGroupScreens.groupKeywords, { siteId, groupKey: "gone" })).toBeNull();
  });

  test("refused while Insights is off for the company", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    insights.on = false;
    await expect(member.query(api.topicGroupScreens.groupKeywords, { siteId, groupKey: "web" })).rejects.toThrow(/switched off/);
  });

  test("another company's member can't read it", async () => {
    const t = harness();
    const { siteId } = await seeded(t);
    const outsider = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Other", createdAt: Date.now() });
      return await ctx.db.insert("users", { name: "Outsider", email: "out@test.com", role: "ADMIN" as const, companyId, createdAt: Date.now() });
    });
    await expect(t.withIdentity({ subject: outsider }).query(api.topicGroupScreens.groupKeywords, { siteId, groupKey: "web" })).rejects.toThrow();
  });
});
