import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";

/**
 * A client's own changes to what's tracked, on Visibility's pages (docs/plans/active/clients-mix-build-plan-2026-12-05.md):
 * Tracked searches' add, pause and stop, and Tracked websites' track, stop and move. Read-only accounts are refused,
 * and each limit is refused before anything is saved.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

async function setUp(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: now });
    const studioId = await ctx.db.insert("websites", { host: "ronins.studio", displayHost: "ronins.studio", firstSeenAt: now });
    const studioSiteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: studioId, relationship: "OWNED", createdAt: now });
    const rivalWebsiteId = await ctx.db.insert("websites", { host: "northlabs.io", displayHost: "northlabs.io", firstSeenAt: now });
    const rivalId = await ctx.db.insert("companyWebsites", {
      companyId, websiteId: rivalWebsiteId, relationship: "TRACKED", againstWebsiteId: websiteId, collectionEnabled: false, createdAt: now,
    });
    await ctx.db.insert("websiteKeywords", { websiteId, companyWebsiteId: siteId, keyword: "ai agency london", isActive: true, createdAt: now });
    const userId = await ctx.db.insert("users", { name: "User", email: "user@ronins.test", role: "USER", companyId, createdAt: now });
    const readerId = await ctx.db.insert("users", { name: "Reader", email: "reader@ronins.test", role: "READ_ONLY", companyId, createdAt: now });
    return { companyId, websiteId, siteId, studioSiteId, rivalId, userId, readerId };
  });
}

const limitOf = (t: Harness, siteId: Id<"companyWebsites">, key: "trackedPerSite" | "competitorsPerSite", value: number) =>
  t.run(async (ctx) => {
    const hold = (await ctx.db.get(siteId))!;
    await ctx.db.insert("fanOutLimits", { companyId: hold.companyId, companyWebsiteId: siteId, [key]: value, updatedAt: Date.now() } as never);
  });

describe("Tracked searches", () => {
  test("a member adds a search, pauses it, checks it again and stops it", async () => {
    const t = harness();
    const s = await setUp(t);
    const me = t.withIdentity({ subject: s.userId });
    await me.mutation(api.siteTracking.addMySearch, { siteId: s.siteId, search: "Venture Studio London" });
    expect(await me.query(api.siteTracking.trackedSearchRoom, { siteId: s.siteId })).toMatchObject({ own: true, tracked: 2, limit: 1_000, listHost: null });
    // A tracked website's page shows the list of the website it's compared with, and names it.
    expect(await me.query(api.siteTracking.trackedSearchRoom, { siteId: s.rivalId })).toMatchObject({ own: false, tracked: 0, listHost: "ronins.co.uk" });
    await expect(me.mutation(api.siteTracking.addMySearch, { siteId: s.siteId, search: "venture studio london" })).rejects.toThrow(/already track that keyword/);

    await me.mutation(api.siteTracking.pauseMySearch, { siteId: s.siteId, search: "venture studio london", paused: true });
    const row = () => t.run(async (ctx) => (await ctx.db.query("websiteKeywords").collect()).find((each) => each.keyword === "venture studio london"));
    expect((await row())?.isActive).toBe(false);
    await me.mutation(api.siteTracking.pauseMySearch, { siteId: s.siteId, search: "venture studio london", paused: false });
    expect((await row())?.isActive).toBe(true);

    await me.mutation(api.siteTracking.stopMySearch, { siteId: s.siteId, search: "venture studio london" });
    await finishScheduled(t);
    expect(await row()).toBeFalsy();
  });

  test("the limit is refused before anything is saved, and a read-only account changes nothing", async () => {
    const t = harness();
    const s = await setUp(t);
    await limitOf(t, s.siteId, "trackedPerSite", 100);
    await t.run(async (ctx) => {
      for (let index = 0; index < 99; index += 1) {
        await ctx.db.insert("websiteKeywords", { websiteId: s.websiteId, companyWebsiteId: s.siteId, keyword: `search ${index}`, isActive: true, createdAt: Date.now() });
      }
    });
    await expect(t.withIdentity({ subject: s.userId }).mutation(api.siteTracking.addMySearch, { siteId: s.siteId, search: "one more" }))
      .rejects.toThrow(/tracking 100 keywords, the most for this website/);
    await expect(t.withIdentity({ subject: s.readerId }).mutation(api.siteTracking.stopMySearch, { siteId: s.siteId, search: "ai agency london" }))
      .rejects.toThrow(/can read Visibility/);
    // A tracked website's searches are its owner's: not changed from its page.
    await expect(t.withIdentity({ subject: s.userId }).mutation(api.siteTracking.addMySearch, { siteId: s.rivalId, search: "rival search" }))
      .rejects.toThrow(/Open one of your own websites/);
  });
});

describe("Tracked websites", () => {
  test("a member tracks a website, compared with the website whose page it is", async () => {
    const t = harness();
    const s = await setUp(t);
    const me = t.withIdentity({ subject: s.userId });
    const added = await me.mutation(api.siteTracking.trackMyWebsite, { siteId: s.siteId, address: "https://www.studioforge.co.uk/" });
    const hold = await t.run(async (ctx) => await ctx.db.get(added));
    expect(hold).toMatchObject({ relationship: "TRACKED", againstWebsiteId: s.websiteId });
    expect(await me.query(api.siteTracking.trackedWebsiteRoom, { siteId: s.siteId })).toMatchObject({ tracked: 2, limit: 100, own: { siteId: s.siteId, host: "ronins.co.uk" } });
  });

  test("the limit is counted per website and refused plainly", async () => {
    const t = harness();
    const s = await setUp(t);
    await limitOf(t, s.siteId, "competitorsPerSite", 10);
    await t.run(async (ctx) => {
      for (let index = 0; index < 9; index += 1) {
        const websiteId = await ctx.db.insert("websites", { host: `rival${index}.test`, displayHost: `rival${index}.test`, firstSeenAt: Date.now() });
        await ctx.db.insert("companyWebsites", { companyId: s.companyId, websiteId, relationship: "TRACKED", againstWebsiteId: s.websiteId, createdAt: Date.now() });
      }
    });
    await expect(t.withIdentity({ subject: s.userId }).mutation(api.siteTracking.trackMyWebsite, { siteId: s.siteId, address: "studioforge.co.uk" }))
      .rejects.toThrow(/tracking 10 websites for ronins.co.uk, the most it can have/);
  });

  test("a move keeps the website's own switch, and stopping takes only the company's hold", async () => {
    const t = harness();
    const s = await setUp(t);
    const me = t.withIdentity({ subject: s.userId });
    await me.mutation(api.siteTracking.moveMyTracked, { siteId: s.rivalId, toSiteId: s.studioSiteId });
    const moved = await t.run(async (ctx) => await ctx.db.get(s.rivalId));
    const studio = await t.run(async (ctx) => (await ctx.db.get(s.studioSiteId))!.websiteId);
    expect(moved).toMatchObject({ againstWebsiteId: studio, collectionEnabled: false });
    // Only to one of the company's own websites.
    await expect(me.mutation(api.siteTracking.moveMyTracked, { siteId: s.rivalId, toSiteId: s.rivalId })).rejects.toThrow();

    await expect(t.withIdentity({ subject: s.readerId }).mutation(api.siteTracking.stopTrackingMine, { siteId: s.rivalId })).rejects.toThrow(/can read Visibility/);
    await me.mutation(api.siteTracking.stopTrackingMine, { siteId: s.rivalId });
    await finishScheduled(t);
    const left = await t.run(async (ctx) => ({ hold: await ctx.db.get(s.rivalId), website: (await ctx.db.query("websites").collect()).some((row) => row.host === "northlabs.io") }));
    expect(left).toEqual({ hold: null, website: true });
    // One of the company's own websites isn't stopped from here.
    await expect(me.mutation(api.siteTracking.stopTrackingMine, { siteId: s.siteId })).rejects.toThrow(/not a tracked one/);
  });
});
