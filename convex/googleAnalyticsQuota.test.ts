import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

/**
 * What Google last said is left of a website's allowances (googleAnalyticsQuota.ts;
 * ga-stored-figures-plan.md SF18): one row a website, written over after every
 * answer, and never on the connection. As a field on the connection it was
 * written after every page of every report, so it fought the connection's
 * other writers (58 saves tried again in three days, 2026-12-02) and made each
 * screen reading the connection fetch its figures again.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

const SAID = { tokensPerDay: 180_000, tokensPerHour: 13_000, tokensPerProjectPerHour: 39_000, thresholdedPerHour: 110 };

async function connected(t: Harness) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    const connectionId = await ctx.db.insert("googleAnalyticsConnections", {
      companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", property: "properties/1", propertyName: "Acme",
      stream: "https://www.acme-shop.test", addresses: ["www.acme-shop.test"], otherAddresses: [], timeZone: "Europe/London", currency: "GBP",
      createdAt: 1, updatedAt: 1,
    });
    return { holdId, connectionId };
  });
}

describe("what Google last said is left", () => {
  test("is one row a website, written over by each answer, and never touches the connection", async () => {
    const t = harness();
    const { holdId, connectionId } = await connected(t);
    const before = await t.run(async (ctx) => await ctx.db.get(connectionId));

    await t.mutation(internal.googleAnalyticsQuota.noteQuota, { companyWebsiteId: holdId, quota: SAID });
    await t.mutation(internal.googleAnalyticsQuota.noteQuota, { companyWebsiteId: holdId, quota: { ...SAID, tokensPerHour: 12_960 } });

    const rows = await t.run(async (ctx) => await ctx.db.query("googleAnalyticsQuotaSeen").take(10));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ companyWebsiteId: holdId, ...SAID, tokensPerHour: 12_960 });
    expect(await t.run(async (ctx) => await ctx.db.get(connectionId))).toEqual(before);

    // The next session starts from it, and notes its own answers against the same website.
    const found = await t.query(internal.googleAnalyticsQuota.quotaSeenOf, { connectionId });
    expect(found).toMatchObject({ holdId, seen: { ...SAID, tokensPerHour: 12_960 } });
  });

  test("before any answer, a session starts with nothing seen, and a connection gone has no session", async () => {
    const t = harness();
    const { holdId, connectionId } = await connected(t);
    expect(await t.query(internal.googleAnalyticsQuota.quotaSeenOf, { connectionId })).toEqual({ holdId, seen: null });
    await t.run(async (ctx) => await ctx.db.delete(connectionId));
    expect(await t.query(internal.googleAnalyticsQuota.quotaSeenOf, { connectionId })).toBeNull();
  });

  test("goes with the website's figures, so another property never starts from the last one's", async () => {
    const t = harness();
    const { holdId } = await connected(t);
    await t.mutation(internal.googleAnalyticsQuota.noteQuota, { companyWebsiteId: holdId, quota: SAID });
    await t.mutation(internal.googleAnalyticsCollect.purgeFigures, { companyWebsiteId: holdId });
    expect(await t.run(async (ctx) => await ctx.db.query("googleAnalyticsQuotaSeen").take(10))).toEqual([]);
  });
});
